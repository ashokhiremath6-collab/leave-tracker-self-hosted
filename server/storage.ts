import { users, employees, leaveRecords, organizations, type User, type UpsertUser, type Employee, type EmployeeWithOrganization, type InsertEmployee, type LeaveRecord, type InsertLeaveRecord } from "@shared/schema";
import { db } from "./db";
import { eq, and } from "drizzle-orm";

export interface IStorage {
  // User methods for authentication
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  updateUserId(oldId: string, newId: string): Promise<void>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Organization methods
  getAccessibleOrganizations(organizationId?: string): Promise<{id: string, name: string}[]>;
  
  // Employee methods
  getAllEmployees(organizationId?: string): Promise<EmployeeWithOrganization[]>;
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
  getDashboardStats(organizationId?: string): Promise<{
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
    const [user] = await db
      .insert(users)
      .values(userData)
      .onConflictDoUpdate({
        target: users.id,
        set: {
          ...userData,
          updatedAt: new Date(),
        },
      })
      .returning();
    return user;
  }

  async getAccessibleOrganizations(organizationId?: string): Promise<{id: string, name: string}[]> {
    if (organizationId) {
      // User can only access their specific organization
      return await db.select({
        id: organizations.id,
        name: organizations.name,
      }).from(organizations).where(eq(organizations.id, organizationId));
    } else {
      // Super admin can access all organizations
      return await db.select({
        id: organizations.id,
        name: organizations.name,
      }).from(organizations);
    }
  }

  async getAllEmployees(organizationId?: string): Promise<EmployeeWithOrganization[]> {
    if (organizationId) {
      return await db.select({
        id: employees.id,
        organizationId: employees.organizationId,
        name: employees.name,
        email: employees.email,
        grossMonthlySalary: employees.grossMonthlySalary,
        joinDate: employees.joinDate,
        active: employees.active,
        organizationName: organizations.name,
      })
      .from(employees)
      .leftJoin(organizations, eq(employees.organizationId, organizations.id))
      .where(and(eq(employees.active, true), eq(employees.organizationId, organizationId)));
    }
    return await db.select({
      id: employees.id,
      organizationId: employees.organizationId,
      name: employees.name,
      email: employees.email,
      grossMonthlySalary: employees.grossMonthlySalary,
      joinDate: employees.joinDate,
      active: employees.active,
      organizationName: organizations.name,
    })
    .from(employees)
    .leftJoin(organizations, eq(employees.organizationId, organizations.id))
    .where(eq(employees.active, true));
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

  async getDashboardStats(organizationId?: string): Promise<{
    totalEmployees: number;
    onLeaveToday: number;
    excessLeaveCases: number;
    totalDeductions: number;
  }> {
    // Total active employees (filtered by organization if provided)
    const allEmployees = await this.getAllEmployees(organizationId);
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