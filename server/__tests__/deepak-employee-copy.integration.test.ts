import { describe, expect, it } from "vitest";
import type { Pool } from "pg";
import { copyDeepakToSeaFacePark } from "../deepak-employee-copy";

const origin = "default-org-id";
const destination = "4596d6f7-dfc8-48be-9b13-e5a9b8fbe33b";
const employee = "521dff6c-e6ba-48bb-a43e-300115e6c7be";
const admin = "hiremathvarun@gmail.com";
const linkedFixtures = {
  salary_structures: ["basic_salary", "24500"],
  salary_children: ["child_name", "'Example child'"],
  salary_custom_components: ["component_name, monthly_amount", "'Example allowance', 650"],
  salary_revisions: ["previous_salary,new_salary,effective_date", "24000,24500,'01/10/2026'"],
  salary_period_payments: ["month, year, salary_paid, payment_date", "10,2026,24999.45,'2026-10-31'"],
  overtime_entries: ["date,start_time,end_time,hours_worked,amount", "'01/10/2026','18:00','20:00',2,400"],
  leave_requests: ["year,start_date,end_date,days_count", "2026,'01/10/2026','02/10/2026',2"],
  loan_accounts: ["opening_balance_date,opening_balance,current_balance", "'01/10/2026',600,500"],
  loan_transactions: ["date,type,amount,balance_after,salary_paid", "'01/10/2026','salary_payment',0,500,24500"],
  attendance_records: ["clock_type,photo_url,approval_status,approved_by,approved_at", "'clock_in','','approved','source-admin','2026-10-01 09:30:00'"],
  absence_records: ["date,absence_type,marked_by", "'02/10/2026','with_intimation','source-admin'"],
  late_attendance: ["date,scheduled_time,actual_time,late_minutes", "'01/10/2026','09:00','09:10',10"],
  penalties: ["penalty_type,penalty_date,penalty_days", "'late_intimation','01/10/2026',3"],
} as const;

describe.skipIf(process.env.RUN_DATABASE_TESTS !== "true")("Employee copy with PostgreSQL", () => {
  it("copies the full linked history once and revokes only source access after a verified copy", async () => {
    const { householdPool } = await import("../household-db");
    const client = await householdPool.connect();
    const testPool = {
      connect: async () => ({ query: client.query.bind(client), release() {} }),
    } as unknown as Pick<Pool, "connect">;
    const tables = ["organizations", "employees", "users", "audit_logs", "work_locations",
      "employee_work_locations", ...Object.keys(linkedFixtures)];
    try {
      // Shadow real tables in this session only; fixtures use actual column
      // types, defaults and indexes. No real records are written.
      for (const table of tables) await client.query(
        `CREATE TEMP TABLE "${table}" (LIKE public."${table}" INCLUDING DEFAULTS INCLUDING CONSTRAINTS INCLUDING INDEXES)`,
      );
      await client.query(`INSERT INTO organizations (id,name,slug) VALUES
        ($1,'Original org','default'),($2,'SeaFace Park','seaface-park'),('other-org','Other org','other')`,
        [origin, destination],
      );
      await client.query(`INSERT INTO work_locations (id,tenant_id,name,latitude,longitude,is_default) VALUES
        ('old-location',$1,'Example worksite',18.9,72.8,true)`, [origin]);
      await client.query(`INSERT INTO employees (id,tenant_id,name,email,gross_monthly_salary,join_date,work_location_id) VALUES
        ($1,$2,'Deepak Thakur','deepak@example.test',24500,'01/01/2024','old-location'),
        ('other-employee',$2,'Unrelated employee',NULL,7500,'01/01/2024',NULL),
        ('existing-employee',$3,'Existing employee',NULL,10000,'01/01/2024',NULL)`,
        [employee, origin, destination],
      );
      await client.query(`INSERT INTO employee_work_locations (tenant_id,employee_id,work_location_id)
        VALUES ($1,$2,'old-location')`, [origin, employee]);
      await client.query(`INSERT INTO users (id,tenant_id,email,name,role,active) VALUES
        ('source-admin',$1,$3,'Example admin','super_admin',true),
        ('destination-admin',$2,$3,'Example admin','admin',true),
        ('other-admin','other-org',$3,'Example admin','admin',true)`, [origin, destination, admin]);
      for (const [table, [columns, values]] of Object.entries(linkedFixtures)) await client.query(
        `INSERT INTO "${table}" (tenant_id,employee_id,${columns}) VALUES ($1,$2,${values}),($1,'other-employee',${values})`,
        [origin, employee],
      );

      // Cause the final scoped access change to fail. The earlier inserts then
      // have to roll back as well; neither organisation has a partial copy.
      await expect(copyDeepakToSeaFacePark(testPool)).rejects.toThrow("source admin removal did not complete");
      expect((await client.query("SELECT id FROM employees WHERE tenant_id=$1", [destination])).rows)
        .toEqual([{ id: "existing-employee" }]);
      expect((await client.query("SELECT id FROM work_locations WHERE tenant_id=$1", [destination])).rowCount).toBe(0);
      expect((await client.query("SELECT id FROM audit_logs")).rowCount).toBe(0);
      expect((await client.query("SELECT role,active FROM users WHERE id='source-admin'")).rows)
        .toEqual([{ role: "super_admin", active: true }]);
      await client.query("UPDATE users SET role='admin' WHERE id='source-admin'");

      expect(await copyDeepakToSeaFacePark(testPool)).toBe(Object.keys(linkedFixtures).length);
      expect(await copyDeepakToSeaFacePark(testPool)).toBeNull();
      const { rows: [copied] } = await client.query(
        "SELECT id, email, gross_monthly_salary, work_location_id FROM employees WHERE tenant_id=$1 AND name='Deepak Thakur'",
        [destination],
      );
      expect(copied).toMatchObject({ email: "deepak@example.test", gross_monthly_salary: 24500 });
      expect(copied.id).not.toBe(employee);
      expect((await client.query(
        `SELECT w.id,w.is_default,w.name FROM work_locations w JOIN employee_work_locations a
         ON a.work_location_id=w.id AND a.tenant_id=w.tenant_id WHERE a.tenant_id=$1 AND a.employee_id=$2`,
        [destination, copied.id],
      )).rows).toEqual([{ id: copied.work_location_id, is_default: false, name: "Example worksite" }]);
      for (const table of Object.keys(linkedFixtures)) {
        const source = await client.query(`SELECT * FROM "${table}" WHERE tenant_id=$1 AND employee_id=$2`, [origin, employee]);
        const target = await client.query(`SELECT * FROM "${table}" WHERE tenant_id=$1`, [destination]);
        expect(source.rowCount, table).toBe(1);
        expect(target.rowCount, table).toBe(1);
        expect(target.rows[0].id, table).not.toBe(source.rows[0].id);
        expect(target.rows[0], table).toEqual({
          ...source.rows[0],
          tenant_id: destination, employee_id: copied.id, id: target.rows[0].id,
          ...(table === "attendance_records" ? { approved_by: null } : {}),
          ...(table === "absence_records" ? { marked_by: null } : {}),
        });
      }
      expect((await client.query("SELECT id,role,active FROM users ORDER BY id")).rows).toEqual([
        { id: "destination-admin", role: "admin", active: true },
        { id: "other-admin", role: "admin", active: true },
        { id: "source-admin", role: "employee", active: false },
      ]);
      expect((await client.query("SELECT id FROM audit_logs")).rowCount).toBe(1);
    } finally {
      await client.query("ROLLBACK");
      for (const table of tables.reverse()) await client.query(`DROP TABLE IF EXISTS pg_temp."${table}"`);
      client.release();
      await householdPool.end();
    }
  }, 30000);
});
