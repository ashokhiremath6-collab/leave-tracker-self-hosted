import { sql } from "drizzle-orm";
import { pgTable, varchar, integer, real, boolean, timestamp, jsonb, index } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Organizations table for multi-tenant support
export const organizations = pgTable("organizations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  description: varchar("description"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const employees = pgTable("employees", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar("organization_id").references(() => organizations.id), // nullable first, then we'll populate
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
  leaveType: varchar("leave_type").notNull().default("annual"), // 'annual', 'sick', 'casual'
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
  leaveType: z.enum(["annual", "sick", "casual"]).default("annual"),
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
export type EmployeeWithOrganization = Employee & { organizationName: string | null };
export type LeaveRecord = typeof leaveRecords.$inferSelect;

// Session storage table for authentication
export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// Users table for authentication with roles
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar("organization_id").references(() => organizations.id),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  role: varchar("role").notNull().default("employee"), // 'super_admin', 'org_admin', or 'employee'
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export const upsertUserSchema = createInsertSchema(users).omit({
  createdAt: true,
  updatedAt: true,
});

export const insertOrganizationSchema = createInsertSchema(organizations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type UpsertUser = z.infer<typeof upsertUserSchema>;
export type User = typeof users.$inferSelect;
export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type Organization = typeof organizations.$inferSelect;

// Relations
export const organizationsRelations = relations(organizations, ({ many }) => ({
  employees: many(employees),
  users: many(users),
}));

export const employeesRelations = relations(employees, ({ many, one }) => ({
  leaveRecords: many(leaveRecords),
  organization: one(organizations, {
    fields: [employees.organizationId],
    references: [organizations.id],
  }),
}));

export const usersRelations = relations(users, ({ one }) => ({
  organization: one(organizations, {
    fields: [users.organizationId],
    references: [organizations.id],
  }),
}));

export const leaveRecordsRelations = relations(leaveRecords, ({ one }) => ({
  employee: one(employees, {
    fields: [leaveRecords.employeeId],
    references: [employees.id],
  }),
}));
