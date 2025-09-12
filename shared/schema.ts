import { sql } from "drizzle-orm";
import { pgTable, varchar, integer, real, boolean, timestamp, jsonb, index, uniqueIndex } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Organizations table for multi-tenancy
export const organizations = pgTable("organizations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  name: varchar("name").notNull(),
  slug: varchar("slug").notNull().unique(),
  annualLeaveLimit: integer("annual_leave_limit").notNull().default(30),
  workingDaysPerMonth: integer("working_days_per_month").notNull().default(26),
  timezone: varchar("timezone").notNull().default("Asia/Kolkata"),
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const employees = pgTable("employees", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar("organization_id").notNull().references(() => organizations.id),
  name: varchar("name").notNull(),
  email: varchar("email").notNull(),
  grossMonthlySalary: real("gross_monthly_salary").notNull(),
  joinDate: varchar("join_date").notNull(), // DD/MM/YYYY format
  active: boolean("active").notNull().default(true),
}, (table) => ({
  orgIdx: index("idx_employees_org_id").on(table.organizationId),
  uniqueOrgEmail: uniqueIndex("uq_employees_org_email").on(table.organizationId, table.email),
}));

export const leaveRecords = pgTable("leave_records", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  year: integer("year").notNull(),
  startDate: varchar("start_date").notNull(), // DD/MM/YYYY format
  endDate: varchar("end_date").notNull(), // DD/MM/YYYY format
  daysCount: integer("days_count").notNull(),
  leaveType: varchar("leave_type").notNull().default("annual"), // 'annual', 'sick', 'casual'
  reason: varchar("reason"),
}, (table) => [
  index("idx_leave_records_employee_id").on(table.employeeId),
  index("idx_leave_records_employee_year").on(table.employeeId, table.year),
]);

// Insert schemas for organizations
export const insertOrganizationSchema = createInsertSchema(organizations).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  name: z.string().min(1, "Organization name is required"),
  slug: z.string().min(1, "Organization slug is required").regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens"),
  annualLeaveLimit: z.number().int().positive("Annual leave limit must be positive"),
  workingDaysPerMonth: z.number().int().positive("Working days per month must be positive"),
});

// Insert schema will be defined after organizationUsers table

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

export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type InsertOrganizationUser = z.infer<typeof insertOrganizationUserSchema>;
export type InsertEmployee = z.infer<typeof insertEmployeeSchema>;
export type InsertEmployeeForm = z.infer<typeof insertEmployeeFormSchema>;
export type InsertLeaveRecord = z.infer<typeof insertLeaveRecordSchema>;
export type CSVLeaveImport = z.infer<typeof csvLeaveImportSchema>;
export type Organization = typeof organizations.$inferSelect;
export type OrganizationUser = typeof organizationUsers.$inferSelect;
export type Employee = typeof employees.$inferSelect;
export type EmployeeWithOrganization = Employee & { organizationName?: string };
export type LeaveRecord = typeof leaveRecords.$inferSelect;
export type InviteToken = typeof inviteTokens.$inferSelect;

// Session storage table for authentication
// Invite tokens table for organization invitations
export const inviteTokens = pgTable("invite_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  token: varchar("token").notNull().unique(),
  organizationName: varchar("organization_name").notNull(),
  organizationSlug: varchar("organization_slug").notNull(),
  inviterUserId: varchar("inviter_user_id").notNull().references(() => users.id),
  isUsed: boolean("is_used").notNull().default(false),
  usedAt: timestamp("used_at"),
  usedByUserId: varchar("used_by_user_id").references(() => users.id),
  createdAt: timestamp("created_at").defaultNow(),
  expiresAt: timestamp("expires_at"), // null means no expiration
}, (table) => ({
  tokenIdx: index("idx_invite_tokens_token").on(table.token),
  slugIdx: index("idx_invite_tokens_slug").on(table.organizationSlug),
}));

export const sessions = pgTable(
  "sessions",
  {
    sid: varchar("sid").primaryKey(),
    sess: jsonb("sess").notNull(),
    expire: timestamp("expire").notNull(),
  },
  (table) => [index("IDX_session_expire").on(table.expire)],
);

// Users table for authentication with multi-tenant roles
export const users = pgTable("users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  email: varchar("email").unique(),
  firstName: varchar("first_name"),
  lastName: varchar("last_name"),
  profileImageUrl: varchar("profile_image_url"),
  role: varchar("role").notNull().default("user"), // 'super_admin' or 'user'
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  role: z.enum(["super_admin", "user"]).default("user"),
});

export const upsertUserSchema = createInsertSchema(users).omit({
  createdAt: true,
  updatedAt: true,
});

export type InsertUser = z.infer<typeof insertUserSchema>;
export type UpsertUser = z.infer<typeof upsertUserSchema>;
export type User = typeof users.$inferSelect;

// Backward compatibility aliases for organizationConfig (temporary)
export const organizationConfig = organizations;
export type OrganizationConfig = Organization;
export type InsertOrganizationConfig = InsertOrganization;
export const insertOrganizationConfigSchema = insertOrganizationSchema;

// Organization Users table for memberships (moved after users to avoid forward reference)
export const organizationUsers = pgTable("organization_users", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  organizationId: varchar("organization_id").notNull().references(() => organizations.id),
  userId: varchar("user_id").notNull().references(() => users.id),
  role: varchar("role").notNull().default("member"), // 'org_admin' or 'member'
  createdAt: timestamp("created_at").defaultNow(),
  updatedAt: timestamp("updated_at").defaultNow(),
}, (table) => ({
  orgUserIdx: index("idx_organization_users_org_id").on(table.organizationId),
  userIdx: index("idx_organization_users_user_id").on(table.userId),
  uniqueOrgUser: uniqueIndex("uq_org_users_org_user").on(table.organizationId, table.userId),
}));

export const insertOrganizationUserSchema = createInsertSchema(organizationUsers).omit({
  id: true,
  createdAt: true,
  updatedAt: true,
}).extend({
  role: z.enum(["org_admin", "member"]).default("member"),
});

// Invite token schemas
export const insertInviteTokenSchema = createInsertSchema(inviteTokens).omit({
  id: true,
  token: true,
  isUsed: true,
  usedAt: true,
  usedByUserId: true,
  createdAt: true,
}).extend({
  organizationName: z.string().min(1, "Organization name is required"),
  organizationSlug: z.string().min(1, "Organization slug is required").regex(/^[a-z0-9-]+$/, "Slug must contain only lowercase letters, numbers, and hyphens"),
  inviterUserId: z.string().min(1, "Inviter user ID is required"),
});

export const inviteTokenRedemptionSchema = z.object({
  token: z.string().min(1, "Invite token is required"),
});

export type InsertInviteToken = z.infer<typeof insertInviteTokenSchema>;
export type InviteTokenRedemption = z.infer<typeof inviteTokenRedemptionSchema>;

// Invite tokens relations
export const inviteTokensRelations = relations(inviteTokens, ({ one }) => ({
  inviter: one(users, {
    fields: [inviteTokens.inviterUserId],
    references: [users.id],
  }),
  usedBy: one(users, {
    fields: [inviteTokens.usedByUserId],
    references: [users.id],
  }),
}));

// Relations
export const organizationsRelations = relations(organizations, ({ many }) => ({
  employees: many(employees),
  organizationUsers: many(organizationUsers),
}));

export const organizationUsersRelations = relations(organizationUsers, ({ one }) => ({
  organization: one(organizations, {
    fields: [organizationUsers.organizationId],
    references: [organizations.id],
  }),
  user: one(users, {
    fields: [organizationUsers.userId],
    references: [users.id],
  }),
}));

export const usersRelations = relations(users, ({ many }) => ({
  organizationUsers: many(organizationUsers),
}));

export const employeesRelations = relations(employees, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [employees.organizationId],
    references: [organizations.id],
  }),
  leaveRecords: many(leaveRecords),
}));

export const leaveRecordsRelations = relations(leaveRecords, ({ one }) => ({
  employee: one(employees, {
    fields: [leaveRecords.employeeId],
    references: [employees.id],
  }),
}));
