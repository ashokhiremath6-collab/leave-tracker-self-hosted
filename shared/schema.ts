import { sql } from "drizzle-orm";
import { pgTable, varchar, integer, real, boolean, index, unique, timestamp } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Organizations table - supports multi-tenant architecture
export const organizations = pgTable("organizations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  active: boolean("active").notNull().default(true),
});

// Employees table with tenant isolation
export const employees = pgTable("employees", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  name: varchar("name").notNull(),
  email: varchar("email").notNull(),
  grossMonthlySalary: real("gross_monthly_salary").notNull(),
  joinDate: varchar("join_date").notNull(), // DD/MM/YYYY format
  active: boolean("active").notNull().default(true),
}, (table) => [
  // Composite unique constraint - email must be unique per tenant
  unique("employees_email_tenant_unique").on(table.email, table.tenantId),
  index("idx_employees_tenant_id").on(table.tenantId),
]);

// Leave requests table with tenant isolation
export const leaveRequests = pgTable("leave_requests", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  year: integer("year").notNull(),
  startDate: varchar("start_date").notNull(), // DD/MM/YYYY format
  endDate: varchar("end_date").notNull(), // DD/MM/YYYY format
  daysCount: integer("days_count").notNull(),
  leaveType: varchar("leave_type").notNull().default("annual"), // 'annual', 'sick', 'casual'
  reason: varchar("reason"),
  status: varchar("status").notNull().default("pending"), // 'pending', 'approved', 'rejected'
}, (table) => [
  index("idx_leave_requests_tenant_id").on(table.tenantId),
  index("idx_leave_requests_employee_id").on(table.employeeId),
  index("idx_leave_requests_employee_year").on(table.employeeId, table.year),
  index("idx_leave_requests_tenant_employee").on(table.tenantId, table.employeeId),
]);

// Validation schemas
export const insertOrganizationSchema = createInsertSchema(organizations).omit({
  id: true,
  active: true,
});

export const insertEmployeeSchema = createInsertSchema(employees).omit({
  id: true,
  active: true,
  tenantId: true, // Will be injected by middleware
}).extend({
  grossMonthlySalary: z.number().positive("Salary must be positive"),
  email: z.string().email("Invalid email format"),
  joinDate: z.string().min(1, "Join date is required"),
});

export const insertLeaveRequestSchema = createInsertSchema(leaveRequests).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  status: true, // Defaults to pending
}).extend({
  startDate: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  endDate: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  year: z.number().int().min(2020).max(2030),
  daysCount: z.number().int().positive(),
  leaveType: z.enum(["annual", "sick", "casual"]).default("annual"),
});

// Types
export type Organization = typeof organizations.$inferSelect;
export type Employee = typeof employees.$inferSelect;
export type LeaveRequest = typeof leaveRequests.$inferSelect;
export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type InsertEmployee = z.infer<typeof insertEmployeeSchema>;
export type InsertLeaveRequest = z.infer<typeof insertLeaveRequestSchema>;

// Relations
export const organizationsRelations = relations(organizations, ({ many }) => ({
  employees: many(employees),
  leaveRequests: many(leaveRequests),
}));

export const employeesRelations = relations(employees, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [employees.tenantId],
    references: [organizations.id],
  }),
  leaveRequests: many(leaveRequests),
}));

export const leaveRequestsRelations = relations(leaveRequests, ({ one }) => ({
  organization: one(organizations, {
    fields: [leaveRequests.tenantId],
    references: [organizations.id],
  }),
  employee: one(employees, {
    fields: [leaveRequests.employeeId],
    references: [employees.id],
  }),
}));