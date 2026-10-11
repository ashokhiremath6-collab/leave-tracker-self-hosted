import type { Pool } from "pg";

/**
 * Requested setup of the existing independent organisation, not a copy of the
 * owner's organisation. Insert only the missing admin membership: subsequent
 * starts must not overwrite later role/access changes made by the owner.
 */
export async function configureSeaFacePark(pool: Pick<Pool, "connect">): Promise<number> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const organisation = await client.query<{ id: string }>(
      `SELECT o.id FROM organizations o
       JOIN users u ON u.tenant_id = o.id
       WHERE o.slug = $1 AND lower(o.name) = lower($2)
         AND o.active = true AND lower(u.email) = $3
         AND u.role = 'admin' AND u.active = true
       FOR UPDATE OF o`,
      ["seaface-park", "SeaFace Park", "saanyamehra2@gmail.com"],
    );
    if (organisation.rows.length === 0) {
      // The organisation exists in production, but may not exist in development.
      // Never create another organisation or modify an unrelated slug.
      await client.query("COMMIT");
      return 0;
    }
    if (organisation.rows.length !== 1) throw new Error("SeaFace Park organisation is ambiguous");
    const tenantId = organisation.rows[0].id;
    await client.query(
      "UPDATE organizations SET name = $2::varchar WHERE id = $1::varchar AND name <> $2::varchar",
      [tenantId, "SeaFace Park"],
    );
    const existing = await client.query(
      "SELECT id FROM users WHERE tenant_id = $1 AND lower(email) = $2",
      [tenantId, "hiremathvarun@gmail.com"],
    );
    if (existing.rows.length > 0) {
      await client.query("COMMIT");
      return 0;
    }
    const inserted = await client.query(
      `INSERT INTO users (tenant_id, email, name, role, active)
       SELECT $1::varchar, $2::varchar, name, 'admin', true FROM users
       WHERE tenant_id = $3::varchar AND lower(email) = $2::varchar AND active = true
       LIMIT 1
       RETURNING id`,
      [tenantId, "hiremathvarun@gmail.com", "default-org-id"],
    );
    if (inserted.rows.length !== 1) throw new Error("Could not add the requested SeaFace Park administrator");
    await client.query("COMMIT");
    return 1;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
