import crypto from "node:crypto";
import type { Pool } from "pg";
import { normalizeAccessToken } from "./app-url";

export const MAGIC_LINK_TTL_MINUTES = 30;

export function hashAccessToken(rawToken: string): string {
  return crypto.createHash("sha256").update(rawToken).digest("hex");
}

export function generateRawAccessToken(): string {
  return crypto.randomBytes(32).toString("base64url");
}

export async function createAccessLinkToken(
  pool: Pick<Pool, "query">,
  params: {
    tenantId: string;
    userId: string;
    createdByUserId: string;
    now?: Date;
  },
): Promise<{ token: string; expiresAt: Date }> {
  const token = generateRawAccessToken();
  const tokenHash = hashAccessToken(token);
  const now = params.now ?? new Date();
  const expiresAt = new Date(now.getTime() + MAGIC_LINK_TTL_MINUTES * 60 * 1000);

  await pool.query(
    `INSERT INTO magic_login_tokens (token_hash, tenant_id, user_id, created_by_user_id, expires_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [tokenHash, params.tenantId, params.userId, params.createdByUserId, expiresAt],
  );

  return { token, expiresAt };
}

export async function redeemAccessLinkToken(
  pool: Pick<Pool, "query">,
  rawToken: string,
  now: Date = new Date(),
): Promise<{ userId: string; tenantId: string } | null> {
  const cleaned = normalizeAccessToken(rawToken);
  if (!cleaned) return null;

  const tokenHash = hashAccessToken(cleaned);
  const result = await pool.query<{ user_id: string; tenant_id: string }>(
    `UPDATE magic_login_tokens
     SET used_at = $2
     WHERE token_hash = $1
       AND used_at IS NULL
       AND expires_at > $2
     RETURNING user_id, tenant_id`,
    [tokenHash, now],
  );

  const row = result.rows[0];
  if (!row) return null;

  return { userId: row.user_id, tenantId: row.tenant_id };
}

export function buildAccessLinkInstructions(params: {
  recipientName: string;
  organizationName: string;
  url: string;
  expiresInMinutes?: number;
}): string {
  const minutes = params.expiresInMinutes ?? MAGIC_LINK_TTL_MINUTES;
  return [
    `Hi ${params.recipientName},`,
    "",
    `Tap this 1-click link to sign in to ${params.organizationName} on Employee Manager:`,
    params.url,
    "",
    `This link works once and expires in ${minutes} minutes. Open it in Safari or Chrome — you will stay signed in on your device.`,
  ].join("\n");
}
