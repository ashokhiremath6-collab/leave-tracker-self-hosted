import type { Pool } from "pg";

const sourceOrg = "default-org-id";
const destinationOrg = "4596d6f7-dfc8-48be-9b13-e5a9b8fbe33b";
const sourceEmployee = "521dff6c-e6ba-48bb-a43e-300115e6c7be";
const destinationEmployee = "d8c408e9-eab7-4edf-a2ca-ced9dda8efa0";
const completionId = "6b4d7f26-b8b0-4c39-b62e-6083f026eab7";

// The exact 18 entries approved for copying, not an ongoing synchronisation.
export const approvedNovemberOvertime = [
  ["a44db148-ae86-4b21-9c88-7bc744137591", "19/11/2026", "18:00", "00:25", 6.42, 642],
  ["79d03fd5-1f07-4fcf-b1bb-c95a53a13f94", "20/11/2026", "09:03", "09:30", 0.45, 45],
  ["dbfe9db3-e29d-49ba-b4fa-a6342ebeda10", "20/11/2026", "18:00", "20:36", 2.6, 260],
  ["872755a7-34a8-4cff-a6f1-df44e7f634fb", "21/11/2026", "08:54", "09:30", 0.6, 60],
  ["1ab48f89-45c2-4646-a7dc-024f2c8b1647", "21/11/2026", "18:00", "20:17", 2.28, 228],
  ["726b4cfb-3cbe-4076-82be-166047255f74", "22/11/2026", "07:54", "09:30", 1.6, 160],
  ["853daf9e-feaa-47e2-bee0-22ee76163616", "22/11/2026", "18:00", "20:04", 2.07, 207],
  ["43471239-241f-4497-9e73-9a627aa213e3", "23/11/2026", "08:58", "09:30", 0.53, 53],
  ["2cd92613-c5dd-4307-b4b5-17ff974c62c1", "23/11/2026", "18:00", "20:22", 2.37, 237],
  ["485a3950-0b47-4e8d-b85f-6e1ee6a79dc2", "24/11/2026", "08:57", "09:30", 0.55, 55],
  ["9be8a7d6-6714-4a9c-a53b-28f02c9f8fbc", "24/11/2026", "18:00", "20:22", 2.37, 237],
  ["0fc15eb8-2074-4acf-99bb-6bad69c9f32b", "25/11/2026", "18:00", "20:07", 2.12, 212],
  ["789cb44e-0abf-46c0-af21-1cb144909c74", "26/11/2026", "09:04", "09:30", 0.43, 43],
  ["d1fe01b1-23b5-437a-b5fd-ab388debee5f", "26/11/2026", "18:00", "02:15", 8.25, 825],
  ["ff961ba0-ed53-44f6-a4bb-1b13287126de", "27/11/2026", "09:02", "09:30", 0.47, 47],
  ["d4d45d3a-06f6-48d6-ab79-848ec1fb330d", "27/11/2026", "18:00", "18:35", 0.58, 58],
  ["78ed701f-3fff-4585-b9a5-3e6bccb1fd47", "28/11/2026", "18:00", "20:11", 2.18, 218],
  ["228a55bf-57c4-4eb5-81c3-8009421f30dc", "30/11/2026", "18:00", "18:26", 0.43, 43],
] as const;

export async function copyDeepakNovemberOvertime(pool: Pick<Pool, "connect">): Promise<number | null> {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    // Serialise this one-time correction against other starts and manual OT writes.
    await client.query("LOCK TABLE overtime_entries IN SHARE ROW EXCLUSIVE MODE");
    if ((await client.query("SELECT id FROM audit_logs WHERE id=$1 AND tenant_id=$2",
      [completionId, destinationOrg])).rowCount) {
      await client.query("COMMIT");
      return null;
    }
    const verified = await client.query(
      `SELECT e.id FROM employees e JOIN organizations o ON o.id=e.tenant_id
       WHERE lower(trim(e.name))='deepak thakur' AND o.active AND
       ((e.id=$1 AND o.id=$2 AND o.slug='default') OR
        (e.id=$3 AND o.id=$4 AND o.slug='seaface-park')) FOR UPDATE OF e`,
      [sourceEmployee, sourceOrg, destinationEmployee, destinationOrg],
    );
    if (verified.rowCount !== 2) throw new Error("Approved overtime employees could not be verified");
    let copied = 0;
    for (const [id, date, start, end, hours, amount] of approvedNovemberOvertime) {
      const source = await client.query(
        `SELECT id FROM overtime_entries WHERE id=$1 AND tenant_id=$2 AND employee_id=$3
         AND date=$4 AND start_time=$5 AND end_time=$6 AND hours_worked=$7::real AND amount=$8::real`,
        [id, sourceOrg, sourceEmployee, date, start, end, hours, amount],
      );
      if (source.rowCount !== 1) throw new Error("An approved overtime entry changed or is missing");
      const existing = await client.query<{ hours_worked: number; amount: number }>(
        `SELECT hours_worked,amount FROM overtime_entries WHERE tenant_id=$1 AND employee_id=$2
         AND date=$3 AND start_time=$4 AND end_time=$5`,
        [destinationOrg, destinationEmployee, date, start, end],
      );
      if (existing.rowCount) {
        if (existing.rowCount !== 1 || existing.rows[0].hours_worked !== hours || existing.rows[0].amount !== amount) {
          throw new Error("A destination overtime entry conflicts with the approved copy");
        }
        continue;
      }
      const inserted = await client.query(
        `INSERT INTO overtime_entries (id,tenant_id,employee_id,date,start_time,end_time,hours_worked,amount,created_at)
         SELECT gen_random_uuid()::varchar,$1::varchar,$2::varchar,date,start_time,end_time,hours_worked,amount,created_at
         FROM overtime_entries WHERE id=$3 AND tenant_id=$4 AND employee_id=$5 RETURNING id`,
        [destinationOrg, destinationEmployee, id, sourceOrg, sourceEmployee],
      );
      if (inserted.rowCount !== 1) throw new Error("Overtime copy did not complete");
      copied++;
    }
    await client.query(
      `INSERT INTO audit_logs (id,tenant_id,user_id,user_name,action,entity_type,entity_id,entity_name,details)
       VALUES ($1,$2,'system','System','copy','employee',$3,'Deepak Thakur',$4)`,
      [completionId, destinationOrg, destinationEmployee,
        `Approved November 2026 OT correction: ${copied} entries copied; all 18 verified (36.30 hours, INR 3630).`],
    );
    await client.query("COMMIT");
    return copied;
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}
