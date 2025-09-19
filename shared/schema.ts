import { sql } from "drizzle-orm";
import { pgTable, varchar, integer, real, boolean, index, unique, timestamp, jsonb } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Session storage table (required for Replit Auth)
export const sessions = pgTable("sessions", {
  sid: varchar("sid").primaryKey(),
  sess: jsonb("sess").notNull(),
  expire: timestamp("expire").notNull(),
}, (table) => [
  index("IDX_session_expire").on(table.expire),
]);

// Organizations table - supports multi-tenant architecture
export const organizations = pgTable("organizations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  slug: varchar("slug").notNull(),
  active: boolean("active").notNull().default(true),
}, (table) => [
  // Slug must be globally unique across all organizations
  unique("organizations_slug_unique").on(table.slug),
  index("idx_organizations_slug").on(table.slug),
]);

// Users table for authentication and role management
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  email: varchar("email").notNull(),
  name: varchar("name").notNull(),
  role: varchar("role").notNull().default("employee"), // 'admin', 'employee'
  employeeId: varchar("employee_id").references(() => employees.id), // Link to employee record if they're an employee
  active: boolean("active").notNull().default(true),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  lastLoginAt: timestamp("last_login_at"),
}, (table) => [
  // Email must be unique per tenant
  unique("users_email_tenant_unique").on(table.email, table.tenantId),
  index("idx_users_tenant_id").on(table.tenantId),
  index("idx_users_email").on(table.email),
  index("idx_users_employee_id").on(table.employeeId),
]);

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
}).extend({
  name: z.string().min(1, "Organization name is required").max(100, "Name too long"),
  slug: z.string()
    .min(1, "Slug is required")
    .transform((val) => {
      // Normalize slug input: trim, lowercase, replace spaces and invalid chars with hyphens
      return val
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9-]/g, '-') // Replace invalid characters with hyphens
        .replace(/^-+|-+$/g, '') // Remove leading and trailing hyphens
        .replace(/-+/g, '-'); // Collapse multiple consecutive hyphens
    })
    .refine((val) => val.length > 0, "Slug is required after normalization")
    .refine((val) => val.length <= 50, "Slug too long")
    .refine((val) => /^[a-z0-9-]+$/.test(val), "Slug can only contain lowercase letters, numbers, and hyphens")
    .refine((val) => /^[a-z0-9]/.test(val), "Slug must start with a letter or number")
    .refine((val) => /[a-z0-9]$/.test(val), "Slug must end with a letter or number"),
  adminEmail: z.string().email("Please enter a valid email address").min(1, "Admin email is required"),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  active: true,
  createdAt: true,
  lastLoginAt: true,
}).extend({
  email: z.string().email("Invalid email format"),
  name: z.string().min(1, "Name is required"),
  role: z.enum(["admin", "employee"]).default("employee"),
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
export type User = typeof users.$inferSelect;
export type Employee = typeof employees.$inferSelect;
export type LeaveRequest = typeof leaveRequests.$inferSelect;
export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type InsertEmployee = z.infer<typeof insertEmployeeSchema>;
export type InsertLeaveRequest = z.infer<typeof insertLeaveRequestSchema>;

// API Response types
export type LeaveBalance = {
  allowableLeave: number;
  usedLeave: number;
  remainingLeave: number;
  excessLeave: number;
  deductionAmount: number;
  dailySalary: number;
};

// Relations
export const organizationsRelations = relations(organizations, ({ many }) => ({
  users: many(users),
  employees: many(employees),
  leaveRequests: many(leaveRequests),
}));

export const usersRelations = relations(users, ({ one }) => ({
  organization: one(organizations, {
    fields: [users.tenantId],
    references: [organizations.id],
  }),
  employee: one(employees, {
    fields: [users.employeeId],
    references: [employees.id],
  }),
}));

export const employeesRelations = relations(employees, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [employees.tenantId],
    references: [organizations.id],
  }),
  user: one(users, {
    fields: [employees.id],
    references: [users.employeeId],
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