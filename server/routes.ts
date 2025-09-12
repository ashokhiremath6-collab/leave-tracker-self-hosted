import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage, type UserContext } from "./storage";
import { insertEmployeeSchema, insertLeaveRecordSchema, csvLeaveImportSchema, insertOrganizationConfigSchema, insertInviteTokenSchema, inviteTokenRedemptionSchema } from "@shared/schema";
import { db } from "./db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import multer from "multer";
import { parse as parseCSV } from "csv-parse/sync";
import { calculateLeaveDays, parseDate, formatDate } from "./lib/date-utils";
import { setupAuth, isAuthenticated, isAdmin, isOrgAdmin } from "./replitAuth";

const upload = multer({ storage: multer.memoryStorage() });

// Helper function to create UserContext from authenticated request
async function createUserContext(req: any, organizationId?: string): Promise<UserContext> {
  try {
    const userId = req.user.claims.sub;
    const user = await storage.getUser(userId);
    
    if (!user) {
      throw new Error('User not found');
    }
    
    let context: UserContext = {
      userId: user.id,
      role: user.role as 'super_admin' | 'user',
    };
    
    // If organizationId provided, get the user's role in that organization
    if (organizationId) {
      const userOrgs = await storage.getUserOrganizations(userId);
      const orgMembership = userOrgs.find(org => org.id === organizationId);
      
      if (!orgMembership && user.role !== 'super_admin') {
        throw new Error('User is not a member of this organization');
      }
      
      context.organizationId = organizationId;
      context.organizationRole = orgMembership?.role as 'org_admin' | 'member';
    } else if (user.role !== 'super_admin') {
      // For non-super admins, default to their first organization
      const userOrgs = await storage.getUserOrganizations(userId);
      if (userOrgs.length === 0) {
        console.warn(`User ${userId} has no organization memberships, creating temporary context`);
        // For now, return a basic context - this should be handled by invite system later
        return context;
      }
      
      context.organizationId = userOrgs[0].id;
      context.organizationRole = userOrgs[0].role as 'org_admin' | 'member';
    }
    
    return context;
  } catch (error) {
    console.error('Error creating user context:', error);
    throw error;
  }
}

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Auto-initialization routes for first-time setup
  app.get('/api/init/status', async (req, res) => {
    try {
      const hasAdmins = await storage.hasAdminUsers();
      res.json({ needsInitialization: !hasAdmins });
    } catch (error) {
      console.error("Error checking initialization status:", error);
      res.status(500).json({ message: "Failed to check initialization status" });
    }
  });

  app.post('/api/init/setup', isAuthenticated, async (req: any, res) => {
    try {
      const hasAdmins = await storage.hasAdminUsers();
      if (hasAdmins) {
        return res.status(400).json({ message: "System already initialized" });
      }

      const userId = req.user.claims.sub;
      const promotedUser = await storage.promoteToAdmin(userId);
      
      if (!promotedUser) {
        return res.status(500).json({ message: "Failed to promote user to admin" });
      }

      res.json({ message: "System initialized successfully", user: promotedUser });
    } catch (error) {
      console.error("Error during initialization:", error);
      res.status(500).json({ message: "Failed to initialize system" });
    }
  });

  // Auth routes
  app.get('/api/auth/user', isAuthenticated, async (req: any, res) => {
    try {
      const userId = req.user.claims.sub;
      const user = await storage.getUser(userId);
      res.json(user);
    } catch (error) {
      console.error("Error fetching user:", error);
      res.status(500).json({ message: "Failed to fetch user" });
    }
  });

  // Dashboard stats (admin only)
  app.get("/api/dashboard/stats", isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const stats = await storage.getDashboardStats(context);
      res.json(stats);
    } catch (error) {
      console.error('Dashboard stats error:', error);
      res.status(500).json({ message: "Failed to fetch dashboard stats" });
    }
  });

  // Get current user's employee profile (for regular employees)
  app.get("/api/profile/employee", isAuthenticated, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const userEmail = req.user.claims.email;
      const employee = await storage.getEmployeeByEmail(userEmail, context);
      
      if (!employee) {
        return res.status(404).json({ message: "No employee record found for your account" });
      }
      
      res.json(employee);
    } catch (error) {
      console.error("Error fetching employee profile:", error);
      res.status(500).json({ message: "Failed to fetch employee profile" });
    }
  });

  // Organization configuration routes
  app.get('/api/config', async (req, res) => {
    try {
      let config = await storage.getOrganizationConfig();
      
      // Create default config if none exists
      if (!config) {
        config = await storage.createOrganizationConfig({
          name: "My Organization",
          slug: "my-organization",
          annualLeaveLimit: 30,
          workingDaysPerMonth: 26,
          timezone: "Asia/Kolkata",
        });
      }
      
      res.json(config);
    } catch (error) {
      console.error("Error fetching organization config:", error);
      res.status(500).json({ message: "Failed to fetch organization config" });
    }
  });

  app.put('/api/config', isAuthenticated, isAdmin, async (req, res) => {
    try {
      const validated = insertOrganizationConfigSchema.parse(req.body);
      
      let config = await storage.getOrganizationConfig();
      if (!config) {
        config = await storage.createOrganizationConfig(validated);
      } else {
        config = await storage.updateOrganizationConfig(validated);
      }
      
      res.json(config);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: fromZodError(error).toString() });
      }
      console.error("Error updating organization config:", error);
      res.status(500).json({ message: "Failed to update organization config" });
    }
  });

  // Employee routes (admin only for all employees)
  app.get("/api/employees", isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const employees = await storage.getAllEmployees(context);
      res.json(employees);
    } catch (error) {
      console.error('Employees fetch error:', error);
      res.status(500).json({ message: "Failed to fetch employees" });
    }
  });

  app.get("/api/employees/:id", isAuthenticated, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const employee = await storage.getEmployee(req.params.id, context);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      res.json(employee);
    } catch (error) {
      console.error('Employee fetch error:', error);
      res.status(500).json({ message: "Failed to fetch employee" });
    }
  });

  app.post("/api/employees", isAuthenticated, isOrgAdmin, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const validated = insertEmployeeSchema.parse(req.body);
      
      // Check if email already exists in the organization
      const existing = await storage.getEmployeeByEmail(validated.email, context);
      if (existing) {
        return res.status(400).json({ message: "Employee with this email already exists" });
      }
      
      const employee = await storage.createEmployee(validated, context);
      res.status(201).json(employee);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: fromZodError(error).toString() });
      }
      console.error('Employee creation error:', error);
      res.status(500).json({ message: "Failed to create employee" });
    }
  });

  app.put("/api/employees/:id", isAuthenticated, isOrgAdmin, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const validated = insertEmployeeSchema.partial().parse(req.body);
      const employee = await storage.updateEmployee(req.params.id, validated, context);
      
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      
      res.json(employee);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: fromZodError(error).toString() });
      }
      console.error('Employee update error:', error);
      res.status(500).json({ message: "Failed to update employee" });
    }
  });

  // Leave record routes
  app.get("/api/employees/:employeeId/leaves", isAuthenticated, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const requestedEmployeeId = req.params.employeeId;
      
      // Check if user can access this employee's leave data
      if (context.role !== 'super_admin' && context.organizationRole !== 'org_admin') {
        // Regular employee - can only see their own data
        const userEmail = req.user.claims.email;
        const employee = await storage.getEmployeeByEmail(userEmail, context);
        if (!employee || employee.id !== requestedEmployeeId) {
          return res.status(403).json({ message: "Access denied. You can only view your own leave records" });
        }
      }
      
      const year = req.query.year ? parseInt(req.query.year as string) : undefined;
      const leaves = await storage.getLeaveRecordsByEmployee(requestedEmployeeId, context, year);
      res.json(leaves);
    } catch (error) {
      console.error('Leave records fetch error:', error);
      res.status(500).json({ message: "Failed to fetch leave records" });
    }
  });

  app.post("/api/employees/:employeeId/leaves", isAuthenticated, isOrgAdmin, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const employeeId = req.params.employeeId;
      
      // Verify employee exists
      const employee = await storage.getEmployee(employeeId, context);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }

      // Calculate days count and year from dates
      const startDate = parseDate(req.body.startDate);
      const endDate = parseDate(req.body.endDate);
      
      if (!startDate || !endDate) {
        return res.status(400).json({ message: "Invalid date format. Use DD/MM/YYYY" });
      }

      if (startDate > endDate) {
        return res.status(400).json({ message: "Start date must be before or same as end date" });
      }

      const daysCount = calculateLeaveDays(startDate, endDate);
      const year = startDate.getFullYear();

      const leaveData = {
        ...req.body,
        employeeId,
        daysCount,
        year,
      };

      const validated = insertLeaveRecordSchema.parse(leaveData);
      const leave = await storage.createLeaveRecord(validated, context);
      res.status(201).json(leave);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: fromZodError(error).toString() });
      }
      res.status(500).json({ message: "Failed to create leave record" });
    }
  });

  app.put("/api/leaves/:id", isAuthenticated, isOrgAdmin, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const existing = await storage.getLeaveRecord(req.params.id, context);
      if (!existing) {
        return res.status(404).json({ message: "Leave record not found" });
      }

      let updateData = { ...req.body };

      // Recalculate days if dates are being updated
      if (req.body.startDate || req.body.endDate) {
        const startDateStr = req.body.startDate || existing.startDate;
        const endDateStr = req.body.endDate || existing.endDate;
        
        const startDate = parseDate(startDateStr);
        const endDate = parseDate(endDateStr);
        
        if (!startDate || !endDate) {
          return res.status(400).json({ message: "Invalid date format. Use DD/MM/YYYY" });
        }

        if (startDate > endDate) {
          return res.status(400).json({ message: "Start date must be before or same as end date" });
        }

        updateData.daysCount = calculateLeaveDays(startDate, endDate);
        updateData.year = startDate.getFullYear();
      }

      const validated = insertLeaveRecordSchema.partial().parse(updateData);
      const leave = await storage.updateLeaveRecord(req.params.id, validated, context);
      res.json(leave);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: fromZodError(error).toString() });
      }
      res.status(500).json({ message: "Failed to update leave record" });
    }
  });

  app.delete("/api/leaves/:id", isAuthenticated, isOrgAdmin, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const success = await storage.deleteLeaveRecord(req.params.id, context);
      if (!success) {
        return res.status(404).json({ message: "Leave record not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete leave record" });
    }
  });

  // CSV Import route
  app.post("/api/import/csv", isAuthenticated, isOrgAdmin, upload.single('csvFile'), async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      if (!req.file) {
        return res.status(400).json({ message: "No CSV file uploaded" });
      }

      const csvContent = req.file.buffer.toString('utf-8');
      const records = parseCSV(csvContent, {
        columns: ['employeeName', 'startDate', 'endDate', 'reason'],
        skip_empty_lines: true,
        trim: true,
        from_line: 2, // Skip header
      });

      const results = {
        successful: 0,
        failed: 0,
        errors: [] as string[],
      };

      for (let i = 0; i < records.length; i++) {
        try {
          const record = records[i];
          
          // Validate CSV record
          const validated = csvLeaveImportSchema.parse(record);
          
          // Find employee by name
          const employees = await storage.getAllEmployees(context);
          const employee = employees.find(emp => 
            emp.name.toLowerCase() === validated.employeeName.toLowerCase()
          );
          
          if (!employee) {
            results.errors.push(`Row ${i + 2}: Employee "${validated.employeeName}" not found`);
            results.failed++;
            continue;
          }

          // Calculate days and year
          const startDate = parseDate(validated.startDate);
          const endDate = parseDate(validated.endDate);
          
          if (!startDate || !endDate) {
            results.errors.push(`Row ${i + 2}: Invalid date format`);
            results.failed++;
            continue;
          }

          if (startDate > endDate) {
            results.errors.push(`Row ${i + 2}: Start date must be before end date`);
            results.failed++;
            continue;
          }

          const daysCount = calculateLeaveDays(startDate, endDate);
          const year = startDate.getFullYear();

          // Create leave record
          const leaveRecord = {
            employeeId: employee.id,
            startDate: validated.startDate,
            endDate: validated.endDate,
            year,
            daysCount,
            leaveType: "annual" as const,
            reason: validated.reason || null,
          };

          await storage.createLeaveRecord(leaveRecord, context);
          results.successful++;
          
        } catch (error) {
          results.errors.push(`Row ${i + 2}: ${error instanceof Error ? error.message : 'Unknown error'}`);
          results.failed++;
        }
      }

      res.json(results);
    } catch (error) {
      res.status(500).json({ message: "Failed to process CSV import" });
    }
  });

  // Employee summary with leave calculations
  app.get("/api/employees/:employeeId/summary", isAuthenticated, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const requestedEmployeeId = req.params.employeeId;
      
      // Check if user can access this employee's summary (contains salary info)
      if (context.role !== 'super_admin' && context.organizationRole !== 'org_admin') {
        // Regular employee - can only see their own summary
        const userEmail = req.user.claims.email;
        const userEmployee = await storage.getEmployeeByEmail(userEmail, context);
        if (!userEmployee || userEmployee.id !== requestedEmployeeId) {
          return res.status(403).json({ message: "Access denied. You can only view your own summary" });
        }
      }
      
      const employee = await storage.getEmployee(requestedEmployeeId, context);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }

      const currentYear = new Date().getFullYear();
      const currentYearLeaves = await storage.getLeaveRecordsByEmployee(employee.id, context, currentYear);
      
      const totalDaysUsed = currentYearLeaves.reduce((sum, leave) => sum + leave.daysCount, 0);
      const excessDays = Math.max(0, totalDaysUsed - 30);
      // Calculate daily salary based on 26 working days per month
      const dailySalary = employee.grossMonthlySalary / 26;
      const salaryDeduction = excessDays * dailySalary;

      res.json({
        employee,
        currentYear,
        totalDaysUsed,
        excessDays,
        salaryDeduction,
        leaveRecords: currentYearLeaves,
      });
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch employee summary" });
    }
  });

  // ===== INVITE TOKEN ROUTES =====
  
  // Generate invite token (super admin only)
  app.post("/api/invites", isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      
      // Only super admins can generate invite tokens
      if (context.role !== 'super_admin') {
        return res.status(403).json({ message: "Super admin access required to generate invite tokens" });
      }
      
      const validated = insertInviteTokenSchema.parse({
        ...req.body,
        inviterUserId: context.userId
      });
      
      const invite = await storage.createInviteToken(validated);
      
      // Return invite with generated token
      res.status(201).json({
        id: invite.id,
        token: invite.token,
        organizationName: invite.organizationName,
        organizationSlug: invite.organizationSlug,
        createdAt: invite.createdAt,
        expiresAt: invite.expiresAt
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: fromZodError(error).toString() });
      }
      console.error("Failed to create invite token:", error);
      res.status(500).json({ message: "Failed to create invite token" });
    }
  });
  
  // List user's invite tokens (super admin only)
  app.get("/api/invites", isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      
      // Only super admins can list invite tokens
      if (context.role !== 'super_admin') {
        return res.status(403).json({ message: "Super admin access required to view invite tokens" });
      }
      
      const invites = await storage.getUserInviteTokens(context.userId);
      res.json(invites);
    } catch (error) {
      console.error("Failed to fetch invite tokens:", error);
      res.status(500).json({ message: "Failed to fetch invite tokens" });
    }
  });
  
  // Redeem invite token (authenticated users)
  app.post("/api/invites/redeem", isAuthenticated, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      const validated = inviteTokenRedemptionSchema.parse(req.body);
      
      const result = await storage.redeemInviteToken(validated.token, context.userId);
      
      if (!result) {
        return res.status(400).json({ 
          message: "Invalid, expired, or already used invite token" 
        });
      }
      
      res.status(201).json({
        message: "Organization created successfully",
        organization: result.organization,
        membership: result.membership,
        employee: result.employee
      });
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: fromZodError(error).toString() });
      }
      console.error("Failed to redeem invite token:", error);
      res.status(500).json({ message: "Failed to redeem invite token" });
    }
  });
  
  // Get invite token info (for invite link pages)
  app.get("/api/invites/:token/info", async (req, res) => {
    try {
      const token = req.params.token;
      const invite = await storage.getInviteToken(token);
      
      if (!invite) {
        return res.status(404).json({ message: "Invite token not found" });
      }
      
      if (invite.isUsed) {
        return res.status(400).json({ message: "Invite token has already been used" });
      }
      
      if (invite.expiresAt && new Date() > invite.expiresAt) {
        return res.status(400).json({ message: "Invite token has expired" });
      }
      
      // Return safe invite info (without sensitive data)
      res.json({
        organizationName: invite.organizationName,
        organizationSlug: invite.organizationSlug,
        createdAt: invite.createdAt,
        expiresAt: invite.expiresAt
      });
    } catch (error) {
      console.error("Failed to fetch invite info:", error);
      res.status(500).json({ message: "Failed to fetch invite info" });
    }
  });

  // ===== SUPER ADMIN ROUTES =====
  
  // Get super admin statistics (cross-organization)
  app.get("/api/super-admin/stats", isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      
      // Only super admins can access cross-organization stats
      if (context.role !== 'super_admin') {
        return res.status(403).json({ message: "Super admin access required" });
      }
      
      // Get all organizations
      const organizations = await storage.getAllOrganizations();
      
      // Get aggregated stats across all organizations
      let totalEmployees = 0;
      let totalOnLeave = 0;
      let totalDeductions = 0;
      
      for (const org of organizations) {
        // Create org context for super admin
        const orgContext = {
          ...context,
          organizationId: org.id,
          organizationRole: undefined
        };
        
        const orgStats = await storage.getDashboardStats(orgContext);
        totalEmployees += orgStats.totalEmployees;
        totalOnLeave += orgStats.onLeaveToday;
        totalDeductions += orgStats.totalDeductions;
      }
      
      res.json({
        totalOrganizations: organizations.length,
        totalEmployees,
        totalOnLeave,
        totalDeductions
      });
    } catch (error) {
      console.error("Failed to fetch super admin stats:", error);
      res.status(500).json({ message: "Failed to fetch super admin stats" });
    }
  });
  
  // Get all organizations with employee counts (super admin only)
  app.get("/api/super-admin/organizations", isAuthenticated, isAdmin, async (req: any, res) => {
    try {
      const context = await createUserContext(req);
      
      // Only super admins can access all organizations
      if (context.role !== 'super_admin') {
        return res.status(403).json({ message: "Super admin access required" });
      }
      
      // Get all organizations
      const organizations = await storage.getAllOrganizations();
      
      // Enhance with employee counts and stats
      const organizationsWithStats = await Promise.all(
        organizations.map(async (org) => {
          // Create org context for super admin  
          const orgContext = {
            ...context,
            organizationId: org.id,
            organizationRole: undefined
          };
          
          const employees = await storage.getAllEmployees(orgContext);
          const orgStats = await storage.getDashboardStats(orgContext);
          
          return {
            ...org,
            employeeCount: employees.length,
            onLeaveToday: orgStats.onLeaveToday
          };
        })
      );
      
      res.json(organizationsWithStats);
    } catch (error) {
      console.error("Failed to fetch organizations:", error);
      res.status(500).json({ message: "Failed to fetch organizations" });
    }
  });

  const httpServer = createServer(app);
  return httpServer;
}
