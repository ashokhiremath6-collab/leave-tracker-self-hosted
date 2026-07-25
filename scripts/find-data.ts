import { db } from '../server/db';
import { attendanceRecords, employees } from '../shared/schema';
import { eq, and, gte } from 'drizzle-orm';

async function run() {
  // Find all employees across all orgs
  const allEmployees = await db.select({ id: employees.id, name: employees.name, tenantId: employees.tenantId }).from(employees);
  console.log(`Total employees: ${allEmployees.length}`);
  allEmployees.forEach(e => console.log(`  ${e.id} | ${e.name} | tenant: ${e.tenantId}`));

  // Find all attendance records
  const allRecords = await db.select({
    id: attendanceRecords.id,
    tenantId: attendanceRecords.tenantId,
    clockType: attendanceRecords.clockType,
    approvalStatus: attendanceRecords.approvalStatus,
    timestamp: attendanceRecords.timestamp,
    employeeId: attendanceRecords.employeeId,
  }).from(attendanceRecords);

  console.log(`\nTotal attendance records: ${allRecords.length}`);

  // July 2026
  const july = allRecords.filter(r => {
    const d = new Date(r.timestamp as string);
    return d.getUTCFullYear() === 2026 && d.getUTCMonth() === 6;
  });
  const julyOuts = july.filter(r => r.clockType === 'clock_out' && r.approvalStatus === 'approved');
  console.log(`July approved clock-outs: ${julyOuts.length}`);

  // Midnight/post-midnight ones
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const afterMidnight = julyOuts.filter(r => {
    const ist = new Date(new Date(r.timestamp as string).getTime() + IST_OFFSET_MS);
    return ist.getUTCHours() < 6;
  });
  console.log(`After-midnight July clock-outs (would have been missed): ${afterMidnight.length}`);
  afterMidnight.forEach(r => {
    const ist = new Date(new Date(r.timestamp as string).getTime() + IST_OFFSET_MS);
    console.log(`  emp: ${r.employeeId} | tenant: ${r.tenantId} | IST: ${ist.toUTCString()}`);
  });

  process.exit(0);
}
run().catch(e => { console.error(e); process.exit(1); });
