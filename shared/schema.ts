import { sql } from "drizzle-orm";
import { pgTable, varchar, integer, real, boolean } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

export const employees = pgTable("employees", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  email: varchar("email").notNull().unique(),
  grossMonthlySalary: real("gross_monthly_salary").notNull(),
  joinDate: varchar("join_date").notNull(), // DD/MM/YYYY format
  active: boolean("active").notNull().default(true),
});

export const leaveRecords = pgTable("leave_records", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  year: integer("year").notNull(),
  startDate: varchar("start_date").notNull(), // DD/MM/YYYY format
  endDate: varchar("end_date").notNull(), // DD/MM/YYYY format
  daysCount: integer("days_count").notNull(),
  reason: varchar("reason"),
});

export const insertEmployeeSchema = createInsertSchema(employees).omit({
  id: true,
  active: true,
}).extend({
  grossMonthlySalary: z.number().positive("Salary must be positive"),
  email: z.string().email("Invalid email format"),
  joinDate: z.string().min(1, "Join date is required"),
});

export const insertEmployeeFormSchema = insertEmployeeSchema.extend({
  joinDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Please select a valid date"),
});

export const insertLeaveRecordSchema = createInsertSchema(leaveRecords).omit({
  id: true,
}).extend({
  startDate: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  endDate: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  year: z.number().int().min(2020).max(2030),
  daysCount: z.number().int().positive(),
});

export const csvLeaveImportSchema = z.object({
  employeeName: z.string().min(1, "Employee name is required"),
  startDate: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  endDate: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  reason: z.string().optional(),
});

export type InsertEmployee = z.infer<typeof insertEmployeeSchema>;
export type InsertEmployeeForm = z.infer<typeof insertEmployeeFormSchema>;
export type InsertLeaveRecord = z.infer<typeof insertLeaveRecordSchema>;
export type CSVLeaveImport = z.infer<typeof csvLeaveImportSchema>;
export type Employee = typeof employees.$inferSelect;
export type LeaveRecord = typeof leaveRecords.$inferSelect;

// User schema remains for compatibility
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  username: varchar("username").notNull().unique(),
  password: varchar("password").notNull(),
});

export const insertUserSchema = createInsertSchema(users).pick({
  username: true,
  password: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type User = typeof users.$inferSelect;

// Relations
export const employeesRelations = relations(employees, ({ many }) => ({
  leaveRecords: many(leaveRecords),
}));

export const leaveRecordsRelations = relations(leaveRecords, ({ one }) => ({
  employee: one(employees, {
    fields: [leaveRecords.employeeId],
    references: [employees.id],
  }),
}));
