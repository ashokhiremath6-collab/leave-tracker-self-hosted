import { storage } from '../server/storage';

async function run() {
  const orgs = await storage.getAllOrganizations();
  console.log('All orgs:', JSON.stringify(orgs.map(o => ({ id: o.id, name: o.name, overtimeEnabled: o.overtimeEnabled })), null, 2));
  process.exit(0);
}
run().catch(e => { console.error(e); process.exit(1); });
