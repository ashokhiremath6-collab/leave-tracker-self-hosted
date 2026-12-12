import { sql } from "drizzle-orm";
import { pgTable, varchar, integer, real, boolean, index, unique, uniqueIndex, timestamp, jsonb, numeric, date, type AnyPgColumn } from "drizzle-orm/pg-core";
import { relations } from "drizzle-orm";
import { createInsertSchema } from "drizzle-zod";
import { z } from "zod";

// Household money uses exact decimal columns, independent of legacy payroll.
export const householdCategories = pgTable("household_categories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  name: varchar("name", { length: 100 }).notNull(),
  parentId: varchar("parent_id").references((): AnyPgColumn => householdCategories.id),
  level: integer("level").notNull(),
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, table => [
  index("idx_household_categories_tenant").on(table.tenantId),
  uniqueIndex("household_category_sibling_name").on(table.tenantId, sql`coalesce(${table.parentId}, '')`, sql`lower(${table.name})`),
]);

export const householdVendors = pgTable("household_vendors", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  name: varchar("name", { length: 150 }).notNull(),
  archived: boolean("archived").notNull().default(false),
  createdAt: timestamp("created_at").notNull().defaultNow(),
}, table => [
  uniqueIndex("household_vendor_name").on(table.tenantId, sql`lower(${table.name})`),
]);

export const householdVendorCategories = pgTable("household_vendor_categories", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  vendorId: varchar("vendor_id").notNull().references(() => householdVendors.id, { onDelete: "cascade" }),
  categoryId: varchar("category_id").notNull().references(() => householdCategories.id),
}, table => [
  uniqueIndex("household_vendor_category_unique").on(table.tenantId, table.vendorId, table.categoryId),
]);

export const householdExpenses = pgTable("household_expenses", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  expenseDate: date("expense_date", { mode: "string" }).notNull(),
  amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
  description: varchar("description", { length: 250 }).notNull(),
  categoryId: varchar("category_id").notNull().references(() => householdCategories.id),
  subcategoryId: varchar("subcategory_id").references(() => householdCategories.id),
  subsubcategoryId: varchar("subsubcategory_id").references(() => householdCategories.id),
  quantity: numeric("quantity", { precision: 14, scale: 4 }),
  unit: varchar("unit", { length: 50 }),
  items: jsonb("items").$type<{ name: string; quantity: string; unit: string | null; rate?: string | null }[]>().notNull().default(sql`'[]'::jsonb`),
  vendor: varchar("vendor", { length: 150 }),
  vendorId: varchar("vendor_id").references(() => householdVendors.id),
  paymentMethod: varchar("payment_method", { length: 80 }),
  notes: varchar("notes", { length: 2000 }),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, table => [
  index("idx_household_expenses_tenant_date").on(table.tenantId, table.expenseDate),
]);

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
  overtimeEnabled: boolean("overtime_enabled").notNull().default(true),
}, (table) => [
  // Slug must be globally unique across all organizations
  unique("organizations_slug_unique").on(table.slug),
  index("idx_organizations_slug").on(table.slug),
]);

// Work Locations table - stores predefined attendance locations per tenant
export const workLocations = pgTable("work_locations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  name: varchar("name").notNull(),
  latitude: real("latitude").notNull(),
  longitude: real("longitude").notNull(),
  isDefault: boolean("is_default").notNull().default(false),
  active: boolean("active").notNull().default(true),
}, (table) => [
  index("idx_work_locations_tenant_id").on(table.tenantId),
  unique("work_locations_name_tenant_unique").on(table.name, table.tenantId),
]);

export const insertWorkLocationSchema = createInsertSchema(workLocations).omit({
  id: true,
});
export type InsertWorkLocation = z.infer<typeof insertWorkLocationSchema>;
export type WorkLocation = typeof workLocations.$inferSelect;

// Employee Work Locations — many-to-many junction table
export const employeeWorkLocations = pgTable("employee_work_locations", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  workLocationId: varchar("work_location_id").notNull().references(() => workLocations.id),
}, (table) => [
  index("idx_emp_work_loc_tenant").on(table.tenantId),
  index("idx_emp_work_loc_employee").on(table.employeeId),
  unique("emp_work_loc_unique").on(table.employeeId, table.workLocationId),
]);
export type EmployeeWorkLocation = typeof employeeWorkLocations.$inferSelect;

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
  email: varchar("email"), // Null for admin-managed employees without app access
  grossMonthlySalary: real("gross_monthly_salary").notNull(),
  overtimeRate: real("overtime_rate").default(0), // Hourly overtime rate
  joinDate: varchar("join_date").notNull(), // DD/MM/YYYY format
  active: boolean("active").notNull().default(true),
  isDogwalker: boolean("is_dogwalker").notNull().default(false), // If true, user only sees dog walking page
  weeklyOffEntitled: boolean("weekly_off_entitled").notNull().default(false), // If true, employee can mark weekly offs
  attendanceRequired: boolean("attendance_required").notNull().default(false), // If true, employee must mark attendance
  customLocationLat: real("custom_location_lat"), // Custom attendance location latitude (if null, use default Dolphin building)
  customLocationLng: real("custom_location_lng"), // Custom attendance location longitude
  customLocationName: varchar("custom_location_name"), // Name of custom location
  workLocationId: varchar("work_location_id").references(() => workLocations.id), // Reference to predefined work location
  overtimeEligible: boolean("overtime_eligible").notNull().default(false), // If true, employee appears in overtime tracker
  mobileNumber: varchar("mobile_number"), // Optional contact number (not used for login)
  jobRole: varchar("job_role", { length: 120 }), // Work description, independent of account permissions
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
  endDate: varchar("end_date").notNull(), // DD/MM/YYYY format - this is now the SANCTIONED end date
  actualEndDate: varchar("actual_end_date"), // DD/MM/YYYY format - when they actually returned (null if same as endDate)
  daysCount: integer("days_count").notNull(), // Based on sanctioned dates
  actualDaysCount: integer("actual_days_count"), // Based on actual dates (null if same as daysCount)
  leaveType: varchar("leave_type").notNull().default("annual"), // 'annual', 'sick', 'casual'
  reason: varchar("reason"),
  status: varchar("status").notNull().default("pending"), // 'pending', 'approved', 'rejected'
  intimatedInTime: boolean("intimated_in_time").default(true), // Whether arrival/extension was intimated 1 day in advance
  overstayDays: integer("overstay_days").default(0), // Actual days - Sanctioned days (excess days)
  overstayPenaltyDays: real("overstay_penalty_days").default(0), // overstayDays * 1.5
  intimationPenaltyDays: integer("intimation_penalty_days").default(0), // 3 days if not intimated in time
  absenceWithoutPermission: boolean("absence_without_permission").default(false), // If true, days count as 2x in leave balance
}, (table) => [
  index("idx_leave_requests_tenant_id").on(table.tenantId),
  index("idx_leave_requests_employee_id").on(table.employeeId),
  index("idx_leave_requests_employee_year").on(table.employeeId, table.year),
  index("idx_leave_requests_tenant_employee").on(table.tenantId, table.employeeId),
]);

// Overtime entries table with tenant isolation
export const overtimeEntries = pgTable("overtime_entries", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  date: varchar("date").notNull(), // DD/MM/YYYY format
  startTime: varchar("start_time").notNull(), // HH:MM format (24-hour)
  endTime: varchar("end_time").notNull(), // HH:MM format (24-hour)
  hoursWorked: real("hours_worked").notNull(), // Calculated hours
  amount: real("amount").notNull(), // hoursWorked * overtimeRate
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_overtime_entries_tenant_id").on(table.tenantId),
  index("idx_overtime_entries_employee_id").on(table.employeeId),
  index("idx_overtime_entries_tenant_employee").on(table.tenantId, table.employeeId),
  index("idx_overtime_entries_date").on(table.date),
]);

// Loan accounts table to track employee loan/advance accounts
export const loanAccounts = pgTable("loan_accounts", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  openingBalance: real("opening_balance").notNull().default(0),
  openingBalanceDate: varchar("opening_balance_date").notNull(), // DD/MM/YYYY format
  monthlyDeduction: real("monthly_deduction").notNull().default(0), // Routine monthly deduction amount
  currentBalance: real("current_balance").notNull().default(0), // Updated with each transaction
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  // One loan account per employee per tenant
  unique("loan_accounts_employee_tenant_unique").on(table.employeeId, table.tenantId),
  index("idx_loan_accounts_tenant_id").on(table.tenantId),
  index("idx_loan_accounts_employee_id").on(table.employeeId),
]);

// Loan transactions table to track all loan/advance activities
export const loanTransactions = pgTable("loan_transactions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  date: varchar("date").notNull(), // DD/MM/YYYY format
  type: varchar("type").notNull(), // 'opening_balance', 'loan', 'advance', 'monthly_deduction', 'manual_deduction', 'salary_payment'
  amount: real("amount").notNull(), // Positive for loans/advances, negative for deductions
  description: varchar("description"),
  salaryPaid: real("salary_paid"), // For salary_payment type - actual salary paid
  balanceAfter: real("balance_after").notNull(), // Running balance after this transaction
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_loan_transactions_tenant_id").on(table.tenantId),
  index("idx_loan_transactions_employee_id").on(table.employeeId),
  index("idx_loan_transactions_tenant_employee").on(table.tenantId, table.employeeId),
  index("idx_loan_transactions_date").on(table.date),
  index("idx_loan_transactions_type").on(table.type),
]);

// Late attendance records table with tenant isolation
export const lateAttendance = pgTable("late_attendance", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  date: varchar("date").notNull(), // DD/MM/YYYY format
  scheduledTime: varchar("scheduled_time").notNull(), // HH:MM format (24-hour) - when they should arrive
  actualTime: varchar("actual_time").notNull(), // HH:MM format (24-hour) - when they actually arrived
  lateMinutes: integer("late_minutes").notNull(), // Calculated difference in minutes
  deductionAmount: real("deduction_amount").notNull().default(0), // Salary deducted for late arrival (lateMinutes/60 × hourlyRate)
  reason: varchar("reason"), // Optional reason for being late
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_late_attendance_tenant_id").on(table.tenantId),
  index("idx_late_attendance_employee_id").on(table.employeeId),
  index("idx_late_attendance_tenant_employee").on(table.tenantId, table.employeeId),
  index("idx_late_attendance_date").on(table.date),
]);

// Dog walks table with tenant isolation
export const dogWalks = pgTable("dog_walks", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  date: varchar("date").notNull(), // DD/MM/YYYY format
  dogwalker: varchar("dogwalker").notNull(), // "Deepak Thakur" or "Karu Yadav"
  walkTime: varchar("walk_time"), // Optional HH:MM format for time of walk
  notes: varchar("notes"), // Optional notes
  status: varchar("status").notNull().default("pending"), // 'pending' or 'approved'
  createdByUserId: varchar("created_by_user_id"), // User ID who created the entry
  photoUrl: varchar("photo_url"), // URL to uploaded photo
  photoUploadedAt: timestamp("photo_uploaded_at"), // When photo was uploaded
  photoTakenAt: timestamp("photo_taken_at"), // When photo was actually taken (from EXIF)
  photoLatitude: real("photo_latitude"), // GPS latitude when photo was taken
  photoLongitude: real("photo_longitude"), // GPS longitude when photo was taken
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_dog_walks_tenant_id").on(table.tenantId),
  index("idx_dog_walks_date").on(table.date),
  index("idx_dog_walks_dogwalker").on(table.dogwalker),
  index("idx_dog_walks_status").on(table.status),
]);

// Audit logs table with tenant isolation
export const auditLogs = pgTable("audit_logs", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  userId: varchar("user_id").notNull(),
  userName: varchar("user_name").notNull(),
  action: varchar("action").notNull(),
  entityType: varchar("entity_type").notNull(),
  entityId: varchar("entity_id"),
  entityName: varchar("entity_name"),
  details: varchar("details"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_audit_logs_tenant_id").on(table.tenantId),
  index("idx_audit_logs_user_id").on(table.userId),
  index("idx_audit_logs_entity_type").on(table.entityType),
  index("idx_audit_logs_created_at").on(table.createdAt),
]);

// Single-use, 30-minute admin-generated 1-click sign-in tokens
export const magicLoginTokens = pgTable("magic_login_tokens", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tokenHash: varchar("token_hash", { length: 64 }).notNull(),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id, { onDelete: "cascade" }),
  userId: varchar("user_id").notNull().references(() => users.id, { onDelete: "cascade" }),
  createdByUserId: varchar("created_by_user_id").notNull(),
  expiresAt: timestamp("expires_at").notNull(),
  usedAt: timestamp("used_at"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  uniqueIndex("idx_magic_login_tokens_hash").on(table.tokenHash),
  index("idx_magic_login_tokens_tenant_user").on(table.tenantId, table.userId),
]);

// Penalties table for late intimation and overstay penalties
export const penalties = pgTable("penalties", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  penaltyType: varchar("penalty_type").notNull(), // 'late_intimation' or 'overstay'
  penaltyDate: varchar("penalty_date").notNull(), // Date when penalty was recorded (DD/MM/YYYY)
  originalLeaveEndDate: varchar("original_leave_end_date"), // For overstay: original return date
  actualReturnDate: varchar("actual_return_date"), // For overstay: actual return date
  overstayDays: integer("overstay_days"), // For overstay: number of days overstayed
  penaltyDays: real("penalty_days").notNull(), // 3 for late intimation, 1.5x for overstay
  notes: varchar("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_penalties_tenant_id").on(table.tenantId),
  index("idx_penalties_employee_id").on(table.employeeId),
  index("idx_penalties_penalty_type").on(table.penaltyType),
  index("idx_penalties_penalty_date").on(table.penaltyDate),
]);

// Attendance records table for clock-in/clock-out with photo proof
export const attendanceRecords = pgTable("attendance_records", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  clockType: varchar("clock_type").notNull(), // 'clock_in' or 'clock_out'
  photoUrl: varchar("photo_url").notNull(),
  latitude: real("latitude"),
  longitude: real("longitude"),
  timestamp: timestamp("timestamp").defaultNow().notNull(),
  notes: varchar("notes"),
  approvalStatus: varchar("approval_status").notNull().default("pending"), // 'approved', 'pending', 'rejected'
  dolphinDetected: boolean("dolphin_detected").default(false), // True if "Dolphin" sign detected in photo
  approvedBy: varchar("approved_by").references(() => users.id), // Admin who approved (if manual approval)
  approvedAt: timestamp("approved_at"), // When approved
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_attendance_records_tenant_id").on(table.tenantId),
  index("idx_attendance_records_employee_id").on(table.employeeId),
  index("idx_attendance_records_timestamp").on(table.timestamp),
  index("idx_attendance_records_clock_type").on(table.clockType),
  index("idx_attendance_records_approval_status").on(table.approvalStatus),
]);

// Absence records table for tracking employee absences (with/without intimation)
export const absenceRecords = pgTable("absence_records", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  date: varchar("date").notNull(), // DD/MM/YYYY format
  absenceType: varchar("absence_type").notNull(), // 'with_intimation' or 'without_intimation'
  notes: varchar("notes"),
  markedBy: varchar("marked_by").references(() => users.id), // Admin who marked the absence
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_absence_records_tenant_id").on(table.tenantId),
  index("idx_absence_records_employee_id").on(table.employeeId),
  index("idx_absence_records_date").on(table.date),
  unique("absence_records_employee_date_unique").on(table.employeeId, table.date),
]);

// Validation schemas
export const insertOrganizationSchema = createInsertSchema(organizations).omit({
  id: true,
  active: true,
  overtimeEnabled: true,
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
  adminEmail: z.preprocess(
    value => typeof value === "string" ? value.trim() : value,
    z.string().email("Please enter a valid email address").min(1, "Admin email is required"),
  ),
  overtimeEnabled: z.boolean().optional().default(true),
});

export const insertUserSchema = createInsertSchema(users).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  active: true,
  createdAt: true,
  lastLoginAt: true,
}).extend({
  email: z.preprocess(
    value => typeof value === "string" ? value.trim() : value,
    z.string().email("Invalid email format"),
  ),
  name: z.string().min(1, "Name is required"),
  role: z.enum(["admin", "employee", "super_admin"]).default("employee"),
});

const employeeFieldsSchema = createInsertSchema(employees).omit({
  id: true,
  active: true,
  tenantId: true, // Will be injected by middleware
}).extend({
  grossMonthlySalary: z.number().positive("Salary must be positive"),
  overtimeRate: z.number().min(0, "Overtime rate cannot be negative").optional(),
  email: z.preprocess(
    value => typeof value === "string" ? value.trim() || null : value,
    z.string().email("Invalid email format").nullable().optional(),
  ),
  mobileNumber: z.preprocess(
    value => typeof value === "string" ? value.trim() || null : value,
    z.string().refine(
      value => /^[+\d\s().-]+$/.test(value) && value.replace(/\D/g, "").length >= 7 && value.replace(/\D/g, "").length <= 15,
      "Enter a valid mobile number (7–15 digits)",
    ).nullable().optional(),
  ),
  joinDate: z.string().min(1, "Join date is required"),
  jobRole: z.preprocess(
    value => typeof value === "string" ? value.trim() || null : value,
    z.string().max(120, "Role / work description must be 120 characters or fewer").nullable().optional(),
  ),
});

export const insertEmployeeSchema = employeeFieldsSchema.refine(
  employee => !!employee.email || !!employee.mobileNumber,
  { message: "A mobile number is required when no email is provided", path: ["mobileNumber"] },
);

// Validate the merged employee with insertEmployeeSchema before saving an edit.
export const updateEmployeeSchema = employeeFieldsSchema.partial();

export const insertLeaveRequestSchema = createInsertSchema(leaveRequests).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  status: true, // Defaults to pending
  overstayDays: true, // Calculated server-side
  overstayPenaltyDays: true, // Calculated server-side
  intimationPenaltyDays: true, // Calculated server-side
}).extend({
  startDate: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  endDate: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"), // Sanctioned end date
  actualEndDate: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format").optional().nullable(), // Actual return date
  year: z.number().int().min(2020).max(2030),
  daysCount: z.number().int().positive(), // Sanctioned days
  actualDaysCount: z.number().int().positive().optional().nullable(), // Actual days taken
  leaveType: z.enum(["annual", "sick", "casual"]).default("annual"),
  intimatedInTime: z.boolean().optional().default(true), // Whether arrival/extension was intimated 1 day in advance
});

export const insertOvertimeEntrySchema = createInsertSchema(overtimeEntries).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  hoursWorked: true, // Will be calculated
  amount: true, // Will be calculated
  createdAt: true,
}).extend({
  date: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Time must be in HH:MM format (24-hour)"),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Time must be in HH:MM format (24-hour)"),
  employeeId: z.string().min(1, "Employee is required"),
});

export const insertLoanAccountSchema = createInsertSchema(loanAccounts).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  currentBalance: true, // Will be set to openingBalance initially
  createdAt: true,
  updatedAt: true,
}).extend({
  employeeId: z.string().min(1, "Employee is required"),
  openingBalance: z.number().min(0, "Opening balance cannot be negative"),
  openingBalanceDate: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  monthlyDeduction: z.number().min(0, "Monthly deduction cannot be negative").default(0),
});

export const insertLoanTransactionSchema = createInsertSchema(loanTransactions).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  balanceAfter: true, // Will be calculated
  createdAt: true,
}).extend({
  employeeId: z.string().min(1, "Employee is required"),
  date: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  type: z.enum(["opening_balance", "loan", "advance", "monthly_deduction", "manual_deduction", "salary_payment"]),
  amount: z.number(),
  description: z.string().optional(),
  salaryPaid: z.number().positive().optional(),
});

export const insertLateAttendanceSchema = createInsertSchema(lateAttendance).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  lateMinutes: true, // Will be calculated
  deductionAmount: true, // Will be calculated
  createdAt: true,
}).extend({
  employeeId: z.string().min(1, "Employee is required"),
  date: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  scheduledTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Time must be in HH:MM format (24-hour)"),
  actualTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Time must be in HH:MM format (24-hour)"),
  reason: z.string().optional(),
});

export const insertAuditLogSchema = createInsertSchema(auditLogs).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  createdAt: true,
}).extend({
  action: z.enum(["create", "update", "delete", "approve", "reject", "deactivate", "activate"]),
  entityType: z.enum(["employee", "leave", "overtime", "loan", "dog_walk", "user", "organization"]),
});

export const insertPenaltySchema = createInsertSchema(penalties).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  createdAt: true,
}).extend({
  penaltyType: z.enum(["late_intimation", "overstay"]),
  penaltyDate: z.string().min(1, "Penalty date is required"),
  penaltyDays: z.number().positive("Penalty days must be positive"),
});

export const insertDogWalkSchema = createInsertSchema(dogWalks).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  createdAt: true,
  photoUploadedAt: true, // Will be set by server when photo is provided
  photoTakenAt: true, // Will be set from client EXIF data
  photoLatitude: true, // Will be set from client geolocation
  photoLongitude: true, // Will be set from client geolocation
}).extend({
  date: z.string().regex(/^\d{2}\/\d{2}\/\d{4}$/, "Date must be in DD/MM/YYYY format"),
  dogwalker: z.enum(["Deepak Thakur", "Karu Yadav"], { required_error: "Please select a dogwalker" }),
  walkTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Time must be in HH:MM format (24-hour)").optional(),
  notes: z.string().optional(),
  photoUrl: z.string().optional(),
  photoTakenAt: z.string().optional(), // ISO date string from EXIF
  photoLatitude: z.number().optional(), // GPS latitude
  photoLongitude: z.number().optional(), // GPS longitude
});

export const insertAttendanceRecordSchema = createInsertSchema(attendanceRecords).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  createdAt: true,
  timestamp: true, // Will be set by server (or overridden by admin)
}).extend({
  clockType: z.enum(["clock_in", "clock_out", "weekly_off"]),
  photoUrl: z.string().optional().default(""), // Optional - GPS-based attendance doesn't require photo
  latitude: z.number().optional(),
  longitude: z.number().optional(),
  notes: z.string().optional(),
  customTimestamp: z.string().optional(), // Admin-only: ISO timestamp override
});

export const insertAbsenceRecordSchema = createInsertSchema(absenceRecords).omit({
  id: true,
  tenantId: true, // Will be injected by middleware
  createdAt: true,
}).extend({
  absenceType: z.enum(["with_intimation", "without_intimation"]),
  notes: z.string().optional(),
});

// Types
export type Organization = typeof organizations.$inferSelect;
export type User = typeof users.$inferSelect;
export type Employee = typeof employees.$inferSelect;
export type LeaveRequest = typeof leaveRequests.$inferSelect;
export type OvertimeEntry = typeof overtimeEntries.$inferSelect;
export type LoanAccount = typeof loanAccounts.$inferSelect;
export type LoanTransaction = typeof loanTransactions.$inferSelect;
export type LateAttendance = typeof lateAttendance.$inferSelect;
export type DogWalk = typeof dogWalks.$inferSelect;
export type AuditLog = typeof auditLogs.$inferSelect;
export type Penalty = typeof penalties.$inferSelect;
export type AttendanceRecord = typeof attendanceRecords.$inferSelect;
export type AbsenceRecord = typeof absenceRecords.$inferSelect;
export type InsertOrganization = z.infer<typeof insertOrganizationSchema>;
export type InsertUser = z.infer<typeof insertUserSchema>;
export type InsertEmployee = z.infer<typeof insertEmployeeSchema>;
export type InsertLeaveRequest = z.infer<typeof insertLeaveRequestSchema>;
export type InsertOvertimeEntry = z.infer<typeof insertOvertimeEntrySchema>;
export type InsertLoanAccount = z.infer<typeof insertLoanAccountSchema>;
export type InsertLoanTransaction = z.infer<typeof insertLoanTransactionSchema>;
export type InsertLateAttendance = z.infer<typeof insertLateAttendanceSchema>;
export type InsertDogWalk = z.infer<typeof insertDogWalkSchema>;
export type InsertAuditLog = z.infer<typeof insertAuditLogSchema>;
export type InsertPenalty = z.infer<typeof insertPenaltySchema>;
export type InsertAttendanceRecord = z.infer<typeof insertAttendanceRecordSchema>;
export type InsertAbsenceRecord = z.infer<typeof insertAbsenceRecordSchema>;

// API Response types
export type LeaveBalance = {
  allowableLeave: number;
  usedLeave: number;
  remainingLeave: number;
  excessLeave: number;
  deductionAmount: number;
  dailySalary: number;
};

export type OvertimeMonthlySummary = {
  employeeId: string;
  employeeName: string;
  month: string; // MM/YYYY format
  totalHours: number;
  totalAmount: number;
  entries: OvertimeEntry[];
};

export type DogWalkMonthlySummary = {
  month: string; // MM/YYYY format
  deepakThakurCount: number;
  karuYadavCount: number;
  totalWalks: number;
};

// Relations
export const organizationsRelations = relations(organizations, ({ many }) => ({
  users: many(users),
  employees: many(employees),
  leaveRequests: many(leaveRequests),
  overtimeEntries: many(overtimeEntries),
  loanAccounts: many(loanAccounts),
  loanTransactions: many(loanTransactions),
  lateAttendance: many(lateAttendance),
  dogWalks: many(dogWalks),
  auditLogs: many(auditLogs),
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
  overtimeEntries: many(overtimeEntries),
  loanAccount: one(loanAccounts, {
    fields: [employees.id],
    references: [loanAccounts.employeeId],
  }),
  loanTransactions: many(loanTransactions),
  lateAttendance: many(lateAttendance),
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

export const overtimeEntriesRelations = relations(overtimeEntries, ({ one }) => ({
  organization: one(organizations, {
    fields: [overtimeEntries.tenantId],
    references: [organizations.id],
  }),
  employee: one(employees, {
    fields: [overtimeEntries.employeeId],
    references: [employees.id],
  }),
}));

export const loanAccountsRelations = relations(loanAccounts, ({ one, many }) => ({
  organization: one(organizations, {
    fields: [loanAccounts.tenantId],
    references: [organizations.id],
  }),
  employee: one(employees, {
    fields: [loanAccounts.employeeId],
    references: [employees.id],
  }),
  transactions: many(loanTransactions),
}));

export const loanTransactionsRelations = relations(loanTransactions, ({ one }) => ({
  organization: one(organizations, {
    fields: [loanTransactions.tenantId],
    references: [organizations.id],
  }),
  employee: one(employees, {
    fields: [loanTransactions.employeeId],
    references: [employees.id],
  }),
  account: one(loanAccounts, {
    fields: [loanTransactions.employeeId, loanTransactions.tenantId],
    references: [loanAccounts.employeeId, loanAccounts.tenantId],
  }),
}));

export const lateAttendanceRelations = relations(lateAttendance, ({ one }) => ({
  organization: one(organizations, {
    fields: [lateAttendance.tenantId],
    references: [organizations.id],
  }),
  employee: one(employees, {
    fields: [lateAttendance.employeeId],
    references: [employees.id],
  }),
}));

export const dogWalksRelations = relations(dogWalks, ({ one }) => ({
  organization: one(organizations, {
    fields: [dogWalks.tenantId],
    references: [organizations.id],
  }),
}));

export const auditLogsRelations = relations(auditLogs, ({ one }) => ({
  organization: one(organizations, {
    fields: [auditLogs.tenantId],
    references: [organizations.id],
  }),
}));

export const attendanceRecordsRelations = relations(attendanceRecords, ({ one }) => ({
  organization: one(organizations, {
    fields: [attendanceRecords.tenantId],
    references: [organizations.id],
  }),
  employee: one(employees, {
    fields: [attendanceRecords.employeeId],
    references: [employees.id],
  }),
}));

export const absenceRecordsRelations = relations(absenceRecords, ({ one }) => ({
  organization: one(organizations, {
    fields: [absenceRecords.tenantId],
    references: [organizations.id],
  }),
  employee: one(employees, {
    fields: [absenceRecords.employeeId],
    references: [employees.id],
  }),
  markedByUser: one(users, {
    fields: [absenceRecords.markedBy],
    references: [users.id],
  }),
}));

// Salary Structures table - fixed salary components per employee
export const salaryStructures = pgTable("salary_structures", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  basicSalary: real("basic_salary").notNull().default(0),
  railwayPass: real("railway_pass").notNull().default(0),
  dogWalkingFees: real("dog_walking_fees").notNull().default(0),
  carWashingFees: real("car_washing_fees").notNull().default(0),
  otherActivityFees: real("other_activity_fees").notNull().default(0),
  medicalInsurance: real("medical_insurance").notNull().default(0),
  uniforms: real("uniforms").notNull().default(0),
  childrenExpenditure: real("children_expenditure").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
  updatedAt: timestamp("updated_at").defaultNow().notNull(),
}, (table) => [
  unique("salary_structures_employee_tenant_unique").on(table.employeeId, table.tenantId),
  index("idx_salary_structures_tenant_id").on(table.tenantId),
  index("idx_salary_structures_employee_id").on(table.employeeId),
]);

// One paid amount per employee/pay month. This replaces the automatic default
// or legacy payment total rather than adding another salary expense.
export const salaryPeriodPayments = pgTable("salary_period_payments", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id, { onDelete: "cascade" }),
  month: integer("month").notNull(),
  year: integer("year").notNull(),
  salaryPaid: numeric("salary_paid", { precision: 14, scale: 2 }).notNull(),
  paymentDate: date("payment_date", { mode: "string" }).notNull(),
  notes: varchar("notes", { length: 1000 }),
  createdAt: timestamp("created_at").notNull().defaultNow(),
  updatedAt: timestamp("updated_at").notNull().defaultNow(),
}, table => [
  uniqueIndex("salary_period_employee_unique").on(table.tenantId, table.employeeId, table.year, table.month),
  index("idx_salary_period_tenant").on(table.tenantId),
]);

// Salary Children table - children school fees
export const salaryChildren = pgTable("salary_children", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  childName: varchar("child_name").notNull(),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_salary_children_tenant_id").on(table.tenantId),
  index("idx_salary_children_employee_id").on(table.employeeId),
]);

// Salary Custom Components table - additional categories
export const salaryCustomComponents = pgTable("salary_custom_components", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  componentName: varchar("component_name").notNull(),
  monthlyAmount: real("monthly_amount").notNull().default(0),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_salary_custom_components_tenant_id").on(table.tenantId),
  index("idx_salary_custom_components_employee_id").on(table.employeeId),
]);

// Insert schemas
export const insertSalaryStructureSchema = createInsertSchema(salaryStructures).omit({ id: true, createdAt: true, updatedAt: true });
export const insertSalaryChildSchema = createInsertSchema(salaryChildren).omit({ id: true, createdAt: true });
export const insertSalaryCustomComponentSchema = createInsertSchema(salaryCustomComponents).omit({ id: true, createdAt: true });

// Types
export type SalaryStructure = typeof salaryStructures.$inferSelect;
export type InsertSalaryStructure = z.infer<typeof insertSalaryStructureSchema>;
export type SalaryChild = typeof salaryChildren.$inferSelect;
export type InsertSalaryChild = z.infer<typeof insertSalaryChildSchema>;
export type SalaryCustomComponent = typeof salaryCustomComponents.$inferSelect;
export type InsertSalaryCustomComponent = z.infer<typeof insertSalaryCustomComponentSchema>;

// Salary revisions table - tracks when and by how much salary was changed
export const salaryRevisions = pgTable("salary_revisions", {
  id: varchar("id").primaryKey().default(sql`gen_random_uuid()`),
  tenantId: varchar("tenant_id").notNull().references(() => organizations.id),
  employeeId: varchar("employee_id").notNull().references(() => employees.id),
  previousSalary: real("previous_salary").notNull(),
  newSalary: real("new_salary").notNull(),
  effectiveDate: varchar("effective_date").notNull(), // DD/MM/YYYY
  notes: varchar("notes"),
  createdAt: timestamp("created_at").defaultNow().notNull(),
}, (table) => [
  index("idx_salary_revisions_tenant_id").on(table.tenantId),
  index("idx_salary_revisions_employee_id").on(table.employeeId),
]);

export const insertSalaryRevisionSchema = createInsertSchema(salaryRevisions).omit({ id: true, createdAt: true });
export type InsertSalaryRevision = z.infer<typeof insertSalaryRevisionSchema>;
export type SalaryRevision = typeof salaryRevisions.$inferSelect;

// Relations
export const salaryStructuresRelations = relations(salaryStructures, ({ one }) => ({
  organization: one(organizations, {
    fields: [salaryStructures.tenantId],
    references: [organizations.id],
  }),
  employee: one(employees, {
    fields: [salaryStructures.employeeId],
    references: [employees.id],
  }),
}));

export const salaryChildrenRelations = relations(salaryChildren, ({ one }) => ({
  organization: one(organizations, {
    fields: [salaryChildren.tenantId],
    references: [organizations.id],
  }),
  employee: one(employees, {
    fields: [salaryChildren.employeeId],
    references: [employees.id],
  }),
}));

export const salaryCustomComponentsRelations = relations(salaryCustomComponents, ({ one }) => ({
  organization: one(organizations, {
    fields: [salaryCustomComponents.tenantId],
    references: [organizations.id],
  }),
  employee: one(employees, {
    fields: [salaryCustomComponents.employeeId],
    references: [employees.id],
  }),
}));