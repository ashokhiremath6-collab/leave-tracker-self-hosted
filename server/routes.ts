import type { Express } from "express";
import { createServer, type Server } from "http";
import { storage } from "./storage";
import { insertEmployeeSchema, insertLeaveRecordSchema, csvLeaveImportSchema } from "@shared/schema";
import { z } from "zod";
import { fromZodError } from "zod-validation-error";
import multer from "multer";
import { parse as parseCSV } from "csv-parse/sync";
import { calculateLeaveDays, parseDate, formatDate } from "./lib/date-utils";
import { setupAuth, isAuthenticated } from "./replitAuth";

const upload = multer({ storage: multer.memoryStorage() });

export async function registerRoutes(app: Express): Promise<Server> {
  // Auth middleware
  await setupAuth(app);

  // Dashboard stats
  app.get('/api/dashboard/stats', isAuthenticated, async (req, res) => {
    try {
      const stats = await storage.getDashboardStats();
      res.json(stats);
    } catch (error) {
      console.error("Error fetching dashboard stats:", error);
      res.status(500).json({ message: "Failed to fetch dashboard stats" });
    }
  });

  // Employee routes
  app.get('/api/employees', isAuthenticated, async (req, res) => {
    try {
      const employees = await storage.getAllEmployees();
      res.json(employees);
    } catch (error) {
      console.error("Error fetching employees:", error);
      res.status(500).json({ message: "Failed to fetch employees" });
    }
  });

  app.get('/api/employees/:id', isAuthenticated, async (req, res) => {
    try {
      const employee = await storage.getEmployee(req.params.id);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      res.json(employee);
    } catch (error) {
      console.error("Error fetching employee:", error);
      res.status(500).json({ message: "Failed to fetch employee" });
    }
  });

  app.post('/api/employees', isAuthenticated, async (req, res) => {
    try {
      const validatedData = insertEmployeeSchema.parse(req.body);
      const employee = await storage.createEmployee(validatedData);
      res.status(201).json(employee);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error creating employee:", error);
      res.status(500).json({ message: "Failed to create employee" });
    }
  });

  app.put('/api/employees/:id', isAuthenticated, async (req, res) => {
    try {
      const validatedData = insertEmployeeSchema.partial().parse(req.body);
      const employee = await storage.updateEmployee(req.params.id, validatedData);
      if (!employee) {
        return res.status(404).json({ message: "Employee not found" });
      }
      res.json(employee);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error updating employee:", error);
      res.status(500).json({ message: "Failed to update employee" });
    }
  });

  // Leave record routes
  app.get('/api/employees/:employeeId/leave-records', isAuthenticated, async (req, res) => {
    try {
      const year = req.query.year ? parseInt(req.query.year as string) : undefined;
      const leaveRecords = await storage.getLeaveRecordsByEmployee(req.params.employeeId, year);
      res.json(leaveRecords);
    } catch (error) {
      console.error("Error fetching leave records:", error);
      res.status(500).json({ message: "Failed to fetch leave records" });
    }
  });

  app.get('/api/leave-records/:id', isAuthenticated, async (req, res) => {
    try {
      const leaveRecord = await storage.getLeaveRecord(req.params.id);
      if (!leaveRecord) {
        return res.status(404).json({ message: "Leave record not found" });
      }
      res.json(leaveRecord);
    } catch (error) {
      console.error("Error fetching leave record:", error);
      res.status(500).json({ message: "Failed to fetch leave record" });
    }
  });

  app.post('/api/leave-records', isAuthenticated, async (req, res) => {
    try {
      const validatedData = insertLeaveRecordSchema.parse(req.body);
      const leaveRecord = await storage.createLeaveRecord(validatedData);
      res.status(201).json(leaveRecord);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error creating leave record:", error);
      res.status(500).json({ message: "Failed to create leave record" });
    }
  });

  app.put('/api/leave-records/:id', isAuthenticated, async (req, res) => {
    try {
      const validatedData = insertLeaveRecordSchema.partial().parse(req.body);
      const leaveRecord = await storage.updateLeaveRecord(req.params.id, validatedData);
      if (!leaveRecord) {
        return res.status(404).json({ message: "Leave record not found" });
      }
      res.json(leaveRecord);
    } catch (error) {
      if (error instanceof z.ZodError) {
        const validationError = fromZodError(error);
        return res.status(400).json({ message: validationError.message });
      }
      console.error("Error updating leave record:", error);
      res.status(500).json({ message: "Failed to update leave record" });
    }
  });

  app.delete('/api/leave-records/:id', isAuthenticated, async (req, res) => {
    try {
      const success = await storage.deleteLeaveRecord(req.params.id);
      if (!success) {
        return res.status(404).json({ message: "Leave record not found" });
      }
      res.status(204).send();
    } catch (error) {
      console.error("Error deleting leave record:", error);
      res.status(500).json({ message: "Failed to delete leave record" });
    }
  });

  // CSV import route
  app.post('/api/import/leave-records', isAuthenticated, upload.single('file'), async (req, res) => {
    try {
      if (!req.file) {
        return res.status(400).json({ message: "No file uploaded" });
      }

      const csvData = req.file.buffer.toString('utf-8');
      const records = parseCSV(csvData, {
        columns: ['employeeName', 'startDate', 'endDate', 'reason'],
        skipEmptyLines: true,
        fromLine: 2, // Skip header
      });

      const results = {
        imported: 0,
        errors: [] as Array<{ row: number; error: string; data: any }>,
      };

      for (let i = 0; i < records.length; i++) {
        try {
          const validatedRecord = csvLeaveImportSchema.parse(records[i]);
          
          // Find employee by name
          const allEmployees = await storage.getAllEmployees();
          const employee = allEmployees.find(emp => 
            emp.name.toLowerCase() === validatedRecord.employeeName.toLowerCase()
          );
          
          if (!employee) {
            results.errors.push({
              row: i + 2, // +2 because array is 0-indexed and we skip header
              error: `Employee "${validatedRecord.employeeName}" not found`,
              data: validatedRecord
            });
            continue;
          }

          // Calculate days and year
          const startDate = parseDate(validatedRecord.startDate);
          const endDate = parseDate(validatedRecord.endDate);
          
          if (!startDate || !endDate) {
            results.errors.push({
              row: i + 2,
              error: "Invalid date format. Dates must be in DD/MM/YYYY format",
              data: validatedRecord
            });
            continue;
          }
          
          const daysCount = calculateLeaveDays(startDate, endDate);
          const year = startDate.getFullYear();

          await storage.createLeaveRecord({
            employeeId: employee.id,
            year,
            startDate: validatedRecord.startDate,
            endDate: validatedRecord.endDate,
            daysCount,
            leaveType: "annual",
            reason: validatedRecord.reason || "",
          });

          results.imported++;
        } catch (error) {
          results.errors.push({
            row: i + 2,
            error: error instanceof Error ? error.message : "Unknown error",
            data: records[i]
          });
        }
      }

      res.json(results);
    } catch (error) {
      console.error("Error importing CSV:", error);
      res.status(500).json({ message: "Failed to import CSV file" });
    }
  });

  // Health check
  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', timestamp: new Date().toISOString() });
  });

  const server = createServer(app);
  return server;
}