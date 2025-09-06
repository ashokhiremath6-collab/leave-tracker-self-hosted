# Overview

This is a Leave Tracker application built as a full-stack web application to manage employee leave records and track salary deductions for excess leave usage. The system provides dashboard analytics, employee management, leave record tracking with automatic day calculations, and CSV import functionality for bulk leave data entry.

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

**Primary Database**: SQLite with two main tables:
- **Employees Table**: Stores employee information including name, email, salary, join date, and active status
- **Leave Records Table**: Tracks individual leave periods with automatic day calculations and year-based organization

**Data Validation**: Shared schema definitions between frontend and backend using Zod for consistent validation rules

## Key Business Logic

**Leave Calculation System**: 
- Automatic calculation of leave days between start and end dates (inclusive)
- 30-day annual leave limit with excess day tracking
- Salary deduction calculation for leave days exceeding the annual limit
- Date format standardization using DD-MMM-YYYY format throughout the application

**Dashboard Analytics**:
- Real-time statistics including total employees, current leave status, excess leave cases, and total deductions
- Year-based filtering and leave record aggregation

## External Dependencies

**UI Framework**: Radix UI primitives for accessible, unstyled components
**Database**: Better SQLite3 for embedded database functionality
**Validation**: Zod for runtime type checking and schema validation
**File Processing**: CSV-parse for parsing uploaded CSV files
**Development**: Replit-specific plugins for development environment integration
**Authentication**: Framework prepared but not currently implemented (User table exists in schema)

## Development and Deployment

**Development**: Vite development server with hot module replacement and Express API proxy
**Build Process**: Separate client and server builds - Vite for frontend static assets, esbuild for server bundling
**File Upload**: In-memory file processing for CSV imports with validation and error reporting
**Error Handling**: Centralized error handling with user-friendly error messages and toast notifications