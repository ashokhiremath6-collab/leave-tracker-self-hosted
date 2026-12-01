import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { spawn, type ChildProcess } from "node:child_process";
import { createRequire } from "node:module";
import { gzipSync } from "node:zlib";

// Exercise the same express.json() configuration as the app in a disposable
// subprocess: a parser regression cannot crash the actual application or tests.
let child: ChildProcess;
let baseUrl: string;
let diagnostics = "";
beforeAll(async () => {
  child = spawn(process.execPath, ["--input-type=commonjs", "-e", `
    const express = require("express");
    const app = express();
    app.use(express.json());
    app.get("/health", (_, res) => res.json({status:"ok"}));
    app.post("/echo", (req, res) => res.json(req.body));
    app.use((err, req, res, next) => res.status(err.status || 500).json({error:err.type}));
    const server = app.listen(0, "127.0.0.1", () => process.send(server.address().port));
  `], { stdio: ["ignore", "ignore", "pipe", "ipc"] });
  child.stderr?.on("data", chunk => { diagnostics += chunk; });
  const port = await new Promise<number>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("Parser fixture did not start")), 5000);
    child.once("message", port => { clearTimeout(timer); resolve(Number(port)); });
    child.once("error", error => { clearTimeout(timer); reject(error); });
    child.once("exit", code => { clearTimeout(timer); reject(new Error(`Parser exited: ${code} ${diagnostics}`)); });
  });
  baseUrl = `http://127.0.0.1:${port}`;
});
afterAll(() => { child?.kill(); });

const post = (body: string | Buffer, encoding?: string) => fetch(`${baseUrl}/echo`, {
  method: "POST",
  headers: { "Content-Type": "application/json", ...(encoding ? { "Content-Encoding": encoding } : {}) },
  body,
  signal: AbortSignal.timeout(3000),
});

describe("Patched production JSON parser", () => {
  it("resolves Express to the patched 1.x parser", () => {
    const require = createRequire(import.meta.url);
    const expressRequire = createRequire(require.resolve("express/package.json"));
    const [major, minor, patch] = expressRequire("body-parser/package.json").version.split(".").map(Number);
    expect(major).toBe(1);
    expect(minor * 1000 + patch).toBeGreaterThanOrEqual(20009);
  });
  it("preserves normal JSON and valid compressed JSON requests", async () => {
    const payload = { amount: 1000, description: "Example request" };
    for (const compressed of [false, true]) {
      const response = await post(compressed ? gzipSync(JSON.stringify(payload)) : JSON.stringify(payload), compressed ? "gzip" : undefined);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual(payload);
    }
  });
  it("rejects invalid and oversized JSON without losing service", async () => {
    expect((await post("{invalid")).status).toBe(400);
    expect((await post(JSON.stringify({ text: "x".repeat(110 * 1024) }))).status).toBe(413);
    expect((await fetch(`${baseUrl}/health`)).status).toBe(200);
  });
  it("survives malformed compressed requests including trailing bytes", async () => {
    for (const data of [
      Buffer.from("invalid gzip"),
      Buffer.concat([gzipSync('{"ok":true}'), Buffer.from("invalid trailing bytes")]),
    ]) {
      const response = await post(data, "gzip");
      expect(response.status).toBe(400);
      await response.text();
    }
    // Allow asynchronous decompressor errors to surface before checking liveness.
    await new Promise(resolve => setTimeout(resolve, 100));
    expect(child.exitCode, diagnostics).toBeNull();
    expect((await fetch(`${baseUrl}/health`)).status).toBe(200);
    expect(diagnostics).not.toContain("Unhandled");
  });
});
