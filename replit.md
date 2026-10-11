# Overview

This is "Employee Manager" - a complete multi-tenant employee management application built as a full-stack web application to manage employee leave records, overtime tracking, loans & advances, attendance tracking, and salary deductions. The system provides dashboard analytics, employee management, leave record tracking with automatic day calculations, overtime tracking with dinner allowances, loans and advances management with automatic balance tracking, CSV import functionality for bulk leave data entry, and comprehensive user management with role-based access control.

# User Preferences

Preferred communication style: Simple, everyday language.

# System Architecture

## Frontend Architecture

**Framework**: React with TypeScript using Vite as the build tool and development server
- **Component Library**: Radix UI components with shadcn/ui styling system
- **Styling**: Tailwind CSS with CSS variables for theming and dark mode support
- **State Management**: TanStack Query (React Query) for server state management and caching
- **Routing**: Wouter for lightweight client-side routing
- **Form Handling**: React Hook Form with Zod validation for type-safe form validation
- **UI Components**: Comprehensive set of accessible components including modals, forms, tables, and navigation

## Backend Architecture

**Framework**: Express.js with TypeScript running on Node.js
- **Database**: SQLite with better-sqlite3 for development/production data persistence
- **ORM**: Drizzle ORM with schema validation using Zod
- **File Handling**: Multer for CSV file uploads with in-memory storage
- **API Design**: RESTful API endpoints with consistent error handling and logging middleware
- **Development Tools**: Custom Vite integration for hot module replacement in development

## Data Storage Solutions

**Primary Database**: PostgreSQL with the following main tables:
- **Employees Table**: Stores employee information including name, email, salary, join date, overtime rate, and active status
- **Leave Records Table**: Tracks individual leave periods with automatic day calculations and year-based organization
- **Overtime Entries Table**: Tracks overtime work hours with automatic calculation of overtime pay including Rs 200 dinner allowance
- **Loan Accounts Table**: Stores loan/advance account information including opening balance, monthly deduction settings, and current balance
- **Loan Transactions Table**: Tracks all loan/advance transactions (loans, advances, deductions, salary payments) with running balance
- **Late Attendance Table**: Tracks employee late arrivals with scheduled vs actual arrival times and automatic late minutes calculation

**Data Validation**: Shared schema definitions between frontend and backend using Zod for consistent validation rules

## Key Business Logic

**Leave Calculation System (Fiscal Year Based)**: 
- **Fiscal Year**: April 1 to March 31 (e.g., FY 2025 = April 2025 - March 2026)
- Automatic calculation of leave days between start and end dates (excluding Sundays)
- 30-day fresh leave entitlement at start of each fiscal year
- **Carry-Forward Logic**: Leave balances carry forward year-to-year
  - Positive carry-forward: Unused leave days add to next year's entitlement
  - Negative carry-forward: Excess leave days reduce next year's entitlement
  - Gap years (no leave taken) properly accrue the 30-day entitlement
- Salary deduction calculation for leave days exceeding the allowable balance
- Date format standardization using DD-MMM-YYYY format throughout the application

**Dashboard Analytics**:
- Real-time statistics including total employees, current leave status, excess leave cases, and total deductions
- Year-based filtering and leave record aggregation

**Penalties System**:
- **Late Intimation Penalty**: Staff must inform about boarding a train/flight at least 1 day in advance of their due date. Failure results in a 3-day salary penalty.
- **Overstay Penalty**: If staff overstays beyond their originally granted leave, extra days are counted as 1.5 times the number of days overstayed.
- Admin-only access for recording and managing penalties
- History tracking with penalty type, date, and calculated penalty days

**Salary Structure**:
- Per-employee total salary breakdown visible to admin and the employee
- Fixed monthly components: Basic Salary, Railway Pass, Dog Walking Fees, Car Washing Fees, Other Activity Fees, Medical Insurance, Uniforms
- Children school fees tracking: list of children names with total monthly expenditure input (stored in salary_structures.childrenExpenditure)
- Custom additional components: admin can add any extra salary components with monthly amounts
- Grand total calculation combining all fixed, children, and custom components
- Admin can edit all fields; employees can only view their own salary structure
- Data stored in salary_structures, salary_children, and salary_custom_components tables with tenant isolation

**Loans and Advances System**:
- Track loan and advance accounts for each employee with opening balance and date
- Support for multiple transaction types: new loans, new advances, monthly deductions, manual deductions, and salary payments
- Automatic balance calculation with running transaction history
- Configurable monthly deduction amounts for routine payroll deductions
- Salary payment tracking showing actual salary paid after deductions

**Multi-Tenancy & User Management**:
- Complete multi-tenant architecture with unique URL routing (/t/company-slug/dashboard)
- Row-level data isolation between organizations using shared database with tenant scoping
- Role-based access control with three user levels: employee, admin, and super admin
- User management interface for super admins to change user roles between admin and employee
- Replit OAuth authentication with automatic user creation and tenant assignment
- Super admin privileges based on email whitelist (ashokhiremath6@gmail.com)

**Late Attendance Tracking**:
- Record employee late arrivals with scheduled and actual arrival times
- Automatic calculation of late minutes
- Monthly statistics showing late instances, total late minutes, and average lateness
- Optional reason field for explaining late arrivals
- Admin-only creation and deletion, employees can view their own records

**Dog Walking Tracking**:
- Track dog walks by two designated dogwalkers: Deepak Thakur and Karu Yadav
- Any authenticated user can record walks, but non-admin entries require admin approval
- Admin entries are automatically approved; non-admin entries go to "Under Approval" section
- Admins can approve or reject pending walk entries
- Monthly summary shows total walks per dogwalker for each month (approved only)
- History of all approved dog walks with date, time, and notes
- Delete confirmation dialog prevents accidental deletions
- **Photo Upload Feature**: Dogwalkers can take/upload photos when recording walks
  - Photos stored in Replit Object Storage with presigned URL upload flow
  - HEIC images (iPhone format) automatically converted to JPEG for browser display using heic2any library
  - Photos display in modal overlay with timestamp showing when photo was taken (from file.lastModified)
  - Photos limited to JPEG, PNG, GIF, WebP formats for upload; HEIC files converted on-the-fly for viewing

**GPS-Based Attendance Tracking**:
- Employees mark attendance using GPS location verification (no photo required)
- **Dolphin Building Location**: 18.903319, 72.817428 with 150m verification radius
- **Auto-Approval Logic**: If employee is within 150m of Dolphin building, attendance is auto-approved
- **Manual Approval Required**: If employee is outside 150m radius, attendance goes to pending approval for admin review
- Real-time location status display showing distance from office
- Clock In/Clock Out functionality with monthly calendar view
- Admin can view all employee attendance and approve/reject pending requests

**Absence Tracking (on Attendance Page)**:
- Admins can mark employees as absent by clicking empty cells in the attendance grid
- Two absence types available:
  - **AWI (Absent With Intimation)**: Counts as 1 day of leave (orange badge)
  - **AWOI (Absent Without Intimation)**: Counts as 2x days (1 absence + 1 penalty day) in leave balance (red badge)
- Absence records stored separately in absence_records table with date format DD/MM/YYYY
- Leave balance calculation automatically incorporates absence records
- Click on existing absence badges to delete them

## External Dependencies

**UI Framework**: Radix UI primitives for accessible, unstyled components
**Database**: Better SQLite3 for embedded database functionality
**Validation**: Zod for runtime type checking and schema validation
**File Processing**: CSV-parse for parsing uploaded CSV files
**Development**: Replit-specific plugins for development environment integration
**Authentication**: Full user authentication system with Replit OAuth integration and role-based access control

## Development and Deployment

**Development**: Vite development server with hot module replacement and Express API proxy
**Build Process**: Separate client and server builds - Vite for frontend static assets, esbuild for server bundling
**File Upload**: In-memory file processing for CSV imports with validation and error reporting
**Error Handling**: Centralized error handling with user-friendly error messages and toast notifications


# Agent working instructions

## Scope
Work only on the task I have requested. Identify the smallest set of files and changes needed before editing. Inspect related code only as far as needed to understand and complete that task.

Do not start a general code review, architecture review, refactor, redesign, dependency upgrade, or performance project unless I explicitly request it. Do not pursue unrelated issues you notice. Mention them briefly at the end if they are material.

If my request could reasonably mean two different things, ask one focused question before making a large change. For small ambiguities, make a sensible assumption and state it.

## Changes
Preserve existing behavior outside the requested area. Follow the project's current patterns and reuse existing components. Do not add packages, services, database changes, or new features unless they are necessary for the requested result.

If completing the task requires substantial work beyond the apparent scope, stop and explain the additional work, why it is necessary, and the proposed next step. Wait for my approval before expanding scope.

Do not edit this replit.md file unless I ask you to.

## Verification
Run the smallest relevant check that shows the requested change works. Fix errors caused by your change. Do not launch broad test suites, repeated reviews, or unrelated cleanup without a specific reason.

## Completion
Stop when the requested task works and the relevant check passes. Give me a brief report:
1. What you changed
2. How you checked it
3. Any limitation or decision I need to know about

Do not continue with suggested improvements after reporting completion. Wait for my next instruction.