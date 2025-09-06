import { sql } from "drizzle-orm";
import { sqliteTable, text, integer, real } from "drizzle-orm/sqlite-core";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const employees = sqliteTable("employees", {
  id: text("id").primaryKey().default(sql`(hex(randomblob(16)))`),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  grossMonthlySalary: real("gross_monthly_salary").notNull(),
  joinDate: text("join_date").notNull(), // DD-MMM-YYYY format
  active: integer("active", { mode: "boolean" }).notNull().default(true),
});

export const leaveRecords = sqliteTable("leave_records", {
  id: text("id").primaryKey().default(sql`(hex(randomblob(16)))`),
  employeeId: text("employee_id").notNull().references(() => employees.id),
  year: integer("year").notNull(),
  startDate: text("start_date").notNull(), // DD-MMM-YYYY format
  endDate: text("end_date").notNull(), // DD-MMM-YYYY format
  daysCount: integer("days_count").notNull(),
  reason: text("reason"),
});

export const insertEmployeeSchema = createInsertSchema(employees).omit({
  id: true,
  active: true,
}).extend({
  grossMonthlySalary: z.number().positive("Salary must be positive"),
  email: z.string().email("Invalid email format"),
  joinDate: z.string().regex(/^\d{2}-[A-Z][a-z]{2}-\d{4}$/, "Date must be in DD-MMM-YYYY format"),
});

export const insertLeaveRecordSchema = createInsertSchema(leaveRecords).omit({
  id: true,
}).extend({
  startDate: z.string().regex(/^\d{2}-[A-Z][a-z]{2}-\d{4}$/, "Date must be in DD-MMM-YYYY format"),
  endDate: z.string().regex(/^\d{2}-[A-Z][a-z]{2}-\d{4}$/, "Date must be in DD-MMM-YYYY format"),
  year: z.number().int().min(2020).max(2030),
  daysCount: z.number().int().positive(),
});

export const csvLeaveImportSchema = z.object({
  employeeName: z.string().min(1, "Employee name is required"),
  startDate: z.string().regex(/^\d{2}-[A-Z][a-z]{2}-\d{4}$/, "Date must be in DD-MMM-YYYY format"),
  endDate: z.string().regex(/^\d{2}-[A-Z][a-z]{2}-\d{4}$/, "Date must be in DD-MMM-YYYY format"),
  reason: z.string().optional(),
});

export type InsertEmployee = z.infer<typeof insertEmployeeSchema>;
export type InsertLeaveRecord = z.infer<typeof insertLeaveRecordSchema>;
export type CSVLeaveImport = z.infer<typeof csvLeaveImportSchema>;
export type Employee = typeof employees.$inferSelect;
export type LeaveRecord = typeof leaveRecords.$inferSelect;

// User schema remains for compatibility
export const users = sqliteTable("users", {
  id: text("id").primaryKey().default(sql`(hex(randomblob(16)))`),
  username: text("username").notNull().unique(),
  password: text("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;
