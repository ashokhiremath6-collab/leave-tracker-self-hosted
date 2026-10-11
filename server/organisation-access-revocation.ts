import type { Pool } from "pg";

/**
 * Requested removal of one existing super-admin membership. Retain the user
 * row for history, but revoke access. Other memberships for this email,
 * including an independent organisation she creates, are not touched.
 *
 * This idempotent data correction runs before serving requests after publish.
 * It does not delete users, employee records, sessions or organisation data.
 */
export async function revokeRemovedSuperAdminAccess(pool: Pick<Pool, "query">): Promise<number> {
  const result = await pool.query(
    `UPDATE users
        SET role = 'employee', active = false
      WHERE tenant_id = $1
        AND lower(email) = $2
        AND role = 'super_admin'
      RETURNING id`,
    ["default-org-id", "saanyamehra2@gmail.com"],
  );
  return result.rows.length;
}

/** Remove only the requested membership; retain records and other organisations. */
export async function revokeRemovedOrganisationAdminAccess(pool: Pick<Pool, "query">): Promise<number> {
  const result = await pool.query(
    `UPDATE users SET role = 'employee', active = false
     WHERE tenant_id = $1 AND lower(email) = $2 AND active = true
     RETURNING id`,
    ["default-org-id", "hiremathvarun@gmail.com"],
  );
  return result.rows.length;
}
