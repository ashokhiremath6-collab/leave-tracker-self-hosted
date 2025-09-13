import {
  organizations,
  employees,
  leaveRequests,
  type Organization,
  type Employee,
  type LeaveRequest,
  type InsertOrganization,
  type InsertEmployee,
  type InsertLeaveRequest
} from "@shared/schema";

// Tenant-scoped storage interface
export interface IStorage {
  // Organization methods
  getDefaultOrganization(): Promise<Organization>;
  createOrganization(org: InsertOrganization): Promise<Organization>;
  
  // Employee methods (tenant-scoped)
  getAllEmployees(tenantId: string): Promise<Employee[]>;
  getEmployee(id: string, tenantId: string): Promise<Employee | undefined>;
  getEmployeeByEmail(email: string, tenantId: string): Promise<Employee | undefined>;
  createEmployee(employee: InsertEmployee & { tenantId: string }): Promise<Employee>;
  updateEmployee(id: string, employee: Partial<InsertEmployee>, tenantId: string): Promise<Employee | undefined>;
  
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
    pendingRequests: number;
    totalLeaveBalance: number;
  }>;
  
  // Leave balance methods
  getEmployeeLeaveBalance(employeeId: string, tenantId: string, year?: number): Promise<{
    allowableLeave: number;
    usedLeave: number;
    remainingLeave: number;
    excessLeave: number;
    deductionAmount: number;
    dailySalary: number;
  }>;
}

// In-memory storage implementation for development
export class MemStorage implements IStorage {
  private organizations: Map<string, Organization> = new Map();
  private employees: Map<string, Employee> = new Map();
  private leaveRequests: Map<string, LeaveRequest> = new Map();
  private defaultOrgId: string = "default-org-id";

  constructor() {
    // Initialize with default organization
    const defaultOrg: Organization = {
      id: this.defaultOrgId,
      name: "Default Organization",
      active: true,
    };
    this.organizations.set(this.defaultOrgId, defaultOrg);
  }

  async getDefaultOrganization(): Promise<Organization> {
    const org = this.organizations.get(this.defaultOrgId);
    if (!org) throw new Error("Default organization not found");
    return org;
  }

  async createOrganization(org: InsertOrganization): Promise<Organization> {
    const id = `org-${Date.now()}`;
    const newOrg: Organization = {
      id,
      ...org,
      active: true,
    };
    this.organizations.set(id, newOrg);
    return newOrg;
  }

  async getAllEmployees(tenantId: string): Promise<Employee[]> {
    return Array.from(this.employees.values())
      .filter(emp => emp.tenantId === tenantId && emp.active);
  }

  async getEmployee(id: string, tenantId: string): Promise<Employee | undefined> {
    const employee = this.employees.get(id);
    return (employee && employee.tenantId === tenantId) ? employee : undefined;
  }

  async getEmployeeByEmail(email: string, tenantId: string): Promise<Employee | undefined> {
    return Array.from(this.employees.values())
      .find(emp => emp.email === email && emp.tenantId === tenantId);
  }

  async createEmployee(employee: InsertEmployee & { tenantId: string }): Promise<Employee> {
    const id = `emp-${Date.now()}`;
    const newEmployee: Employee = {
      id,
      ...employee,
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

  async getLeaveRequestsByEmployee(employeeId: string, tenantId: string, year?: number): Promise<LeaveRequest[]> {
    return Array.from(this.leaveRequests.values())
      .filter(req => 
        req.employeeId === employeeId && 
        req.tenantId === tenantId &&
        (!year || req.year === year)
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
      status: "pending",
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
    pendingRequests: number;
    totalLeaveBalance: number;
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

    const pendingRequests = allRequests.filter(req => req.status === "pending").length;

    return {
      totalEmployees: employees.length,
      onLeaveToday: onLeaveToday.size,
      pendingRequests,
      totalLeaveBalance: employees.length * 30, // 30 days per employee
    };
  }

  async getEmployeeLeaveBalance(employeeId: string, tenantId: string, year?: number): Promise<{
    allowableLeave: number;
    usedLeave: number;
    remainingLeave: number;
    excessLeave: number;
    deductionAmount: number;
    dailySalary: number;
  }> {
    const employee = await this.getEmployee(employeeId, tenantId);
    if (!employee) {
      throw new Error('Employee not found');
    }
    
    const currentYear = year || new Date().getFullYear();
    const leaveRequests = await this.getLeaveRequestsByEmployee(employeeId, tenantId, currentYear);
    
    // Calculate used leave (only approved requests)
    const approvedRequests = leaveRequests.filter(req => req.status === 'approved');
    const usedLeave = approvedRequests.reduce((total, req) => total + req.daysCount, 0);
    
    // Constants
    const allowableLeave = 30; // 30 days per year
    const remainingLeave = Math.max(0, allowableLeave - usedLeave);
    const excessLeave = Math.max(0, usedLeave - allowableLeave);
    
    // Calculate daily salary (26 working days per month)
    const dailySalary = employee.grossMonthlySalary / 26;
    const deductionAmount = excessLeave * dailySalary;
    
    return {
      allowableLeave,
      usedLeave,
      remainingLeave,
      excessLeave,
      deductionAmount,
      dailySalary,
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
}

export const storage = new MemStorage();