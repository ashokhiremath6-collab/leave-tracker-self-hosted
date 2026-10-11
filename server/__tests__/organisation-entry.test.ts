import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";

const captured = vi.hoisted(() => ({ cookie: {} as Record<string, unknown>, rolling: false, ttl: 0 }));
vi.mock("express-session", () => ({
  default: (options: any) => {
    // Capture only non-sensitive options, never credentials.
    captured.cookie = options.cookie;
    captured.rolling = options.rolling;
    return () => {};
  },
}));
vi.mock("connect-pg-simple", () => ({
  default: () => class {
    constructor({ ttl }: { ttl: number }) { captured.ttl = ttl; }
  },
}));
vi.mock("../storage", () => ({ storage: {} }));

describe("Recipient onboarding and remembered login", () => {
  it("opens creation before any remembered-organisation redirect", () => {
    const app = readFileSync("client/src/App.tsx", "utf8");
    const setup = app.indexOf("if (location === '/create-organisation')");
    expect(setup).toBeGreaterThan(-1);
    expect(setup).toBeLessThan(app.indexOf("if (location === '/')"));
    expect(app).toContain('key="create-organisation" initialMode="create"');
    expect(app).toContain('useState<"choose" | "create" | "login">(initialMode)');
    expect(app).toContain('/api/auth/signup?orgName=${encodeURIComponent(trimmed)}');
  });

  it("retains a persistent, rolling, one-year cookie and matching database expiry", async () => {
    // Test-only fixture configuration; does not modify workspace secrets.
    vi.stubEnv("DATABASE_URL", "postgresql://fixture.invalid/test");
    vi.stubEnv("SESSION_SECRET", "test-session-secret-not-a-real-credential");
    try {
      const { getSession } = await import("../replitAuth");
      getSession();
      expect(captured.cookie.maxAge).toBe(365 * 24 * 60 * 60 * 1000);
      expect(captured.cookie.httpOnly).toBe(true);
      expect(captured.cookie.sameSite).toBe("lax");
      expect(captured.rolling).toBe(true);
      expect(captured.ttl).toBe(365 * 24 * 60 * 60);
    } finally {
      vi.unstubAllEnvs();
    }
  });
});
