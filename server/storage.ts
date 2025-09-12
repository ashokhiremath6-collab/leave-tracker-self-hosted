import { users, employees, leaveRecords, organizations, organizationUsers, organizationConfig, type User, type UpsertUser, type Employee, type InsertEmployee, type LeaveRecord, type InsertLeaveRecord, type Organization, type InsertOrganization, type OrganizationUser, type InsertOrganizationUser, type OrganizationConfig, type InsertOrganizationConfig } from "@shared/schema";
import { db } from "./db";
import { eq, and } from "drizzle-orm";

export interface IStorage {
  // User methods for authentication
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  updateUserId(oldId: string, newId: string): Promise<void>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Admin initialization methods
  hasAdminUsers(): Promise<boolean>;
  promoteToAdmin(userId: string): Promise<User | undefined>;
  
  // Organization configuration methods
  getOrganizationConfig(): Promise<OrganizationConfig | undefined>;
  createOrganizationConfig(config: InsertOrganizationConfig): Promise<OrganizationConfig>;
  updateOrganizationConfig(config: Partial<InsertOrganizationConfig>): Promise<OrganizationConfig | undefined>;
  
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

export class DatabaseStorage implements IStorage {
  async getUser(id: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.id, id));
    return user || undefined;
  }

  async getUserByEmail(email: string): Promise<User | undefined> {
    const [user] = await db.select().from(users).where(eq(users.email, email));
    return user || undefined;
  }

  async updateUserId(oldId: string, newId: string): Promise<void> {
    await db.update(users).set({ id: newId }).where(eq(users.id, oldId));
  }

  async upsertUser(userData: UpsertUser): Promise<User> {
    // Check if this is the first user (no admins exist yet)
    const hasAdmins = await this.hasAdminUsers();
    
    // Set role based on whether this is the first user
    const userDataWithRole = {
      ...userData,
      role: !hasAdmins ? "super_admin" as const : userData.role || "user" as const,
    };

    const [user] = await db
      .insert(users)
      .values(userDataWithRole)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userDataWithRole,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async hasAdminUsers(): Promise<boolean> {
    const [adminUser] = await db.select().from(users).where(eq(users.role, "super_admin")).limit(1);
    return !!adminUser;
  }

  async promoteToAdmin(userId: string): Promise<User | undefined> {
    const [updatedUser] = await db
      .update(users)
      .set({ role: "super_admin", updatedAt: new Date() })
      .where(eq(users.id, userId))
      .returning();
    return updatedUser || undefined;
  }

  async getOrganizationConfig(): Promise<OrganizationConfig | undefined> {
    const [config] = await db.select().from(organizationConfig).limit(1);
    return config || undefined;
  }

  async createOrganizationConfig(configData: InsertOrganizationConfig): Promise<OrganizationConfig> {
    const [config] = await db
      .insert(organizationConfig)
      .values(configData)
      .returning();
    return config;
  }

  async updateOrganizationConfig(configData: Partial<InsertOrganizationConfig>): Promise<OrganizationConfig | undefined> {
    const existing = await this.getOrganizationConfig();
    if (!existing) {
      return undefined;
    }
    
    const [updatedConfig] = await db
      .update(organizationConfig)
      .set({ ...configData, updatedAt: new Date() })
      .where(eq(organizationConfig.id, existing.id))
      .returning();
    return updatedConfig || undefined;
  }

  async getAllEmployees(): Promise<Employee[]> {
    return await db.select().from(employees).where(eq(employees.active, true));
  }

  async getEmployee(id: string): Promise<Employee | undefined> {
    const [employee] = await db.select().from(employees).where(and(eq(employees.id, id), eq(employees.active, true)));
    return employee || undefined;
  }

  async getEmployeeByEmail(email: string): Promise<Employee | undefined> {
    const [employee] = await db.select().from(employees).where(and(eq(employees.email, email), eq(employees.active, true)));
    return employee || undefined;
  }

  async createEmployee(employee: InsertEmployee): Promise<Employee> {
    const [newEmployee] = await db
      .insert(employees)
      .values({ ...employee, active: true })
      .returning();
    return newEmployee;
  }

  async updateEmployee(id: string, employee: Partial<InsertEmployee>): Promise<Employee | undefined> {
    const [updatedEmployee] = await db
      .update(employees)
      .set(employee)
      .where(eq(employees.id, id))
      .returning();
    return updatedEmployee || undefined;
  }

  async getLeaveRecordsByEmployee(employeeId: string, year?: number): Promise<LeaveRecord[]> {
    const conditions = [eq(leaveRecords.employeeId, employeeId)];
    if (year) {
      conditions.push(eq(leaveRecords.year, year));
    }
    
    return await db.select().from(leaveRecords).where(and(...conditions));
  }

  async getLeaveRecord(id: string): Promise<LeaveRecord | undefined> {
    const [record] = await db.select().from(leaveRecords).where(eq(leaveRecords.id, id));
    return record || undefined;
  }

  async createLeaveRecord(record: InsertLeaveRecord): Promise<LeaveRecord> {
    const [newRecord] = await db
      .insert(leaveRecords)
      .values(record)
      .returning();
    return newRecord;
  }

  async updateLeaveRecord(id: string, record: Partial<InsertLeaveRecord>): Promise<LeaveRecord | undefined> {
    const [updatedRecord] = await db
      .update(leaveRecords)
      .set(record)
      .where(eq(leaveRecords.id, id))
      .returning();
    return updatedRecord || undefined;
  }

  async deleteLeaveRecord(id: string): Promise<boolean> {
    const result = await db.delete(leaveRecords).where(eq(leaveRecords.id, id));
    return (result.rowCount ?? 0) > 0;
  }

  async getDashboardStats(): Promise<{
    totalEmployees: number;
    onLeaveToday: number;
    excessLeaveCases: number;
    totalDeductions: number;
  }> {
    // Total active employees
    const allEmployees = await this.getAllEmployees();
    const totalEmployees = allEmployees.length;
    
    // Calculate current date in DD/MM/YYYY format for India timezone
    const now = new Date();
    const indiaTime = new Date(now.toLocaleString("en-US", {timeZone: "Asia/Kolkata"}));
    const today = indiaTime.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    // Find employees on leave today
    const allLeaveRecords = await db.select().from(leaveRecords);
    const onLeaveToday = new Set();
    
    for (const record of allLeaveRecords) {
      if (this.isDateInRange(today, record.startDate, record.endDate)) {
        onLeaveToday.add(record.employeeId);
      }
    }

    // Calculate excess leave cases and total deductions for current year
    const currentYear = new Date().getFullYear();
    let excessLeaveCases = 0;
    let totalDeductions = 0;

    for (const employee of allEmployees) {
      const leaves = await this.getLeaveRecordsByEmployee(employee.id, currentYear);
      const totalDays = leaves.reduce((sum, leave) => sum + leave.daysCount, 0);
      
      if (totalDays > 30) {
        excessLeaveCases++;
        const excessDays = totalDays - 30;
        // Calculate daily salary based on 26 working days per month
        const dailySalary = employee.grossMonthlySalary / 26;
        totalDeductions += dailySalary * excessDays;
      }
    }

    return {
      totalEmployees,
      onLeaveToday: onLeaveToday.size,
      excessLeaveCases,
      totalDeductions
    };
  }

  private isDateInRange(date: string, startDate: string, endDate: string): boolean {
    const parseDate = (dateStr: string) => {
      const [day, month, year] = dateStr.split('/');
      return new Date(parseInt(year), parseInt(month) - 1, parseInt(day)); // month is 0-based
    };

    const currentDate = parseDate(date);
    const start = parseDate(startDate);
    const end = parseDate(endDate);

    return currentDate >= start && currentDate <= end;
  }
}

export const storage = new DatabaseStorage();