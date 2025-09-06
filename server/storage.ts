import Database from "better-sqlite3";
import { type Employee, type InsertEmployee, type LeaveRecord, type InsertLeaveRecord, type User, type InsertUser } from "@shared/schema";
import { randomUUID } from "crypto";
import path from "path";

export interface IStorage {
  // User methods (existing)
  getUser(id: string): Promise<User | undefined>;
  getUserByUsername(username: string): Promise<User | undefined>;
  createUser(user: InsertUser): Promise<User>;
  
  // Employee methods
  getAllEmployees(): Promise<Employee[]>;
  getEmployee(id: string): Promise<Employee | undefined>;
  getEmployeeByEmail(email: string): Promise<Employee | undefined>;
  createEmployee(employee: InsertEmployee): Promise<Employee>;
  updateEmployee(id: string, employee: Partial<InsertEmployee>): Promise<Employee | undefined>;
  
  // Leave record methods
  getLeaveRecordsByEmployee(employeeId: string, year?: number): Promise<LeaveRecord[]>;
  getLeaveRecord(id: string): Promise<LeaveRecord | undefined>;
  createLeaveRecord(record: InsertLeaveRecord): Promise<LeaveRecord>;
  updateLeaveRecord(id: string, record: Partial<InsertLeaveRecord>): Promise<LeaveRecord | undefined>;
  deleteLeaveRecord(id: string): Promise<boolean>;
  
  // Statistics methods
  getDashboardStats(): Promise<{
    totalEmployees: number;
    onLeaveToday: number;
    excessLeaveCases: number;
    totalDeductions: number;
  }>;
}

export class SQLiteStorage implements IStorage {
  private db: Database.Database;

  constructor() {
    const dbPath = process.env.NODE_ENV === 'production' 
      ? path.join(process.cwd(), 'leave_tracker.db')
      : ':memory:';
    
    this.db = new Database(dbPath);
    this.initializeTables();
    this.seedData();
  }

  private initializeTables() {
    // Create users table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS users (
        id TEXT PRIMARY KEY DEFAULT (hex(randomblob(16))),
        username TEXT NOT NULL UNIQUE,
        password TEXT NOT NULL
      )
    `);

    // Create employees table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS employees (
        id TEXT PRIMARY KEY DEFAULT (hex(randomblob(16))),
        name TEXT NOT NULL,
        email TEXT NOT NULL UNIQUE,
        gross_monthly_salary REAL NOT NULL,
        join_date TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1
      )
    `);

    // Create leave_records table
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS leave_records (
        id TEXT PRIMARY KEY DEFAULT (hex(randomblob(16))),
        employee_id TEXT NOT NULL,
        year INTEGER NOT NULL,
        start_date TEXT NOT NULL,
        end_date TEXT NOT NULL,
        days_count INTEGER NOT NULL,
        reason TEXT,
        FOREIGN KEY (employee_id) REFERENCES employees (id)
      )
    `);
  }

  private seedData() {
    // Check if data already exists
    const employeeCount = this.db.prepare("SELECT COUNT(*) as count FROM employees").get() as { count: number };
    if (employeeCount.count > 0) return;

    // Insert sample employees
    const employees = [
      {
        id: randomUUID(),
        name: 'Priya Sharma',
        email: 'priya.sharma@company.com',
        gross_monthly_salary: 45000,
        join_date: '15-Mar-2022',
        active: 1
      },
      {
        id: randomUUID(),
        name: 'Raj Kumar',
        email: 'raj.kumar@company.com',
        gross_monthly_salary: 38000,
        join_date: '10-Jun-2021',
        active: 1
      },
      {
        id: randomUUID(),
        name: 'Meera Singh',
        email: 'meera.singh@company.com',
        gross_monthly_salary: 52000,
        join_date: '22-Jan-2023',
        active: 1
      },
      {
        id: randomUUID(),
        name: 'Arjun Patel',
        email: 'arjun.patel@company.com',
        gross_monthly_salary: 41000,
        join_date: '05-Sep-2022',
        active: 1
      }
    ];

    const insertEmployee = this.db.prepare(`
      INSERT INTO employees (id, name, email, gross_monthly_salary, join_date, active)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const emp of employees) {
      insertEmployee.run(emp.id, emp.name, emp.email, emp.gross_monthly_salary, emp.join_date, emp.active);
    }

    // Insert sample leave records for 2024
    const leaveRecords = [
      // Priya Sharma - exceeds limit
      { employee_id: employees[0].id, year: 2024, start_date: '05-Jan-2024', end_date: '12-Jan-2024', days_count: 8, reason: 'Annual Leave' },
      { employee_id: employees[0].id, year: 2024, start_date: '20-Feb-2024', end_date: '25-Feb-2024', days_count: 6, reason: 'Sick Leave' },
      { employee_id: employees[0].id, year: 2024, start_date: '15-Nov-2024', end_date: '28-Nov-2024', days_count: 14, reason: 'Extended Leave' },
      { employee_id: employees[0].id, year: 2024, start_date: '10-Dec-2024', end_date: '16-Dec-2024', days_count: 7, reason: 'Personal Leave' },
      
      // Raj Kumar - within limit
      { employee_id: employees[1].id, year: 2024, start_date: '01-Mar-2024', end_date: '05-Mar-2024', days_count: 5, reason: 'Vacation' },
      { employee_id: employees[1].id, year: 2024, start_date: '15-Aug-2024', end_date: '25-Aug-2024', days_count: 11, reason: 'Annual Leave' },
      
      // Meera Singh - exceeds limit
      { employee_id: employees[2].id, year: 2024, start_date: '10-Apr-2024', end_date: '20-Apr-2024', days_count: 11, reason: 'Medical Leave' },
      { employee_id: employees[2].id, year: 2024, start_date: '01-Oct-2024', end_date: '25-Oct-2024', days_count: 25, reason: 'Maternity Leave' },
      
      // Previous year data for Priya
      { employee_id: employees[0].id, year: 2023, start_date: '10-Jan-2023', end_date: '18-Jan-2023', days_count: 9, reason: 'Annual Leave' },
      { employee_id: employees[0].id, year: 2023, start_date: '15-Jul-2023', end_date: '29-Jul-2023', days_count: 15, reason: 'Vacation' }
    ];

    const insertLeave = this.db.prepare(`
      INSERT INTO leave_records (employee_id, year, start_date, end_date, days_count, reason)
      VALUES (?, ?, ?, ?, ?, ?)
    `);

    for (const leave of leaveRecords) {
      insertLeave.run(leave.employee_id, leave.year, leave.start_date, leave.end_date, leave.days_count, leave.reason);
    }
  }

  // User methods (existing)
  async getUser(id: string): Promise<User | undefined> {
    const stmt = this.db.prepare("SELECT * FROM users WHERE id = ?");
    return stmt.get(id) as User | undefined;
  }

  async getUserByUsername(username: string): Promise<User | undefined> {
    const stmt = this.db.prepare("SELECT * FROM users WHERE username = ?");
    return stmt.get(username) as User | undefined;
  }

  async createUser(insertUser: InsertUser): Promise<User> {
    const id = randomUUID();
    const stmt = this.db.prepare("INSERT INTO users (id, username, password) VALUES (?, ?, ?)");
    stmt.run(id, insertUser.username, insertUser.password);
    return { id, ...insertUser };
  }

  // Employee methods
  async getAllEmployees(): Promise<Employee[]> {
    const stmt = this.db.prepare("SELECT * FROM employees WHERE active = 1 ORDER BY name");
    return stmt.all() as Employee[];
  }

  async getEmployee(id: string): Promise<Employee | undefined> {
    const stmt = this.db.prepare("SELECT * FROM employees WHERE id = ? AND active = 1");
    return stmt.get(id) as Employee | undefined;
  }

  async getEmployeeByEmail(email: string): Promise<Employee | undefined> {
    const stmt = this.db.prepare("SELECT * FROM employees WHERE email = ? AND active = 1");
    return stmt.get(email) as Employee | undefined;
  }

  async createEmployee(employee: InsertEmployee): Promise<Employee> {
    const id = randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO employees (id, name, email, gross_monthly_salary, join_date, active)
      VALUES (?, ?, ?, ?, ?, 1)
    `);
    stmt.run(id, employee.name, employee.email, employee.grossMonthlySalary, employee.joinDate);
    return { id, ...employee, active: true };
  }

  async updateEmployee(id: string, employee: Partial<InsertEmployee>): Promise<Employee | undefined> {
    const existing = await this.getEmployee(id);
    if (!existing) return undefined;

    const fields = [];
    const values = [];
    if (employee.name !== undefined) { fields.push("name = ?"); values.push(employee.name); }
    if (employee.email !== undefined) { fields.push("email = ?"); values.push(employee.email); }
    if (employee.grossMonthlySalary !== undefined) { fields.push("gross_monthly_salary = ?"); values.push(employee.grossMonthlySalary); }
    if (employee.joinDate !== undefined) { fields.push("join_date = ?"); values.push(employee.joinDate); }

    if (fields.length === 0) return existing;

    values.push(id);
    const stmt = this.db.prepare(`UPDATE employees SET ${fields.join(", ")} WHERE id = ?`);
    stmt.run(...values);

    return await this.getEmployee(id);
  }

  // Leave record methods
  async getLeaveRecordsByEmployee(employeeId: string, year?: number): Promise<LeaveRecord[]> {
    let query = "SELECT * FROM leave_records WHERE employee_id = ?";
    const params = [employeeId];
    
    if (year) {
      query += " AND year = ?";
      params.push(year.toString());
    }
    
    query += " ORDER BY start_date DESC";
    
    const stmt = this.db.prepare(query);
    return stmt.all(...params) as LeaveRecord[];
  }

  async getLeaveRecord(id: string): Promise<LeaveRecord | undefined> {
    const stmt = this.db.prepare("SELECT * FROM leave_records WHERE id = ?");
    return stmt.get(id) as LeaveRecord | undefined;
  }

  async createLeaveRecord(record: InsertLeaveRecord): Promise<LeaveRecord> {
    const id = randomUUID();
    const stmt = this.db.prepare(`
      INSERT INTO leave_records (id, employee_id, year, start_date, end_date, days_count, reason)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    stmt.run(id, record.employeeId, record.year, record.startDate, record.endDate, record.daysCount, record.reason || null);
    return { id, ...record, reason: record.reason || null };
  }

  async updateLeaveRecord(id: string, record: Partial<InsertLeaveRecord>): Promise<LeaveRecord | undefined> {
    const existing = await this.getLeaveRecord(id);
    if (!existing) return undefined;

    const fields = [];
    const values = [];
    if (record.startDate !== undefined) { fields.push("start_date = ?"); values.push(record.startDate); }
    if (record.endDate !== undefined) { fields.push("end_date = ?"); values.push(record.endDate); }
    if (record.daysCount !== undefined) { fields.push("days_count = ?"); values.push(record.daysCount); }
    if (record.reason !== undefined) { fields.push("reason = ?"); values.push(record.reason); }
    if (record.year !== undefined) { fields.push("year = ?"); values.push(record.year); }

    if (fields.length === 0) return existing;

    values.push(id);
    const stmt = this.db.prepare(`UPDATE leave_records SET ${fields.join(", ")} WHERE id = ?`);
    stmt.run(...values);

    return await this.getLeaveRecord(id);
  }

  async deleteLeaveRecord(id: string): Promise<boolean> {
    const stmt = this.db.prepare("DELETE FROM leave_records WHERE id = ?");
    const result = stmt.run(id);
    return result.changes > 0;
  }

  async getDashboardStats(): Promise<{
    totalEmployees: number;
    onLeaveToday: number;
    excessLeaveCases: number;
    totalDeductions: number;
  }> {
    const totalEmployees = this.db.prepare("SELECT COUNT(*) as count FROM employees WHERE active = 1").get() as { count: number };
    
    // Calculate current date in DD-MMM-YYYY format for India timezone
    const today = new Date().toLocaleDateString('en-GB', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    }).replace(/ /g, '-');

    const onLeaveToday = this.db.prepare(`
      SELECT COUNT(DISTINCT employee_id) as count 
      FROM leave_records 
      WHERE ? BETWEEN start_date AND end_date
    `).get(today) as { count: number };

    // Calculate excess leave cases and total deductions for current year
    const currentYear = new Date().getFullYear();
    const employees = await this.getAllEmployees();
    
    let excessLeaveCases = 0;
    let totalDeductions = 0;

    for (const employee of employees) {
      const leaves = await this.getLeaveRecordsByEmployee(employee.id, currentYear);
      const totalDays = leaves.reduce((sum, leave) => sum + leave.daysCount, 0);
      
      if (totalDays > 30) {
        excessLeaveCases++;
        const excessDays = totalDays - 30;
        totalDeductions += employee.grossMonthlySalary * excessDays;
      }
    }

    return {
      totalEmployees: totalEmployees.count,
      onLeaveToday: onLeaveToday.count,
      excessLeaveCases,
      totalDeductions
    };
  }
}

export const storage = new SQLiteStorage();
