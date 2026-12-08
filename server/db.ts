import pg from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import * as schema from "@shared/schema";

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL must be set. Did you forget to provision a database?",
  );
}

export const pool = new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 10000,
  idleTimeoutMillis: 30000,
});

pool.on('error', (error) => {
  console.error('Database connection error:', error.message);
});

export const db = drizzle(pool, { schema });

// Bootstrap database schema for production
export async function bootstrapDatabase() {
  try {
    console.log('🔧 Bootstrapping database schema...');
    
    // Enable UUID extension
    await pool.query(`CREATE EXTENSION IF NOT EXISTS "pgcrypto"`);
    
    // Create organizations table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS organizations (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        name varchar NOT NULL,
        slug varchar NOT NULL,
        active boolean NOT NULL DEFAULT true
      )
    `);
    
    // Create users table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id varchar NOT NULL REFERENCES organizations(id),
        email varchar NOT NULL,
        name varchar NOT NULL,
        role varchar NOT NULL DEFAULT 'employee',
        employee_id varchar REFERENCES employees(id),
        active boolean NOT NULL DEFAULT true,
        created_at timestamp NOT NULL DEFAULT now(),
        last_login_at timestamp
      )
    `);
    
    // Create employees table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS employees (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id varchar NOT NULL REFERENCES organizations(id),
        name varchar NOT NULL,
        email varchar,
        gross_monthly_salary real NOT NULL,
        join_date varchar NOT NULL,
        active boolean NOT NULL DEFAULT true
      )
    `);
    
    // Create leave_requests table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS leave_requests (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id varchar NOT NULL REFERENCES organizations(id),
        employee_id varchar NOT NULL REFERENCES employees(id),
        year integer NOT NULL,
        start_date varchar NOT NULL,
        end_date varchar NOT NULL,
        days_count integer NOT NULL,
        leave_type varchar NOT NULL DEFAULT 'annual',
        reason varchar,
        status varchar NOT NULL DEFAULT 'pending'
      )
    `);
    
    // Create sessions table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS sessions (
        sid varchar PRIMARY KEY,
        sess jsonb NOT NULL,
        expire timestamp NOT NULL
      )
    `);
    
    // Create indexes idempotently
    await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS organizations_slug_unique ON organizations(slug)`);
    await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS employees_email_tenant_unique ON employees(email, tenant_id)`);
    await pool.query(`CREATE INDEX IF NOT EXISTS sessions_expire_idx ON sessions(expire)`);
    
    // Check for duplicate users before creating unique constraint
    try {
      const duplicateUsers = await pool.query(`
        SELECT email, tenant_id, COUNT(*) as cnt
        FROM users 
        GROUP BY email, tenant_id 
        HAVING COUNT(*) > 1
      `);
      
      if (duplicateUsers.rows.length === 0) {
        await pool.query(`CREATE UNIQUE INDEX IF NOT EXISTS users_email_tenant_unique ON users(email, tenant_id)`);
      } else {
        console.log('⚠️ Skipping users unique constraint due to duplicates');
      }
    } catch (e) {
      console.log('⚠️ Could not check user duplicates, skipping unique constraint');
    }
    
    // Clean up any existing NULL slugs before creating constraints
    await pool.query(`
      UPDATE organizations 
      SET slug = 'default', name = 'Default Organization', active = true 
      WHERE id = 'default-org-id' AND slug IS DISTINCT FROM 'default'
    `);
    
    // Backfill any remaining NULL slugs deterministically to avoid constraint violations
    await pool.query(`
      UPDATE organizations o
      SET slug = regexp_replace(lower(o.name), '\\s+', '-', 'g') || '-' || substr(o.id, 1, 6)
      WHERE o.slug IS NULL
    `);
    
    // Seed default organization with idempotent upsert
    await pool.query(`
      INSERT INTO organizations (id, name, slug, active) 
      VALUES ('default-org-id', 'Default Organization', 'default', true) 
      ON CONFLICT (id) DO UPDATE 
      SET name = EXCLUDED.name, slug = EXCLUDED.slug, active = true
    `);
    
    // Add new columns to existing tables safely (idempotent ALTER TABLE)
    await pool.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS overtime_rate real NOT NULL DEFAULT 0`);
    await pool.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS is_dogwalker boolean NOT NULL DEFAULT false`);
    await pool.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS weekly_off_entitled boolean NOT NULL DEFAULT false`);
    await pool.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS attendance_required boolean NOT NULL DEFAULT false`);
    await pool.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS work_location_id varchar`);
    await pool.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS custom_location_lat real`);
    await pool.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS custom_location_lng real`);
    await pool.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS custom_location_name varchar`);
    await pool.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS overtime_eligible boolean NOT NULL DEFAULT false`);
    await pool.query(`ALTER TABLE employees ADD COLUMN IF NOT EXISTS mobile_number varchar`);
    await pool.query(`ALTER TABLE late_attendance ADD COLUMN IF NOT EXISTS deduction_amount real NOT NULL DEFAULT 0`);

    // One-time migration: recalculate overtime entries that used 18:30 start time → 18:00
    await pool.query(`
      UPDATE overtime_entries oe
      SET
        start_time = '18:00',
        hours_worked = (
          (CAST(SPLIT_PART(oe.end_time, ':', 1) AS integer) * 60
           + CAST(SPLIT_PART(oe.end_time, ':', 2) AS integer)
           - 1080) / 60.0
        ),
        amount = (
          (CAST(SPLIT_PART(oe.end_time, ':', 1) AS integer) * 60
           + CAST(SPLIT_PART(oe.end_time, ':', 2) AS integer)
           - 1080) / 60.0
        ) * (e.gross_monthly_salary / 200.0)
      FROM employees e
      WHERE oe.employee_id = e.id
        AND oe.start_time = '18:30'
    `);

    await pool.query(`
      CREATE TABLE IF NOT EXISTS salary_revisions (
        id varchar PRIMARY KEY DEFAULT gen_random_uuid(),
        tenant_id varchar NOT NULL REFERENCES organizations(id),
        employee_id varchar NOT NULL REFERENCES employees(id),
        previous_salary real NOT NULL,
        new_salary real NOT NULL,
        effective_date varchar NOT NULL,
        notes varchar,
        created_at timestamp DEFAULT now() NOT NULL
      )
    `);

    console.log('✅ Database bootstrap completed successfully');
  } catch (error) {
    console.error('❌ Database bootstrap failed:', error);
    throw error;
  }
}