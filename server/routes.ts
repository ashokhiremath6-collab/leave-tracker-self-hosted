import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertEmployeeSchema, insertLeaveRecordSchema, csvLeaveImportSchema, organizations } from "@shared/schema";
import { db } from "./db";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import multer from "multer";
import { parse as parseCSV } from "csv-parse/sync";
import { calculateLeaveDays, parseDate, formatDate } from "./lib/date-utils";
import { setupAuth, isAuthenticated, isAdmin, canAccessOrganization, isSuperAdmin } from "./replitAuth";

const upload = multer({ storage: multer.memoryStorage() });

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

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

  // Dashboard stats (admin only, organization filtered)
  app.get("/api/dashboard/stats", isAuthenticated, canAccessOrganization, async (req: any, res) => {
    try {
      const organizationId = req.userOrganizationId; // Set by canAccessOrganization middleware
      const stats = await storage.getDashboardStats(organizationId);
      res.json(stats);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch dashboard stats" });
    }
  });

  // Get current user's employee profile (for regular employees)
  app.get("/api/profile/employee", isAuthenticated, async (req: any, res) => {
    try {
      const userEmail = req.user.claims.email;
      const employee = await storage.getEmployeeByEmail(userEmail);
      
      if (!employee) {
        return res.status(404).json({ message: "No employee record found for your account" });
      }
      
      res.json(employee);
    } catch (error) {
      console.error("Error fetching employee profile:", error);
      res.status(500).json({ message: "Failed to fetch employee profile" });
    }
  });

  // Organizations route - get all organizations user has access to
  app.get("/api/organizations", isAuthenticated, canAccessOrganization, async (req: any, res) => {
    try {
      const organizationId = req.userOrganizationId; // Set by canAccessOrganization middleware
      const organizations = await storage.getAccessibleOrganizations(organizationId);
      res.json(organizations);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch organizations" });
    }
  });

  // Employee routes (admin only for all employees, organization filtered)
  app.get("/api/employees", isAuthenticated, canAccessOrganization, async (req: any, res) => {
    try {
      const organizationId = req.userOrganizationId; // Set by canAccessOrganization middleware
      const employees = await storage.getAllEmployees(organizationId);
      res.json(employees);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch employees" });
    }
  });

  app.get("/api/employees/:id", isAuthenticated, canAccessOrganization, async (req: any, res) => {
    try {
      const employee = await storage.getEmployee(req.params.id);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      
      // Check organization access for non-super-admins
      const organizationId = req.userOrganizationId;
      if (organizationId && employee.organizationId !== organizationId) {
        return res.status(404).json({ message: "Employee not found" });
      }
      
      res.json(employee);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch employee" });
    }
  });

  app.post("/api/employees", isAuthenticated, canAccessOrganization, async (req: any, res) => {
    try {
      const validated = insertEmployeeSchema.parse(req.body);
      
      // Check if email already exists
      const existing = await storage.getEmployeeByEmail(validated.email);
      if (existing) {
        return res.status(400).json({ message: "Employee with this email already exists" });
      }
      
      // Add organization context - for org_admins, force their organization
      let organizationId: string;
      const user = await storage.getUser(req.user.claims.sub);
      
      if (user?.role === "super_admin") {
        // Super admins can specify organization or default to main organization
        organizationId = validated.organizationId || (await db.select({id: organizations.id}).from(organizations).where(eq(organizations.name, "Main Organization")))[0]?.id;
      } else {
        // Org admins can only create employees in their organization
        organizationId = req.userOrganizationId;
      }
      
      const employee = await storage.createEmployee({
        ...validated,
        organizationId
      });
      res.status(201).json(employee);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: fromZodError(error).toString() });
      }
      res.status(500).json({ message: "Failed to create employee" });
    }
  });

  app.put("/api/employees/:id", isAuthenticated, isAdmin, canAccessOrganization, async (req: any, res) => {
    try {
      // First check if employee exists and user has access
      const existingEmployee = await storage.getEmployee(req.params.id);
      if (!existingEmployee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      
      // Check organization access for non-super-admins
      const organizationId = req.userOrganizationId;
      if (organizationId && existingEmployee.organizationId !== organizationId) {
        return res.status(404).json({ message: "Employee not found" });
      }
      
      const validated = insertEmployeeSchema.partial().parse(req.body);
      const employee = await storage.updateEmployee(req.params.id, validated);
      
      res.json(employee);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: fromZodError(error).toString() });
      }
      res.status(500).json({ message: "Failed to update employee" });
    }
  });

  // Leave record routes
  app.get("/api/employees/:employeeId/leaves", isAuthenticated, canAccessOrganization, async (req: any, res) => {
    try {
      const user = await storage.getUser(req.user.claims.sub);
      const requestedEmployeeId = req.params.employeeId;
      
      // First check if the employee exists and belongs to the user's organization
      const employee = await storage.getEmployee(requestedEmployeeId);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      
      // Check organization access for non-super-admins
      const organizationId = req.userOrganizationId;
      if (organizationId && employee.organizationId !== organizationId) {
        return res.status(404).json({ message: "Employee not found" });
      }
      
      // Check if user can access this employee's leave data
      if (user?.role !== 'super_admin' && user?.role !== 'admin' && user?.role !== 'org_admin') {
        // Regular employee - can only see their own data
        const userEmail = req.user.claims.email;
        const userEmployee = await storage.getEmployeeByEmail(userEmail);
        if (!userEmployee || userEmployee.id !== requestedEmployeeId) {
          return res.status(403).json({ message: "Access denied. You can only view your own leave records" });
        }
      }
      
      const year = req.query.year ? parseInt(req.query.year as string) : undefined;
      const leaves = await storage.getLeaveRecordsByEmployee(requestedEmployeeId, year);
      res.json(leaves);
    } catch (error) {
      res.status(500).json({ message: "Failed to fetch leave records" });
    }
  });

  app.post("/api/employees/:employeeId/leaves", isAuthenticated, isAdmin, canAccessOrganization, async (req: any, res) => {
    try {
      const employeeId = req.params.employeeId;
      
      // Verify employee exists
      const employee = await storage.getEmployee(employeeId);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      
      // Check organization access for non-super-admins
      const organizationId = req.userOrganizationId;
      if (organizationId && employee.organizationId !== organizationId) {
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
      const leave = await storage.createLeaveRecord(validated);
      res.status(201).json(leave);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: fromZodError(error).toString() });
      }
      res.status(500).json({ message: "Failed to create leave record" });
    }
  });

  app.put("/api/leaves/:id", isAuthenticated, isAdmin, canAccessOrganization, async (req: any, res) => {
    try {
      const existing = await storage.getLeaveRecord(req.params.id);
      if (!existing) {
        return res.status(404).json({ message: "Leave record not found" });
      }
      
      // Check organization access for the employee associated with this leave record
      const employee = await storage.getEmployee(existing.employeeId);
      if (!employee) {
        return res.status(404).json({ message: "Associated employee not found" });
      }
      
      const organizationId = req.userOrganizationId;
      if (organizationId && employee.organizationId !== organizationId) {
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
      const leave = await storage.updateLeaveRecord(req.params.id, validated);
      res.json(leave);
    } catch (error) {
      if (error instanceof z.ZodError) {
        return res.status(400).json({ message: fromZodError(error).toString() });
      }
      res.status(500).json({ message: "Failed to update leave record" });
    }
  });

  app.delete("/api/leaves/:id", isAuthenticated, isAdmin, canAccessOrganization, async (req: any, res) => {
    try {
      // First check if leave record exists and get associated employee
      const existing = await storage.getLeaveRecord(req.params.id);
      if (!existing) {
        return res.status(404).json({ message: "Leave record not found" });
      }
      
      const employee = await storage.getEmployee(existing.employeeId);
      if (!employee) {
        return res.status(404).json({ message: "Associated employee not found" });
      }
      
      // Check organization access
      const organizationId = req.userOrganizationId;
      if (organizationId && employee.organizationId !== organizationId) {
        return res.status(404).json({ message: "Leave record not found" });
      }
      
      const success = await storage.deleteLeaveRecord(req.params.id);
      if (!success) {
        return res.status(404).json({ message: "Leave record not found" });
      }
      res.status(204).send();
    } catch (error) {
      res.status(500).json({ message: "Failed to delete leave record" });
    }
  });

  // CSV Import route
  app.post("/api/import/csv", isAuthenticated, isAdmin, canAccessOrganization, upload.single('csvFile'), async (req: any, res) => {
    try {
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

      // Get employees filtered by organization
      const organizationId = req.userOrganizationId;
      const employees = await storage.getAllEmployees(organizationId);

      for (let i = 0; i < records.length; i++) {
        try {
          const record = records[i];
          
          // Validate CSV record
          const validated = csvLeaveImportSchema.parse(record);
          
          // Find employee by name (within user's organization)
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
            leaveType: "annual" as const, // Default to annual leave for CSV imports
            reason: validated.reason || null,
          };

          await storage.createLeaveRecord(leaveRecord);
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
      const user = await storage.getUser(req.user.claims.sub);
      const requestedEmployeeId = req.params.employeeId;
      
      // Check if user can access this employee's summary (contains salary info)
      if (user?.role !== 'super_admin' && user?.role !== 'admin' && user?.role !== 'org_admin') {
        // Regular employee - can only see their own summary
        const userEmail = req.user.claims.email;
        const userEmployee = await storage.getEmployeeByEmail(userEmail);
        if (!userEmployee || userEmployee.id !== requestedEmployeeId) {
          return res.status(403).json({ message: "Access denied. You can only view your own summary" });
        }
      }
      
      const employee = await storage.getEmployee(requestedEmployeeId);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }

      const currentYear = new Date().getFullYear();
      const currentYearLeaves = await storage.getLeaveRecordsByEmployee(employee.id, currentYear);
      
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

  const httpServer = createServer(app);
  return httpServer;
}
