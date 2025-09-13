import { db } from "./db";
import { employees, leaveRecords } from "@shared/schema";

async function seedDatabase() {
  console.log("Seeding database...");

  // Check if data already exists
  const existingEmployees = await db.select().from(employees);
  if (existingEmployees.length > 0) {
    console.log("Database already seeded");
    return;
  }

  // Insert sample employees
  const sampleEmployees = [
    {
      name: 'Priya Sharma',
      email: 'priya.sharma@company.com',
      grossMonthlySalary: 45000,
      joinDate: '15-Mar-2022',
      active: true
    },
    {
      name: 'Raj Kumar',
      email: 'raj.kumar@company.com',
      grossMonthlySalary: 38000,
      joinDate: '10-Jun-2021',
      active: true
    },
    {
      name: 'Meera Singh',
      email: 'meera.singh@company.com',
      grossMonthlySalary: 52000,
      joinDate: '22-Jan-2023',
      active: true
    },
    {
      name: 'Arjun Patel',
      email: 'arjun.patel@company.com',
      grossMonthlySalary: 41000,
      joinDate: '05-Sep-2022',
      active: true
    }
  ];

  const insertedEmployees = await db.insert(employees).values(sampleEmployees).returning();
  console.log(`Inserted ${insertedEmployees.length} employees`);

  // Insert sample leave records for 2024
  const sampleLeaveRecords = [
    // Priya Sharma - exceeds limit
    { employeeId: insertedEmployees[0].id, year: 2024, startDate: '05-Jan-2024', endDate: '12-Jan-2024', daysCount: 8, reason: 'Annual Leave' },
    { employeeId: insertedEmployees[0].id, year: 2024, startDate: '20-Feb-2024', endDate: '25-Feb-2024', daysCount: 6, reason: 'Sick Leave' },
    { employeeId: insertedEmployees[0].id, year: 2024, startDate: '15-Nov-2024', endDate: '28-Nov-2024', daysCount: 14, reason: 'Extended Leave' },
    { employeeId: insertedEmployees[0].id, year: 2024, startDate: '10-Dec-2024', endDate: '16-Dec-2024', daysCount: 7, reason: 'Personal Leave' },
    
    // Raj Kumar - within limit
    { employeeId: insertedEmployees[1].id, year: 2024, startDate: '01-Mar-2024', endDate: '05-Mar-2024', daysCount: 5, reason: 'Vacation' },
    { employeeId: insertedEmployees[1].id, year: 2024, startDate: '15-Aug-2024', endDate: '25-Aug-2024', daysCount: 11, reason: 'Annual Leave' },
    
    // Meera Singh - exceeds limit
    { employeeId: insertedEmployees[2].id, year: 2024, startDate: '10-Apr-2024', endDate: '20-Apr-2024', daysCount: 11, reason: 'Medical Leave' },
    { employeeId: insertedEmployees[2].id, year: 2024, startDate: '01-Oct-2024', endDate: '25-Oct-2024', daysCount: 25, reason: 'Maternity Leave' },
    
    // Previous year data for Priya
    { employeeId: insertedEmployees[0].id, year: 2023, startDate: '10-Jan-2023', endDate: '18-Jan-2023', daysCount: 9, reason: 'Annual Leave' },
    { employeeId: insertedEmployees[0].id, year: 2023, startDate: '15-Jul-2023', endDate: '29-Jul-2023', daysCount: 15, reason: 'Vacation' }
  ];

  const insertedLeaveRecords = await db.insert(leaveRecords).values(sampleLeaveRecords).returning();
  console.log(`Inserted ${insertedLeaveRecords.length} leave records`);

  console.log("Database seeded successfully!");
}

seedDatabase().catch(console.error);