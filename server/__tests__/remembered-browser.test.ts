import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { authUserUrl, currentOrganisation, rememberOrganisation } from "../../client/src/lib/remembered-organisation";
import { queryClient, signalSessionExpired } from "../../client/src/lib/queryClient";

let saved: Map<string, string>;
let dispatchEvent: ReturnType<typeof vi.fn>;
beforeEach(() => {
  saved = new Map();
  dispatchEvent = vi.fn();
  vi.stubGlobal("window", {
    location: { pathname: "/" }, dispatchEvent,
    localStorage: { getItem: (key: string) => saved.get(key) ?? null, setItem: (key: string, value: string) => saved.set(key, value) },
  });
});
afterEach(() => { vi.unstubAllGlobals(); queryClient.clear(); });
describe("Browser remembered organisation and session signals", () => {
  it("reopens the saved organisation instead of default", () => {
    rememberOrganisation("seaface-park");
    expect(currentOrganisation()).toBe("seaface-park");
    expect(authUserUrl()).toBe("/api/auth/user?organisation=seaface-park");
  });
  it("honours an explicit organisation link without changing it to the remembered one", () => {
    rememberOrganisation("seaface-park");
    window.location.pathname = "/t/default/dashboard";
    expect(currentOrganisation()).toBe("default");
    expect(authUserUrl()).toBe("/t/default/api/auth/user");
  });
  it("checks the existing cookie without putting root authentication inside the default tenant", async () => {
    rememberOrganisation("seaface-park");
    const fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ id: "existing-session" }) });
    vi.stubGlobal("fetch", fetch);
    await queryClient.fetchQuery({ queryKey: ["/api/auth/user", "seaface-park"] });
    expect(fetch).toHaveBeenCalledWith("/api/auth/user?organisation=seaface-park", { credentials: "include" });
  });
  it("does not show expired login after a network failure", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new Error("Offline")));
    await signalSessionExpired();
    expect(dispatchEvent).not.toHaveBeenCalled();
  });
  it("does not show expired login while the server is temporarily unavailable", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 503, ok: false }));
    await signalSessionExpired();
    expect(dispatchEvent).not.toHaveBeenCalled();
  });
  it("does not show expired login when a valid session is confirmed", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => ({ id: "user" }) }));
    await signalSessionExpired();
    expect(dispatchEvent).not.toHaveBeenCalled();
  });
  it("still reports expiry when authentication confirms no session", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ status: 200, ok: true, json: async () => null }));
    await signalSessionExpired();
    expect(dispatchEvent).toHaveBeenCalledOnce();
  });
});
