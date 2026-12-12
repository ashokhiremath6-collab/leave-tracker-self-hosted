import { afterEach, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { buildPublicAppUrl, getPublicAppOrigin, normalizeAccessToken, PRODUCTION_APP_ORIGIN } from "../app-url";
import { createAccessLinkToken, hashAccessToken, redeemAccessLinkToken } from "../magic-login";
import { isPublicRoute } from "../middleware";
import { insertEmployeeSchema, insertOrganizationSchema, insertUserSchema } from "@shared/schema";
import { readFileSync } from "node:fs";

describe("Public app URL helper", () => {
  const originalNodeEnv = process.env.NODE_ENV;
  const originalPublicUrl = process.env.PUBLIC_APP_URL;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
    if (originalPublicUrl === undefined) {
      delete process.env.PUBLIC_APP_URL;
    } else {
      process.env.PUBLIC_APP_URL = originalPublicUrl;
    }
  });

  it("always uses the live production domain in production and never generates .replit.dev links", () => {
    process.env.NODE_ENV = "production";
    delete process.env.PUBLIC_APP_URL;

    expect(
      buildPublicAppUrl("/api/auth/magic/abc123", {
        protocol: "https",
        hostname: "preview-1234.kirk.replit.dev",
      }),
    ).toBe(`${PRODUCTION_APP_ORIGIN}/api/auth/magic/abc123`);
  });

  it("rejects .replit.dev even in development or via PUBLIC_APP_URL", () => {
    process.env.NODE_ENV = "development";
    process.env.PUBLIC_APP_URL = "https://preview-1234.kirk.replit.dev";

    expect(getPublicAppOrigin({ protocol: "https", hostname: "preview-1234.kirk.replit.dev" }))
      .toBe(PRODUCTION_APP_ORIGIN);
  });
});

describe("Token normalization and email trimming", () => {
  it("strips whitespace, trailing slashes, query params, and trailing punctuation from tokens", () => {
    expect(normalizeAccessToken("  abc_123-XYZ///?utm_source=whatsapp#top  ")).toBe("abc_123-XYZ");
    expect(normalizeAccessToken("abc_123-XYZ.")).toBe("abc_123-XYZ");
  });

  it("trims spaces on email inputs in organization, user, and employee schemas", () => {
    const org = insertOrganizationSchema.parse({
      name: "Test Org",
      slug: "test-org",
      adminEmail: "  admin@example.com  ",
    });
    expect(org.adminEmail).toBe("admin@example.com");

    const user = insertUserSchema.parse({
      name: "Test User",
      email: "  user@example.com  ",
      role: "employee",
    });
    expect(user.email).toBe("user@example.com");

    const emp = insertEmployeeSchema.parse({
      name: "Test Employee",
      email: "  emp@example.com  ",
      grossMonthlySalary: 20000,
      joinDate: "2026-01-01",
    });
    expect(emp.email).toBe("emp@example.com");
  });

  it("marks magic sign-in paths as public routes", () => {
    expect(isPublicRoute("/api/auth/magic/some-token")).toBe(true);
    expect(isPublicRoute("/t/default/api/auth/magic/some-token")).toBe(true);
    expect(isPublicRoute("/api/auth/magic-link")).toBe(false);
  });

  it("waits for req.session.save before redirecting in login, callback, and magic sign-in routes", () => {
    const authFile = readFileSync("server/replitAuth.ts", "utf8");
    const loginBlock = authFile.slice(authFile.indexOf('app.get("/api/auth/login"'), authFile.indexOf('app.get("/api/auth/signup"'));
    const callbackBlock = authFile.slice(authFile.indexOf('app.get("/api/auth/callback"'), authFile.indexOf('app.get("/api/auth/magic/:token(*)"'));
    const magicBlock = authFile.slice(authFile.indexOf('app.get("/api/auth/magic/:token(*)"'), authFile.indexOf('app.get("/api/auth/logout"'));

    expect(loginBlock).toContain("req.session.save(");
    expect(callbackBlock).toContain("req.session.save(");
    expect(magicBlock).toContain("req.session.save(");
    expect(magicBlock).toContain('req.method === "HEAD"');
  });
});

describe.skipIf(process.env.RUN_DATABASE_TESTS !== "true")("1-Click Access Link token lifecycle (PostgreSQL)", () => {
  it("stores hashed tokens, redeems once with cleaned tokens, and rejects expired or reused tokens", async () => {
    const { pool } = await import("../db");
    const orgId = `test-magic-org-${randomUUID()}`;
    const userId = `test-magic-user-${randomUUID()}`;

    try {
      await pool.query(
        "INSERT INTO organizations (id, name, slug, active) VALUES ($1, $2, $3, true)",
        [orgId, "Magic Link Test Org", `magic-test-${randomUUID().slice(0, 8)}`],
      );
      await pool.query(
        "INSERT INTO users (id, tenant_id, email, name, role, active) VALUES ($1, $2, $3, $4, 'employee', true)",
        [userId, orgId, `magic-${randomUUID().slice(0, 6)}@example.test`, "Magic Test User"],
      );

      const now = new Date();
      const { token, expiresAt } = await createAccessLinkToken(pool, {
        tenantId: orgId,
        userId,
        createdByUserId: "admin-1",
        now,
      });

      expect(expiresAt.getTime() - now.getTime()).toBe(30 * 60 * 1000);

      const stored = await pool.query(
        "SELECT token_hash FROM magic_login_tokens WHERE user_id = $1 AND tenant_id = $2",
        [userId, orgId],
      );
      expect(stored.rows[0].token_hash).toBe(hashAccessToken(token));
      expect(stored.rows[0].token_hash).not.toBe(token);

      // Redeem with trailing slash and query string attached
      const redeemed = await redeemAccessLinkToken(pool, `${token}/?utm=1`, new Date(now.getTime() + 60_000));
      expect(redeemed).toEqual({ userId, tenantId: orgId });

      // Second redemption must fail (single-use)
      const secondAttempt = await redeemAccessLinkToken(pool, token, new Date(now.getTime() + 120_000));
      expect(secondAttempt).toBeNull();

      // Expired token (> 30 min) must fail
      const { token: expiredToken } = await createAccessLinkToken(pool, {
        tenantId: orgId,
        userId,
        createdByUserId: "admin-1",
        now,
      });
      const expiredAttempt = await redeemAccessLinkToken(
        pool,
        expiredToken,
        new Date(now.getTime() + 31 * 60 * 1000),
      );
      expect(expiredAttempt).toBeNull();
    } finally {
      await pool.query("DELETE FROM magic_login_tokens WHERE tenant_id = $1", [orgId]);
      await pool.query("DELETE FROM users WHERE tenant_id = $1", [orgId]);
      await pool.query("DELETE FROM organizations WHERE id = $1", [orgId]);
      await pool.end();
    }
  });
});
