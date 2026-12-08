import { eq, and, sql, desc, isNotNull, lt, or } from "drizzle-orm";
import {
  organizations,
  users,
  employees,
  leaveRequests,
  overtimeEntries,
  loanAccounts,
  loanTransactions,
  lateAttendance,
  dogWalks,
  auditLogs,
  penalties,
  attendanceRecords,
  workLocations,
  employeeWorkLocations,
  absenceRecords,
  type Organization,
  type User,
  type Employee,
  type LeaveRequest,
  type OvertimeEntry,
  type LoanAccount,
  type LoanTransaction,
  type LateAttendance,
  type DogWalk,
  type AuditLog,
  type Penalty,
  type AttendanceRecord,
  type WorkLocation,
  type AbsenceRecord,
  type InsertOrganization,
  type InsertUser,
  type InsertEmployee,
  type InsertLeaveRequest,
  type InsertOvertimeEntry,
  type InsertLoanAccount,
  type InsertLoanTransaction,
  type InsertLateAttendance,
  type InsertDogWalk,
  type InsertAuditLog,
  type InsertPenalty,
  type InsertAttendanceRecord,
  type InsertWorkLocation,
  type InsertAbsenceRecord,
  type OvertimeMonthlySummary,
  type DogWalkMonthlySummary,
  salaryStructures,
  salaryChildren,
  salaryCustomComponents,
  salaryRevisions,
  type SalaryStructure,
  type InsertSalaryStructure,
  type SalaryChild,
  type InsertSalaryChild,
  type SalaryCustomComponent,
  type InsertSalaryCustomComponent,
  type SalaryRevision,
  type InsertSalaryRevision,
} from "@shared/schema";
import { db } from "./db";
import { calculateLeaveBalance, calculateLeaveDays } from "@shared/leave-utils";

/**
 * Returns true if a leave record's endDate falls within the given fiscal year.
 * Fiscal year `y` covers April 1, y through March 31, y+1.
 * endDate is expected in DD/MM/YYYY format.
 */
function leaveEndDateInFiscalYear(endDate: string | null | undefined, year: number): boolean {
  if (!endDate) return false;
  const parts = endDate.split('/');
  if (parts.length !== 3) return false;
  const [, m, y] = parts.map(Number);
  return (y === year && m >= 4) || (y === year + 1 && m <= 3);
}

// Tenant-scoped storage interface
export interface IStorage {
  // Organization methods
  getDefaultOrganization(): Promise<Organization>;
  getAllOrganizations(): Promise<Organization[]>;
  getAllOrganizationsWithAdmins(): Promise<(Organization & { admins: { email: string; name: string }[] })[]>;
  getOrganizationBySlug(slug: string): Promise<Organization | undefined>;
  getOrganizationById(id: string): Promise<Organization | undefined>;
  createOrganization(org: InsertOrganization): Promise<Organization>;
  updateOrganization(id: string, org: Partial<InsertOrganization>): Promise<Organization | undefined>;
  deleteOrganization(id: string): Promise<boolean>;
  
  // User methods (tenant-scoped)
  getUserCount(tenantId: string): Promise<number>;
  getUserByEmail(email: string, tenantId: string): Promise<User | undefined>;
  getUserByEmailAcrossOrgs(email: string): Promise<(User & { organization: Organization })[]>;
  getUserById(id: string, tenantId: string): Promise<User | undefined>;
  getAllUsers(tenantId: string): Promise<User[]>;
  createUser(user: InsertUser & { tenantId: string }): Promise<User>;
  updateUser(id: string, user: Partial<InsertUser>, tenantId: string): Promise<User | undefined>;
  updateUserRole(id: string, role: string, tenantId: string): Promise<User | undefined>;
  updateUserEmployeeId(id: string, employeeId: string | null, tenantId: string): Promise<User | undefined>;
  updateLastLogin(id: string, tenantId: string): Promise<void>;
  
  // Employee methods (tenant-scoped)
  getAllEmployees(tenantId: string): Promise<Employee[]>;
  getEmployee(id: string, tenantId: string): Promise<Employee | undefined>;
  getEmployeeByEmail(email: string, tenantId: string): Promise<Employee | undefined>;
  createEmployee(employee: InsertEmployee & { tenantId: string }): Promise<Employee>;
  updateEmployee(id: string, employee: Partial<InsertEmployee>, tenantId: string): Promise<Employee | undefined>;
  toggleEmployeeActive(id: string, tenantId: string): Promise<Employee | undefined>;
  deleteEmployee(id: string, tenantId: string): Promise<boolean>;
  
  // Leave request methods (tenant-scoped)
  getLeaveRequestsByEmployee(employeeId: string, tenantId: string, year?: number): Promise<LeaveRequest[]>;
  getAllLeaveRequests(tenantId: string, status?: string): Promise<LeaveRequest[]>;
  getLeaveRequest(id: string, tenantId: string): Promise<LeaveRequest | undefined>;
  createLeaveRequest(request: InsertLeaveRequest & { tenantId: string }): Promise<LeaveRequest>;
  updateLeaveRequest(id: string, request: Partial<InsertLeaveRequest>, tenantId: string): Promise<LeaveRequest | undefined>;
  deleteLeaveRequest(id: string, tenantId: string): Promise<boolean>;
  
  // Dashboard methods (tenant-scoped)
  getDashboardStats(tenantId: string): Promise<{
    totalEmployees: number;
    onLeaveToday: number;
    excessLeaveCount: number;
    totalDeductions: number;
  }>;
  
  // Leave balance methods (fiscal year based - April to March)
  getEmployeeLeaveBalance(employeeId: string, tenantId: string, fiscalYear?: number): Promise<{
    allowableLeave: number;
    usedLeave: number;
    remainingLeave: number;
    excessLeave: number;
    deductionAmount: number;
    dailySalary: number;
    carryForward: number;
    fiscalYear: number;
    penaltyDays: number;
  }>;
  
  // Overtime methods (tenant-scoped)
  getOvertimeEntries(tenantId: string, employeeId?: string): Promise<OvertimeEntry[]>;
  getOvertimeEntry(id: string, tenantId: string): Promise<OvertimeEntry | undefined>;
  createOvertimeEntry(entry: InsertOvertimeEntry & { tenantId: string }): Promise<OvertimeEntry>;
  deleteOvertimeEntry(id: string, tenantId: string): Promise<boolean>;
  getOvertimeMonthlySummary(tenantId: string, employeeId: string, month: string, year: string): Promise<OvertimeMonthlySummary>;
  
  // Loan and advance methods (tenant-scoped)
  getLoanAccount(employeeId: string, tenantId: string): Promise<LoanAccount | undefined>;
  createLoanAccount(account: InsertLoanAccount & { tenantId: string }): Promise<LoanAccount>;
  updateLoanAccount(employeeId: string, account: Partial<InsertLoanAccount> & { currentBalance?: number }, tenantId: string): Promise<LoanAccount | undefined>;
  getLoanTransactions(employeeId: string, tenantId: string): Promise<LoanTransaction[]>;
  createLoanTransaction(transaction: InsertLoanTransaction & { tenantId: string }): Promise<LoanTransaction>;
  getAllLoanAccounts(tenantId: string): Promise<LoanAccount[]>;
  
  // Late attendance methods (tenant-scoped)
  getLateAttendanceRecords(tenantId: string, employeeId?: string): Promise<LateAttendance[]>;
  getLateAttendanceRecord(id: string, tenantId: string): Promise<LateAttendance | undefined>;
  createLateAttendance(record: InsertLateAttendance & { tenantId: string }): Promise<LateAttendance>;
  deleteLateAttendance(id: string, tenantId: string): Promise<boolean>;
  
  // Dog walk methods (tenant-scoped)
  getDogWalks(tenantId: string, status?: string): Promise<DogWalk[]>;
  getPendingDogWalks(tenantId: string): Promise<DogWalk[]>;
  getApprovedDogWalks(tenantId: string): Promise<DogWalk[]>;
  createDogWalk(walk: InsertDogWalk & { tenantId: string; createdByUserId?: string }): Promise<DogWalk>;
  approveDogWalk(id: string, tenantId: string): Promise<DogWalk | null>;
  updateDogWalk(id: string, tenantId: string, data: { date?: string; dogwalker?: string; walkTime?: string | null; notes?: string | null }): Promise<DogWalk | null>;
  deleteDogWalk(id: string, tenantId: string): Promise<boolean>;
  getDogWalkMonthlySummaries(tenantId: string): Promise<DogWalkMonthlySummary[]>;
  getWalksWithExpiredPhotos(daysAfterApproval: number): Promise<DogWalk[]>;
  clearDogWalkPhoto(id: string, tenantId: string): Promise<boolean>;
  
  // Audit log methods (tenant-scoped)
  getAuditLogs(tenantId: string, limit?: number): Promise<AuditLog[]>;
  createAuditLog(log: InsertAuditLog & { tenantId: string }): Promise<AuditLog>;
  
  // Penalty methods (tenant-scoped)
  getPenalties(tenantId: string): Promise<Penalty[]>;
  getPenaltiesByEmployee(employeeId: string, tenantId: string): Promise<Penalty[]>;
  createPenalty(penalty: InsertPenalty & { tenantId: string }): Promise<Penalty>;
  deletePenalty(id: string, tenantId: string): Promise<boolean>;
  
  // Attendance record methods (tenant-scoped)
  getAttendanceRecords(tenantId: string): Promise<AttendanceRecord[]>;
  getAttendanceRecord(id: string, tenantId: string): Promise<AttendanceRecord | undefined>;
  getAttendanceRecordsByEmployee(employeeId: string, tenantId: string): Promise<AttendanceRecord[]>;
  createAttendanceRecord(record: InsertAttendanceRecord & { tenantId: string }): Promise<AttendanceRecord>;
  updateAttendanceRecord(id: string, tenantId: string, updates: Partial<AttendanceRecord>): Promise<AttendanceRecord | undefined>;
  deleteAttendanceRecord(id: string, tenantId: string): Promise<boolean>;
  deleteAttendanceRecordsByMonth(year: number, month: number, tenantId: string): Promise<number>;
  
  // Work location methods (tenant-scoped)
  getAllWorkLocations(tenantId: string): Promise<WorkLocation[]>;
  getWorkLocation(id: string, tenantId: string): Promise<WorkLocation | undefined>;
  createWorkLocation(location: InsertWorkLocation & { tenantId: string }): Promise<WorkLocation>;
  updateWorkLocation(id: string, location: Partial<InsertWorkLocation>, tenantId: string): Promise<WorkLocation>;
  deleteWorkLocation(id: string, tenantId: string): Promise<boolean>;
  getEmployeeWorkLocations(employeeId: string, tenantId: string): Promise<WorkLocation[]>;
  setEmployeeWorkLocations(employeeId: string, tenantId: string, locationIds: string[]): Promise<void>;
  
  // Absence record methods (tenant-scoped)
  getAbsenceRecords(tenantId: string): Promise<AbsenceRecord[]>;
  getAbsenceRecordsByEmployee(employeeId: string, tenantId: string): Promise<AbsenceRecord[]>;
  createAbsenceRecord(record: InsertAbsenceRecord & { tenantId: string }): Promise<AbsenceRecord>;
  deleteAbsenceRecord(id: string, tenantId: string): Promise<boolean>;
  
  // Salary structure methods (tenant-scoped)
  getSalaryStructure(employeeId: string, tenantId: string): Promise<SalaryStructure | undefined>;
  upsertSalaryStructure(data: InsertSalaryStructure): Promise<SalaryStructure>;
  getSalaryChildren(employeeId: string, tenantId: string): Promise<SalaryChild[]>;
  createSalaryChild(child: InsertSalaryChild): Promise<SalaryChild>;
  deleteSalaryChild(id: string, tenantId: string): Promise<boolean>;
  getSalaryCustomComponents(employeeId: string, tenantId: string): Promise<SalaryCustomComponent[]>;
  getSalaryCustomComponentById(id: string, tenantId: string): Promise<SalaryCustomComponent | undefined>;
  createSalaryCustomComponent(component: InsertSalaryCustomComponent): Promise<SalaryCustomComponent>;
  updateSalaryCustomComponent(id: string, data: Partial<InsertSalaryCustomComponent>, tenantId: string): Promise<SalaryCustomComponent | undefined>;
  deleteSalaryCustomComponent(id: string, tenantId: string): Promise<boolean>;

  // Salary revision methods (tenant-scoped)
  getSalaryRevisions(employeeId: string, tenantId: string): Promise<SalaryRevision[]>;
  createSalaryRevision(revision: InsertSalaryRevision & { tenantId: string }): Promise<SalaryRevision>;
  deleteSalaryRevision(id: string, tenantId: string): Promise<boolean>;
}

// In-memory storage implementation for development
export class MemStorage implements IStorage {
  private organizations: Map<string, Organization> = new Map();
  private users: Map<string, User> = new Map();
  private employees: Map<string, Employee> = new Map();
  private leaveRequests: Map<string, LeaveRequest> = new Map();
  private auditLogsStore: AuditLog[] = [];
  private defaultOrgId: string = "default-org-id";

  constructor() {
    // Initialize with default organization
    const defaultOrg: Organization = {
      id: this.defaultOrgId,
      name: "Default Organization",
      slug: "default",
      active: true,
      overtimeEnabled: true,
    };
    this.organizations.set(this.defaultOrgId, defaultOrg);
  }

  async getDefaultOrganization(): Promise<Organization> {
    const org = this.organizations.get(this.defaultOrgId);
    if (!org) throw new Error("Default organization not found");
    return org;
  }

  async getOrganizationBySlug(slug: string): Promise<Organization | undefined> {
    for (const org of Array.from(this.organizations.values())) {
      if (org.slug === slug) {
        return org;
      }
    }
    return undefined;
  }

  async getAllOrganizations(): Promise<Organization[]> {
    return Array.from(this.organizations.values());
  }

  async getAllOrganizationsWithAdmins(): Promise<(Organization & { admins: { email: string; name: string }[] })[]> {
    const orgs = Array.from(this.organizations.values());
    return orgs.map(org => {
      const admins = Array.from(this.users.values())
        .filter(u => u.tenantId === org.id && (u.role === 'admin' || u.role === 'super_admin'))
        .map(u => ({ email: u.email, name: u.name }));
      return { ...org, admins };
    });
  }

  async getOrganizationById(id: string): Promise<Organization | undefined> {
    return this.organizations.get(id);
  }

  async createOrganization(org: InsertOrganization): Promise<Organization> {
    // Check for slug uniqueness
    const existingOrgWithSlug = await this.getOrganizationBySlug(org.slug);
    if (existingOrgWithSlug) {
      throw new Error('Organization slug already exists - unique constraint violation');
    }
    
    const id = `org-${Date.now()}`;
    const newOrg: Organization = {
      id,
      ...org,
      active: true,
    };
    this.organizations.set(id, newOrg);
    return newOrg;
  }

  async updateOrganization(id: string, org: Partial<InsertOrganization>): Promise<Organization | undefined> {
    const existing = this.organizations.get(id);
    if (!existing) return undefined;
    
    // Check for slug uniqueness if slug is being updated
    if (org.slug && org.slug !== existing.slug) {
      const existingOrgWithSlug = await this.getOrganizationBySlug(org.slug);
      if (existingOrgWithSlug) {
        throw new Error('Organization slug already exists - unique constraint violation');
      }
    }
    
    const updated = { ...existing, ...org };
    this.organizations.set(id, updated);
    return updated;
  }

  async deleteOrganization(id: string): Promise<boolean> {
    return this.organizations.delete(id);
  }

  // User management methods
  async getUserCount(tenantId: string): Promise<number> {
    return Array.from(this.users.values())
      .filter(user => user.tenantId === tenantId && user.active).length;
  }

  // User management methods (in-memory stubs)
  async getUserByEmail(email: string, tenantId: string): Promise<User | undefined> {
    for (const user of Array.from(this.users.values())) {
      if (user.email === email && user.tenantId === tenantId) {
        return user;
      }
    }
    return undefined;
  }

  async getUserByEmailAcrossOrgs(email: string): Promise<(User & { organization: Organization })[]> {
    const result: (User & { organization: Organization })[] = [];
    for (const user of Array.from(this.users.values())) {
      if (user.email === email) {
        const org = this.organizations.get(user.tenantId);
        if (org) {
          result.push({ ...user, organization: org });
        }
      }
    }
    return result;
  }

  async getUserById(id: string, tenantId: string): Promise<User | undefined> {
    const user = this.users.get(id);
    return user && user.tenantId === tenantId ? user : undefined;
  }

  async getAllUsers(tenantId: string): Promise<User[]> {
    return Array.from(this.users.values()).filter(user => user.tenantId === tenantId);
  }

  async createUser(user: InsertUser & { tenantId: string }): Promise<User> {
    const id = `user-${Date.now()}`;
    const newUser: User = { 
      ...user, 
      id, 
      active: true, 
      createdAt: new Date(), 
      lastLoginAt: null,
      employeeId: user.employeeId || null
    };
    this.users.set(id, newUser);
    return newUser;
  }

  async updateUser(id: string, user: Partial<InsertUser>, tenantId: string): Promise<User | undefined> {
    const existing = this.users.get(id);
    if (!existing || existing.tenantId !== tenantId) return undefined;
    
    const updated = { ...existing, ...user };
    this.users.set(id, updated);
    return updated;
  }

  async updateUserRole(id: string, role: string, tenantId: string): Promise<User | undefined> {
    const existing = this.users.get(id);
    if (!existing || existing.tenantId !== tenantId) return undefined;
    
    const updated = { ...existing, role };
    this.users.set(id, updated);
    return updated;
  }

  async updateUserEmployeeId(id: string, employeeId: string | null, tenantId: string): Promise<User | undefined> {
    const existing = this.users.get(id);
    if (!existing || existing.tenantId !== tenantId) return undefined;
    
    const updated = { ...existing, employeeId };
    this.users.set(id, updated);
    return updated;
  }

  async updateLastLogin(id: string, tenantId: string): Promise<void> {
    const user = this.users.get(id);
    if (user && user.tenantId === tenantId) {
      user.lastLoginAt = new Date();
    }
  }

  async getAllEmployees(tenantId: string): Promise<Employee[]> {
    return Array.from(this.employees.values())
      .filter(emp => emp.tenantId === tenantId);
  }

  async getEmployee(id: string, tenantId: string): Promise<Employee | undefined> {
    const employee = this.employees.get(id);
    return (employee && employee.tenantId === tenantId) ? employee : undefined;
  }

  async getEmployeeByEmail(email: string, tenantId: string): Promise<Employee | undefined> {
    if (!email?.trim()) return undefined;
    return Array.from(this.employees.values())
      .find(emp => emp.email === email && emp.tenantId === tenantId);
  }

  async createEmployee(employee: InsertEmployee & { tenantId: string }): Promise<Employee> {
    const id = `emp-${Date.now()}`;
    const newEmployee: Employee = {
      id,
      ...employee,
      email: employee.email ?? null,
      overtimeRate: employee.overtimeRate ?? null,
      active: true,
    };
    this.employees.set(id, newEmployee);
    return newEmployee;
  }

  async updateEmployee(id: string, employee: Partial<InsertEmployee>, tenantId: string): Promise<Employee | undefined> {
    const existing = this.employees.get(id);
    if (!existing || existing.tenantId !== tenantId) return undefined;
    
    const updated = { ...existing, ...employee };
    this.employees.set(id, updated);
    return updated;
  }

  async toggleEmployeeActive(id: string, tenantId: string): Promise<Employee | undefined> {
    const existing = this.employees.get(id);
    if (!existing || existing.tenantId !== tenantId) return undefined;
    
    const updated = { ...existing, active: !existing.active };
    this.employees.set(id, updated);
    return updated;
  }

  async deleteEmployee(id: string, tenantId: string): Promise<boolean> {
    const existing = this.employees.get(id);
    if (!existing || existing.tenantId !== tenantId) return false;
    
    // Check for related leave requests before deleting
    const relatedLeaveRequests = await this.getLeaveRequestsByEmployee(id, tenantId);
    if (relatedLeaveRequests.length > 0) {
      throw new Error(`Cannot delete employee: ${relatedLeaveRequests.length} leave records exist. Please delete leave records first.`);
    }
    
    return this.employees.delete(id);
  }

  async getLeaveRequestsByEmployee(employeeId: string, tenantId: string, year?: number): Promise<LeaveRequest[]> {
    const all = Array.from(this.leaveRequests.values())
      .filter(req => req.employeeId === employeeId && req.tenantId === tenantId);
    if (!year) return all;
    return all.filter(req =>
      req.year === year ||
      (req.year === year - 1 && leaveEndDateInFiscalYear(req.endDate, year))
    );
  }

  async getAllLeaveRequests(tenantId: string, status?: string): Promise<LeaveRequest[]> {
    return Array.from(this.leaveRequests.values())
      .filter(req => 
        req.tenantId === tenantId &&
        (!status || req.status === status)
      );
  }

  async getLeaveRequest(id: string, tenantId: string): Promise<LeaveRequest | undefined> {
    const request = this.leaveRequests.get(id);
    return (request && request.tenantId === tenantId) ? request : undefined;
  }

  async createLeaveRequest(request: InsertLeaveRequest & { tenantId: string }): Promise<LeaveRequest> {
    const id = `req-${Date.now()}`;
    const newRequest: LeaveRequest = {
      id,
      ...request,
      status: "approved", // Default status for admin-created requests
      reason: request.reason || null,
    };
    this.leaveRequests.set(id, newRequest);
    return newRequest;
  }

  async updateLeaveRequest(id: string, request: Partial<InsertLeaveRequest>, tenantId: string): Promise<LeaveRequest | undefined> {
    const existing = this.leaveRequests.get(id);
    if (!existing || existing.tenantId !== tenantId) return undefined;
    
    const updated = { ...existing, ...request };
    this.leaveRequests.set(id, updated);
    return updated;
  }

  async deleteLeaveRequest(id: string, tenantId: string): Promise<boolean> {
    const existing = this.leaveRequests.get(id);
    if (!existing || existing.tenantId !== tenantId) return false;
    
    return this.leaveRequests.delete(id);
  }

  async getDashboardStats(tenantId: string): Promise<{
    totalEmployees: number;
    onLeaveToday: number;
    excessLeaveCount: number;
    totalDeductions: number;
  }> {
    const employees = await this.getAllEmployees(tenantId);
    const allRequests = await this.getAllLeaveRequests(tenantId);
    
    // Calculate current date
    const now = new Date();
    const today = now.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    // Count employees on leave today
    const onLeaveToday = new Set();
    for (const request of allRequests) {
      if (request.status === "approved" && this.isDateInRange(today, request.startDate, request.endDate)) {
        onLeaveToday.add(request.employeeId);
      }
    }

    // Count employees with excess leave and calculate total deductions
    let excessLeaveCount = 0;
    let totalDeductions = 0;
    for (const employee of employees) {
      const balance = await this.getEmployeeLeaveBalance(employee.id, tenantId);
      if (balance.excessLeave > 0) {
        excessLeaveCount++;
      }
      totalDeductions += balance.deductionAmount;
    }

    return {
      totalEmployees: employees.length,
      onLeaveToday: onLeaveToday.size,
      excessLeaveCount,
      totalDeductions: Math.round(totalDeductions), // Round to nearest rupee
    };
  }

  async getEmployeeLeaveBalance(employeeId: string, tenantId: string, fiscalYear?: number): Promise<{
    allowableLeave: number;
    usedLeave: number;
    remainingLeave: number;
    excessLeave: number;
    deductionAmount: number;
    dailySalary: number;
    carryForward: number;
    fiscalYear: number;
    penaltyDays: number;
  }> {
    const employee = await this.getEmployee(employeeId, tenantId);
    if (!employee) {
      throw new Error('Employee not found');
    }
    
    const { getCurrentFiscalYear, ANNUAL_LEAVE_ENTITLEMENT, getSettledFiscalYearClosingBalance } = await import('@shared/leave-utils');
    const requestedFiscalYear = fiscalYear || getCurrentFiscalYear();
    
    // Fetch ALL leave requests to calculate cumulative carry-forward
    const allLeaveRequests = await this.getLeaveRequestsByEmployee(employeeId, tenantId);
    const approvedRequests = allLeaveRequests.filter(req => req.status === 'approved');
    
    // Group leave requests by fiscal year (including penalty days)
    // Formula: sanctioned days + overstay penalty + intimation penalty
    // (NOT actual days - that would double count the overstay)
    // If absence without permission, days count as 2x
    const leaveByFiscalYear = new Map<number, number>();
    const penaltiesByFiscalYear = new Map<number, number>();
    for (const req of approvedRequests) {
      const fy = req.year;
      // Use sanctioned days (daysCount), NOT actual days
      let sanctionedDays = req.daysCount;
      // If absence without permission, double the days
      if (req.absenceWithoutPermission) {
        sanctionedDays = sanctionedDays * 2;
      }
      const penaltyDays = (req.overstayPenaltyDays || 0) + (req.intimationPenaltyDays || 0);
      leaveByFiscalYear.set(fy, (leaveByFiscalYear.get(fy) || 0) + sanctionedDays + penaltyDays);
      penaltiesByFiscalYear.set(fy, (penaltiesByFiscalYear.get(fy) || 0) + penaltyDays);
    }
    
    // Determine the starting fiscal year from earliest leave record only
    // We only calculate carry-forward from years with actual leave data
    const leaveYears = Array.from(leaveByFiscalYear.keys()).filter(fy => fy < requestedFiscalYear);
    const earliestLeaveYear = leaveYears.length > 0 ? Math.min(...leaveYears) : requestedFiscalYear;
    
    // Calculate cumulative carry-forward from years with leave records (including gap years between them)
    let carryForward = 0;
    for (let fy = earliestLeaveYear; fy < requestedFiscalYear; fy++) {
      const settled = getSettledFiscalYearClosingBalance(tenantId, employeeId, fy);
      if (settled !== undefined) {
        carryForward = settled;
        continue;
      }
      const usedInYear = leaveByFiscalYear.get(fy) || 0;
      const allowableInYear = ANNUAL_LEAVE_ENTITLEMENT + carryForward;
      carryForward = allowableInYear - usedInYear; // Remaining from this year becomes next year's carry-forward
    }
    
    // Calculate balance for the requested fiscal year
    const usedLeave = leaveByFiscalYear.get(requestedFiscalYear) || 0;
    const allowableLeave = ANNUAL_LEAVE_ENTITLEMENT + carryForward;
    const settledClosing = getSettledFiscalYearClosingBalance(tenantId, employeeId, requestedFiscalYear);
    const remainingLeave = settledClosing !== undefined ? settledClosing : allowableLeave - usedLeave;
    const excessLeave = Math.max(0, -remainingLeave);
    
    // Calculate daily salary (26 working days per month)
    const dailySalary = employee.grossMonthlySalary / 26;
    const deductionAmount = excessLeave * dailySalary;
    
    // Get penalty days for this fiscal year
    const penaltyDays = penaltiesByFiscalYear.get(requestedFiscalYear) || 0;
    
    return {
      allowableLeave,
      usedLeave,
      remainingLeave,
      excessLeave,
      deductionAmount,
      dailySalary,
      carryForward,
      fiscalYear: requestedFiscalYear,
      penaltyDays,
    };
  }
  
  private isDateInRange(date: string, startDate: string, endDate: string): boolean {
    const parseDate = (dateStr: string) => {
      const [day, month, year] = dateStr.split('/');
      return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    };

    const currentDate = parseDate(date);
    const start = parseDate(startDate);
    const end = parseDate(endDate);
    return currentDate >= start && currentDate <= end;
  }

  // Overtime methods (stubs for MemStorage - not used in production)
  async getOvertimeEntries(tenantId: string, employeeId?: string): Promise<OvertimeEntry[]> {
    return [];
  }

  async getOvertimeEntry(id: string, tenantId: string): Promise<OvertimeEntry | undefined> {
    return undefined;
  }

  async createOvertimeEntry(entry: InsertOvertimeEntry & { tenantId: string }): Promise<OvertimeEntry> {
    throw new Error("Overtime entries not supported in memory storage");
  }

  async deleteOvertimeEntry(id: string, tenantId: string): Promise<boolean> {
    return false;
  }

  async getOvertimeMonthlySummary(tenantId: string, employeeId: string, month: string, year: string): Promise<OvertimeMonthlySummary> {
    return {
      employeeId,
      employeeName: "",
      month: `${month}/${year}`,
      totalHours: 0,
      totalAmount: 0,
      entries: []
    };
  }

  // Loan methods (stubs for MemStorage - not used in production)
  async getLoanAccount(employeeId: string, tenantId: string): Promise<LoanAccount | undefined> {
    return undefined;
  }

  async createLoanAccount(account: InsertLoanAccount & { tenantId: string }): Promise<LoanAccount> {
    throw new Error("Loan accounts not supported in memory storage");
  }

  async updateLoanAccount(employeeId: string, account: Partial<InsertLoanAccount> & { currentBalance?: number }, tenantId: string): Promise<LoanAccount | undefined> {
    return undefined;
  }

  async getLoanTransactions(employeeId: string, tenantId: string): Promise<LoanTransaction[]> {
    return [];
  }

  async createLoanTransaction(transaction: InsertLoanTransaction & { tenantId: string }): Promise<LoanTransaction> {
    throw new Error("Loan transactions not supported in memory storage");
  }

  async getAllLoanAccounts(tenantId: string): Promise<LoanAccount[]> {
    return [];
  }
  
  async getLateAttendanceRecords(tenantId: string, employeeId?: string): Promise<LateAttendance[]> {
    return [];
  }
  
  async getLateAttendanceRecord(id: string, tenantId: string): Promise<LateAttendance | undefined> {
    return undefined;
  }
  
  async createLateAttendance(record: InsertLateAttendance & { tenantId: string }): Promise<LateAttendance> {
    throw new Error("Late attendance not supported in memory storage");
  }
  
  async deleteLateAttendance(id: string, tenantId: string): Promise<boolean> {
    return false;
  }
  
  async getDogWalks(tenantId: string, status?: string): Promise<DogWalk[]> {
    return [];
  }
  
  async getPendingDogWalks(tenantId: string): Promise<DogWalk[]> {
    return [];
  }
  
  async getApprovedDogWalks(tenantId: string): Promise<DogWalk[]> {
    return [];
  }
  
  async createDogWalk(walk: InsertDogWalk & { tenantId: string; createdByUserId?: string }): Promise<DogWalk> {
    throw new Error("Dog walks not supported in memory storage");
  }
  
  async approveDogWalk(id: string, tenantId: string): Promise<DogWalk | null> {
    return null;
  }
  async updateDogWalk(id: string, tenantId: string, data: { date?: string; dogwalker?: string; walkTime?: string | null; notes?: string | null }): Promise<DogWalk | null> {
    return null;
  }
  async deleteDogWalk(id: string, tenantId: string): Promise<boolean> {
    return false;
  }
  
  async getDogWalkMonthlySummaries(tenantId: string): Promise<DogWalkMonthlySummary[]> {
    return [];
  }

  async getWalksWithExpiredPhotos(daysAfterApproval: number): Promise<DogWalk[]> {
    return [];
  }

  async clearDogWalkPhoto(id: string, tenantId: string): Promise<boolean> {
    return false;
  }

  async getAuditLogs(tenantId: string, limit: number = 100): Promise<AuditLog[]> {
    return this.auditLogsStore
      .filter(log => log.tenantId === tenantId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, limit);
  }

  async createAuditLog(log: InsertAuditLog & { tenantId: string }): Promise<AuditLog> {
    const now = new Date();
    const newLog: AuditLog = {
      id: crypto.randomUUID(),
      tenantId: log.tenantId,
      userId: log.userId,
      userName: log.userName,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId || null,
      entityName: log.entityName || null,
      details: log.details || null,
      createdAt: now,
    };
    this.auditLogsStore.push(newLog);
    return newLog;
  }

  // Penalty methods (MemStorage - basic implementation)
  private penaltiesStore: Penalty[] = [];

  async getPenalties(tenantId: string): Promise<Penalty[]> {
    return this.penaltiesStore
      .filter(p => p.tenantId === tenantId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async getPenaltiesByEmployee(employeeId: string, tenantId: string): Promise<Penalty[]> {
    return this.penaltiesStore
      .filter(p => p.tenantId === tenantId && p.employeeId === employeeId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  }

  async createPenalty(penalty: InsertPenalty & { tenantId: string }): Promise<Penalty> {
    const newPenalty: Penalty = {
      id: crypto.randomUUID(),
      tenantId: penalty.tenantId,
      employeeId: penalty.employeeId,
      penaltyType: penalty.penaltyType,
      penaltyDate: penalty.penaltyDate,
      originalLeaveEndDate: penalty.originalLeaveEndDate || null,
      actualReturnDate: penalty.actualReturnDate || null,
      overstayDays: penalty.overstayDays || null,
      penaltyDays: penalty.penaltyDays,
      notes: penalty.notes || null,
      createdAt: new Date(),
    };
    this.penaltiesStore.push(newPenalty);
    return newPenalty;
  }

  async deletePenalty(id: string, tenantId: string): Promise<boolean> {
    const index = this.penaltiesStore.findIndex(p => p.id === id && p.tenantId === tenantId);
    if (index === -1) return false;
    this.penaltiesStore.splice(index, 1);
    return true;
  }

  async getAttendanceRecords(tenantId: string): Promise<AttendanceRecord[]> {
    return [];
  }

  async getAttendanceRecordsByEmployee(employeeId: string, tenantId: string): Promise<AttendanceRecord[]> {
    return [];
  }

  async createAttendanceRecord(record: InsertAttendanceRecord & { tenantId: string }): Promise<AttendanceRecord> {
    throw new Error('Not implemented in MemStorage');
  }

  async updateAttendanceRecord(id: string, tenantId: string, updates: Partial<AttendanceRecord>): Promise<AttendanceRecord | undefined> {
    return undefined;
  }

  async deleteAttendanceRecord(id: string, tenantId: string): Promise<boolean> {
    return false;
  }

  async deleteAttendanceRecordsByMonth(year: number, month: number, tenantId: string): Promise<number> {
    return 0;
  }

  async getAllWorkLocations(tenantId: string): Promise<WorkLocation[]> { return []; }
  async getWorkLocation(id: string, tenantId: string): Promise<WorkLocation | undefined> { return undefined; }
  async createWorkLocation(location: InsertWorkLocation & { tenantId: string }): Promise<WorkLocation> { throw new Error('Not implemented'); }
  async updateWorkLocation(id: string, location: Partial<InsertWorkLocation>, tenantId: string): Promise<WorkLocation> { throw new Error('Not implemented'); }
  async deleteWorkLocation(id: string, tenantId: string): Promise<boolean> { return false; }
  async getEmployeeWorkLocations(employeeId: string, tenantId: string): Promise<WorkLocation[]> { return []; }
  async setEmployeeWorkLocations(employeeId: string, tenantId: string, locationIds: string[]): Promise<void> {}

  async getAbsenceRecords(tenantId: string): Promise<AbsenceRecord[]> {
    return [];
  }

  async getAbsenceRecordsByEmployee(employeeId: string, tenantId: string): Promise<AbsenceRecord[]> {
    return [];
  }

  async createAbsenceRecord(record: InsertAbsenceRecord & { tenantId: string }): Promise<AbsenceRecord> {
    throw new Error("Not implemented");
  }

  async deleteAbsenceRecord(id: string, tenantId: string): Promise<boolean> {
    return false;
  }

  async getSalaryStructure(employeeId: string, tenantId: string): Promise<SalaryStructure | undefined> {
    return undefined;
  }
  async upsertSalaryStructure(data: InsertSalaryStructure): Promise<SalaryStructure> {
    throw new Error("Not implemented");
  }
  async getSalaryChildren(employeeId: string, tenantId: string): Promise<SalaryChild[]> {
    return [];
  }
  async createSalaryChild(child: InsertSalaryChild): Promise<SalaryChild> {
    throw new Error("Not implemented");
  }
  async deleteSalaryChild(id: string, tenantId: string): Promise<boolean> {
    return false;
  }
  async getSalaryCustomComponents(employeeId: string, tenantId: string): Promise<SalaryCustomComponent[]> {
    return [];
  }
  async getSalaryCustomComponentById(id: string, tenantId: string): Promise<SalaryCustomComponent | undefined> {
    return undefined;
  }
  async createSalaryCustomComponent(component: InsertSalaryCustomComponent): Promise<SalaryCustomComponent> {
    throw new Error("Not implemented");
  }
  async updateSalaryCustomComponent(id: string, data: Partial<InsertSalaryCustomComponent>, tenantId: string): Promise<SalaryCustomComponent | undefined> {
    return undefined;
  }
  async deleteSalaryCustomComponent(id: string, tenantId: string): Promise<boolean> {
    return false;
  }
  async getSalaryRevisions(employeeId: string, tenantId: string): Promise<SalaryRevision[]> {
    return [];
  }
  async createSalaryRevision(revision: InsertSalaryRevision & { tenantId: string }): Promise<SalaryRevision> {
    throw new Error("Not implemented in MemStorage");
  }
  async deleteSalaryRevision(id: string, tenantId: string): Promise<boolean> {
    return false;
  }
}

// Database storage implementation using PostgreSQL
export class DatabaseStorage implements IStorage {
  async getDefaultOrganization(): Promise<Organization> {
    const defaultOrgId = "default-org-id";
    
    // Try to get existing default organization
    const result = await db.select().from(organizations).where(eq(organizations.id, defaultOrgId)).limit(1);
    if (result.length > 0) {
      // Ensure overtime is always enabled for the default org
      if (!result[0].overtimeEnabled) {
        await db.update(organizations).set({ overtimeEnabled: true }).where(eq(organizations.id, defaultOrgId));
        return { ...result[0], overtimeEnabled: true };
      }
      return result[0];
    }
    
    // Create default organization with deterministic ID if it doesn't exist
    const defaultOrg = await db.insert(organizations).values({
      id: defaultOrgId,
      name: "Default Organization", 
      slug: "default",
      active: true,
      overtimeEnabled: true
    }).returning();
    
    return defaultOrg[0];
  }

  async getOrganizationBySlug(slug: string): Promise<Organization | undefined> {
    const result = await db.select().from(organizations).where(eq(organizations.slug, slug)).limit(1);
    return result[0];
  }

  async getAllOrganizations(): Promise<Organization[]> {
    return await db.select().from(organizations);
  }

  async getAllOrganizationsWithAdmins(): Promise<(Organization & { admins: { email: string; name: string }[] })[]> {
    const allOrgs = await db.select().from(organizations);
    const adminUsers = await db.select({
      tenantId: users.tenantId,
      email: users.email,
      name: users.name,
      role: users.role,
    }).from(users).where(
      or(eq(users.role, 'admin'), eq(users.role, 'super_admin'))
    );
    
    return allOrgs.map(org => ({
      ...org,
      admins: adminUsers
        .filter(u => u.tenantId === org.id)
        .map(u => ({ email: u.email, name: u.name }))
    }));
  }

  async getOrganizationById(id: string): Promise<Organization | undefined> {
    const result = await db.select().from(organizations).where(eq(organizations.id, id)).limit(1);
    return result[0];
  }

  async createOrganization(org: InsertOrganization): Promise<Organization> {
    const result = await db.insert(organizations).values(org).returning();
    return result[0];
  }

  async updateOrganization(id: string, org: Partial<InsertOrganization>): Promise<Organization | undefined> {
    const result = await db.update(organizations).set(org).where(eq(organizations.id, id)).returning();
    return result[0];
  }

  async deleteOrganization(id: string): Promise<boolean> {
    const result = await db.delete(organizations).where(eq(organizations.id, id)).returning();
    return result.length > 0;
  }

  async getUserCount(tenantId: string): Promise<number> {
    const result = await db.select().from(users).where(eq(users.tenantId, tenantId));
    return result.length;
  }

  // User management methods
  async getUserByEmail(email: string, tenantId: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(and(eq(users.email, email), eq(users.tenantId, tenantId))).limit(1);
    return result[0];
  }

  async getUserByEmailAcrossOrgs(email: string): Promise<(User & { organization: Organization })[]> {
    const result = await db
      .select({
        id: users.id,
        tenantId: users.tenantId,
        email: users.email,
        name: users.name,
        role: users.role,
        employeeId: users.employeeId,
        active: users.active,
        createdAt: users.createdAt,
        lastLoginAt: users.lastLoginAt,
        organization: organizations,
      })
      .from(users)
      .innerJoin(organizations, eq(users.tenantId, organizations.id))
      .where(eq(users.email, email));
    
    return result.map(r => ({
      id: r.id,
      tenantId: r.tenantId,
      email: r.email,
      name: r.name,
      role: r.role,
      employeeId: r.employeeId,
      active: r.active,
      createdAt: r.createdAt,
      lastLoginAt: r.lastLoginAt,
      organization: r.organization,
    }));
  }

  async getUserById(id: string, tenantId: string): Promise<User | undefined> {
    const result = await db.select().from(users).where(and(eq(users.id, id), eq(users.tenantId, tenantId))).limit(1);
    return result[0];
  }

  async getAllUsers(tenantId: string): Promise<User[]> {
    return await db.select().from(users).where(eq(users.tenantId, tenantId));
  }

  async createUser(user: InsertUser & { tenantId: string }): Promise<User> {
    const result = await db.insert(users).values(user).returning();
    return result[0];
  }

  async updateUser(id: string, user: Partial<InsertUser>, tenantId: string): Promise<User | undefined> {
    const result = await db.update(users).set(user).where(and(eq(users.id, id), eq(users.tenantId, tenantId))).returning();
    return result[0];
  }

  async updateUserRole(id: string, role: string, tenantId: string): Promise<User | undefined> {
    const result = await db.update(users).set({ role }).where(and(eq(users.id, id), eq(users.tenantId, tenantId))).returning();
    return result[0];
  }

  async updateUserEmployeeId(id: string, employeeId: string | null, tenantId: string): Promise<User | undefined> {
    const result = await db.update(users).set({ employeeId }).where(and(eq(users.id, id), eq(users.tenantId, tenantId))).returning();
    return result[0];
  }

  async updateLastLogin(id: string, tenantId: string): Promise<void> {
    await db.update(users).set({ lastLoginAt: new Date() }).where(and(eq(users.id, id), eq(users.tenantId, tenantId)));
  }

  async getAllEmployees(tenantId: string): Promise<Employee[]> {
    return await db.select().from(employees).where(eq(employees.tenantId, tenantId));
  }

  async getEmployee(id: string, tenantId: string): Promise<Employee | undefined> {
    const result = await db.select().from(employees).where(and(eq(employees.id, id), eq(employees.tenantId, tenantId))).limit(1);
    return result[0];
  }

  async getEmployeeByEmail(email: string, tenantId: string): Promise<Employee | undefined> {
    if (!email?.trim()) return undefined;
    const result = await db.select().from(employees).where(and(eq(employees.email, email), eq(employees.tenantId, tenantId))).limit(1);
    return result[0];
  }

  async createEmployee(employee: InsertEmployee & { tenantId: string }): Promise<Employee> {
    const result = await db.insert(employees).values(employee).returning();
    return result[0];
  }

  async updateEmployee(id: string, employee: Partial<InsertEmployee>, tenantId: string): Promise<Employee | undefined> {
    const result = await db.update(employees).set(employee).where(and(eq(employees.id, id), eq(employees.tenantId, tenantId))).returning();
    return result[0];
  }

  async toggleEmployeeActive(id: string, tenantId: string): Promise<Employee | undefined> {
    const employee = await this.getEmployee(id, tenantId);
    if (!employee) return undefined;
    
    const result = await db.update(employees)
      .set({ active: !employee.active })
      .where(and(eq(employees.id, id), eq(employees.tenantId, tenantId)))
      .returning();
    return result[0];
  }

  async deleteEmployee(id: string, tenantId: string): Promise<boolean> {
    // Verify employee exists in this tenant
    const existing = await db.select().from(employees).where(and(eq(employees.id, id), eq(employees.tenantId, tenantId))).limit(1);
    if (existing.length === 0) return false;

    // Cascade-delete all related records in dependency order
    await db.delete(loanTransactions).where(and(eq(loanTransactions.employeeId, id), eq(loanTransactions.tenantId, tenantId)));
    await db.delete(loanAccounts).where(and(eq(loanAccounts.employeeId, id), eq(loanAccounts.tenantId, tenantId)));
    await db.delete(leaveRequests).where(and(eq(leaveRequests.employeeId, id), eq(leaveRequests.tenantId, tenantId)));
    await db.delete(overtimeEntries).where(and(eq(overtimeEntries.employeeId, id), eq(overtimeEntries.tenantId, tenantId)));
    await db.delete(lateAttendance).where(and(eq(lateAttendance.employeeId, id), eq(lateAttendance.tenantId, tenantId)));
    await db.delete(penalties).where(and(eq(penalties.employeeId, id), eq(penalties.tenantId, tenantId)));
    await db.delete(attendanceRecords).where(and(eq(attendanceRecords.employeeId, id), eq(attendanceRecords.tenantId, tenantId)));
    await db.delete(absenceRecords).where(and(eq(absenceRecords.employeeId, id), eq(absenceRecords.tenantId, tenantId)));
    await db.delete(employeeWorkLocations).where(and(eq(employeeWorkLocations.employeeId, id), eq(employeeWorkLocations.tenantId, tenantId)));
    await db.delete(salaryChildren).where(and(eq(salaryChildren.employeeId, id), eq(salaryChildren.tenantId, tenantId)));
    await db.delete(salaryCustomComponents).where(and(eq(salaryCustomComponents.employeeId, id), eq(salaryCustomComponents.tenantId, tenantId)));
    await db.delete(salaryRevisions).where(and(eq(salaryRevisions.employeeId, id), eq(salaryRevisions.tenantId, tenantId)));
    await db.delete(salaryStructures).where(and(eq(salaryStructures.employeeId, id), eq(salaryStructures.tenantId, tenantId)));

    // Unlink any user account tied to this employee (don't delete the user, just sever the link)
    await db.update(users).set({ employeeId: null }).where(and(eq(users.employeeId, id), eq(users.tenantId, tenantId)));

    // Finally delete the employee
    const result = await db.delete(employees).where(and(eq(employees.id, id), eq(employees.tenantId, tenantId))).returning();
    return result.length > 0;
  }

  async getLeaveRequestsByEmployee(employeeId: string, tenantId: string, year?: number): Promise<LeaveRequest[]> {
    if (year) {
      // Also fetch previous fiscal year records to catch cross-year leaves (e.g. mid-March to mid-April)
      const [currentYearRecords, prevYearRecords] = await Promise.all([
        db.select().from(leaveRequests).where(and(eq(leaveRequests.employeeId, employeeId), eq(leaveRequests.tenantId, tenantId), eq(leaveRequests.year, year))),
        db.select().from(leaveRequests).where(and(eq(leaveRequests.employeeId, employeeId), eq(leaveRequests.tenantId, tenantId), eq(leaveRequests.year, year - 1))),
      ]);
      const carryOver = prevYearRecords.filter(r => leaveEndDateInFiscalYear(r.endDate, year));
      return [...currentYearRecords, ...carryOver];
    }
    return await db.select().from(leaveRequests).where(and(eq(leaveRequests.employeeId, employeeId), eq(leaveRequests.tenantId, tenantId)));
  }

  async getAllLeaveRequests(tenantId: string, status?: string): Promise<LeaveRequest[]> {
    if (status) {
      return await db.select().from(leaveRequests).where(and(eq(leaveRequests.tenantId, tenantId), eq(leaveRequests.status, status)));
    }
    return await db.select().from(leaveRequests).where(eq(leaveRequests.tenantId, tenantId));
  }

  async getLeaveRequest(id: string, tenantId: string): Promise<LeaveRequest | undefined> {
    const result = await db.select().from(leaveRequests).where(and(eq(leaveRequests.id, id), eq(leaveRequests.tenantId, tenantId))).limit(1);
    return result[0];
  }

  async createLeaveRequest(request: InsertLeaveRequest & { tenantId: string }): Promise<LeaveRequest> {
    const result = await db.insert(leaveRequests).values(request).returning();
    return result[0];
  }

  async updateLeaveRequest(id: string, request: Partial<InsertLeaveRequest>, tenantId: string): Promise<LeaveRequest | undefined> {
    const result = await db.update(leaveRequests).set(request).where(and(eq(leaveRequests.id, id), eq(leaveRequests.tenantId, tenantId))).returning();
    return result[0];
  }

  async deleteLeaveRequest(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(leaveRequests).where(and(eq(leaveRequests.id, id), eq(leaveRequests.tenantId, tenantId))).returning();
    return result.length > 0;
  }

  async getDashboardStats(tenantId: string): Promise<{
    totalEmployees: number;
    onLeaveToday: number;
    excessLeaveCount: number;
    totalDeductions: number;
  }> {
    const totalEmployees = (await db.select().from(employees).where(eq(employees.tenantId, tenantId))).length;
    
    // Count approved leave requests for today's date
    const today = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: '2-digit', year: 'numeric' });
    const todayRequests = await db.select().from(leaveRequests).where(
      and(
        eq(leaveRequests.tenantId, tenantId),
        eq(leaveRequests.status, "approved")
      )
    );
    
    // Count those on leave today (simplified)
    const onLeaveToday = todayRequests.filter(req => {
      // Check if today falls between start and end date
      try {
        return this.isDateInRange(today, req.startDate, req.endDate);
      } catch (e) {
        return false;
      }
    }).length;
    
    // Calculate excess leave and total deductions for all employees
    const allEmployees = await db.select().from(employees).where(eq(employees.tenantId, tenantId));
    let excessLeaveCount = 0;
    let totalDeductions = 0;
    
    for (const employee of allEmployees) {
      try {
        const balance = await this.getEmployeeLeaveBalance(employee.id, tenantId);
        if (balance.excessLeave > 0) {
          excessLeaveCount++;
        }
        totalDeductions += balance.deductionAmount;
      } catch (error) {
        console.warn(`Failed to calculate leave balance for employee ${employee.id}:`, error);
      }
    }

    return {
      totalEmployees,
      onLeaveToday,
      excessLeaveCount,
      totalDeductions: Math.round(totalDeductions), // Round to nearest rupee
    };
  }
  
  // Helper method for date range checking
  private isDateInRange(date: string, startDate: string, endDate: string): boolean {
    const parseDate = (dateStr: string): Date => {
      // Handle both DD/MM/YYYY and DD-MM-YYYY formats
      const separator = dateStr.includes('/') ? '/' : '-';
      const [day, month, year] = dateStr.split(separator);
      return new Date(parseInt(year), parseInt(month) - 1, parseInt(day));
    };
    
    try {
      const targetDate = parseDate(date);
      const start = parseDate(startDate);
      const end = parseDate(endDate);
      
      return targetDate >= start && targetDate <= end;
    } catch (e) {
      return false;
    }
  }

  async getEmployeeLeaveBalance(employeeId: string, tenantId: string, fiscalYear?: number): Promise<{
    allowableLeave: number;
    usedLeave: number;
    remainingLeave: number;
    excessLeave: number;
    deductionAmount: number;
    dailySalary: number;
    carryForward: number;
    fiscalYear: number;
    penaltyDays: number;
  }> {
    const employee = await this.getEmployee(employeeId, tenantId);
    if (!employee) {
      throw new Error('Employee not found');
    }
    
    const { getCurrentFiscalYear, ANNUAL_LEAVE_ENTITLEMENT, getFiscalYearFromDateString, getSettledFiscalYearClosingBalance } = await import('@shared/leave-utils');
    const requestedFiscalYear = fiscalYear || getCurrentFiscalYear();
    
    // Fetch ALL leave requests for this employee to calculate cumulative carry-forward
    const allLeaveRequests = await this.getLeaveRequestsByEmployee(employeeId, tenantId);
    const approvedRequests = allLeaveRequests.filter(req => req.status === 'approved');
    
    // Fetch absence records for this employee
    const allAbsenceRecords = await this.getAbsenceRecordsByEmployee(employeeId, tenantId);
    
    // Group leave requests by fiscal year (using the year column which stores fiscal year)
    // Formula: sanctioned days + overstay penalty + intimation penalty
    // (NOT actual days - that would double count the overstay)
    const leaveByFiscalYear = new Map<number, number>();
    const penaltiesByFiscalYear = new Map<number, number>();
    for (const req of approvedRequests) {
      const fy = req.year; // year column now represents fiscal year
      // Use sanctioned days (NOT actual days - to avoid double counting overstay)
      let sanctionedDays = calculateLeaveDays(req.startDate, req.endDate);
      // Add penalty days (overstay penalty + intimation penalty)
      const penaltyDays = (req.overstayPenaltyDays || 0) + (req.intimationPenaltyDays || 0);
      leaveByFiscalYear.set(fy, (leaveByFiscalYear.get(fy) || 0) + sanctionedDays + penaltyDays);
      penaltiesByFiscalYear.set(fy, (penaltiesByFiscalYear.get(fy) || 0) + penaltyDays);
    }
    
    // Add absence records to leave calculation
    // Each absence counts as 1 day, or 2 days if without intimation
    for (const absence of allAbsenceRecords) {
      const fy = getFiscalYearFromDateString(absence.date);
      // If absence without intimation, it counts as 2x (1 for absence + 1 penalty)
      const absenceDays = absence.absenceType === 'without_intimation' ? 2 : 1;
      leaveByFiscalYear.set(fy, (leaveByFiscalYear.get(fy) || 0) + absenceDays);
      // Track penalty days separately for without_intimation absences
      if (absence.absenceType === 'without_intimation') {
        penaltiesByFiscalYear.set(fy, (penaltiesByFiscalYear.get(fy) || 0) + 1);
      }
    }
    
    // Determine the starting fiscal year from earliest leave record only
    // We only calculate carry-forward from years with actual leave data
    const leaveYears = Array.from(leaveByFiscalYear.keys()).filter(fy => fy < requestedFiscalYear);
    const earliestLeaveYear = leaveYears.length > 0 ? Math.min(...leaveYears) : requestedFiscalYear;
    
    // Calculate cumulative carry-forward from years with leave records (including gap years between them)
    let carryForward = 0;
    for (let fy = earliestLeaveYear; fy < requestedFiscalYear; fy++) {
      const settled = getSettledFiscalYearClosingBalance(tenantId, employeeId, fy);
      if (settled !== undefined) {
        carryForward = settled;
        continue;
      }
      const usedInYear = leaveByFiscalYear.get(fy) || 0;
      const allowableInYear = ANNUAL_LEAVE_ENTITLEMENT + carryForward;
      carryForward = allowableInYear - usedInYear; // Remaining from this year becomes next year's carry-forward
    }
    
    // Calculate balance for the requested fiscal year
    const usedLeave = leaveByFiscalYear.get(requestedFiscalYear) || 0;
    const allowableLeave = ANNUAL_LEAVE_ENTITLEMENT + carryForward; // Fresh entitlement + carry forward
    const settledClosing = getSettledFiscalYearClosingBalance(tenantId, employeeId, requestedFiscalYear);
    const remainingLeave = settledClosing !== undefined ? settledClosing : allowableLeave - usedLeave; // Can be negative
    const excessLeave = Math.max(0, -remainingLeave); // Excess is when remaining goes negative
    
    // Calculate daily salary (26 working days per month)
    const dailySalary = employee.grossMonthlySalary / 26;
    const deductionAmount = excessLeave * dailySalary;
    
    // Get penalty days for this fiscal year
    const penaltyDays = penaltiesByFiscalYear.get(requestedFiscalYear) || 0;
    
    return {
      allowableLeave,
      usedLeave,
      remainingLeave,
      excessLeave,
      deductionAmount,
      dailySalary,
      carryForward,
      fiscalYear: requestedFiscalYear,
      penaltyDays,
    };
  }

  // Overtime methods implementation
  async getOvertimeEntries(tenantId: string, employeeId?: string): Promise<OvertimeEntry[]> {
    if (employeeId) {
      return await db.select().from(overtimeEntries).where(
        and(
          eq(overtimeEntries.tenantId, tenantId),
          eq(overtimeEntries.employeeId, employeeId)
        )
      );
    }
    return await db.select().from(overtimeEntries).where(eq(overtimeEntries.tenantId, tenantId));
  }

  async getOvertimeEntry(id: string, tenantId: string): Promise<OvertimeEntry | undefined> {
    const results = await db.select().from(overtimeEntries).where(
      and(
        eq(overtimeEntries.id, id),
        eq(overtimeEntries.tenantId, tenantId)
      )
    );
    return results[0];
  }

  async createOvertimeEntry(entry: InsertOvertimeEntry & { tenantId: string }): Promise<OvertimeEntry> {
    // Get employee to fetch overtime rate
    const employee = await this.getEmployee(entry.employeeId, entry.tenantId);
    if (!employee) {
      throw new Error('Employee not found');
    }

    const startTime = entry.startTime || "18:00";
    const endTime = entry.endTime;
    
    const [sh, sm] = startTime.split(':').map(Number);
    const [eh, em] = endTime.split(':').map(Number);
    const startMinutes = sh * 60 + sm;
    let endMinutes = eh * 60 + em;
    // Handle cross-midnight shifts: if end is before start (e.g. 18:00→01:30), add 24h
    if (endMinutes <= startMinutes) {
      endMinutes += 24 * 60;
    }
    
    const hoursWorked = Math.round(((endMinutes - startMinutes) / 60) * 100) / 100;
    const hourlyRate = (employee.grossMonthlySalary || 0) / 200;
    const amount = Math.round(hoursWorked * hourlyRate * 100) / 100;

    const newEntry = {
      ...entry,
      startTime,
      hoursWorked,
      amount,
    };

    const results = await db.insert(overtimeEntries).values(newEntry).returning();
    return results[0];
  }

  async deleteOvertimeEntry(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(overtimeEntries).where(
      and(
        eq(overtimeEntries.id, id),
        eq(overtimeEntries.tenantId, tenantId)
      )
    );
    return result.rowCount ? result.rowCount > 0 : false;
  }

  async getOvertimeMonthlySummary(tenantId: string, employeeId: string, month: string, year: string): Promise<OvertimeMonthlySummary> {
    const employee = await this.getEmployee(employeeId, tenantId);
    if (!employee) {
      throw new Error('Employee not found');
    }

    // Get all overtime entries for the specified month/year
    const allEntries = await this.getOvertimeEntries(tenantId, employeeId);
    
    // Filter entries for the specified month/year (date format: DD/MM/YYYY)
    const monthlyEntries = allEntries.filter(entry => {
      const [day, entryMonth, entryYear] = entry.date.split('/');
      return entryMonth === month && entryYear === year;
    });

    // Calculate totals
    const totalHours = monthlyEntries.reduce((sum, entry) => sum + entry.hoursWorked, 0);
    const totalAmount = monthlyEntries.reduce((sum, entry) => sum + entry.amount, 0);

    return {
      employeeId,
      employeeName: employee.name,
      month: `${month}/${year}`,
      totalHours: Math.round(totalHours * 100) / 100, // Round to 2 decimal places
      totalAmount: Math.round(totalAmount * 100) / 100, // Round to 2 decimal places
      entries: monthlyEntries,
    };
  }

  // Helper method to calculate hours worked from time strings
  private calculateHoursWorked(startTime: string, endTime: string): number {
    const [startHour, startMinute] = startTime.split(':').map(Number);
    const [endHour, endMinute] = endTime.split(':').map(Number);
    
    const startMinutes = startHour * 60 + startMinute;
    const endMinutes = endHour * 60 + endMinute;
    
    let totalMinutes = endMinutes - startMinutes;
    
    // Handle case where end time is before start time (crosses midnight)
    if (totalMinutes < 0) {
      totalMinutes += 24 * 60;
    }
    
    return Math.round((totalMinutes / 60) * 100) / 100; // Round to 2 decimal places
  }

  // Loan and advance methods
  async getLoanAccount(employeeId: string, tenantId: string): Promise<LoanAccount | undefined> {
    const result = await db.select()
      .from(loanAccounts)
      .where(and(eq(loanAccounts.employeeId, employeeId), eq(loanAccounts.tenantId, tenantId)))
      .limit(1);
    return result[0];
  }

  async createLoanAccount(account: InsertLoanAccount & { tenantId: string }): Promise<LoanAccount> {
    const newAccount = {
      ...account,
      currentBalance: 0, // Start at 0, let the opening_balance transaction set the correct balance
    };
    const result = await db.insert(loanAccounts).values(newAccount).returning();
    
    // Create opening balance transaction (this will set currentBalance to openingBalance)
    await this.createLoanTransaction({
      employeeId: account.employeeId,
      tenantId: account.tenantId,
      date: account.openingBalanceDate,
      type: 'opening_balance',
      amount: account.openingBalance,
      description: 'Opening balance',
    });
    
    return result[0];
  }

  async updateLoanAccount(employeeId: string, account: Partial<InsertLoanAccount> & { currentBalance?: number }, tenantId: string): Promise<LoanAccount | undefined> {
    const result = await db.update(loanAccounts)
      .set({
        ...account,
        updatedAt: new Date(),
      })
      .where(and(eq(loanAccounts.employeeId, employeeId), eq(loanAccounts.tenantId, tenantId)))
      .returning();
    return result[0];
  }

  async getLoanTransactions(employeeId: string, tenantId: string): Promise<LoanTransaction[]> {
    return await db.select()
      .from(loanTransactions)
      .where(and(eq(loanTransactions.employeeId, employeeId), eq(loanTransactions.tenantId, tenantId)))
      .orderBy(loanTransactions.createdAt);
  }

  async createLoanTransaction(transaction: InsertLoanTransaction & { tenantId: string }): Promise<LoanTransaction> {
    // Get current account
    const account = await this.getLoanAccount(transaction.employeeId, transaction.tenantId);
    if (!account) {
      throw new Error('Loan account not found');
    }

    // Calculate new balance
    const balanceAfter = account.currentBalance + transaction.amount;

    const newTransaction = {
      ...transaction,
      balanceAfter,
    };

    // Insert transaction
    const result = await db.insert(loanTransactions).values(newTransaction).returning();

    // Update account balance
    await this.updateLoanAccount(transaction.employeeId, { currentBalance: balanceAfter }, transaction.tenantId);

    return result[0];
  }

  async deleteLoanTransaction(transactionId: string, tenantId: string): Promise<boolean> {
    const txn = await db.select().from(loanTransactions)
      .where(and(eq(loanTransactions.id, transactionId), eq(loanTransactions.tenantId, tenantId)));
    if (txn.length === 0) return false;

    const transaction = txn[0];
    await db.delete(loanTransactions)
      .where(and(eq(loanTransactions.id, transactionId), eq(loanTransactions.tenantId, tenantId)));

    const account = await this.getLoanAccount(transaction.employeeId, tenantId);
    if (account) {
      await this.updateLoanAccount(transaction.employeeId, {
        currentBalance: account.currentBalance - transaction.amount,
      }, tenantId);
    }

    return true;
  }

  async getAllLoanAccounts(tenantId: string): Promise<LoanAccount[]> {
    return await db.select()
      .from(loanAccounts)
      .where(eq(loanAccounts.tenantId, tenantId));
  }

  // Late attendance methods
  async getLateAttendanceRecords(tenantId: string, employeeId?: string): Promise<LateAttendance[]> {
    if (employeeId) {
      return await db.select()
        .from(lateAttendance)
        .where(and(eq(lateAttendance.tenantId, tenantId), eq(lateAttendance.employeeId, employeeId)))
        .orderBy(lateAttendance.createdAt);
    }
    return await db.select()
      .from(lateAttendance)
      .where(eq(lateAttendance.tenantId, tenantId))
      .orderBy(lateAttendance.createdAt);
  }

  async getLateAttendanceRecord(id: string, tenantId: string): Promise<LateAttendance | undefined> {
    const result = await db.select()
      .from(lateAttendance)
      .where(and(eq(lateAttendance.id, id), eq(lateAttendance.tenantId, tenantId)))
      .limit(1);
    return result[0];
  }

  async createLateAttendance(record: InsertLateAttendance & { tenantId: string }): Promise<LateAttendance> {
    // Calculate late minutes from scheduled and actual time
    const [schedHour, schedMin] = record.scheduledTime.split(':').map(Number);
    const [actualHour, actualMin] = record.actualTime.split(':').map(Number);
    const scheduledMinutes = schedHour * 60 + schedMin;
    const actualMinutes = actualHour * 60 + actualMin;
    const lateMinutes = Math.max(0, actualMinutes - scheduledMinutes);

    // Deduction = lateMinutes × hourlyRate (grossMonthlySalary / 200)
    const employee = await this.getEmployee(record.employeeId, record.tenantId);
    const hourlyRate = (employee?.grossMonthlySalary || 0) / 200;
    const deductionAmount = Math.round((lateMinutes / 60) * hourlyRate * 100) / 100;

    const result = await db.insert(lateAttendance).values({
      ...record,
      lateMinutes,
      deductionAmount,
    }).returning();
    return result[0];
  }

  async deleteLateAttendance(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(lateAttendance)
      .where(and(eq(lateAttendance.id, id), eq(lateAttendance.tenantId, tenantId)))
      .returning();
    return result.length > 0;
  }

  // Helper: Get all months between opening date and now that need deductions
  private getMissingDeductionMonths(openingDateStr: string, existingTransactions: LoanTransaction[]): { month: number; year: number; dateStr: string; monthYear: string }[] {
    // Parse opening date (format: DD/MM/YYYY or DD-MMM-YYYY)
    let openingDate: Date;
    if (openingDateStr.includes('-')) {
      // DD-MMM-YYYY format
      const parts = openingDateStr.split('-');
      const monthNames: Record<string, number> = {
        'Jan': 0, 'Feb': 1, 'Mar': 2, 'Apr': 3, 'May': 4, 'Jun': 5,
        'Jul': 6, 'Aug': 7, 'Sep': 8, 'Oct': 9, 'Nov': 10, 'Dec': 11
      };
      openingDate = new Date(parseInt(parts[2]), monthNames[parts[1]] || 0, parseInt(parts[0]));
    } else {
      // DD/MM/YYYY format
      const parts = openingDateStr.split('/');
      openingDate = new Date(parseInt(parts[2]), parseInt(parts[1]) - 1, parseInt(parts[0]));
    }
    
    const now = new Date();
    const missingMonths: { month: number; year: number; dateStr: string; monthYear: string }[] = [];
    
    // Get set of already processed months
    const processedMonths = new Set<string>();
    for (const txn of existingTransactions) {
      if (txn.type === 'monthly_deduction' && txn.description) {
        // Extract MM/YYYY from description "Monthly deduction for MM/YYYY"
        const match = txn.description.match(/(\d{2})\/(\d{4})/);
        if (match) {
          processedMonths.add(`${match[1]}/${match[2]}`);
        }
      }
    }
    
    // Start from the month AFTER the opening date (first full month)
    let currentMonth = openingDate.getMonth();
    let currentYear = openingDate.getFullYear();
    
    // Move to next month after opening
    currentMonth++;
    if (currentMonth > 11) {
      currentMonth = 0;
      currentYear++;
    }
    
    // Iterate through all months up to and including current month
    while (currentYear < now.getFullYear() || 
           (currentYear === now.getFullYear() && currentMonth <= now.getMonth())) {
      const monthYear = `${String(currentMonth + 1).padStart(2, '0')}/${currentYear}`;
      
      if (!processedMonths.has(monthYear)) {
        missingMonths.push({
          month: currentMonth,
          year: currentYear,
          dateStr: `01/${String(currentMonth + 1).padStart(2, '0')}/${currentYear}`,
          monthYear
        });
      }
      
      // Move to next month
      currentMonth++;
      if (currentMonth > 11) {
        currentMonth = 0;
        currentYear++;
      }
    }
    
    return missingMonths;
  }

  // Process monthly deductions for all loan accounts in a tenant (includes catch-up for missed months)
  async processMonthlyDeductions(tenantId: string): Promise<{ processed: number; errors: string[] }> {
    const accounts = await this.getAllLoanAccounts(tenantId);
    let processed = 0;
    const errors: string[] = [];
    
    for (const account of accounts) {
      // Skip accounts with no monthly deduction
      if (!account.monthlyDeduction || account.monthlyDeduction <= 0) {
        continue;
      }
      
      // Skip accounts with zero or negative balance
      if (account.currentBalance <= 0) {
        continue;
      }
      
      try {
        // Get existing transactions and find all missing months
        const existingTransactions = await this.getLoanTransactions(account.employeeId, tenantId);
        const missingMonths = this.getMissingDeductionMonths(account.openingBalanceDate, existingTransactions);
        
        // Apply deductions for all missing months (in chronological order)
        for (const monthInfo of missingMonths) {
          // Re-fetch current balance before each deduction
          const currentAccount = await this.getLoanAccount(account.employeeId, tenantId);
          if (!currentAccount || currentAccount.currentBalance <= 0) {
            break; // Stop if balance is depleted
          }
          
          // Calculate deduction amount (don't deduct more than the remaining balance)
          const deductionAmount = Math.min(account.monthlyDeduction, currentAccount.currentBalance);
          
          // Create the deduction transaction (negative amount to reduce balance)
          await this.createLoanTransaction({
            employeeId: account.employeeId,
            tenantId: tenantId,
            date: monthInfo.dateStr,
            type: 'monthly_deduction',
            amount: -deductionAmount,
            description: `Monthly deduction for ${monthInfo.monthYear}`,
          });
          
          processed++;
        }
      } catch (error) {
        errors.push(`Error processing deduction for employee ${account.employeeId}: ${error}`);
      }
    }
    
    return { processed, errors };
  }

  // Get all loan accounts across all tenants (for system-wide monthly processing)
  async getAllLoanAccountsAllTenants(): Promise<LoanAccount[]> {
    return await db.select().from(loanAccounts);
  }

  // Dog walk methods
  async getDogWalks(tenantId: string, status?: string): Promise<DogWalk[]> {
    if (status) {
      return await db.select()
        .from(dogWalks)
        .where(and(eq(dogWalks.tenantId, tenantId), eq(dogWalks.status, status)))
        .orderBy(desc(dogWalks.createdAt));
    }
    return await db.select()
      .from(dogWalks)
      .where(eq(dogWalks.tenantId, tenantId))
      .orderBy(desc(dogWalks.createdAt));
  }

  async getPendingDogWalks(tenantId: string): Promise<DogWalk[]> {
    return this.getDogWalks(tenantId, 'pending');
  }

  async getApprovedDogWalks(tenantId: string): Promise<DogWalk[]> {
    return this.getDogWalks(tenantId, 'approved');
  }

  async createDogWalk(walk: InsertDogWalk & { tenantId: string; createdByUserId?: string }): Promise<DogWalk> {
    const [result] = await db.insert(dogWalks).values(walk).returning();
    return result;
  }

  async approveDogWalk(id: string, tenantId: string): Promise<DogWalk | null> {
    const [result] = await db.update(dogWalks)
      .set({ status: 'approved' })
      .where(and(eq(dogWalks.id, id), eq(dogWalks.tenantId, tenantId)))
      .returning();
    return result || null;
  }

  async updateDogWalk(id: string, tenantId: string, data: { date?: string; dogwalker?: string; walkTime?: string | null; notes?: string | null }): Promise<DogWalk | null> {
    const [result] = await db.update(dogWalks)
      .set(data)
      .where(and(eq(dogWalks.id, id), eq(dogWalks.tenantId, tenantId)))
      .returning();
    return result || null;
  }

  async deleteDogWalk(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(dogWalks)
      .where(and(eq(dogWalks.id, id), eq(dogWalks.tenantId, tenantId)))
      .returning();
    return result.length > 0;
  }

  async getDogWalkMonthlySummaries(tenantId: string): Promise<DogWalkMonthlySummary[]> {
    const walks = await this.getApprovedDogWalks(tenantId);
    
    // Group walks by month (MM/YYYY format)
    const monthlyData = new Map<string, { deepak: number; karu: number }>();
    
    for (const walk of walks) {
      // Parse date from DD/MM/YYYY format
      const parts = walk.date.split('/');
      if (parts.length !== 3) continue;
      
      const monthYear = `${parts[1]}/${parts[2]}`; // MM/YYYY
      
      if (!monthlyData.has(monthYear)) {
        monthlyData.set(monthYear, { deepak: 0, karu: 0 });
      }
      
      const data = monthlyData.get(monthYear)!;
      if (walk.dogwalker === "Deepak Thakur") {
        data.deepak++;
      } else if (walk.dogwalker === "Karu Yadav") {
        data.karu++;
      }
    }
    
    // Convert to array and sort by date (newest first)
    const summaries: DogWalkMonthlySummary[] = [];
    for (const [month, data] of monthlyData.entries()) {
      summaries.push({
        month,
        deepakThakurCount: data.deepak,
        karuYadavCount: data.karu,
        totalWalks: data.deepak + data.karu,
      });
    }
    
    // Sort by year and month descending
    summaries.sort((a, b) => {
      const [aMonth, aYear] = a.month.split('/').map(Number);
      const [bMonth, bYear] = b.month.split('/').map(Number);
      if (aYear !== bYear) return bYear - aYear;
      return bMonth - aMonth;
    });
    
    return summaries;
  }

  async getWalksWithExpiredPhotos(daysAfterApproval: number): Promise<DogWalk[]> {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - daysAfterApproval);
    
    // Find approved walks with photos where createdAt is older than cutoff
    const walks = await db.select()
      .from(dogWalks)
      .where(
        and(
          eq(dogWalks.status, 'approved'),
          isNotNull(dogWalks.photoUrl),
          lt(dogWalks.createdAt, cutoffDate)
        )
      );
    
    return walks;
  }

  async clearDogWalkPhoto(id: string, tenantId: string): Promise<boolean> {
    const [result] = await db.update(dogWalks)
      .set({ 
        photoUrl: null, 
        photoUploadedAt: null, 
        photoTakenAt: null,
        photoLatitude: null,
        photoLongitude: null
      })
      .where(and(eq(dogWalks.id, id), eq(dogWalks.tenantId, tenantId)))
      .returning();
    return !!result;
  }

  async getAuditLogs(tenantId: string, limit: number = 100): Promise<AuditLog[]> {
    return await db.select()
      .from(auditLogs)
      .where(eq(auditLogs.tenantId, tenantId))
      .orderBy(desc(auditLogs.createdAt))
      .limit(limit);
  }

  async createAuditLog(log: InsertAuditLog & { tenantId: string }): Promise<AuditLog> {
    const [result] = await db.insert(auditLogs).values({
      tenantId: log.tenantId,
      userId: log.userId,
      userName: log.userName,
      action: log.action,
      entityType: log.entityType,
      entityId: log.entityId || null,
      entityName: log.entityName || null,
      details: log.details || null,
    }).returning();
    return result;
  }

  // Penalty methods
  async getPenalties(tenantId: string): Promise<Penalty[]> {
    return db.select()
      .from(penalties)
      .where(eq(penalties.tenantId, tenantId))
      .orderBy(desc(penalties.createdAt));
  }

  async getPenaltiesByEmployee(employeeId: string, tenantId: string): Promise<Penalty[]> {
    return db.select()
      .from(penalties)
      .where(and(eq(penalties.employeeId, employeeId), eq(penalties.tenantId, tenantId)))
      .orderBy(desc(penalties.createdAt));
  }

  async createPenalty(penalty: InsertPenalty & { tenantId: string }): Promise<Penalty> {
    const [result] = await db.insert(penalties).values({
      tenantId: penalty.tenantId,
      employeeId: penalty.employeeId,
      penaltyType: penalty.penaltyType,
      penaltyDate: penalty.penaltyDate,
      originalLeaveEndDate: penalty.originalLeaveEndDate || null,
      actualReturnDate: penalty.actualReturnDate || null,
      overstayDays: penalty.overstayDays || null,
      penaltyDays: penalty.penaltyDays,
      notes: penalty.notes || null,
    }).returning();
    return result;
  }

  async deletePenalty(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(penalties)
      .where(and(eq(penalties.id, id), eq(penalties.tenantId, tenantId)));
    return (result.rowCount ?? 0) > 0;
  }

  async getAttendanceRecords(tenantId: string): Promise<AttendanceRecord[]> {
    return db.select()
      .from(attendanceRecords)
      .where(eq(attendanceRecords.tenantId, tenantId))
      .orderBy(desc(attendanceRecords.timestamp));
  }

  async getAttendanceRecord(id: string, tenantId: string): Promise<AttendanceRecord | undefined> {
    const [record] = await db.select()
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.id, id), eq(attendanceRecords.tenantId, tenantId)));
    return record;
  }

  async getAttendanceRecordsByEmployee(employeeId: string, tenantId: string): Promise<AttendanceRecord[]> {
    return db.select()
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.employeeId, employeeId), eq(attendanceRecords.tenantId, tenantId)))
      .orderBy(desc(attendanceRecords.timestamp));
  }

  async createAttendanceRecord(record: InsertAttendanceRecord & { tenantId: string; dolphinDetected?: boolean; approvalStatus?: string; customTimestamp?: string }): Promise<AttendanceRecord> {
    const [result] = await db.insert(attendanceRecords).values({
      tenantId: record.tenantId,
      employeeId: record.employeeId,
      clockType: record.clockType,
      photoUrl: record.photoUrl,
      latitude: record.latitude || null,
      longitude: record.longitude || null,
      notes: record.notes || null,
      dolphinDetected: record.dolphinDetected || false,
      approvalStatus: record.approvalStatus || 'pending',
      ...(record.customTimestamp ? { timestamp: new Date(record.customTimestamp) } : {}),
    }).returning();
    return result;
  }

  async updateAttendanceRecord(id: string, tenantId: string, updates: Partial<AttendanceRecord>): Promise<AttendanceRecord | undefined> {
    const [result] = await db.update(attendanceRecords)
      .set(updates)
      .where(and(eq(attendanceRecords.id, id), eq(attendanceRecords.tenantId, tenantId)))
      .returning();
    return result;
  }

  async deleteAttendanceRecord(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(attendanceRecords)
      .where(and(eq(attendanceRecords.id, id), eq(attendanceRecords.tenantId, tenantId)));
    return (result.rowCount ?? 0) > 0;
  }

  async deleteAttendanceRecordsByMonth(year: number, month: number, tenantId: string): Promise<number> {
    // Calculate start and end of the month
    const startOfMonth = new Date(year, month - 1, 1, 0, 0, 0, 0);
    const endOfMonth = new Date(year, month, 0, 23, 59, 59, 999);
    
    const result = await db.delete(attendanceRecords)
      .where(and(
        eq(attendanceRecords.tenantId, tenantId),
        sql`${attendanceRecords.timestamp} >= ${startOfMonth}`,
        sql`${attendanceRecords.timestamp} <= ${endOfMonth}`
      ));
    return result.rowCount ?? 0;
  }

  async getPendingAttendanceRecords(tenantId: string): Promise<AttendanceRecord[]> {
    return db.select()
      .from(attendanceRecords)
      .where(and(eq(attendanceRecords.tenantId, tenantId), eq(attendanceRecords.approvalStatus, 'pending')))
      .orderBy(desc(attendanceRecords.timestamp));
  }

  async approveAttendanceRecord(id: string, tenantId: string, userId: string): Promise<AttendanceRecord | undefined> {
    const [result] = await db.update(attendanceRecords)
      .set({
        approvalStatus: 'approved',
        approvedBy: userId,
        approvedAt: new Date(),
      })
      .where(and(eq(attendanceRecords.id, id), eq(attendanceRecords.tenantId, tenantId)))
      .returning();
    return result;
  }

  async rejectAttendanceRecord(id: string, tenantId: string, userId: string): Promise<AttendanceRecord | undefined> {
    const [result] = await db.update(attendanceRecords)
      .set({
        approvalStatus: 'rejected',
        approvedBy: userId,
        approvedAt: new Date(),
      })
      .where(and(eq(attendanceRecords.id, id), eq(attendanceRecords.tenantId, tenantId)))
      .returning();
    return result;
  }

  // Work Location methods
  async getAllWorkLocations(tenantId: string): Promise<WorkLocation[]> {
    return db.select()
      .from(workLocations)
      .where(eq(workLocations.tenantId, tenantId))
      .orderBy(workLocations.name);
  }

  async getWorkLocation(id: string, tenantId: string): Promise<WorkLocation | undefined> {
    const [result] = await db.select()
      .from(workLocations)
      .where(and(eq(workLocations.id, id), eq(workLocations.tenantId, tenantId)));
    return result;
  }

  async createWorkLocation(location: InsertWorkLocation & { tenantId: string }): Promise<WorkLocation> {
    const [result] = await db.insert(workLocations)
      .values(location)
      .returning();
    return result;
  }

  async updateWorkLocation(id: string, location: Partial<InsertWorkLocation>, tenantId: string): Promise<WorkLocation> {
    const [result] = await db.update(workLocations)
      .set(location)
      .where(and(eq(workLocations.id, id), eq(workLocations.tenantId, tenantId)))
      .returning();
    return result;
  }

  async deleteWorkLocation(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(workLocations)
      .where(and(eq(workLocations.id, id), eq(workLocations.tenantId, tenantId)));
    return (result.rowCount ?? 0) > 0;
  }

  async getEmployeeWorkLocations(employeeId: string, tenantId: string): Promise<WorkLocation[]> {
    const rows = await db
      .select({ wl: workLocations })
      .from(employeeWorkLocations)
      .innerJoin(workLocations, eq(employeeWorkLocations.workLocationId, workLocations.id))
      .where(and(eq(employeeWorkLocations.employeeId, employeeId), eq(employeeWorkLocations.tenantId, tenantId)));
    return rows.map(r => r.wl);
  }

  async setEmployeeWorkLocations(employeeId: string, tenantId: string, locationIds: string[]): Promise<void> {
    // Delete all existing assignments for this employee
    await db.delete(employeeWorkLocations).where(
      and(eq(employeeWorkLocations.employeeId, employeeId), eq(employeeWorkLocations.tenantId, tenantId))
    );
    // Insert new assignments
    if (locationIds.length > 0) {
      await db.insert(employeeWorkLocations).values(
        locationIds.map(workLocationId => ({ employeeId, tenantId, workLocationId }))
      );
    }
  }

  // Absence Record methods
  async getAbsenceRecords(tenantId: string): Promise<AbsenceRecord[]> {
    return db.select().from(absenceRecords).where(eq(absenceRecords.tenantId, tenantId));
  }

  async getAbsenceRecordsByEmployee(employeeId: string, tenantId: string): Promise<AbsenceRecord[]> {
    return db.select().from(absenceRecords).where(and(eq(absenceRecords.employeeId, employeeId), eq(absenceRecords.tenantId, tenantId)));
  }

  async createAbsenceRecord(record: InsertAbsenceRecord & { tenantId: string }): Promise<AbsenceRecord> {
    const [result] = await db.insert(absenceRecords).values(record).returning();
    return result;
  }

  async deleteAbsenceRecord(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(absenceRecords)
      .where(and(eq(absenceRecords.id, id), eq(absenceRecords.tenantId, tenantId)));
    return (result.rowCount ?? 0) > 0;
  }

  async getSalaryStructure(employeeId: string, tenantId: string): Promise<SalaryStructure | undefined> {
    const result = await db.select().from(salaryStructures)
      .where(and(eq(salaryStructures.employeeId, employeeId), eq(salaryStructures.tenantId, tenantId)))
      .limit(1);
    return result[0];
  }

  async upsertSalaryStructure(data: InsertSalaryStructure): Promise<SalaryStructure> {
    const existing = await this.getSalaryStructure(data.employeeId, data.tenantId);
    if (existing) {
      const [result] = await db.update(salaryStructures)
        .set({ ...data, updatedAt: new Date() })
        .where(and(eq(salaryStructures.employeeId, data.employeeId), eq(salaryStructures.tenantId, data.tenantId)))
        .returning();
      return result;
    }
    const [result] = await db.insert(salaryStructures).values(data).returning();
    return result;
  }

  async getSalaryChildren(employeeId: string, tenantId: string): Promise<SalaryChild[]> {
    return db.select().from(salaryChildren)
      .where(and(eq(salaryChildren.employeeId, employeeId), eq(salaryChildren.tenantId, tenantId)));
  }

  async createSalaryChild(child: InsertSalaryChild): Promise<SalaryChild> {
    const [result] = await db.insert(salaryChildren).values(child).returning();
    return result;
  }

  async deleteSalaryChild(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(salaryChildren)
      .where(and(eq(salaryChildren.id, id), eq(salaryChildren.tenantId, tenantId)));
    return (result.rowCount ?? 0) > 0;
  }

  async getSalaryCustomComponents(employeeId: string, tenantId: string): Promise<SalaryCustomComponent[]> {
    return db.select().from(salaryCustomComponents)
      .where(and(eq(salaryCustomComponents.employeeId, employeeId), eq(salaryCustomComponents.tenantId, tenantId)));
  }

  async getSalaryCustomComponentById(id: string, tenantId: string): Promise<SalaryCustomComponent | undefined> {
    const [result] = await db.select().from(salaryCustomComponents)
      .where(and(eq(salaryCustomComponents.id, id), eq(salaryCustomComponents.tenantId, tenantId)));
    return result;
  }

  async createSalaryCustomComponent(component: InsertSalaryCustomComponent): Promise<SalaryCustomComponent> {
    const [result] = await db.insert(salaryCustomComponents).values(component).returning();
    return result;
  }

  async updateSalaryCustomComponent(id: string, data: Partial<InsertSalaryCustomComponent>, tenantId: string): Promise<SalaryCustomComponent | undefined> {
    const [result] = await db.update(salaryCustomComponents)
      .set(data)
      .where(and(eq(salaryCustomComponents.id, id), eq(salaryCustomComponents.tenantId, tenantId)))
      .returning();
    return result;
  }

  async deleteSalaryCustomComponent(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(salaryCustomComponents)
      .where(and(eq(salaryCustomComponents.id, id), eq(salaryCustomComponents.tenantId, tenantId)));
    return (result.rowCount ?? 0) > 0;
  }

  async getSalaryRevisions(employeeId: string, tenantId: string): Promise<SalaryRevision[]> {
    return db.select().from(salaryRevisions)
      .where(and(eq(salaryRevisions.employeeId, employeeId), eq(salaryRevisions.tenantId, tenantId)))
      .orderBy(desc(salaryRevisions.createdAt));
  }

  async createSalaryRevision(revision: InsertSalaryRevision & { tenantId: string }): Promise<SalaryRevision> {
    const [result] = await db.insert(salaryRevisions).values(revision).returning();
    return result;
  }

  async deleteSalaryRevision(id: string, tenantId: string): Promise<boolean> {
    const result = await db.delete(salaryRevisions)
      .where(and(eq(salaryRevisions.id, id), eq(salaryRevisions.tenantId, tenantId)));
    return (result.rowCount ?? 0) > 0;
  }
}

// Use database storage for production data persistence
export const storage = new DatabaseStorage();