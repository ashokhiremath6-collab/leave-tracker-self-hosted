/**
 * One-off script: backfill overtime for all July 2026 clock-outs.
 * Handles cross-midnight clock-outs (before 06:00 IST) that were previously missed.
 *
 * Run: npx tsx scripts/backfill-july-overtime.ts
 */

import { storage } from '../server/storage';

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toIST(utcDate: Date) {
  const ist = new Date(utcDate.getTime() + IST_OFFSET_MS);
  return {
    hours: ist.getUTCHours(),
    minutes: ist.getUTCMinutes(),
    date: ist.getUTCDate(),
    month: ist.getUTCMonth() + 1,
    year: ist.getUTCFullYear(),
  };
}

async function run() {
  const sinceDate = new Date('2026-07-01T00:00:00Z');

  // Use getAllOrganizations and process all — the live auto-overtime path only gates
  // on employee.overtimeEligible, not org-level overtimeEnabled, so we match that here.
  const orgs = await storage.getAllOrganizations();
  console.log(`Processing ${orgs.length} org(s).`);

  for (const org of orgs) {
    const tenantId = org.id;
    console.log(`\n── Org: ${org.name} (${tenantId})`);

    let allRecordsRaw: any[];
    try {
      allRecordsRaw = await storage.getAttendanceRecords(tenantId);
    } catch (e) {
      console.log(`  ⚠️  Skipping org (no attendance table or empty): ${(e as Error).message}`);
      continue;
    }
    const allRecords = allRecordsRaw ?? [];
    const clockOuts = allRecords.filter((r: any) =>
      r.clockType === 'clock_out' &&
      r.approvalStatus === 'approved' &&
      new Date(r.timestamp) >= sinceDate
    );

    console.log(`  ${clockOuts.length} approved July clock-outs found.`);

    const employeeCache: Record<string, any> = {};
    let created = 0;
    let skipped = 0;
    let alreadyHad = 0;

    for (const record of clockOuts) {
      if (!employeeCache[record.employeeId]) {
        employeeCache[record.employeeId] = await storage.getEmployee(record.employeeId, tenantId);
      }
      const emp = employeeCache[record.employeeId];
      if (!emp || !emp.overtimeEligible) { skipped++; continue; }

      const ist = toIST(new Date(record.timestamp));

      // Cross-midnight threshold fix
      const rawMinutes = ist.hours * 60 + ist.minutes;
      const totalMinutes = ist.hours < 6 ? rawMinutes + 24 * 60 : rawMinutes;
      const overtimeThreshold = 18 * 60;

      if (totalMinutes <= overtimeThreshold) { skipped++; continue; }

      // Date attribution: clock-outs before 06:00 belong to the previous day
      let { date, month, year } = ist;
      if (ist.hours < 6) {
        const prev = new Date(Date.UTC(year, month - 1, date) - 24 * 60 * 60 * 1000);
        date = prev.getUTCDate();
        month = prev.getUTCMonth() + 1;
        year = prev.getUTCFullYear();
      }

      const dateStr = `${String(date).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;

      const existingEntries = await storage.getOvertimeEntries(tenantId, record.employeeId);
      const todayEntries = existingEntries.filter(e => e.date === dateStr);
      const hasNonEarlyOT = todayEntries.some(e => e.endTime !== '09:30');
      if (hasNonEarlyOT) { alreadyHad++; continue; }

      // Late deduction
      let effectiveEndMinutes = ist.hours < 6 ? rawMinutes + 24 * 60 : rawMinutes;
      const lateRecords = await storage.getLateAttendanceRecords(tenantId, record.employeeId);
      const lateRecord = lateRecords.find(r => r.date === dateStr);
      if (lateRecord && lateRecord.lateMinutes > 0) {
        effectiveEndMinutes -= Math.floor(lateRecord.lateMinutes / 2);
      }
      if (effectiveEndMinutes <= overtimeThreshold) { skipped++; continue; }

      // Cross-midnight end time display
      const adjustedClockMinutes = effectiveEndMinutes % (24 * 60);
      const adjustedEndTime = `${String(Math.floor(adjustedClockMinutes / 60)).padStart(2, '0')}:${String(adjustedClockMinutes % 60).padStart(2, '0')}`;

      const entry = await storage.createOvertimeEntry({
        employeeId: record.employeeId,
        tenantId,
        date: dateStr,
        startTime: '18:00',
        endTime: adjustedEndTime,
      });

      console.log(`  ✅ ${emp.name} | ${dateStr} | 18:00–${adjustedEndTime} | ${entry.hoursWorked}h | ₹${entry.amount}`);
      created++;
    }

    console.log(`  Summary: ${created} created, ${alreadyHad} already existed, ${skipped} skipped (not eligible / before 18:00).`);
  }

  console.log('\nDone.');
  process.exit(0);
}

run().catch(err => { console.error(err); process.exit(1); });
