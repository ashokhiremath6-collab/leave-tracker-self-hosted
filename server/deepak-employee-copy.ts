import { randomUUID } from "node:crypto";
import { getTableColumns, getTableName } from "drizzle-orm";
import type { PgTable } from "drizzle-orm/pg-core";
import type { Pool, PoolClient } from "pg";
import {
  absenceRecords, attendanceRecords, employeeWorkLocations, employees, lateAttendance,
  leaveRequests, loanAccounts, loanTransactions, overtimeEntries, penalties,
  salaryChildren, salaryCustomComponents, salaryPeriodPayments, salaryRevisions, salaryStructures,
} from "@shared/schema";

const sourceOrg = "default-org-id";
const destinationOrg = "4596d6f7-dfc8-48be-9b13-e5a9b8fbe33b";
const sourceEmployee = "521dff6c-e6ba-48bb-a43e-300115e6c7be";
const adminEmail = "hiremathvarun@gmail.com";
const completionId = "703d7742-791c-4c2b-a6ea-c8a508f0cda5";

// Every identifier is drawn from the checked-in schema. Only fixed SQL
// expressions may replace a column; record identifiers are bound parameters.
function columnsFor(table: PgTable, replacements: Record<string, string>) {
  const columns = Object.values(getTableColumns(table)).map(column => column.name);
  return {
    names: columns.map(name => `"${name}"`).join(", "),
    values: columns.map(name => replacements[name] ?? `src."${name}"`).join(", "),
  };
}

const linkedTables: ReadonlyArray<{ table: PgTable; clearActor?: string }> = [
  { table: salaryStructures },
  { table: salaryChildren },
  { table: salaryCustomComponents },
  { table: salaryRevisions },
  { table: salaryPeriodPayments },
  { table: overtimeEntries },
  { table: leaveRequests },
  { table: loanAccounts },
  { table: loanTransactions },
  { table: attendanceRecords, clearActor: "approved_by" },
  { table: absenceRecords, clearActor: "marked_by" },
  { table: lateAttendance },
  { table: penalties },
];

async function copyLinkedRecords(client: PoolClient, employeeId: string): Promise<number> {
  let total = 0;
  for (const { table, clearActor } of linkedTables) {
    const name = getTableName(table);
    const columns = columnsFor(table, {
      id: "gen_random_uuid()::varchar",
      tenant_id: "$3::varchar",
      employee_id: "$4::varchar",
      // Keep the historical status/timestamp, but not a link to an account
      // belonging to a different organisation.
      ...(clearActor ? { [clearActor]: "NULL" } : {}),
    });
    const { rows: [counts] } = await client.query<{ expected: number; copied: number }>(
      `WITH src AS MATERIALIZED (
         SELECT * FROM "${name}" WHERE tenant_id=$1 AND employee_id=$2
       ), copied AS (
         INSERT INTO "${name}" (${columns.names}) SELECT ${columns.values} FROM src
         RETURNING id
       )
       SELECT (SELECT count(*)::int FROM src) AS expected,
              (SELECT count(*)::int FROM copied) AS copied`,
      [sourceOrg, sourceEmployee, destinationOrg, employeeId],
    );
    if (counts.copied !== counts.expected) throw new Error(`Incomplete employee copy: ${name}`);
    total += counts.copied;
  }
  return total;
}

type Location = { id: string; name: string; latitude: number; longitude: number; active: boolean };

async function copyWorkLocation(client: PoolClient, id: string): Promise<string> {
  const { rows: [source] } = await client.query<Location>(
    "SELECT id, name, latitude, longitude, active FROM work_locations WHERE id=$1 AND tenant_id=$2",
    [id, sourceOrg],
  );
  if (!source) throw new Error("Assigned work location was not found in the source organisation");
  const existing = await client.query<Location>(
    "SELECT id, name, latitude, longitude, active FROM work_locations WHERE tenant_id=$1 AND lower(name)=lower($2)",
    [destinationOrg, source.name],
  );
  if (existing.rows.length > 0) {
    const [location] = existing.rows;
    if (existing.rows.length !== 1 || location.latitude !== source.latitude ||
        location.longitude !== source.longitude || location.active !== source.active) {
      throw new Error("A destination work location with the same name has different settings");
    }
    return location.id;
  }
  const { rows: [created] } = await client.query<{ id: string }>(
    `INSERT INTO work_locations (tenant_id, name, latitude, longitude, active, is_default)
     VALUES ($1,$2,$3,$4,$5,false) RETURNING id`,
    [destinationOrg, source.name, source.latitude, source.longitude, source.active],
  );
  return created.id;
}

/** Apply the approved, single-employee copy once, without modifying source records. */
export async function copyDeepakToSeaFacePark(pool: Pick<Pool, "connect">): Promise<number | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
    const destination = await client.query(
      "SELECT id FROM organizations WHERE id=$1 AND slug='seaface-park' AND active FOR UPDATE",
      [destinationOrg],
    );
    // Development (or a different installation) can lack this organisation.
    if (!destination.rowCount || (await client.query(
      "SELECT id FROM audit_logs WHERE id=$1 AND tenant_id=$2",
      [completionId, sourceOrg],
    )).rowCount) {
      await client.query("COMMIT");
      return null;
    }
    const { rows: [source] } = await client.query<{ name: string; email: string | null; work_location_id: string | null }>(
      `SELECT e.name,e.email,e.work_location_id FROM employees e
       JOIN organizations o ON o.id=e.tenant_id
       WHERE e.id=$1 AND o.id=$2 AND o.slug='default' AND o.active
         AND lower(trim(e.name))='deepak thakur' FOR UPDATE OF e`,
      [sourceEmployee, sourceOrg],
    );
    if (!source) throw new Error("The approved source employee could not be verified");
    const admin = await client.query(
      "SELECT id FROM users WHERE tenant_id=$1 AND lower(email)=$2 AND active AND role='admin' FOR UPDATE",
      [destinationOrg, adminEmail],
    );
    if (admin.rowCount !== 1) throw new Error("The destination administrator could not be verified");
    const duplicate = await client.query(
      `SELECT id FROM employees WHERE tenant_id=$1 AND (lower(trim(name))=lower(trim($2)) OR lower(email)=lower($3))
       UNION ALL SELECT id FROM users WHERE tenant_id=$1 AND lower(email)=lower($3)`,
      [destinationOrg, source.name, source.email],
    );
    if (duplicate.rowCount) throw new Error("A matching employee or account already exists in the destination");

    const assignments = await client.query<{ work_location_id: string }>(
      "SELECT work_location_id FROM employee_work_locations WHERE tenant_id=$1 AND employee_id=$2",
      [sourceOrg, sourceEmployee],
    );
    const locationIds = new Set(assignments.rows.map(row => row.work_location_id));
    if (source.work_location_id) locationIds.add(source.work_location_id);
    const locations = new Map<string, string>();
    for (const id of locationIds) locations.set(id, await copyWorkLocation(client, id));
    const employeeId = randomUUID();
    const profile = columnsFor(employees, {
      id: "$3::varchar", tenant_id: "$4::varchar", work_location_id: "$5::varchar",
    });
    const copiedProfile = await client.query(
      `INSERT INTO employees (${profile.names}) SELECT ${profile.values} FROM employees src
       WHERE src.tenant_id=$1 AND src.id=$2 RETURNING id`,
      [sourceOrg, sourceEmployee, employeeId, destinationOrg,
        source.work_location_id ? locations.get(source.work_location_id) : null],
    );
    if (copiedProfile.rowCount !== 1) throw new Error("Employee profile copy did not complete");
    for (const { work_location_id } of assignments.rows) {
      const assigned = await client.query(
        "INSERT INTO employee_work_locations (tenant_id,employee_id,work_location_id) VALUES ($1,$2,$3) RETURNING id",
        [destinationOrg, employeeId, locations.get(work_location_id)],
      );
      if (assigned.rowCount !== 1) throw new Error("Employee work location copy did not complete");
    }
    // Other Activity is an organisation-wide log keyed by a display name,
    // not an employee relation. Do not transfer those rows or photo links.
    const records = await copyLinkedRecords(client, employeeId);
    const revoked = await client.query(
      `UPDATE users SET role='employee', active=false
       WHERE tenant_id=$1 AND lower(email)=$2 AND active AND role='admin' RETURNING id`,
      [sourceOrg, adminEmail],
    );
    if (revoked.rowCount !== 1) throw new Error("The approved source admin removal did not complete");
    await client.query(
      `INSERT INTO audit_logs (id,tenant_id,user_id,user_name,action,entity_type,entity_id,entity_name,details)
       VALUES ($1,$2,'system','System','copy','employee',$3,$4,$5)`,
      [completionId, sourceOrg, sourceEmployee, source.name, `Approved copy to SeaFace Park: ${records} linked records. Source admin access removed.`],
    );
    await client.query("COMMIT");
    return records;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
