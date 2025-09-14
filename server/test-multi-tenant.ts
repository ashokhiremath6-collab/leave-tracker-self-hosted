// Test script to set up multi-tenant test data
import { storage } from './storage';

async function setupTestData() {
  console.log('Setting up multi-tenant test data...');
  
  try {
    // 1. Create or get a second test organization
    console.log('1. Setting up test organization "acme-corp"...');
    let acmeOrg = await storage.getOrganizationBySlug('acme-corp');
    
    if (!acmeOrg) {
      acmeOrg = await storage.createOrganization({
        name: 'ACME Corporation',
        slug: 'acme-corp'
      });
      console.log('✓ Created new organization:', acmeOrg);
    } else {
      console.log('✓ Using existing organization:', acmeOrg);
    }
    
    // 2. Get the default organization for reference
    const defaultOrg = await storage.getDefaultOrganization();
    console.log('✓ Default organization:', defaultOrg);
    
    // 3. Create test employees in default organization
    console.log('2. Creating test employees in default organization...');
    const defaultEmployee1 = await storage.createEmployee({
      name: 'John Smith',
      email: 'john.smith@default.com',
      grossMonthlySalary: 50000,
      joinDate: '01/01/2024',
      tenantId: defaultOrg.id
    });
    
    const defaultEmployee2 = await storage.createEmployee({
      name: 'Jane Doe',
      email: 'jane.doe@default.com',
      grossMonthlySalary: 45000,
      joinDate: '15/02/2024',
      tenantId: defaultOrg.id
    });
    console.log('✓ Created employees in default org:', [defaultEmployee1.name, defaultEmployee2.name]);
    
    // 4. Create test employees in ACME organization
    console.log('3. Creating test employees in ACME organization...');
    const acmeEmployee1 = await storage.createEmployee({
      name: 'Alice Johnson',
      email: 'alice.johnson@acme.com',
      grossMonthlySalary: 55000,
      joinDate: '01/03/2024',
      tenantId: acmeOrg.id
    });
    
    const acmeEmployee2 = await storage.createEmployee({
      name: 'Bob Wilson',
      email: 'bob.wilson@acme.com',
      grossMonthlySalary: 48000,
      joinDate: '10/03/2024',
      tenantId: acmeOrg.id
    });
    console.log('✓ Created employees in ACME org:', [acmeEmployee1.name, acmeEmployee2.name]);
    
    // 5. Create test leave requests for each organization
    console.log('4. Creating test leave requests...');
    
    // Leave requests for default org
    await storage.createLeaveRequest({
      employeeId: defaultEmployee1.id,
      startDate: '15/09/2024',
      endDate: '20/09/2024',
      daysCount: 6,
      reason: 'Family vacation',
      year: 2024,
      tenantId: defaultOrg.id
    });
    
    await storage.createLeaveRequest({
      employeeId: defaultEmployee2.id,
      startDate: '01/10/2024',
      endDate: '05/10/2024',
      daysCount: 5,
      reason: 'Medical leave',
      year: 2024,
      tenantId: defaultOrg.id
    });
    
    // Leave requests for ACME org
    await storage.createLeaveRequest({
      employeeId: acmeEmployee1.id,
      startDate: '20/09/2024',
      endDate: '25/09/2024',
      daysCount: 6,
      reason: 'Conference attendance',
      year: 2024,
      tenantId: acmeOrg.id
    });
    
    await storage.createLeaveRequest({
      employeeId: acmeEmployee2.id,
      startDate: '10/10/2024',
      endDate: '12/10/2024',
      daysCount: 3,
      reason: 'Personal time',
      year: 2024,
      tenantId: acmeOrg.id
    });
    
    console.log('✓ Created test leave requests for both organizations');
    
    // 6. Verify data isolation
    console.log('5. Verifying data isolation...');
    
    const defaultEmployees = await storage.getAllEmployees(defaultOrg.id);
    const acmeEmployees = await storage.getAllEmployees(acmeOrg.id);
    
    console.log(`✓ Default org has ${defaultEmployees.length} employees:`, defaultEmployees.map(e => e.name));
    console.log(`✓ ACME org has ${acmeEmployees.length} employees:`, acmeEmployees.map(e => e.name));
    
    const defaultLeaves = await storage.getAllLeaveRequests(defaultOrg.id);
    const acmeLeaves = await storage.getAllLeaveRequests(acmeOrg.id);
    
    console.log(`✓ Default org has ${defaultLeaves.length} leave requests`);
    console.log(`✓ ACME org has ${acmeLeaves.length} leave requests`);
    
    console.log('\n🎉 Multi-tenant test data setup complete!');
    console.log('\nTest URLs:');
    console.log('- Default org: http://localhost:5000/t/default/dashboard');
    console.log('- ACME org: http://localhost:5000/t/acme-corp/dashboard');
    
  } catch (error) {
    console.error('❌ Error setting up test data:', error);
    throw error;
  }
}

// Export for potential use in other test files
export { setupTestData };

// Run the setup when this file is executed directly
setupTestData()
  .then(() => {
    console.log('Test data setup completed successfully');
    process.exit(0);
  })
  .catch((error) => {
    console.error('Test data setup failed:', error);
    process.exit(1);
  });