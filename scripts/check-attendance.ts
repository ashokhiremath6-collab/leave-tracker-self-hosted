import { storage } from '../server/storage';

async function run() {
  const records = await storage.getAttendanceRecords('default-org-id');
  const clockOuts = records.filter(r => r.clockType === 'clock_out');
  console.log(`Total records: ${records.length}, clock-outs: ${clockOuts.length}`);
  
  // Show date range
  if (records.length > 0) {
    const timestamps = records.map(r => new Date(r.timestamp)).sort((a, b) => a.getTime() - b.getTime());
    console.log(`Date range: ${timestamps[0].toISOString()} → ${timestamps[timestamps.length - 1].toISOString()}`);
  }

  // July 2026 specifically
  const july = records.filter(r => {
    const d = new Date(r.timestamp);
    return d.getUTCFullYear() === 2026 && d.getUTCMonth() === 6; // July = month index 6
  });
  console.log(`July 2026 records: ${july.length}`);
  const julyApprovedOuts = july.filter(r => r.clockType === 'clock_out' && r.approvalStatus === 'approved');
  console.log(`July 2026 approved clock-outs: ${julyApprovedOuts.length}`);

  // Sample a few
  julyApprovedOuts.slice(0, 5).forEach(r => {
    const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
    const ist = new Date(new Date(r.timestamp).getTime() + IST_OFFSET_MS);
    console.log(`  ${r.timestamp} → IST ${ist.toUTCString()} | status: ${r.approvalStatus}`);
  });

  process.exit(0);
}
run().catch(e => { console.error(e); process.exit(1); });
