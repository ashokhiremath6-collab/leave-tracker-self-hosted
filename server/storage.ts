import { users, employees, leaveRecords, organizations, organizationUsers, organizationConfig, inviteTokens, type User, type UpsertUser, type Employee, type InsertEmployee, type LeaveRecord, type InsertLeaveRecord, type Organization, type InsertOrganization, type OrganizationUser, type InsertOrganizationUser, type OrganizationConfig, type InsertOrganizationConfig, type InviteToken, type InsertInviteToken } from "@shared/schema";
import { randomBytes } from "crypto";
import { db } from "./db";
import { eq, and } from "drizzle-orm";
import { formatDate } from "./lib/date-utils";

// Context for organization-scoped operations
export interface UserContext {
  userId: string;
  role: 'super_admin' | 'user'; // Global roles
  organizationId?: string; // Current organization context
  organizationRole?: 'org_admin' | 'member'; // Role within organization
}

export interface IStorage {
  // User methods for authentication
  getUser(id: string): Promise<User | undefined>;
  getUserByEmail(email: string): Promise<User | undefined>;
  updateUserId(oldId: string, newId: string): Promise<void>;
  upsertUser(user: UpsertUser): Promise<User>;
  
  // Admin initialization methods
  hasAdminUsers(): Promise<boolean>;
  promoteToAdmin(userId: string): Promise<User | undefined>;
  
  // Organization and membership methods
  getUserOrganizations(userId: string): Promise<Array<{ id: string; name: string; role: string }>>;
  getAllOrganizations(): Promise<Organization[]>;
  getOrganizationByName(name: string): Promise<Organization | undefined>;
  createOrganization(organization: InsertOrganization): Promise<Organization>;
  addUserToOrganization(userId: string, organizationId: string, role: string): Promise<OrganizationUser>;
  
  // Organization configuration methods (legacy - organization-scoped now)
  getOrganizationConfig(): Promise<OrganizationConfig | undefined>;
  createOrganizationConfig(config: InsertOrganizationConfig): Promise<OrganizationConfig>;
  updateOrganizationConfig(config: Partial<InsertOrganizationConfig>): Promise<OrganizationConfig | undefined>;
  
  // Employee methods - now organization-scoped
  getAllEmployees(context: UserContext): Promise<Employee[]>;
  getEmployee(id: string, context: UserContext): Promise<Employee | undefined>;
  getEmployeeByEmail(email: string, context: UserContext): Promise<Employee | undefined>;
  createEmployee(employee: InsertEmployee, context: UserContext): Promise<Employee>;
  updateEmployee(id: string, employee: Partial<InsertEmployee>, context: UserContext): Promise<Employee | undefined>;
  
  // Leave record methods - now organization-scoped
  getLeaveRecordsByEmployee(employeeId: string, context: UserContext, year?: number): Promise<LeaveRecord[]>;
  getLeaveRecord(id: string, context: UserContext): Promise<LeaveRecord | undefined>;
  createLeaveRecord(record: InsertLeaveRecord, context: UserContext): Promise<LeaveRecord>;
  updateLeaveRecord(id: string, record: Partial<InsertLeaveRecord>, context: UserContext): Promise<LeaveRecord | undefined>;
  deleteLeaveRecord(id: string, context: UserContext): Promise<boolean>;
  
  // Statistics methods - now organization-scoped
  getDashboardStats(context: UserContext): Promise<{
    totalEmployees: number;
    onLeaveToday: number;
    excessLeaveCases: number;
    totalDeductions: number;
  }>;
  
  // Invite token methods
  createInviteToken(invite: InsertInviteToken): Promise<InviteToken>;
  getInviteToken(token: string): Promise<InviteToken | undefined>;
  redeemInviteToken(token: string, userId: string): Promise<{ organization: Organization; membership: OrganizationUser; employee: Employee } | undefined>;
  getUserInviteTokens(userId: string): Promise<InviteToken[]>;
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

  async getUserOrganizations(userId: string): Promise<Array<{ id: string; name: string; role: string }>> {
    const result = await db
      .select({
        id: organizations.id,
        name: organizations.name,
        role: organizationUsers.role,
      })
      .from(organizations)
      .innerJoin(organizationUsers, eq(organizations.id, organizationUsers.organizationId))
      .where(eq(organizationUsers.userId, userId));
    
    return result;
  }

  async getAllOrganizations(): Promise<Organization[]> {
    const allOrganizations = await db
      .select()
      .from(organizations)
      .orderBy(organizations.createdAt);
    
    return allOrganizations;
  }

  async getOrganizationByName(name: string): Promise<Organization | undefined> {
    const [organization] = await db.select().from(organizations).where(eq(organizations.name, name));
    return organization || undefined;
  }

  async createOrganization(organizationData: InsertOrganization): Promise<Organization> {
    const [organization] = await db
      .insert(organizations)
      .values(organizationData)
      .returning();
    return organization;
  }

  async addUserToOrganization(userId: string, organizationId: string, role: string): Promise<OrganizationUser> {
    const [membership] = await db
      .insert(organizationUsers)
      .values({ userId, organizationId, role })
      .returning();
    return membership;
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

  async getAllEmployees(context: UserContext): Promise<Employee[]> {
    // Super admins can see all employees across organizations (read-only)
    if (context.role === 'super_admin' && !context.organizationId) {
      return await db.select().from(employees).where(eq(employees.active, true));
    }
    
    // Regular users and super admins with organization context see only their org
    const orgId = context.organizationId;
    if (!orgId) {
      throw new Error('Organization context required for non-super-admin users');
    }
    
    return await db.select().from(employees)
      .where(and(eq(employees.active, true), eq(employees.organizationId, orgId)));
  }

  async getEmployee(id: string, context: UserContext): Promise<Employee | undefined> {
    // Super admins can access any employee (read-only)
    if (context.role === 'super_admin' && !context.organizationId) {
      const [employee] = await db.select().from(employees)
        .where(and(eq(employees.id, id), eq(employees.active, true)));
      return employee || undefined;
    }
    
    // Regular users can only access employees in their organization
    const orgId = context.organizationId;
    if (!orgId) {
      throw new Error('Organization context required for non-super-admin users');
    }
    
    const [employee] = await db.select().from(employees)
      .where(and(eq(employees.id, id), eq(employees.active, true), eq(employees.organizationId, orgId)));
    return employee || undefined;
  }

  async getEmployeeByEmail(email: string, context: UserContext): Promise<Employee | undefined> {
    // Super admins can access any employee by email (read-only)
    if (context.role === 'super_admin' && !context.organizationId) {
      const [employee] = await db.select().from(employees)
        .where(and(eq(employees.email, email), eq(employees.active, true)));
      return employee || undefined;
    }
    
    // Regular users can only access employees in their organization
    const orgId = context.organizationId;
    if (!orgId) {
      throw new Error('Organization context required for non-super-admin users');
    }
    
    const [employee] = await db.select().from(employees)
      .where(and(eq(employees.email, email), eq(employees.active, true), eq(employees.organizationId, orgId)));
    return employee || undefined;
  }

  async createEmployee(employee: InsertEmployee, context: UserContext): Promise<Employee> {
    // Only organization admins can create employees (super admin is read-only)
    if (context.organizationRole !== 'org_admin') {
      throw new Error('Organization admin access required to create employees');
    }
    
    // Ensure the employee is created in the correct organization
    const orgId = context.organizationId;
    if (!orgId) {
      throw new Error('Organization context required to create employees');
    }
    
    const [newEmployee] = await db
      .insert(employees)
      .values({ ...employee, organizationId: orgId, active: true })
      .returning();
    return newEmployee;
  }

  async updateEmployee(id: string, employee: Partial<InsertEmployee>, context: UserContext): Promise<Employee | undefined> {
    // Only organization admins can update employees (super admin is read-only)
    if (context.organizationRole !== 'org_admin') {
      throw new Error('Organization admin access required to update employees');
    }
    
    // Organization admins can only update employees in their organization
    const orgId = context.organizationId;
    if (!orgId) {
      throw new Error('Organization context required to update employees');
    }
    
    const [updatedEmployee] = await db
      .update(employees)
      .set(employee)
      .where(and(eq(employees.id, id), eq(employees.organizationId, orgId)))
      .returning();
    return updatedEmployee || undefined;
  }

  async getLeaveRecordsByEmployee(employeeId: string, context: UserContext, year?: number): Promise<LeaveRecord[]> {
    // First verify the employee belongs to the user's organization or user is super admin
    const employee = await this.getEmployee(employeeId, context);
    if (!employee) {
      throw new Error('Employee not found or not accessible');
    }
    
    const conditions = [eq(leaveRecords.employeeId, employeeId)];
    if (year) {
      conditions.push(eq(leaveRecords.year, year));
    }
    
    return await db.select().from(leaveRecords).where(and(...conditions));
  }

  async getLeaveRecord(id: string, context: UserContext): Promise<LeaveRecord | undefined> {
    const [record] = await db.select().from(leaveRecords).where(eq(leaveRecords.id, id));
    if (!record) {
      return undefined;
    }
    
    // Verify the leave record's employee belongs to the user's organization
    const employee = await this.getEmployee(record.employeeId, context);
    if (!employee) {
      return undefined; // User doesn't have access to this employee's records
    }
    
    return record;
  }

  async createLeaveRecord(record: InsertLeaveRecord, context: UserContext): Promise<LeaveRecord> {
    // Only organization admins can create leave records (super admin is read-only)
    if (context.organizationRole !== 'org_admin') {
      throw new Error('Organization admin access required to create leave records');
    }
    
    // Verify the employee belongs to the user's organization
    const employee = await this.getEmployee(record.employeeId, context);
    if (!employee) {
      throw new Error('Employee not found or not accessible');
    }
    
    const [newRecord] = await db
      .insert(leaveRecords)
      .values(record)
      .returning();
    return newRecord;
  }

  async updateLeaveRecord(id: string, record: Partial<InsertLeaveRecord>, context: UserContext): Promise<LeaveRecord | undefined> {
    // Only organization admins can update leave records (super admin is read-only)
    if (context.organizationRole !== 'org_admin') {
      throw new Error('Organization admin access required to update leave records');
    }
    
    // Verify access to the existing leave record
    const existingRecord = await this.getLeaveRecord(id, context);
    if (!existingRecord) {
      return undefined;
    }
    
    const [updatedRecord] = await db
      .update(leaveRecords)
      .set(record)
      .where(eq(leaveRecords.id, id))
      .returning();
    return updatedRecord || undefined;
  }

  async deleteLeaveRecord(id: string, context: UserContext): Promise<boolean> {
    // Only organization admins can delete leave records (super admin is read-only)
    if (context.organizationRole !== 'org_admin') {
      throw new Error('Organization admin access required to delete leave records');
    }
    
    // Verify access to the leave record before deletion
    const existingRecord = await this.getLeaveRecord(id, context);
    if (!existingRecord) {
      return false;
    }
    
    const result = await db.delete(leaveRecords).where(eq(leaveRecords.id, id));
    return (result.rowCount ?? 0) > 0;
  }

  async getDashboardStats(context: UserContext): Promise<{
    totalEmployees: number;
    onLeaveToday: number;
    excessLeaveCases: number;
    totalDeductions: number;
  }> {
    // Get employees for the user's organization context
    const allEmployees = await this.getAllEmployees(context);
    const totalEmployees = allEmployees.length;
    
    // Calculate current date in DD/MM/YYYY format for India timezone
    const now = new Date();
    const indiaTime = new Date(now.toLocaleString("en-US", {timeZone: "Asia/Kolkata"}));
    const today = indiaTime.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    // Find employees on leave today (scope to organization)
    const onLeaveToday = new Set();
    
    for (const employee of allEmployees) {
      const employeeLeaves = await this.getLeaveRecordsByEmployee(employee.id, context);
      for (const record of employeeLeaves) {
        if (this.isDateInRange(today, record.startDate, record.endDate)) {
          onLeaveToday.add(record.employeeId);
        }
      }
    }

    // Calculate excess leave cases and total deductions for current year
    const currentYear = new Date().getFullYear();
    let excessLeaveCases = 0;
    let totalDeductions = 0;

    for (const employee of allEmployees) {
      const leaves = await this.getLeaveRecordsByEmployee(employee.id, context, currentYear);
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

  // Invite token methods
  async createInviteToken(invite: InsertInviteToken): Promise<InviteToken> {
    // Generate a secure random token
    const token = randomBytes(32).toString('hex');
    
    const [inviteToken] = await db
      .insert(inviteTokens)
      .values({
        ...invite,
        token,
      })
      .returning();

    return inviteToken;
  }

  async getInviteToken(token: string): Promise<InviteToken | undefined> {
    const [invite] = await db
      .select()
      .from(inviteTokens)
      .where(eq(inviteTokens.token, token))
      .limit(1);

    return invite;
  }

  async redeemInviteToken(token: string, userId: string): Promise<{ organization: Organization; membership: OrganizationUser; employee: Employee } | undefined> {
    // Get the invite token and validate
    const invite = await this.getInviteToken(token);
    if (!invite || invite.isUsed || (invite.expiresAt && new Date() > invite.expiresAt)) {
      return undefined;
    }

    // Get user details and validate
    const user = await this.getUser(userId);
    if (!user || !user.email) {
      throw new Error('Valid user with email required for invite redemption');
    }

    // Execute all operations in a transaction for atomicity
    return await db.transaction(async (tx) => {
      // Create the organization
      const [organization] = await tx
        .insert(organizations)
        .values({
          name: invite.organizationName,
          slug: invite.organizationSlug,
        })
        .returning();

      // Add user as org admin
      const [membership] = await tx
        .insert(organizationUsers)
        .values({
          organizationId: organization.id,
          userId: userId,
          role: 'org_admin',
        })
        .returning();

      // Create employee profile for the new org admin
      const employeeName = user.firstName && user.lastName 
        ? `${user.firstName} ${user.lastName}`.trim()
        : user.email.split('@')[0] || 'Admin';
      
      const joinDate = formatDate(new Date()); // Use consistent date formatting
      
      const [employee] = await tx
        .insert(employees)
        .values({
          organizationId: organization.id,
          name: employeeName,
          email: user.email,
          grossMonthlySalary: 50000, // Default salary - can be updated later
          joinDate: joinDate,
          active: true,
        })
        .returning();

      // Mark token as used
      await tx
        .update(inviteTokens)
        .set({
          isUsed: true,
          usedAt: new Date(),
          usedByUserId: userId,
        })
        .where(eq(inviteTokens.id, invite.id));

      return { organization, membership, employee };
    });
  }

  async getUserInviteTokens(userId: string): Promise<InviteToken[]> {
    const tokens = await db
      .select()
      .from(inviteTokens)
      .where(eq(inviteTokens.inviterUserId, userId))
      .orderBy(inviteTokens.createdAt);

    return tokens;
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