import { describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { approvedNovemberOvertime, copyDeepakNovemberOvertime } from "../deepak-november-overtime-copy";

describe.skipIf(process.env.RUN_DATABASE_TESTS !== "true")("Approved November overtime correction", () => {
  it("rolls back conflicts, preserves originals, skips existing copies and runs only once", async () => {
    const { householdPool } = await import("../household-db");
    const client = await householdPool.connect();
    const pool = { connect: async () => ({ query: client.query.bind(client), release() {} }) } as unknown as Pick<Pool, "connect">;
    const origin = "default-org-id";
    const destination = "4596d6f7-dfc8-48be-9b13-e5a9b8fbe33b";
    const sourceEmployee = "521dff6c-e6ba-48bb-a43e-300115e6c7be";
    const destinationEmployee = "d8c408e9-eab7-4edf-a2ca-ced9dda8efa0";
    const tables = ["organizations", "employees", "overtime_entries", "audit_logs"];
    try {
      for (const table of tables) await client.query(
        `CREATE TEMP TABLE "${table}" (LIKE public."${table}" INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES)`,
      );
      await client.query("INSERT INTO organizations(id,name,slug) VALUES ($1,'Source','default'),($2,'SeaFace Park','seaface-park')",
        [origin, destination]);
      await client.query(
        `INSERT INTO employees(id,tenant_id,name,gross_monthly_salary,join_date)
         VALUES ($1,$2,'Deepak Thakur',20000,'01/01/2020'),($3,$4,'Deepak Thakur',20000,'01/01/2020')`,
        [sourceEmployee, origin, destinationEmployee, destination]);
      for (const [id, date, start, end, hours, amount] of approvedNovemberOvertime) await client.query(
        `INSERT INTO overtime_entries(id,tenant_id,employee_id,date,start_time,end_time,hours_worked,amount)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [id, origin, sourceEmployee, date, start, end, hours, amount]);
      // An already copied entry must be skipped, not duplicated.
      await client.query(
        `INSERT INTO overtime_entries(tenant_id,employee_id,date,start_time,end_time,hours_worked,amount,created_at)
         SELECT $1::varchar,$2::varchar,date,start_time,end_time,hours_worked,amount,created_at
         FROM overtime_entries WHERE id=$3`, [destination, destinationEmployee, approvedNovemberOvertime[0][0]]);
      // A late conflict must undo the earlier inserts in this attempt.
      const last = approvedNovemberOvertime.at(-1)!;
      await client.query(
        `INSERT INTO overtime_entries(id,tenant_id,employee_id,date,start_time,end_time,hours_worked,amount)
         VALUES ('conflict',$1,$2,$3,$4,$5,99,9900)`,
        [destination, destinationEmployee, last[1], last[2], last[3]]);
      const originals = (await client.query("SELECT * FROM overtime_entries WHERE tenant_id=$1 ORDER BY id", [origin])).rows;
      await expect(copyDeepakNovemberOvertime(pool)).rejects.toThrow("conflicts");
      expect((await client.query("SELECT id FROM overtime_entries WHERE tenant_id=$1", [destination])).rowCount).toBe(2);
      expect((await client.query("SELECT id FROM audit_logs")).rowCount).toBe(0);
      await client.query("DELETE FROM overtime_entries WHERE id='conflict'");
      expect(await copyDeepakNovemberOvertime(pool)).toBe(17);
      expect(await copyDeepakNovemberOvertime(pool)).toBeNull();
      const target = await client.query(
        `SELECT count(*)::int AS count,round(sum(hours_worked::numeric),2)::text AS hours,
         sum(amount)::int AS amount FROM overtime_entries WHERE tenant_id=$1`, [destination]);
      expect(target.rows[0]).toEqual({ count: 18, hours: "36.30", amount: 3630 });
      expect((await client.query("SELECT * FROM overtime_entries WHERE tenant_id=$1 ORDER BY id", [origin])).rows).toEqual(originals);
      expect((await client.query("SELECT id FROM audit_logs")).rowCount).toBe(1);
    } finally {
      await client.query("ROLLBACK");
      for (const table of tables.reverse()) await client.query(`DROP TABLE IF EXISTS pg_temp."${table}"`);
      client.release();
      await householdPool.end();
    }
  });
});
