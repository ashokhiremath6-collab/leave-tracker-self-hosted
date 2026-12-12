import { Router } from 'express';
import { storage } from './storage';
import { returningMembership } from "./returning-membership";
import { insertEmployeeSchema, updateEmployeeSchema, insertLeaveRequestSchema, insertOvertimeEntrySchema, insertOrganizationSchema, insertLoanAccountSchema, insertLoanTransactionSchema, insertLateAttendanceSchema, insertDogWalkSchema, insertPenaltySchema, insertAttendanceRecordSchema, insertWorkLocationSchema, User, InsertAuditLog } from '@shared/schema';
import { tenantMiddleware, authMiddleware } from './middleware';
import { isAuthenticated, isAdmin, isSuperAdmin } from './replitAuth';
import { verifyLocation } from './imageVerification';
import { householdRouter } from './household-expenses';
import { getDashboardOverview } from './dashboard-overview';
import { getLoansSummary } from './loans-summary';
import { salaryPaymentRouter } from './salary-payments';
import { pool } from './db';
import { buildPublicAppUrl } from './app-url';
import { buildAccessLinkInstructions, createAccessLinkToken, MAGIC_LINK_TTL_MINUTES } from './magic-login';

const router = Router({ mergeParams: true });

// Helper: compute grand total salary for an employee (fixed + children + custom)
async function getGrandTotal(employeeId: string, tenantId: string): Promise<number> {
  const structure = await storage.getSalaryStructure(employeeId, tenantId);
  const customs = await storage.getSalaryCustomComponents(employeeId, tenantId);
  const fixed = structure
    ? (structure.basicSalary + structure.railwayPass + structure.dogWalkingFees +
       structure.carWashingFees + structure.otherActivityFees + structure.medicalInsurance +
       structure.uniforms + structure.childrenExpenditure)
    : 0;
  const customTotal = customs.reduce((sum, c) => sum + c.monthlyAmount, 0);
  return fixed + customTotal;
}

// Helper: record a salary revision entry if the total actually changed
async function recordRevisionIfChanged(
  oldTotal: number, newTotal: number,
  employeeId: string, tenantId: string, notes: string
): Promise<void> {
  if (oldTotal === newTotal) {
    console.log(`[salary-revision] No change detected (${oldTotal} → ${newTotal}), skipping revision`);
    return;
  }
  try {
    const today = new Date();
    const dd = String(today.getDate()).padStart(2, '0');
    const mm = String(today.getMonth() + 1).padStart(2, '0');
    const yyyy = today.getFullYear();
    await storage.createSalaryRevision({
      tenantId,
      employeeId,
      previousSalary: oldTotal,
      newSalary: newTotal,
      effectiveDate: `${dd}/${mm}/${yyyy}`,
      notes,
    });
    console.log(`[salary-revision] Recorded revision for employee ${employeeId}: ${oldTotal} → ${newTotal} (${notes})`);
  } catch (err) {
    console.error('[salary-revision] Failed to record salary revision:', err);
  }
}

// Convert UTC timestamp to IST (UTC+5:30) and extract time/date components
function toIST(utcDate: Date) {
  const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
  const ist = new Date(utcDate.getTime() + IST_OFFSET_MS);
  return {
    hours: ist.getUTCHours(),
    minutes: ist.getUTCMinutes(),
    date: ist.getUTCDate(),
    month: ist.getUTCMonth() + 1,
    year: ist.getUTCFullYear(),
  };
}

async function autoCreateOvertimeFromClockOut(record: any, tenantId: string) {
  try {
    if (record.clockType !== 'clock_out' || record.approvalStatus !== 'approved') {
      return;
    }
    
    // Only create overtime for eligible employees
    const employee = await storage.getEmployee(record.employeeId, tenantId);
    if (!employee || !employee.overtimeEligible) {
      return;
    }

    // Use IST time for overtime calculation (server runs in UTC)
    const ts = new Date(record.timestamp);
    const ist = toIST(ts);

    // For cross-midnight shifts: clock-outs before 6 AM IST belong to the previous day
    let { date, month, year } = ist;
    if (ist.hours < 6) {
      const prev = new Date(Date.UTC(year, month - 1, date) - 24 * 60 * 60 * 1000);
      date = prev.getUTCDate();
      month = prev.getUTCMonth() + 1;
      year = prev.getUTCFullYear();
    }

    const dateStr = `${String(date).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;
    const endTime = `${String(ist.hours).padStart(2, '0')}:${String(ist.minutes).padStart(2, '0')}`;

    const existingEntries = await storage.getOvertimeEntries(tenantId, record.employeeId);
    const todayEntries = existingEntries.filter(e => e.date === dateStr);
    // An early-morning OT entry always ends at '09:30'; full-day or late-evening entries do not.
    const hasNonEarlyOT = todayEntries.some(e => e.endTime !== '09:30');
    if (hasNonEarlyOT) {
      console.log(`[Auto-Overtime] Non-early OT entry already exists for employee ${record.employeeId} on ${dateStr}, skipping`);
      return;
    }

    // ── MONTHLY WORKING DAYS THRESHOLD → FULL DAY OT ────────────────────────
    // Entitlement: one day off per week. Threshold = daysInMonth − floor(daysInMonth÷7).
    // If the employee has worked MORE distinct days this month than the threshold,
    // the current day is a full-day OT — regardless of which day of the week it is.
    // The weekly off can be taken on any day; we don't require a weekly_off record.
    if (employee.weeklyOffEntitled) {
      const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
      const threshold = daysInMonth - Math.floor(daysInMonth / 7);

      // Count distinct attributed dates worked this month
      const allRecords = await storage.getAttendanceRecordsByEmployee(record.employeeId, tenantId);
      const workedDates = new Set<string>();
      for (const r of allRecords) {
        if (r.clockType !== 'clock_out' || r.approvalStatus !== 'approved') continue;
        const ist2 = toIST(new Date(r.timestamp));
        let { date: d, month: m, year: y } = ist2;
        if (ist2.hours < 6) {
          const prev = new Date(Date.UTC(y, m - 1, d) - 86400000);
          d = prev.getUTCDate(); m = prev.getUTCMonth() + 1; y = prev.getUTCFullYear();
        }
        if (m === month && y === year) workedDates.add(`${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}/${y}`);
      }
      workedDates.add(dateStr); // always include today

      if (workedDates.size > threshold) {
        // Delete any early-morning OT for this date — full-day entry covers it
        for (const e of todayEntries.filter(e => e.endTime === '09:30')) {
          await storage.deleteOvertimeEntry(e.id, tenantId);
        }

        // Find clock-in for this day to use as start time
        const clockOutUTC = new Date(Date.UTC(year, month - 1, date));
        const todayStartUTC = clockOutUTC;
        const todayEndUTC = new Date(clockOutUTC.getTime() + 86400000);
        const todayRecs = allRecords.filter(r => {
          const d2 = new Date(r.timestamp);
          return d2 >= todayStartUTC && d2 < todayEndUTC && r.approvalStatus === 'approved';
        });
        const clockInRecord = todayRecs.find(r => r.clockType === 'clock_in');

        let startTime = '10:00'; // default if clock-in not found
        if (clockInRecord) {
          const ciIST = toIST(new Date(clockInRecord.timestamp));
          startTime = `${String(ciIST.hours).padStart(2, '0')}:${String(ciIST.minutes).padStart(2, '0')}`;
        }

        const entry = await storage.createOvertimeEntry({
          employeeId: record.employeeId,
          tenantId,
          date: dateStr,
          startTime,
          endTime,
        });
        console.log(`[Auto-Overtime] Extra working day OT (${workedDates.size}/${threshold} days in ${month}/${year}) for ${record.employeeId}: ${dateStr} ${startTime}–${endTime}, amount=₹${entry.amount}`);
        return; // Full day counted as OT — skip regular late-OT logic
      } else {
        console.log(`[Auto-Overtime] Day ${dateStr} within monthly limit (${workedDates.size}/${threshold}), no extra-day OT`);
        // Fall through to regular 6 PM OT logic below
      }
    }
    // ── END MONTHLY WORKING DAYS OT CHECK ────────────────────────────────────

    // Regular overtime: only if clock-out is after 18:00 IST
    // For cross-midnight clock-outs (hours < 6), treat them as 24+ hours
    // e.g. 01:30 AM → 25*60+30 = 1530 minutes, not 90
    const rawMinutes = ist.hours * 60 + ist.minutes;
    const totalMinutes = ist.hours < 6 ? rawMinutes + 24 * 60 : rawMinutes;
    const overtimeThreshold = 18 * 60;
    if (totalMinutes <= overtimeThreshold) {
      return;
    }

    // Deduct half of late minutes from overtime if employee was late that day
    let effectiveEndMinutes = totalMinutes;
    const lateRecords = await storage.getLateAttendanceRecords(tenantId, record.employeeId);
    const lateRecord = lateRecords.find(r => r.date === dateStr);
    if (lateRecord && lateRecord.lateMinutes > 0) {
      const deduction = Math.floor(lateRecord.lateMinutes / 2);
      effectiveEndMinutes -= deduction;
      console.log(`[Auto-Overtime] Late deduction for ${record.employeeId} on ${dateStr}: ${lateRecord.lateMinutes} late mins → -${deduction} OT mins`);
    }

    if (effectiveEndMinutes <= overtimeThreshold) {
      console.log(`[Auto-Overtime] OT zeroed out after late deduction for ${record.employeeId} on ${dateStr}, skipping`);
      return;
    }

    // Modulo 24h so cross-midnight times display correctly (e.g. 1530 min → 01:30, not 25:30)
    const adjustedClockMinutes = effectiveEndMinutes % (24 * 60);
    const adjustedEndTime = `${String(Math.floor(adjustedClockMinutes / 60)).padStart(2, '0')}:${String(adjustedClockMinutes % 60).padStart(2, '0')}`;

    const entry = await storage.createOvertimeEntry({
      employeeId: record.employeeId,
      tenantId,
      date: dateStr,
      startTime: '18:00',
      endTime: adjustedEndTime,
    });
    console.log(`[Auto-Overtime] Created overtime entry for employee ${record.employeeId}: ${dateStr} 18:00–${adjustedEndTime}, amount=₹${entry.amount}`);
  } catch (error) {
    console.error('[Auto-Overtime] Failed to auto-create overtime entry:', error);
  }
}

// Early-morning overtime: if a driver clocks in between 06:00 and 09:29 IST,
// the time from clock-in to 09:30 counts as overtime.
// Clock-ins before 06:00 are treated as overnight stays and do NOT qualify.
async function autoCreateOvertimeFromClockIn(record: any, tenantId: string) {
  try {
    if (record.clockType !== 'clock_in' || record.approvalStatus !== 'approved') return;

    const employee = await storage.getEmployee(record.employeeId, tenantId);
    if (!employee || !employee.overtimeEligible) return;

    const ist = toIST(new Date(record.timestamp));

    // Before 06:00 = overnight stay — no early-morning OT
    if (ist.hours < 6) return;

    // 09:30 or later = not early enough to qualify
    const clockInMinutes = ist.hours * 60 + ist.minutes;
    const earlyOTCutoff = 9 * 60 + 30; // 09:30
    if (clockInMinutes >= earlyOTCutoff) return;

    const dateStr = `${String(ist.date).padStart(2, '0')}/${String(ist.month).padStart(2, '0')}/${ist.year}`;

    // Skip if a full-day or late-evening OT entry already exists for this date
    const existingEntries = await storage.getOvertimeEntries(tenantId, record.employeeId);
    const todayEntries = existingEntries.filter(e => e.date === dateStr);
    if (todayEntries.some(e => e.endTime !== '09:30')) return; // Full-day/late OT already covers today
    if (todayEntries.some(e => e.endTime === '09:30')) return; // Early morning OT already created

    const startTime = `${String(ist.hours).padStart(2, '0')}:${String(ist.minutes).padStart(2, '0')}`;
    const entry = await storage.createOvertimeEntry({
      employeeId: record.employeeId,
      tenantId,
      date: dateStr,
      startTime,
      endTime: '09:30',
    });
    console.log(`[Auto-Overtime] Early morning OT for ${record.employeeId}: ${dateStr} ${startTime}–09:30, amount=₹${entry.amount}`);
  } catch (error) {
    console.error('[Auto-Overtime] Failed to create early-morning overtime entry:', error);
  }
}

// Compensatory off adjustment: no-op since overtime is now based on monthly working-day
// threshold (daysInMonth - floor(daysInMonth/7)) rather than per-week Sunday checks.
// Use the admin Recalculate button to retroactively fix OT if weekly-off days change.
async function autoAdjustCompensatoryOff(_weeklyOffRecord: any, _tenantId: string) {
  // Intentionally empty — monthly threshold logic in autoCreateOvertimeFromClockOut handles this.
}

// Auto-create a late attendance record when a clock-in is approved after 09:30 IST.
// Deduction = (minutes late from 09:30) × hourlyRate (grossMonthlySalary / 200 / 60).
async function autoCreateLateAttendanceFromClockIn(record: any, tenantId: string) {
  try {
    if (record.clockType !== 'clock_in' || record.approvalStatus !== 'approved') return;

    const ist = toIST(new Date(record.timestamp));
    const clockInMinutes = ist.hours * 60 + ist.minutes;
    const scheduledMinutes = 9 * 60 + 30; // 09:30

    if (clockInMinutes <= scheduledMinutes) return; // on time or early

    const dateStr = `${String(ist.date).padStart(2, '0')}/${String(ist.month).padStart(2, '0')}/${ist.year}`;

    // Skip if a late record already exists for this date
    const existing = await storage.getLateAttendanceRecords(tenantId, record.employeeId);
    if (existing.some(r => r.date === dateStr)) return;

    const actualTime = `${String(ist.hours).padStart(2, '0')}:${String(ist.minutes).padStart(2, '0')}`;

    const late = await storage.createLateAttendance({
      employeeId: record.employeeId,
      tenantId,
      date: dateStr,
      scheduledTime: '09:30',
      actualTime,
    });
    console.log(`[Auto-Late] ${record.employeeId} on ${dateStr}: arrived ${actualTime}, deduction ₹${late.deductionAmount}`);
  } catch (error) {
    console.error('[Auto-Late] Failed to create late attendance record:', error);
  }
}

// Helper function to create audit log entries
async function logAction(
  req: any,
  action: InsertAuditLog['action'],
  entityType: InsertAuditLog['entityType'],
  entityId?: string,
  entityName?: string,
  details?: string
) {
  try {
    const user = req.dbUser as User;
    if (!user) return;
    
    await storage.createAuditLog({
      tenantId: req.tenantId,
      userId: user.id,
      userName: user.name,
      action,
      entityType,
      entityId,
      entityName,
      details,
    });
  } catch (error) {
    console.error('Failed to create audit log:', error);
  }
}

// Apply tenant middleware to all routes
router.use(tenantMiddleware);

// Routes are now registered only as /api/* paths since router is mounted twice in index.ts

// Authentication routes (no auth middleware needed) - Public endpoint to check auth status
router.get('/api/auth/user', async (req: any, res) => {
  try {
    // Check if user is authenticated
    if (!req.isAuthenticated() || !req.user?.claims?.email) {
      // Return null for unauthenticated users (not an error)
      return res.json(null);
    }
    
    const userEmail = req.user.claims.email;
    
    // First, try to find user in current tenant
    let user = await storage.getUserByEmail(userEmail, req.tenantId);
    let returningOrg;
    const explicitTenant = /^\/t\/[^/]+/.test(req.originalUrl || "");
    if (!explicitTenant) {
      const preferred = typeof req.query.organisation === "string" ? req.query.organisation : undefined;
      const membership = returningMembership(await storage.getUserByEmailAcrossOrgs(userEmail), preferred);
      if (membership) {
        const { organization, ...member } = membership;
        user = member;
        returningOrg = organization;
        if (member.role === "super_admin" && preferred) {
          const selected = await storage.getOrganizationBySlug(preferred);
          if (selected?.active) returningOrg = selected;
        }
      } else {
        user = undefined;
      }
    }
    
    // If not found and user is a super admin, look in default organization
    if (!user) {
      const defaultOrg = await storage.getDefaultOrganization();
      const defaultOrgUser = await storage.getUserByEmail(userEmail, defaultOrg.id);
      
      // If found in default org and is super admin, use that user
      if (defaultOrgUser && defaultOrgUser.role === 'super_admin') {
        user = defaultOrgUser;
      }
    }
    
    if (!user || !user.active) {
      return res.json(null); // User not found, return null instead of error
    }
    
    // Check if user's linked employee is a dogwalker and get employee name
    let isDogwalker = false;
    let employeeName: string | null = null;
    if (user.employeeId) {
      const employee = await storage.getEmployee(user.employeeId, user.tenantId);
      if (employee) {
        employeeName = employee.name;
        if (employee.isDogwalker) {
          isDogwalker = true;
        }
      }
    }
    
    const organisation = returningOrg || await storage.getOrganizationById(req.tenantId);
    res.json({ ...user, isDogwalker, employeeName, organizationSlug: organisation?.slug });
  } catch (error) {
    console.error("Error fetching user:", error);
    // A database/network failure must not masquerade as a lost login.
    res.status(503).json({ message: "Unable to check sign-in. Please retry." });
  }
});

// Tenant configuration endpoint (no auth required, tenant-scoped)
router.get('/api/tenant/config', async (req: any, res) => {
  try {
    // Always use the current tenant from the URL
    // Superadmins can access any tenant, regular users are restricted by auth
    const organizationId = req.tenantId;
    
    const organization = await storage.getOrganizationById(organizationId);
    if (!organization) {
      return res.status(404).json({ error: "Organization not found" });
    }
    
    res.json({
      overtimeEnabled: organization.overtimeEnabled,
      organizationName: organization.name,
      organizationSlug: organization.slug
    });
  } catch (error) {
    console.error("Error fetching tenant config:", error);
    res.status(500).json({ error: "Failed to fetch tenant configuration" });
  }
});

// Apply auth middleware to protected routes
router.use(authMiddleware);
router.use('/api/household-expenses', isAdmin, householdRouter);
router.use('/api/salary-payments', isAuthenticated, salaryPaymentRouter);

// Admin 1-click access link generator (30-minute, single-use, always live domain in production)
router.post('/api/auth/magic-link', isAdmin, async (req, res) => {
  try {
    const actor = req.dbUser as User;
    const { userId, employeeId } = req.body || {};

    if (!userId && !employeeId) {
      return res.status(400).json({ error: 'Specify a userId or employeeId' });
    }

    const organization = await storage.getOrganizationById(req.tenantId);
    if (!organization || !organization.active) {
      return res.status(404).json({ error: 'Organization not found' });
    }

    let targetUser: User | undefined;
    let recipientName = '';

    if (userId) {
      targetUser = await storage.getUser(String(userId), req.tenantId);
      if (!targetUser || !targetUser.active) {
        return res.status(404).json({ error: 'Active user not found in this organisation' });
      }
      if (targetUser.role === 'super_admin' && actor.role !== 'super_admin') {
        return res.status(403).json({ error: 'Only a super admin can generate an access link for a super admin' });
      }
      if (targetUser.role === 'employee' && targetUser.employeeId) {
        const linkedEmployee = await storage.getEmployee(targetUser.employeeId, req.tenantId);
        if (linkedEmployee && !linkedEmployee.email) {
          return res.status(400).json({ error: 'This employee is admin-managed and has no email for app access' });
        }
        recipientName = linkedEmployee?.name || targetUser.name;
      } else {
        recipientName = targetUser.name;
      }
    } else if (employeeId) {
      const employee = await storage.getEmployee(String(employeeId), req.tenantId);
      if (!employee || !employee.active) {
        return res.status(404).json({ error: 'Active employee not found in this organisation' });
      }
      const trimmedEmail = employee.email?.trim();
      if (!trimmedEmail) {
        return res.status(400).json({ error: 'Add an email address to this employee first to grant app access' });
      }
      recipientName = employee.name;
      targetUser = await storage.getUserByEmail(trimmedEmail, req.tenantId);
      if (!targetUser) {
        targetUser = await storage.createUser({
          email: trimmedEmail,
          name: employee.name,
          role: 'employee',
          employeeId: employee.id,
          tenantId: req.tenantId,
        });
      } else if (!targetUser.active) {
        return res.status(400).json({ error: 'This user account is deactivated' });
      } else if (!targetUser.employeeId) {
        await storage.updateUserEmployeeId(targetUser.id, employee.id, req.tenantId);
      }
    }

    if (!targetUser) {
      return res.status(404).json({ error: 'User not found' });
    }

    const { token, expiresAt } = await createAccessLinkToken(pool, {
      tenantId: req.tenantId,
      userId: targetUser.id,
      createdByUserId: actor.id,
    });

    const url = buildPublicAppUrl(`/api/auth/magic/${token}`, req);
    const message = buildAccessLinkInstructions({
      recipientName: recipientName || targetUser.name,
      organizationName: organization.name,
      url,
      expiresInMinutes: MAGIC_LINK_TTL_MINUTES,
    });

    res.json({
      url,
      expiresAt: expiresAt.toISOString(),
      expiresInMinutes: MAGIC_LINK_TTL_MINUTES,
      recipientName: recipientName || targetUser.name,
      recipientEmail: targetUser.email,
      organizationName: organization.name,
      message,
    });
  } catch (error) {
    console.error('Error generating 1-click access link:', error);
    res.status(500).json({ error: 'Failed to generate 1-click access link' });
  }
});

// Debug endpoint to help diagnose employee linking issues
router.get('/api/me/debug', async (req, res) => {
  try {
    const dbUser = req.dbUser as any;
    const reqEmployee = (req as any).employee;
    
    res.json({
      user: {
        id: dbUser?.id,
        email: dbUser?.email,
        role: dbUser?.role,
        employeeId: dbUser?.employeeId || null,
        tenantId: dbUser?.tenantId
      },
      emailMatchedEmployee: reqEmployee ? {
        id: reqEmployee.id,
        name: reqEmployee.name,
        email: reqEmployee.email
      } : null,
      requestTenantId: req.tenantId,
      message: dbUser?.employeeId 
        ? 'User has employeeId linked' 
        : (reqEmployee ? 'Employee found by email match' : 'No employee link found')
    });
  } catch (error) {
    res.status(500).json({ error: "Debug endpoint failed" });
  }
});

// Get current user's employee profile (self-scoped)
router.get('/api/me/employee', async (req, res) => {
  try {
    const dbUser = req.dbUser as any;
    const reqEmployee = (req as any).employee;
    
    console.log('[/api/me/employee] Debug:', {
      userId: dbUser?.id,
      userEmail: dbUser?.email,
      userEmployeeId: dbUser?.employeeId,
      reqEmployeeId: reqEmployee?.id,
      tenantId: req.tenantId
    });
    
    // Check if user has employee record via dbUser.employeeId or req.employee (email-based)
    let employee = null;
    
    if (dbUser?.employeeId) {
      employee = await storage.getEmployee(dbUser.employeeId, req.tenantId);
      console.log('[/api/me/employee] Fetched by employeeId:', employee?.id, employee?.name);
    } else if (reqEmployee) {
      employee = reqEmployee;
      console.log('[/api/me/employee] Using email-matched employee:', employee?.id, employee?.name);
    }
    
    // Return employee profile or null (consistent with /api/auth/user pattern)
    res.json(employee || null);
  } catch (error) {
    console.error("Error fetching user's employee profile:", error);
    res.status(500).json({ error: "Failed to fetch employee profile" });
  }
});

// Work Locations routes - Admin only
router.get('/api/work-locations', async (req, res) => {
  try {
    const locations = await storage.getAllWorkLocations(req.tenantId);
    res.json(locations);
  } catch (error) {
    console.error('Error fetching work locations:', error);
    res.status(500).json({ error: 'Failed to fetch work locations' });
  }
});

router.get('/api/work-locations/:id', async (req, res) => {
  try {
    const location = await storage.getWorkLocation(req.params.id, req.tenantId);
    if (!location) {
      return res.status(404).json({ error: 'Work location not found' });
    }
    res.json(location);
  } catch (error) {
    console.error('Error fetching work location:', error);
    res.status(500).json({ error: 'Failed to fetch work location' });
  }
});

router.post('/api/work-locations', isAdmin, async (req, res) => {
  try {
    const result = insertWorkLocationSchema.safeParse({
      ...req.body,
      tenantId: req.tenantId,
    });
    
    if (!result.success) {
      return res.status(400).json({ error: result.error.message });
    }
    
    const location = await storage.createWorkLocation(result.data);
    await logAction(req, 'create', 'work_location', location.id, location.name, `Created work location: ${location.name} (${location.latitude}, ${location.longitude})`);
    res.status(201).json(location);
  } catch (error: any) {
    console.error('Error creating work location:', error);
    if (error.message?.includes('duplicate key') || error.message?.includes('unique constraint')) {
      return res.status(400).json({ error: 'A location with this name already exists' });
    }
    res.status(500).json({ error: 'Failed to create work location' });
  }
});

router.patch('/api/work-locations/:id', isAdmin, async (req, res) => {
  try {
    const existingLocation = await storage.getWorkLocation(req.params.id, req.tenantId);
    if (!existingLocation) {
      return res.status(404).json({ error: 'Work location not found' });
    }
    
    const location = await storage.updateWorkLocation(req.params.id, req.body, req.tenantId);
    await logAction(req, 'update', 'work_location', location.id, location.name, `Updated work location: ${location.name}`);
    res.json(location);
  } catch (error: any) {
    console.error('Error updating work location:', error);
    if (error.message?.includes('duplicate key') || error.message?.includes('unique constraint')) {
      return res.status(400).json({ error: 'A location with this name already exists' });
    }
    res.status(500).json({ error: 'Failed to update work location' });
  }
});

router.delete('/api/work-locations/:id', isAdmin, async (req, res) => {
  try {
    const location = await storage.getWorkLocation(req.params.id, req.tenantId);
    if (!location) {
      return res.status(404).json({ error: 'Work location not found' });
    }
    
    await storage.deleteWorkLocation(req.params.id, req.tenantId);
    await logAction(req, 'delete', 'work_location', req.params.id, location.name, `Deleted work location: ${location.name}`);
    res.json({ success: true });
  } catch (error) {
    console.error('Error deleting work location:', error);
    res.status(500).json({ error: 'Failed to delete work location' });
  }
});

// Bulk endpoint: all employee→location assignments for the tenant
router.get('/api/employee-work-locations', async (req, res) => {
  try {
    const employees = await storage.getAllEmployees(req.tenantId);
    const result: Record<string, any[]> = {};
    await Promise.all(employees.map(async (emp) => {
      result[emp.id] = await storage.getEmployeeWorkLocations(emp.id, req.tenantId);
    }));
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee work locations' });
  }
});

// Employee work location assignment routes
router.get('/api/employees/:employeeId/work-locations', async (req, res) => {
  try {
    const locations = await storage.getEmployeeWorkLocations(req.params.employeeId, req.tenantId);
    res.json(locations);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee work locations' });
  }
});

router.put('/api/employees/:employeeId/work-locations', isAdmin, async (req, res) => {
  try {
    const { locationIds } = req.body;
    if (!Array.isArray(locationIds)) {
      return res.status(400).json({ error: 'locationIds must be an array' });
    }
    await storage.setEmployeeWorkLocations(req.params.employeeId, req.tenantId, locationIds);
    const locations = await storage.getEmployeeWorkLocations(req.params.employeeId, req.tenantId);
    res.json(locations);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update employee work locations' });
  }
});

// Employee routes - Admin only for listing all employees, employees can only see themselves
router.get('/api/employees', async (req, res) => {
  try {
    // If user is admin or super_admin, return all employees
    const userRole = (req.dbUser as any)?.role;
    if (userRole === 'admin' || userRole === 'super_admin') {
      const employees = await storage.getAllEmployees(req.tenantId);
      res.json(employees);
    } else {
      // Non-admin users can only see themselves if they have an employee record
      if ((req.dbUser as any)?.employeeId) {
        const employee = await storage.getEmployee((req.dbUser as any).employeeId, req.tenantId);
        res.json(employee ? [employee] : []);
      } else {
        res.json([]);
      }
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employees' });
  }
});

// Get current user's employee record
router.get('/api/employees/me', async (req, res) => {
  try {
    const dbUser = req.dbUser as any;
    const reqEmployee = (req as any).employee;
    
    // Try to get employee from user's employeeId or from email match
    let employee = null;
    if (dbUser?.employeeId) {
      employee = await storage.getEmployee(dbUser.employeeId, req.tenantId);
    }
    if (!employee && reqEmployee) {
      employee = reqEmployee;
    }
    
    if (!employee) {
      return res.status(404).json({ error: 'Employee record not found for current user' });
    }
    
    res.json(employee);
  } catch (error) {
    console.error('Failed to get current employee:', error);
    res.status(500).json({ error: 'Failed to get employee record' });
  }
});

router.get('/api/employees/:id', async (req, res) => {
  try {
    const employee = await storage.getEmployee(req.params.id, req.tenantId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    
    // Only admin/super_admin or the employee themselves can view employee details
    const dbUser = req.dbUser as any;
    const reqEmployee = (req as any).employee;
    const isAdmin = dbUser?.role === 'admin' || dbUser?.role === 'super_admin';
    const isOwnRecord = dbUser?.employeeId === req.params.id || reqEmployee?.id === req.params.id;
    
    if (!isAdmin && !isOwnRecord) {
      return res.status(403).json({ error: 'Forbidden: You can only view your own employee record' });
    }
    
    res.json(employee);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee' });
  }
});

// Admin-only employee management routes
router.post('/api/employees', isAdmin, async (req, res) => {
  try {
    const validatedData = insertEmployeeSchema.parse(req.body);
    const employee = await storage.createEmployee({ ...validatedData, tenantId: req.tenantId });
    await logAction(req, 'create', 'employee', employee.id, employee.name, employee.email ? `Created employee with email ${employee.email}` : 'Created admin-managed employee without email');
    res.status(201).json(employee);
  } catch (error) {
    res.status(400).json({ error: 'Invalid employee data', details: error });
  }
});

router.put('/api/employees/:id', isAdmin, async (req, res) => {
  try {
    const validatedData = updateEmployeeSchema.parse(req.body);
    const existing = await storage.getEmployee(req.params.id, req.tenantId);
    if (!existing) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    insertEmployeeSchema.parse({ ...existing, ...validatedData });
    const employee = await storage.updateEmployee(req.params.id, validatedData, req.tenantId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    // Auto-record salary revision when gross monthly salary changes
    if (
      existing &&
      validatedData.grossMonthlySalary !== undefined &&
      existing.grossMonthlySalary !== validatedData.grossMonthlySalary
    ) {
      const today = new Date();
      const dd = String(today.getDate()).padStart(2, '0');
      const mm = String(today.getMonth() + 1).padStart(2, '0');
      const yyyy = today.getFullYear();
      await storage.createSalaryRevision({
        tenantId: req.tenantId,
        employeeId: employee.id,
        previousSalary: existing.grossMonthlySalary,
        newSalary: validatedData.grossMonthlySalary,
        effectiveDate: `${dd}/${mm}/${yyyy}`,
        notes: req.body.salaryRevisionNote || null,
      });
    }
    await logAction(req, 'update', 'employee', employee.id, employee.name, `Updated employee details`);
    res.json(employee);
  } catch (error) {
    res.status(400).json({ error: 'Invalid employee data', details: error });
  }
});

router.get('/api/employees/:id/salary-revisions', async (req, res) => {
  try {
    // Employees can only see their own revisions; admins can see anyone's
    if (!req.dbUser) return res.status(401).json({ error: 'Unauthorized' });
    const isAdminUser = req.dbUser.role === 'admin' || req.dbUser.role === 'super_admin';
    if (!isAdminUser) {
      const employee = await storage.getEmployee(req.params.id, req.tenantId);
      if (!employee || employee.email !== req.dbUser.email) {
        return res.status(403).json({ error: 'Forbidden' });
      }
    }
    const revisions = await storage.getSalaryRevisions(req.params.id, req.tenantId);
    console.log(`[salary-revisions GET] emp=${req.params.id} tenant=${req.tenantId} count=${revisions.length}`);
    res.json(revisions);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch salary revisions' });
  }
});

router.delete('/api/salary-revisions/:revisionId', isAdmin, async (req, res) => {
  try {
    const deleted = await storage.deleteSalaryRevision(req.params.revisionId, req.tenantId);
    if (!deleted) return res.status(404).json({ error: 'Revision not found' });
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete salary revision' });
  }
});

router.post('/api/employees/:id/salary-revisions', isAdmin, async (req, res) => {
  try {
    const { previousSalary, newSalary, effectiveDate, notes } = req.body;
    if (previousSalary === undefined || newSalary === undefined || !effectiveDate) {
      return res.status(400).json({ error: 'previousSalary, newSalary, and effectiveDate are required' });
    }
    const revision = await storage.createSalaryRevision({
      tenantId: req.tenantId,
      employeeId: req.params.id,
      previousSalary: Number(previousSalary),
      newSalary: Number(newSalary),
      effectiveDate,
      notes: notes || null,
    });
    res.json(revision);
  } catch (error) {
    console.error('Failed to create manual salary revision:', error);
    res.status(500).json({ error: 'Failed to create salary revision' });
  }
});

router.patch('/api/employees/:id/toggle-active', isAdmin, async (req, res) => {
  console.log('[BACKEND] Toggle active request received for employee:', req.params.id, 'tenant:', req.tenantId);
  try {
    const employee = await storage.toggleEmployeeActive(req.params.id, req.tenantId);
    console.log('[BACKEND] Toggle result:', employee);
    if (!employee) {
      console.log('[BACKEND] Employee not found');
      return res.status(404).json({ error: 'Employee not found' });
    }
    const action = employee.active ? 'activate' : 'deactivate';
    await logAction(req, action, 'employee', employee.id, employee.name, `${employee.active ? 'Activated' : 'Deactivated'} employee`);
    console.log('[BACKEND] Sending success response, active status:', employee.active);
    res.json(employee);
  } catch (error) {
    console.error('[BACKEND] Toggle failed with error:', error);
    res.status(500).json({ error: 'Failed to toggle employee status' });
  }
});

// Toggle weekly off entitlement for an employee
router.patch('/api/employees/:id/toggle-weekly-off', isAdmin, async (req, res) => {
  try {
    const employee = await storage.getEmployee(req.params.id, req.tenantId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    
    const newValue = !employee.weeklyOffEntitled;
    const updated = await storage.updateEmployee(req.params.id, { 
      weeklyOffEntitled: newValue 
    }, req.tenantId);
    
    await logAction(req, 'update', 'employee', req.params.id, employee.name, 
      `${newValue ? 'Enabled' : 'Disabled'} weekly off entitlement`);
    
    res.json(updated);
  } catch (error) {
    console.error('Failed to toggle weekly off:', error);
    res.status(500).json({ error: 'Failed to toggle weekly off status' });
  }
});

router.patch('/api/employees/:id/toggle-attendance-required', isAdmin, async (req, res) => {
  try {
    const employee = await storage.getEmployee(req.params.id, req.tenantId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    
    const newValue = !employee.attendanceRequired;
    const updated = await storage.updateEmployee(req.params.id, { 
      attendanceRequired: newValue 
    }, req.tenantId);
    
    await logAction(req, 'update', 'employee', req.params.id, employee.name, 
      `${newValue ? 'Enabled' : 'Disabled'} attendance requirement`);
    
    res.json(updated);
  } catch (error) {
    console.error('Failed to toggle attendance required:', error);
    res.status(500).json({ error: 'Failed to toggle attendance status' });
  }
});

router.delete('/api/employees/:id', isAdmin, async (req, res) => {
  try {
    const employee = await storage.getEmployee(req.params.id, req.tenantId);
    const success = await storage.deleteEmployee(req.params.id, req.tenantId);
    if (!success) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    await logAction(req, 'delete', 'employee', req.params.id, employee?.name, `Deleted employee`);
    res.status(204).send();
  } catch (error) {
    // Check if this is a data integrity error (employee has leave records or overtime entries)
    if (error instanceof Error && (error.message.includes('leave records exist') || error.message.includes('overtime entries exist'))) {
      return res.status(409).json({ error: error.message });
    }
    // For other errors, return generic message
    res.status(500).json({ error: 'Failed to delete employee' });
  }
});

// Leave request routes - Admin sees all, employees see only their own
router.get('/api/leave-requests', async (req, res) => {
  try {
    const { employeeId } = req.query;
    const userRole = (req.dbUser as any)?.role;
    
    if (userRole === 'admin' || userRole === 'super_admin') {
      // Admins/super_admins can see all leave requests, optionally filtered by employee
      if (employeeId) {
        const requests = await storage.getLeaveRequestsByEmployee(
          String(employeeId),
          req.tenantId
        );
        res.json(requests);
      } else {
        const requests = await storage.getAllLeaveRequests(req.tenantId);
        res.json(requests);
      }
    } else {
      // Employees can only see their own leave requests
      if (req.dbUser?.employeeId) {
        const requests = await storage.getLeaveRequestsByEmployee(
          req.dbUser.employeeId,
          req.tenantId
        );
        res.json(requests);
      } else {
        res.json([]);
      }
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch leave requests' });
  }
});

router.get('/api/employees/:employeeId/leave-requests', async (req, res) => {
  try {
    // Only admin/super_admin or the employee themselves can view their leave requests
    const dbUser = req.dbUser as any;
    const reqEmployee = (req as any).employee;
    const isAdmin = dbUser?.role === 'admin' || dbUser?.role === 'super_admin';
    const isOwnRecord = dbUser?.employeeId === req.params.employeeId || reqEmployee?.id === req.params.employeeId;
    
    if (!isAdmin && !isOwnRecord) {
      return res.status(403).json({ error: 'Forbidden: You can only view your own leave requests' });
    }
    
    const { year } = req.query;
    const requests = await storage.getLeaveRequestsByEmployee(
      req.params.employeeId,
      req.tenantId,
      year ? parseInt(String(year)) : undefined
    );
    res.json(requests);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee leave requests' });
  }
});

// Employee-scoped leave request creation - employeeId comes from URL params (not form data)
router.post('/api/employees/:employeeId/leave-requests', isAdmin, async (req, res) => {
  try {
    const { getFiscalYearFromDateString, calculateLeaveDays } = await import('@shared/leave-utils');
    
    // Validate request body without status, year, and employeeId fields (employeeId comes from URL)
    const validatedData = insertLeaveRequestSchema.omit({ status: true, year: true, employeeId: true }).parse(req.body);
    
    // Use employeeId from URL params to ensure correct employee assignment
    const employeeId = req.params.employeeId;
    
    // Calculate FISCAL year from startDate (April-March fiscal year)
    let year: number;
    try {
      year = getFiscalYearFromDateString(validatedData.startDate);
      if (!Number.isFinite(year) || year < 1900 || year > 2100) {
        throw new Error('Invalid fiscal year calculated from startDate');
      }
    } catch (error) {
      return res.status(400).json({ error: 'Invalid startDate format or calculated fiscal year', details: error });
    }
    
    // Calculate penalties based on actual vs sanctioned dates
    let overstayDays = 0;
    let overstayPenaltyDays = 0;
    let intimationPenaltyDays = 0;
    let actualDaysCount = validatedData.actualDaysCount;
    
    // If actualEndDate is provided and different from endDate, calculate overstay
    if (validatedData.actualEndDate && validatedData.actualEndDate !== validatedData.endDate) {
      // Calculate actual days if not provided
      if (!actualDaysCount) {
        actualDaysCount = calculateLeaveDays(validatedData.startDate, validatedData.actualEndDate);
      }
      overstayDays = Math.max(0, actualDaysCount - validatedData.daysCount);
      overstayPenaltyDays = overstayDays * 1.5; // 1.5x penalty for overstay
    }
    
    // If not intimated in time, add 3 days penalty
    if (validatedData.intimatedInTime === false) {
      intimationPenaltyDays = 3;
    }
    
    const request = await storage.createLeaveRequest({ 
      ...validatedData, 
      employeeId,  // Use employeeId from URL params
      year,  // Now stores fiscal year (e.g., 2025 for FY 2025-26)
      status: 'approved',
      tenantId: req.tenantId,
      actualDaysCount: actualDaysCount || null,
      overstayDays,
      overstayPenaltyDays,
      intimationPenaltyDays
    });
    
    const employee = await storage.getEmployee(employeeId, req.tenantId);
    await logAction(req, 'create', 'leave', request.id, employee?.name, `Created leave request: ${validatedData.startDate} to ${validatedData.endDate} (${validatedData.daysCount} days)`);
    res.status(201).json(request);
  } catch (error) {
    res.status(400).json({ error: 'Invalid leave request data', details: error });
  }
});

// Only admins can edit leave requests
router.put('/api/leave-requests/:id', isAdmin, async (req, res) => {
  try {
    const { getFiscalYearFromDateString, calculateLeaveDays } = await import('@shared/leave-utils');
    
    // Allow partial updates but omit status and year fields from validation
    const validatedData = insertLeaveRequestSchema.omit({ status: true, year: true }).partial().parse(req.body);
    
    // If startDate is being updated, recalculate FISCAL year server-side
    let updateData: any = { ...validatedData };
    if (validatedData.startDate) {
      try {
        const year = getFiscalYearFromDateString(validatedData.startDate);
        if (!Number.isFinite(year) || year < 1900 || year > 2100) {
          throw new Error('Invalid fiscal year calculated from startDate');
        }
        updateData.year = year;
      } catch (error) {
        return res.status(400).json({ error: 'Invalid startDate format or calculated fiscal year', details: error });
      }
    }
    
    // Get existing leave request to merge with updates for penalty calculation
    const existingRequest = await storage.getLeaveRequest(req.params.id, req.tenantId);
    if (!existingRequest) {
      return res.status(404).json({ error: 'Leave request not found' });
    }
    
    // Calculate merged values for penalty calculation
    const startDate = validatedData.startDate || existingRequest.startDate;
    const endDate = validatedData.endDate || existingRequest.endDate;
    const daysCount = validatedData.daysCount || existingRequest.daysCount;
    const actualEndDate = validatedData.actualEndDate !== undefined ? validatedData.actualEndDate : existingRequest.actualEndDate;
    const intimatedInTime = validatedData.intimatedInTime !== undefined ? validatedData.intimatedInTime : existingRequest.intimatedInTime;
    
    // Calculate penalties based on actual vs sanctioned dates
    let overstayDays = 0;
    let overstayPenaltyDays = 0;
    let intimationPenaltyDays = 0;
    let actualDaysCount = validatedData.actualDaysCount !== undefined ? validatedData.actualDaysCount : existingRequest.actualDaysCount;
    
    // If actualEndDate is provided and different from endDate, calculate overstay
    if (actualEndDate && actualEndDate !== endDate) {
      // Calculate actual days if not provided
      if (!actualDaysCount) {
        actualDaysCount = calculateLeaveDays(startDate, actualEndDate);
      }
      overstayDays = Math.max(0, actualDaysCount - daysCount);
      overstayPenaltyDays = overstayDays * 1.5; // 1.5x penalty for overstay
    }
    
    // If not intimated in time, add 3 days penalty
    if (intimatedInTime === false) {
      intimationPenaltyDays = 3;
    }
    
    updateData.actualDaysCount = actualDaysCount || null;
    updateData.overstayDays = overstayDays;
    updateData.overstayPenaltyDays = overstayPenaltyDays;
    updateData.intimationPenaltyDays = intimationPenaltyDays;
    
    const request = await storage.updateLeaveRequest(req.params.id, updateData, req.tenantId);
    if (!request) {
      return res.status(404).json({ error: 'Leave request not found' });
    }
    res.json(request);
  } catch (error) {
    res.status(400).json({ error: 'Invalid leave request data', details: error });
  }
});

// Only admins can delete leave requests
router.delete('/api/leave-requests/:id', isAdmin, async (req, res) => {
  try {
    const deleted = await storage.deleteLeaveRequest(req.params.id, req.tenantId);
    if (!deleted) {
      return res.status(404).json({ error: 'Leave request not found' });
    }
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete leave request' });
  }
});

// Leave balance routes - Admin or self only (contains salary-derived data)
router.get('/api/employees/:employeeId/leave-balance', async (req, res) => {
  try {
    // Only admin/super_admin or the employee themselves can view their leave balance
    const dbUser = req.dbUser as any;
    const reqEmployee = (req as any).employee;
    const isAdmin = dbUser?.role === 'admin' || dbUser?.role === 'super_admin';
    const isOwnRecord = dbUser?.employeeId === req.params.employeeId || reqEmployee?.id === req.params.employeeId;
    
    if (!isAdmin && !isOwnRecord) {
      return res.status(403).json({ error: 'Forbidden: You can only view your own leave balance' });
    }
    
    const { year } = req.query;
    const balance = await storage.getEmployeeLeaveBalance(
      req.params.employeeId,
      req.tenantId,
      year ? parseInt(String(year)) : undefined
    );
    res.json(balance);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch leave balance' });
  }
});

// Overtime routes
router.get('/api/overtime', async (req, res) => {
  // Use session-based auth (no OAuth token refresh) so expired tokens don't block access
  if (!req.isAuthenticated()) {
    return res.status(401).json({ message: "Unauthorized" });
  }
  try {
    // Check if overtime is enabled for this organization
    const organization = await storage.getOrganizationById(req.tenantId);
    if (!organization?.overtimeEnabled) {
      return res.status(403).json({ error: 'Overtime tracking is not enabled for this organization' });
    }

    const dbUser = req.dbUser as any;
    const userRole = dbUser?.role;
    const isUserAdmin = userRole === 'admin' || userRole === 'super_admin';
    let employeeId = req.query.employeeId ? String(req.query.employeeId) : undefined;

    if (!isUserAdmin) {
      // Employees can only fetch their own overtime entries
      const ownEmployeeId = dbUser?.employeeId;
      if (!ownEmployeeId) {
        return res.status(403).json({ error: 'No employee profile linked to your account' });
      }
      // Force the employeeId to their own — ignore any query param
      employeeId = ownEmployeeId;
    }

    const entries = await storage.getOvertimeEntries(req.tenantId, employeeId);
    console.log(`[GET /api/overtime] user=${dbUser?.email} role=${userRole} employeeId=${employeeId} entries=${entries.length}`);
    res.json(entries);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch overtime entries' });
  }
});

router.post('/api/overtime', isAdmin, async (req, res) => {
  try {
    // Check if overtime is enabled for this organization
    const organization = await storage.getOrganizationById(req.tenantId);
    if (!organization?.overtimeEnabled) {
      return res.status(403).json({ error: 'Overtime tracking is not enabled for this organization' });
    }
    
    const validatedData = insertOvertimeEntrySchema.parse(req.body);
    
    const entry = await storage.createOvertimeEntry({
      ...validatedData,
      tenantId: req.tenantId,
    });
    res.status(201).json(entry);
  } catch (error) {
    res.status(400).json({ error: 'Invalid overtime entry data', details: error });
  }
});

router.delete('/api/overtime/:id', isAdmin, async (req, res) => {
  try {
    // Check if overtime is enabled for this organization
    const organization = await storage.getOrganizationById(req.tenantId);
    if (!organization?.overtimeEnabled) {
      return res.status(403).json({ error: 'Overtime tracking is not enabled for this organization' });
    }
    
    const deleted = await storage.deleteOvertimeEntry(req.params.id, req.tenantId);
    if (!deleted) {
      return res.status(404).json({ error: 'Overtime entry not found' });
    }
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete overtime entry' });
  }
});

router.get('/api/overtime/monthly-summary', isAdmin, async (req, res) => {
  try {
    // Check if overtime is enabled for this organization
    const organization = await storage.getOrganizationById(req.tenantId);
    if (!organization?.overtimeEnabled) {
      return res.status(403).json({ error: 'Overtime tracking is not enabled for this organization' });
    }
    
    const { employeeId, month, year } = req.query;
    
    if (!employeeId || !month || !year) {
      return res.status(400).json({ error: 'employeeId, month, and year are required' });
    }
    
    const summary = await storage.getOvertimeMonthlySummary(
      req.tenantId,
      String(employeeId),
      String(month),
      String(year)
    );
    res.json(summary);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch overtime summary' });
  }
});

// Backfill overtime from past clock-out records (admin only)
router.post('/api/overtime/backfill', isAdmin, async (req, res) => {
  try {
    const organization = await storage.getOrganizationById(req.tenantId);
    if (!organization?.overtimeEnabled) {
      return res.status(403).json({ error: 'Overtime tracking is not enabled for this organization' });
    }

    const { since } = req.body; // ISO date string e.g. "2026-02-01"
    const sinceDate = since ? new Date(since) : new Date('2026-02-01'); // Default: import from Feb 1

    const allRecords = await storage.getAttendanceRecords(req.tenantId);
    const clockOuts = allRecords.filter(r =>
      r.clockType === 'clock_out' &&
      r.approvalStatus === 'approved' &&
      new Date(r.timestamp) >= sinceDate
    );

    let created = 0;
    let skipped = 0;

    // Cache employee data to avoid repeated DB calls
    const employeeCache: Record<string, any> = {};

    for (const record of clockOuts) {
      // Only process overtime-eligible employees
      if (!employeeCache[record.employeeId]) {
        employeeCache[record.employeeId] = await storage.getEmployee(record.employeeId, req.tenantId);
      }
      const emp = employeeCache[record.employeeId];
      if (!emp || !emp.overtimeEligible) {
        skipped++;
        continue;
      }

      const ts = new Date(record.timestamp);
      const ist = toIST(ts);
      // Cross-midnight clock-outs (hours < 6) add 24h so the threshold comparison is correct
      const rawMinutesThreshold = ist.hours * 60 + ist.minutes;
      const totalMinutes = ist.hours < 6 ? rawMinutesThreshold + 24 * 60 : rawMinutesThreshold;
      const overtimeThreshold = 18 * 60; // 18:00 IST

      if (totalMinutes <= overtimeThreshold) {
        console.log(`[Overtime Backfill] Skipping ${emp.name}: clock-out at ${ist.hours}:${String(ist.minutes).padStart(2,'0')} IST (not after 18:00)`);
        skipped++;
        continue;
      }

      let { date, month, year } = ist;
      if (ist.hours < 6) {
        const prev = new Date(Date.UTC(year, month - 1, date) - 24 * 60 * 60 * 1000);
        date = prev.getUTCDate();
        month = prev.getUTCMonth() + 1;
        year = prev.getUTCFullYear();
      }

      const dateStr = `${String(date).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}`;

      const existingEntries = await storage.getOvertimeEntries(req.tenantId, record.employeeId);
      const alreadyExists = existingEntries.some(e => e.date === dateStr);

      if (alreadyExists) {
        skipped++;
        continue;
      }

      // Deduct half of late minutes from overtime if employee was late that day
      // Cross-midnight clock-outs (hours < 6) are treated as 24+ hour minutes so threshold is met
      const rawMinutesBackfill = ist.hours * 60 + ist.minutes;
      let effectiveEndMinutes = ist.hours < 6 ? rawMinutesBackfill + 24 * 60 : rawMinutesBackfill;
      const lateRecords = await storage.getLateAttendanceRecords(req.tenantId, record.employeeId);
      const lateRecord = lateRecords.find(r => r.date === dateStr);
      if (lateRecord && lateRecord.lateMinutes > 0) {
        const deduction = Math.floor(lateRecord.lateMinutes / 2);
        effectiveEndMinutes -= deduction;
        console.log(`[Overtime Backfill] Late deduction for ${emp.name} on ${dateStr}: ${lateRecord.lateMinutes} late mins → -${deduction} OT mins`);
      }

      if (effectiveEndMinutes <= 18 * 60) {
        console.log(`[Overtime Backfill] OT zeroed out after late deduction for ${emp.name} on ${dateStr}, skipping`);
        skipped++;
        continue;
      }

      // Modulo 24h so cross-midnight times display correctly (e.g. 1530 min → 01:30, not 25:30)
      const adjustedClockMinutesBackfill = effectiveEndMinutes % (24 * 60);
      const adjustedEndTime = `${String(Math.floor(adjustedClockMinutesBackfill / 60)).padStart(2, '0')}:${String(adjustedClockMinutesBackfill % 60).padStart(2, '0')}`;

      await storage.createOvertimeEntry({
        employeeId: record.employeeId,
        tenantId: req.tenantId,
        date: dateStr,
        startTime: '18:00',
        endTime: adjustedEndTime,
      });
      created++;
    }

    const eligibleNames = [...new Set(Object.values(employeeCache).filter((e: any) => e?.overtimeEligible).map((e: any) => e.name))];
    console.log(`[Overtime Backfill] Created ${created}, skipped ${skipped} from ${clockOuts.length} clock-outs. Eligible employees: [${eligibleNames.join(', ') || 'none'}]`);
    res.json({ created, skipped, total: clockOuts.length });
  } catch (error) {
    console.error('[Overtime Backfill] Error:', error);
    res.status(500).json({ error: 'Failed to backfill overtime entries' });
  }
});

// Recalculate overtime for a specific employee — processes ALL their approved clock-outs,
// deleting and re-creating OT entries so Sunday/missed-weekly-off logic catches up.
router.post('/api/overtime/recalculate', isAdmin, async (req, res) => {
  try {
    const { employeeId } = req.body;
    if (!employeeId) return res.status(400).json({ error: 'employeeId required' });
    const allRecords = await storage.getAttendanceRecordsByEmployee(employeeId, req.tenantId);

    // Collect all unique work-day dates with approved records
    const approvedRecords = allRecords.filter(r => r.approvalStatus === 'approved' &&
      (r.clockType === 'clock_in' || r.clockType === 'clock_out'));
    const uniqueDates = [...new Set(approvedRecords.map(r => getOTDateStr(new Date(r.timestamp))))];

    // Delete all existing OT entries for these dates, then recreate from scratch
    for (const dateStr of uniqueDates) {
      await deleteOTForDate(employeeId, req.tenantId, dateStr);
    }
    // Process early-morning OT from clock-ins first
    const clockIns = allRecords.filter(r => r.clockType === 'clock_in' && r.approvalStatus === 'approved');
    for (const record of clockIns) {
      await autoCreateOvertimeFromClockIn(record, req.tenantId);
      await autoCreateLateAttendanceFromClockIn(record, req.tenantId);
    }
    // Then process clock-outs (late-evening and Sunday OT)
    const clockOuts = allRecords.filter(r => r.clockType === 'clock_out' && r.approvalStatus === 'approved');
    for (const record of clockOuts) {
      await autoCreateOvertimeFromClockOut(record, req.tenantId);
    }

    console.log(`[OT Recalculate] Processed ${clockIns.length} clock-ins + ${clockOuts.length} clock-outs for employee ${employeeId}`);
    res.json({ processed: clockOuts.length + clockIns.length });
  } catch (error) {
    console.error('[OT Recalculate] Error:', error);
    res.status(500).json({ error: 'Failed to recalculate overtime' });
  }
});

// Late attendance routes
router.get('/api/late-attendance', authMiddleware, async (req: any, res) => {
  try {
    const dbUser = req.dbUser as any;
    const reqEmployee = (req as any).employee;
    const isAdminUser = dbUser?.role === 'admin' || dbUser?.role === 'super_admin';
    const { employeeId } = req.query;
    
    if (isAdminUser) {
      const records = await storage.getLateAttendanceRecords(
        req.tenantId,
        employeeId ? String(employeeId) : undefined
      );
      return res.json(records);
    } else {
      // Non-admin users can only see their own late attendance records
      const employeeIdToUse = dbUser?.employeeId || reqEmployee?.id;
      if (!employeeIdToUse) {
        return res.json([]);
      }
      const records = await storage.getLateAttendanceRecords(req.tenantId, employeeIdToUse);
      return res.json(records);
    }
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch late attendance records' });
  }
});

router.post('/api/late-attendance', isAdmin, async (req, res) => {
  try {
    const validatedData = insertLateAttendanceSchema.parse(req.body);
    const record = await storage.createLateAttendance({
      ...validatedData,
      tenantId: req.tenantId,
    });
    res.status(201).json(record);
  } catch (error) {
    console.error('Error creating late attendance record:', error);
    res.status(400).json({ error: 'Invalid late attendance data' });
  }
});

router.delete('/api/late-attendance/:id', isAdmin, async (req, res) => {
  try {
    const deleted = await storage.deleteLateAttendance(req.params.id, req.tenantId);
    if (!deleted) {
      return res.status(404).json({ error: 'Late attendance record not found' });
    }
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete late attendance record' });
  }
});

// Audit log routes (admin only)
router.get('/api/audit-logs', isAdmin, async (req, res) => {
  try {
    const limit = req.query.limit ? parseInt(req.query.limit as string) : 200;
    const logs = await storage.getAuditLogs(req.tenantId, limit);
    res.json(logs);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch audit logs' });
  }
});

// Penalty routes
router.get('/api/penalties', isAdmin, async (req, res) => {
  try {
    const penalties = await storage.getPenalties(req.tenantId);
    res.json(penalties);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch penalties' });
  }
});

// Get penalties for current logged-in employee
router.get('/api/penalties/my', isAuthenticated, async (req, res) => {
  try {
    if (!req.user?.employeeId) {
      return res.json([]);
    }
    const penalties = await storage.getPenaltiesByEmployee(req.user.employeeId, req.tenantId);
    res.json(penalties);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch my penalties' });
  }
});

router.get('/api/penalties/employee/:employeeId', isAdmin, async (req, res) => {
  try {
    const penalties = await storage.getPenaltiesByEmployee(req.params.employeeId, req.tenantId);
    res.json(penalties);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee penalties' });
  }
});

router.post('/api/penalties', isAdmin, async (req, res) => {
  console.log('[Penalties POST] Received request:', JSON.stringify(req.body));
  try {
    const validated = insertPenaltySchema.parse(req.body);
    console.log('[Penalties POST] Validated:', JSON.stringify(validated));
    const penalty = await storage.createPenalty({
      ...validated,
      tenantId: req.tenantId,
    });
    console.log('[Penalties POST] Created penalty:', JSON.stringify(penalty));
    
    // Get employee name for audit log
    const employee = await storage.getEmployee(penalty.employeeId, req.tenantId);
    const penaltyTypeLabel = penalty.penaltyType === 'late_intimation' ? 'Late Intimation' : 'Overstay';
    await logAction(req, 'create', 'employee', penalty.id, employee?.name, `${penaltyTypeLabel} penalty of ${penalty.penaltyDays} days`);
    
    res.status(201).json(penalty);
  } catch (error) {
    console.error('[Penalties POST] Error:', error);
    if (error instanceof Error && error.name === 'ZodError') {
      return res.status(400).json({ error: 'Invalid penalty data', details: error });
    }
    res.status(500).json({ error: 'Failed to create penalty' });
  }
});

router.delete('/api/penalties/:id', isAdmin, async (req, res) => {
  try {
    const success = await storage.deletePenalty(req.params.id, req.tenantId);
    if (!success) {
      return res.status(404).json({ error: 'Penalty not found' });
    }
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete penalty' });
  }
});

// Dog walking routes
router.get('/api/dog-walks', authMiddleware, async (req, res) => {
  try {
    const walks = await storage.getApprovedDogWalks(req.tenantId);
    res.json(walks);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch dog walks' });
  }
});

router.get('/api/dog-walks/pending', authMiddleware, async (req, res) => {
  try {
    const walks = await storage.getPendingDogWalks(req.tenantId);
    res.json(walks);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch pending dog walks' });
  }
});

router.get('/api/dog-walks/monthly-summaries', authMiddleware, async (req, res) => {
  try {
    const summaries = await storage.getDogWalkMonthlySummaries(req.tenantId);
    res.json(summaries);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch monthly summaries' });
  }
});

router.post('/api/dog-walks', authMiddleware, async (req, res) => {
  try {
    const validatedData = insertDogWalkSchema.parse(req.body);
    const isAdmin = req.user?.role === 'admin' || req.user?.role === 'super_admin';
    const walk = await storage.createDogWalk({
      ...validatedData,
      tenantId: req.tenantId,
      status: isAdmin ? 'approved' : 'pending',
      createdByUserId: req.user?.id,
      photoUploadedAt: validatedData.photoUrl ? new Date() : null,
      photoTakenAt: validatedData.photoTakenAt ? new Date(validatedData.photoTakenAt) : null,
      photoLatitude: validatedData.photoLatitude ?? null,
      photoLongitude: validatedData.photoLongitude ?? null,
    });
    res.status(201).json(walk);
  } catch (error) {
    console.error('Error creating dog walk:', error);
    res.status(400).json({ error: 'Invalid dog walk data' });
  }
});

router.post('/api/dog-walks/:id/approve', isAdmin, async (req, res) => {
  try {
    const approved = await storage.approveDogWalk(req.params.id, req.tenantId);
    if (!approved) {
      return res.status(404).json({ error: 'Dog walk record not found' });
    }
    await logAction(req, 'approve', 'dog_walk', approved.id, approved.dogwalker, `Approved dog walk on ${approved.date}`);
    res.json(approved);
  } catch (error) {
    res.status(500).json({ error: 'Failed to approve dog walk record' });
  }
});

router.patch('/api/dog-walks/:id', isAdmin, async (req, res) => {
  try {
    const { date, dogwalker, walkTime, notes } = req.body;
    const updated = await storage.updateDogWalk(req.params.id, req.tenantId, { date, dogwalker, walkTime, notes });
    if (!updated) {
      return res.status(404).json({ error: 'Dog walk record not found' });
    }
    await logAction(req, 'update', 'dog_walk', updated.id, updated.dogwalker, `Updated dog walk on ${updated.date}`);
    res.json(updated);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update dog walk record' });
  }
});

router.delete('/api/dog-walks/:id', isAdmin, async (req, res) => {
  try {
    const deleted = await storage.deleteDogWalk(req.params.id, req.tenantId);
    if (!deleted) {
      return res.status(404).json({ error: 'Dog walk record not found' });
    }
    await logAction(req, 'delete', 'dog_walk', req.params.id, undefined, `Deleted dog walk record`);
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete dog walk record' });
  }
});

// Dashboard routes
router.get('/api/dashboard/overview', isAdmin, async (req, res) => {
  try {
    res.json(await getDashboardOverview(req.tenantId));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch staff and loan overview' });
  }
});

router.get('/api/dashboard/stats', async (req, res) => {
  try {
    const dbUser = req.dbUser as any;
    if (!dbUser || (dbUser.role !== 'admin' && dbUser.role !== 'super_admin')) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    const stats = await storage.getDashboardStats(req.tenantId);
    res.json(stats);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch dashboard stats' });
  }
});

// Organization management routes (Admin only)
router.get('/api/organizations', isSuperAdmin, async (req, res) => {
  try {
    const organizations = await storage.getAllOrganizationsWithAdmins();
    res.json(organizations);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch organizations' });
  }
});

router.get('/api/organizations/:id', isSuperAdmin, async (req, res) => {
  try {
    const organization = await storage.getOrganizationById(req.params.id);
    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' });
    }
    res.json(organization);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch organization' });
  }
});

router.post('/api/organizations', isSuperAdmin, async (req, res) => {
  try {
    const validatedData = insertOrganizationSchema.parse(req.body);
    
    // Extract admin email from validated data
    const { adminEmail, ...organizationData } = validatedData;
    
    // Create the organization first
    const organization = await storage.createOrganization(organizationData);
    
    // Create the admin user for this organization
    const adminUser = {
      email: adminEmail,
      name: `Admin`, // Default name, user can change later
      role: 'admin' as const,
      tenantId: organization.id,
      employeeId: null
    };
    
    await storage.createUser(adminUser);
    
    res.status(201).json(organization);
  } catch (error) {
    if (error instanceof Error && error.message.includes('unique')) {
      res.status(409).json({ error: 'Organization slug already exists' });
    } else {
      console.error('Organization creation error:', error);
      res.status(400).json({ error: 'Invalid organization data' });
    }
  }
});

router.put('/api/organizations/:id', isSuperAdmin, async (req, res) => {
  try {
    const validatedData = insertOrganizationSchema.partial().parse(req.body);
    const organization = await storage.updateOrganization(req.params.id, validatedData);
    if (!organization) {
      return res.status(404).json({ error: 'Organization not found' });
    }
    res.json(organization);
  } catch (error) {
    if (error instanceof Error && error.message.includes('unique')) {
      res.status(409).json({ error: 'Organization slug already exists' });
    } else {
      res.status(400).json({ error: 'Invalid organization data' });
    }
  }
});

router.delete('/api/organizations/:id', isSuperAdmin, async (req, res) => {
  try {
    const orgId = req.params.id;
    
    // Prevent deletion of default organization
    if (orgId === 'default-org-id') {
      return res.status(400).json({ error: 'Cannot delete the default organization' });
    }
    
    // Check if organization has users
    const userCount = await storage.getUserCount(orgId);
    if (userCount > 0) {
      return res.status(400).json({ error: `Cannot delete organization with ${userCount} user(s). Remove all users first.` });
    }
    
    // Check if organization has employees
    const employees = await storage.getAllEmployees(orgId);
    if (employees.length > 0) {
      return res.status(400).json({ error: `Cannot delete organization with ${employees.length} employee(s). Remove all employees first.` });
    }
    
    const success = await storage.deleteOrganization(orgId);
    if (!success) {
      return res.status(404).json({ error: 'Organization not found' });
    }
    res.status(204).send();
  } catch (error) {
    console.error('Organization deletion error:', error);
    res.status(500).json({ error: 'Failed to delete organization' });
  }
});

// User management routes - Super Admin only
router.get('/api/users', isSuperAdmin, async (req, res) => {
  try {
    const users = await storage.getAllUsers(req.tenantId);
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch users' });
  }
});

router.put('/api/users/:id/role', isSuperAdmin, async (req, res) => {
  try {
    const { role } = req.body;
    if (!role || !['admin', 'employee'].includes(role)) {
      return res.status(400).json({ error: 'Invalid role. Must be "admin" or "employee"' });
    }
    
    // Prevent users from changing their own role
    if (req.params.id === (req.dbUser as any)?.id) {
      return res.status(403).json({ error: 'Cannot change your own role' });
    }
    
    const user = await storage.updateUserRole(req.params.id, role, req.tenantId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update user role' });
  }
});

router.put('/api/users/:id/employee', isSuperAdmin, async (req, res) => {
  try {
    const { employeeId } = req.body;
    
    // Allow null to unlink
    if (employeeId !== null && typeof employeeId !== 'string') {
      return res.status(400).json({ error: 'Invalid employee ID' });
    }
    
    // Verify employee exists if linking
    if (employeeId) {
      const employee = await storage.getEmployee(employeeId, req.tenantId);
      if (!employee) {
        return res.status(404).json({ error: 'Employee not found' });
      }
      if (!employee.email) {
        return res.status(400).json({ error: 'Employees without email are admin-managed and cannot be linked to an app login' });
      }
    }
    
    const user = await storage.updateUserEmployeeId(req.params.id, employeeId, req.tenantId);
    if (!user) {
      return res.status(404).json({ error: 'User not found' });
    }
    res.json(user);
  } catch (error) {
    res.status(500).json({ error: 'Failed to link user to employee' });
  }
});

// Loan and Advance routes - Admin only
router.get('/api/loans/summary', isAdmin, async (req, res) => {
  try {
    res.json(await getLoansSummary(req.tenantId));
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch loans and advances summary' });
  }
});

router.get('/api/loans/accounts', isAdmin, async (req, res) => {
  try {
    const accounts = await storage.getAllLoanAccounts(req.tenantId);
    res.json(accounts);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch loan accounts' });
  }
});

router.get('/api/loans/account/:employeeId', async (req, res) => {
  try {
    const dbUser = req.dbUser as any;
    const userRole = dbUser?.role;
    const userEmployeeId = dbUser?.employeeId;
    const emailMatchedEmployee = (req as any).employee;
    
    console.log('[loans/account] Access check:', {
      requestedEmployeeId: req.params.employeeId,
      userRole,
      userEmployeeId,
      emailMatchedEmployeeId: emailMatchedEmployee?.id,
      tenantId: req.tenantId
    });
    
    // Admins can view any account, employees can only view their own
    if (userRole !== 'admin' && userRole !== 'super_admin') {
      // Check against both employeeId and email-matched employee
      const isOwnEmployee = req.params.employeeId === (userEmployeeId || emailMatchedEmployee?.id);
      console.log('[loans/account] isOwnEmployee:', isOwnEmployee);
      if (!isOwnEmployee) {
        return res.status(403).json({ error: 'Access denied' });
      }
    }
    
    const employee = await storage.getEmployee(req.params.employeeId, req.tenantId);
    if (!employee) return res.status(404).json({ error: 'Employee not found' });
    const account = await storage.getLoanAccount(req.params.employeeId, req.tenantId);
    console.log('[loans/account] Found account:', !!account);
    res.json(account || null);
  } catch (error) {
    console.error('[loans/account] Error:', error);
    res.status(500).json({ error: 'Failed to fetch loan account' });
  }
});

router.post('/api/loans/account', isAdmin, async (req, res) => {
  try {
    const validatedData = insertLoanAccountSchema.parse(req.body);
    const account = await storage.createLoanAccount({
      ...validatedData,
      tenantId: req.tenantId,
    });
    res.status(201).json(account);
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      res.status(400).json({ error: 'Invalid loan account data', details: error });
    } else {
      res.status(500).json({ error: 'Failed to create loan account' });
    }
  }
});

router.put('/api/loans/account/:employeeId', isAdmin, async (req, res) => {
  try {
    const { monthlyDeduction, openingBalance, openingBalanceDate } = req.body;
    const dbUser = req.dbUser as any;
    const isSuperAdmin = dbUser?.role === 'super_admin';
    
    const updateData: any = {};
    
    // Monthly deduction can be updated by any admin
    if (typeof monthlyDeduction === 'number' && monthlyDeduction >= 0) {
      updateData.monthlyDeduction = monthlyDeduction;
    }
    
    // Opening balance and date can only be updated by super admin
    if (isSuperAdmin) {
      if (typeof openingBalance === 'number' && openingBalance >= 0) {
        updateData.openingBalance = openingBalance;
        // Also update current balance to reflect the new opening balance
        // This recalculates based on the opening balance
        const existingAccount = await storage.getLoanAccount(req.params.employeeId, req.tenantId);
        if (existingAccount) {
          // Get transactions to recalculate balance
          const transactions = await storage.getLoanTransactions(req.params.employeeId, req.tenantId);
          // Filter out opening_balance transaction and sum remaining
          const transactionSum = transactions
            .filter(t => t.type !== 'opening_balance')
            .reduce((sum, t) => sum + t.amount, 0);
          updateData.currentBalance = openingBalance + transactionSum;
        }
      }
      if (openingBalanceDate && typeof openingBalanceDate === 'string') {
        updateData.openingBalanceDate = openingBalanceDate;
      }
    }
    
    if (Object.keys(updateData).length === 0) {
      return res.status(400).json({ error: 'No valid update fields provided' });
    }
    
    const account = await storage.updateLoanAccount(
      req.params.employeeId,
      updateData,
      req.tenantId
    );
    
    if (!account) {
      return res.status(404).json({ error: 'Loan account not found' });
    }
    
    res.json(account);
  } catch (error) {
    console.error('Error updating loan account:', error);
    res.status(500).json({ error: 'Failed to update loan account' });
  }
});

router.get('/api/loans/transactions/:employeeId', async (req, res) => {
  try {
    const dbUser = req.dbUser as any;
    const userRole = dbUser?.role;
    const userEmployeeId = dbUser?.employeeId;
    const emailMatchedEmployee = (req as any).employee;
    
    // Admins can view any transactions, employees can only view their own
    if (userRole !== 'admin' && userRole !== 'super_admin') {
      // Check against both employeeId and email-matched employee
      const isOwnEmployee = req.params.employeeId === (userEmployeeId || emailMatchedEmployee?.id);
      if (!isOwnEmployee) {
        return res.status(403).json({ error: 'Access denied' });
      }
    }
    
    const employee = await storage.getEmployee(req.params.employeeId, req.tenantId);
    if (!employee) return res.status(404).json({ error: 'Employee not found' });
    const transactions = await storage.getLoanTransactions(req.params.employeeId, req.tenantId);
    res.json(transactions);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch loan transactions' });
  }
});

router.post('/api/loans/transaction', isAdmin, async (req, res) => {
  try {
    const validatedData = insertLoanTransactionSchema.parse(req.body);
    const transaction = await storage.createLoanTransaction({
      ...validatedData,
      tenantId: req.tenantId,
    });
    res.status(201).json(transaction);
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      res.status(400).json({ error: 'Invalid transaction data', details: error });
    } else if (error instanceof Error && error.message.includes('Loan account not found')) {
      res.status(404).json({ error: error.message });
    } else {
      res.status(500).json({ error: 'Failed to create loan transaction' });
    }
  }
});

router.delete('/api/loans/transaction/:id', isAdmin, async (req, res) => {
  try {
    const deleted = await storage.deleteLoanTransaction(req.params.id, req.tenantId);
    if (!deleted) {
      return res.status(404).json({ error: 'Transaction not found' });
    }
    res.json({ success: true });
  } catch (error) {
    console.error('Failed to delete loan transaction:', error);
    res.status(500).json({ error: 'Failed to delete loan transaction' });
  }
});

// Process monthly deductions for all loan accounts - Admin/Super Admin only
router.post('/api/loans/process-monthly-deductions', isSuperAdmin, async (req, res) => {
  try {
    const result = await storage.processMonthlyDeductions(req.tenantId);
    res.json({
      success: true,
      message: `Processed ${result.processed} monthly deductions`,
      processed: result.processed,
      errors: result.errors
    });
  } catch (error) {
    console.error('Error processing monthly deductions:', error);
    res.status(500).json({ error: 'Failed to process monthly deductions' });
  }
});

// Attendance routes
router.get('/api/attendance', isAdmin, async (req, res) => {
  try {
    const records = await storage.getAttendanceRecords(req.tenantId);
    res.json(records);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch attendance records' });
  }
});

router.get('/api/attendance/my', isAuthenticated, async (req, res) => {
  try {
    // Check for employee ID from user record or email-based matching
    const employeeId = req.user?.employeeId || req.employee?.id;
    console.log(`[/api/attendance/my] User: ${req.user?.email}, employeeId from user: ${req.user?.employeeId}, employeeId from middleware: ${req.employee?.id}, resolved: ${employeeId}, tenantId: ${req.tenantId}`);
    if (!employeeId) {
      console.log(`[/api/attendance/my] No employee record for user: ${req.user?.email}`);
      return res.status(400).json({ error: 'No employee record linked to this user' });
    }
    const records = await storage.getAttendanceRecordsByEmployee(employeeId, req.tenantId);
    console.log(`[/api/attendance/my] Found ${records.length} records for employee ${employeeId}`);
    res.json(records);
  } catch (error) {
    console.error('[/api/attendance/my] Error:', error);
    res.status(500).json({ error: 'Failed to fetch my attendance records' });
  }
});

router.get('/api/attendance/employee/:employeeId', isAdmin, async (req, res) => {
  try {
    const records = await storage.getAttendanceRecordsByEmployee(req.params.employeeId, req.tenantId);
    res.json(records);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch employee attendance records' });
  }
});

router.post('/api/attendance', isAuthenticated, async (req, res) => {
  try {
    const user = req.dbUser as User;
    const isAdmin = user?.role === 'admin' || user?.role === 'super_admin';
    
    // For admins, use the provided employeeId; for regular users, use their own employeeId
    let employeeId: string | undefined;
    console.log(`[POST /api/attendance] User: ${user?.email}, user.employeeId: ${user?.employeeId}, req.employee?.id: ${req.employee?.id}, tenantId: ${req.tenantId}`);
    if (isAdmin && req.body.employeeId) {
      // Admin recording on behalf of an employee
      employeeId = req.body.employeeId;
      console.log(`[POST /api/attendance] Admin recording for employee: ${employeeId}`);
    } else if (user?.employeeId) {
      // Regular user recording their own attendance
      employeeId = user.employeeId;
      console.log(`[POST /api/attendance] Using user.employeeId: ${employeeId}`);
    } else if (req.employee?.id) {
      // Use email-based employee matching from middleware
      employeeId = req.employee.id;
      console.log(`[POST /api/attendance] Using middleware employee: ${employeeId}`);
    } else if (user?.email) {
      // Try to auto-link user to employee by email
      console.log(`Attempting to auto-link user ${user.email} to employee...`);
      const matchingEmployee = await storage.getEmployeeByEmail(user.email, req.tenantId);
      if (matchingEmployee) {
        employeeId = matchingEmployee.id;
        // Update the user record with the employee link
        await storage.updateUserEmployeeId(user.id, matchingEmployee.id, req.tenantId);
        console.log(`✅ Auto-linked user ${user.email} to employee ${matchingEmployee.name} (${matchingEmployee.id})`);
      }
    }
    
    if (!employeeId) {
      console.log(`❌ No employee record found for user: ${user?.email}`);
      return res.status(400).json({ 
        error: 'No employee record linked to your account. Please contact your administrator to set up your employee profile.' 
      });
    }
    
    const validatedData = insertAttendanceRecordSchema.parse({
      ...req.body,
      employeeId,
    });
    
    // Check if employee already has this clock type for today — use IST day boundaries
    // IST = UTC+5:30. We compute today's start/end in IST then convert back to UTC for comparison.
    // If admin provided a customTimestamp, use that date for the day-boundary check.
    const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
    const baseTime = (isAdmin && validatedData.customTimestamp)
      ? new Date(validatedData.customTimestamp).getTime()
      : Date.now();
    const baseIST = baseTime + IST_OFFSET_MS;
    const startOfISTDay = new Date(Math.floor(baseIST / 86400000) * 86400000 - IST_OFFSET_MS);
    const endOfISTDay = new Date(startOfISTDay.getTime() + 86400000);

    // Helper: for clock_out records, apply cross-midnight rule — a clock_out before 6 AM IST
    // belongs to the PREVIOUS work day. Returns UTC ms of the work-day window start.
    const getWorkDayStartUTC = (tsMs: number): number => {
      const istMs = tsMs + IST_OFFSET_MS;
      const istHour = Math.floor(istMs / (60 * 60 * 1000)) % 24;
      const istDayStart = Math.floor(istMs / 86400000) * 86400000; // midnight of this IST day (in IST ms)
      const workDayStartIST = istHour < 6
        ? istDayStart - 86400000 + 6 * 60 * 60 * 1000  // 6 AM of previous IST day
        : istDayStart + 6 * 60 * 60 * 1000;             // 6 AM of this IST day
      return workDayStartIST - IST_OFFSET_MS; // back to UTC ms
    };

    const existingRecords = await storage.getAttendanceRecordsByEmployee(employeeId, req.tenantId);
    const todayRecords = existingRecords.filter(record => {
      const recordDate = new Date(record.timestamp);
      return recordDate >= startOfISTDay && recordDate < endOfISTDay;
    });
    
    // Check weekly off exclusivity - can't clock in/out if weekly off marked, and vice versa
    const hasWeeklyOff = todayRecords.some(record => record.clockType === 'weekly_off' && record.approvalStatus === 'approved');
    const hasClockInOrOut = todayRecords.some(record => (record.clockType === 'clock_in' || record.clockType === 'clock_out') && record.approvalStatus !== 'rejected');
    
    if (validatedData.clockType === 'weekly_off' && hasClockInOrOut) {
      return res.status(400).json({ 
        error: 'Cannot mark weekly off - you have already clocked in/out today.' 
      });
    }
    
    if ((validatedData.clockType === 'clock_in' || validatedData.clockType === 'clock_out') && hasWeeklyOff) {
      return res.status(400).json({ 
        error: 'Cannot clock in/out - you have marked today as a weekly off.' 
      });
    }
    
    // For clock_out: use work-day boundaries (cross-midnight rule) so a 01:59 AM clock_out on day N
    // (which belongs to day N-1's work shift) doesn't block a separate 8 PM clock_out on day N.
    let alreadyHasClockType: boolean;
    if (validatedData.clockType === 'clock_out') {
      const newWorkDayStart = getWorkDayStartUTC(baseTime);
      alreadyHasClockType = existingRecords.some(record =>
        record.clockType === 'clock_out' &&
        getWorkDayStartUTC(new Date(record.timestamp).getTime()) === newWorkDayStart
      );
    } else {
      alreadyHasClockType = todayRecords.some(record => record.clockType === validatedData.clockType);
    }
    if (alreadyHasClockType) {
      const clockTypeLabels: Record<string, string> = {
        'clock_in': 'clocked in',
        'clock_out': 'clocked out',
        'weekly_off': 'marked weekly off'
      };
      const clockTypeLabel = clockTypeLabels[validatedData.clockType] || validatedData.clockType;
      return res.status(400).json({ 
        error: `You have already ${clockTypeLabel} today. Only one entry per type per day is allowed.` 
      });
    }
    
    // Weekly off doesn't require GPS - auto approve
    let approvalStatus = 'pending';
    let locationValid = false;
    
    if (validatedData.clockType === 'weekly_off') {
      // Check if employee is entitled to weekly off (tenant-scoped)
      const employee = await storage.getEmployee(employeeId, req.tenantId);
      if (!employee?.weeklyOffEntitled) {
        return res.status(403).json({ 
          error: 'You are not entitled to mark weekly offs. Please contact your admin.' 
        });
      }
      approvalStatus = 'approved';
      locationValid = true;
      console.log(`[POST /api/attendance] Weekly off marked for employee ${employeeId}`);
    } else {
      const employee = await storage.getEmployee(employeeId, req.tenantId);
      const empLat = validatedData.latitude || null;
      const empLng = validatedData.longitude || null;

      // Priority 1: employee_work_locations junction table (multiple assigned locations)
      const assignedLocations = await storage.getEmployeeWorkLocations(employeeId, req.tenantId);
      if (assignedLocations.length > 0) {
        // Check if employee is near ANY of their assigned locations
        let bestResult = { isValid: false, distanceMeters: Infinity, locationName: '' };
        for (const loc of assignedLocations) {
          const result = verifyLocation(empLat, empLng, { latitude: loc.latitude, longitude: loc.longitude, name: loc.name });
          if (result.isValid) {
            bestResult = { isValid: true, distanceMeters: result.distanceMeters, locationName: loc.name };
            break;
          } else if (result.distanceMeters < bestResult.distanceMeters) {
            bestResult = { isValid: false, distanceMeters: result.distanceMeters, locationName: loc.name };
          }
        }
        locationValid = bestResult.isValid;
        approvalStatus = locationValid ? 'approved' : 'pending';
        console.log(`Attendance location verification (${assignedLocations.length} locations, closest: ${bestResult.locationName}): lat=${empLat}, lng=${empLng}, distance=${bestResult.distanceMeters}m, valid=${locationValid}`);
      } else {
        // Fallback: workLocationId → custom location → default Dolphin building
        let customLocation: { latitude: number; longitude: number; name?: string } | null = null;
        if (employee?.workLocationId) {
          const workLocation = await storage.getWorkLocation(employee.workLocationId, req.tenantId);
          if (workLocation) customLocation = { latitude: workLocation.latitude, longitude: workLocation.longitude, name: workLocation.name };
        }
        if (!customLocation && employee?.customLocationLat && employee?.customLocationLng) {
          customLocation = { latitude: employee.customLocationLat, longitude: employee.customLocationLng, name: employee.customLocationName || undefined };
        }
        const locationResult = verifyLocation(empLat, empLng, customLocation);
        locationValid = locationResult.isValid;
        approvalStatus = locationValid ? 'approved' : 'pending';
        const locationName = customLocation?.name || 'Dolphin Building';
        console.log(`Attendance location verification for ${locationName}: lat=${empLat}, lng=${empLng}, distance=${locationResult.distanceMeters}m, valid=${locationValid}`);
      }
    }
    
    // Admin recording on behalf of an employee: always auto-approve
    if (isAdmin && req.body.employeeId) {
      approvalStatus = 'approved';
    }

    const record = await storage.createAttendanceRecord({
      ...validatedData,
      tenantId: req.tenantId,
      dolphinDetected: locationValid,
      approvalStatus,
      customTimestamp: (isAdmin && validatedData.customTimestamp) ? validatedData.customTimestamp : undefined,
    });
    console.log(`[POST /api/attendance] ✅ Created record: id=${record.id}, employeeId=${record.employeeId}, tenantId=${record.tenantId}`);
    
    await autoCreateOvertimeFromClockIn(record, req.tenantId);
    await autoCreateLateAttendanceFromClockIn(record, req.tenantId);
    await autoCreateOvertimeFromClockOut(record, req.tenantId);
    await autoAdjustCompensatoryOff(record, req.tenantId);
    
    res.status(201).json(record);
  } catch (error) {
    if (error instanceof Error && error.name === 'ZodError') {
      return res.status(400).json({ error: 'Invalid attendance data', details: error });
    }
    console.error('Failed to create attendance record:', error);
    res.status(500).json({ error: 'Failed to create attendance record' });
  }
});

// Helper: get the OT work-day date string (DD/MM/YYYY) for any attendance record timestamp
function getOTDateStr(timestamp: Date): string {
  const ist = toIST(timestamp);
  let { date, month, year } = ist;
  if (ist.hours < 6) {
    const prev = new Date(Date.UTC(year, month - 1, date) - 86400000);
    date = prev.getUTCDate(); month = prev.getUTCMonth() + 1; year = prev.getUTCFullYear();
  }
  return `${String(date).padStart(2,'0')}/${String(month).padStart(2,'0')}/${year}`;
}

// Helper: delete all OT entries for an employee on a given dateStr
async function deleteOTForDate(employeeId: string, tenantId: string, dateStr: string) {
  const existing = await storage.getOvertimeEntries(tenantId, employeeId);
  for (const e of existing.filter(e => e.date === dateStr)) {
    await storage.deleteOvertimeEntry(e.id, tenantId);
  }
}

router.put('/api/attendance/:id', isAdmin, async (req, res) => {
  try {
    // Fetch the ORIGINAL record before updating so we can clean up old OT dates
    const originalRecord = await storage.getAttendanceRecord(req.params.id, req.tenantId);

    const updates: Record<string, any> = {};
    if (req.body.notes !== undefined) updates.notes = req.body.notes;
    if (req.body.timestamp) {
      const ts = new Date(req.body.timestamp);
      if (isNaN(ts.getTime())) return res.status(400).json({ error: 'Invalid timestamp' });
      updates.timestamp = ts;
    }
    const record = await storage.updateAttendanceRecord(req.params.id, req.tenantId, updates);
    if (!record) {
      return res.status(404).json({ error: 'Attendance record not found' });
    }

    if (record.approvalStatus === 'approved') {
      if (record.clockType === 'clock_out') {
        // Delete OT on original date (if date changed) and on new date, then re-run
        if (originalRecord) {
          const oldDateStr = getOTDateStr(new Date(originalRecord.timestamp));
          await deleteOTForDate(record.employeeId, req.tenantId, oldDateStr);
        }
        const newDateStr = getOTDateStr(new Date(record.timestamp));
        await deleteOTForDate(record.employeeId, req.tenantId, newDateStr);
        await autoCreateOvertimeFromClockOut(record, req.tenantId);
      } else if (record.clockType === 'clock_in') {
        // Clock-in edited: recalculate early-morning OT and re-run paired clock-out OT
        const allRecords = await storage.getAttendanceRecordsByEmployee(record.employeeId, req.tenantId);
        const newDateStr = getOTDateStr(new Date(record.timestamp));
        await deleteOTForDate(record.employeeId, req.tenantId, newDateStr);
        // Recreate early-morning OT and late attendance based on the new clock-in time
        await autoCreateOvertimeFromClockIn(record, req.tenantId);
        await autoCreateLateAttendanceFromClockIn(record, req.tenantId);
        // Then re-run any paired clock-out OT for that same day
        const pairedClockOut = allRecords.find(r =>
          r.clockType === 'clock_out' &&
          r.approvalStatus === 'approved' &&
          getOTDateStr(new Date(r.timestamp)) === newDateStr
        );
        if (pairedClockOut) {
          await autoCreateOvertimeFromClockOut(pairedClockOut, req.tenantId);
        }
      }
    }
    res.json(record);
  } catch (error) {
    res.status(500).json({ error: 'Failed to update attendance record' });
  }
});

router.delete('/api/attendance/:id', isAdmin, async (req, res) => {
  try {
    const success = await storage.deleteAttendanceRecord(req.params.id, req.tenantId);
    if (!success) {
      return res.status(404).json({ error: 'Attendance record not found' });
    }
    res.status(204).send();
  } catch (error) {
    res.status(500).json({ error: 'Failed to delete attendance record' });
  }
});

// Get pending attendance records for approval (admin only)
router.get('/api/attendance/pending', isAdmin, async (req, res) => {
  try {
    const records = await storage.getPendingAttendanceRecords(req.tenantId);
    res.json(records);
  } catch (error) {
    res.status(500).json({ error: 'Failed to fetch pending attendance records' });
  }
});

// Approve attendance record (admin only)
router.post('/api/attendance/:id/approve', isAdmin, async (req, res) => {
  try {
    const user = req.dbUser as User;
    const record = await storage.approveAttendanceRecord(req.params.id, req.tenantId, user.id);
    if (!record) {
      return res.status(404).json({ error: 'Attendance record not found' });
    }
    
    // Log the approval action
    const employee = await storage.getEmployee(record.employeeId, req.tenantId);
    await logAction(req, 'approve', 'attendance', record.id, employee?.name || 'Unknown', 'Attendance record approved');
    
    await autoCreateOvertimeFromClockIn(record, req.tenantId);
    await autoCreateLateAttendanceFromClockIn(record, req.tenantId);
    await autoCreateOvertimeFromClockOut(record, req.tenantId);
    await autoAdjustCompensatoryOff(record, req.tenantId);
    
    res.json(record);
  } catch (error) {
    res.status(500).json({ error: 'Failed to approve attendance record' });
  }
});

// Reject attendance record (admin only)
router.post('/api/attendance/:id/reject', isAdmin, async (req, res) => {
  try {
    const user = req.dbUser as User;
    const record = await storage.rejectAttendanceRecord(req.params.id, req.tenantId, user.id);
    if (!record) {
      return res.status(404).json({ error: 'Attendance record not found' });
    }
    
    // Log the rejection action
    const employee = await storage.getEmployee(record.employeeId, req.tenantId);
    await logAction(req, 'reject', 'attendance', record.id, employee?.name || 'Unknown', 'Attendance record rejected');
    
    res.json(record);
  } catch (error) {
    res.status(500).json({ error: 'Failed to reject attendance record' });
  }
});

// Delete attendance records by month (super admin only) - for clearing experimental data
router.delete('/api/attendance/clear-month/:year/:month', isSuperAdmin, async (req, res) => {
  try {
    const year = parseInt(req.params.year);
    const month = parseInt(req.params.month);
    
    if (isNaN(year) || isNaN(month) || month < 1 || month > 12) {
      return res.status(400).json({ error: 'Invalid year or month' });
    }
    
    const deletedCount = await storage.deleteAttendanceRecordsByMonth(year, month, req.tenantId);
    console.log(`[DELETE /api/attendance/clear-month] Deleted ${deletedCount} records for ${month}/${year}`);
    
    // Log the action
    await logAction(req, 'delete', 'attendance', `${month}/${year}`, `Bulk delete`, `Cleared ${deletedCount} attendance records for ${month}/${year}`);
    
    res.json({ success: true, deletedCount, message: `Deleted ${deletedCount} attendance records for ${month}/${year}` });
  } catch (error) {
    console.error('Failed to clear attendance records:', error);
    res.status(500).json({ error: 'Failed to clear attendance records' });
  }
});

// Absence Records routes
router.get('/api/absence-records', isAdmin, async (req, res) => {
  try {
    const records = await storage.getAbsenceRecords(req.tenantId);
    res.json(records);
  } catch (error) {
    console.error('Failed to get absence records:', error);
    res.status(500).json({ error: 'Failed to get absence records' });
  }
});

router.get('/api/absence-records/employee/:employeeId', isAdmin, async (req, res) => {
  try {
    const records = await storage.getAbsenceRecordsByEmployee(req.params.employeeId, req.tenantId);
    res.json(records);
  } catch (error) {
    console.error('Failed to get employee absence records:', error);
    res.status(500).json({ error: 'Failed to get absence records' });
  }
});

router.post('/api/absence-records', isAdmin, async (req, res) => {
  try {
    const { employeeId, date, absenceType, notes } = req.body;
    
    if (!employeeId || !date || !absenceType) {
      return res.status(400).json({ error: 'Missing required fields: employeeId, date, absenceType' });
    }
    
    if (!['with_intimation', 'without_intimation'].includes(absenceType)) {
      return res.status(400).json({ error: 'absenceType must be "with_intimation" or "without_intimation"' });
    }
    
    const record = await storage.createAbsenceRecord({
      employeeId,
      date,
      absenceType,
      notes: notes || null,
      markedBy: req.user?.id || null,
      tenantId: req.tenantId,
    });
    
    await logAction(req, 'create', 'absence', record.id, `${date}`, `Marked ${absenceType === 'without_intimation' ? 'absent without intimation' : 'absent with intimation'}`);
    
    res.json(record);
  } catch (error: any) {
    console.error('Failed to create absence record:', error);
    if (error.code === '23505') {
      return res.status(409).json({ error: 'An absence record already exists for this employee on this date' });
    }
    res.status(500).json({ error: 'Failed to create absence record' });
  }
});

router.delete('/api/absence-records/:id', isAdmin, async (req, res) => {
  try {
    const deleted = await storage.deleteAbsenceRecord(req.params.id, req.tenantId);
    if (!deleted) {
      return res.status(404).json({ error: 'Absence record not found' });
    }
    await logAction(req, 'delete', 'absence', req.params.id, '', 'Deleted absence record');
    res.json({ success: true });
  } catch (error) {
    console.error('Failed to delete absence record:', error);
    res.status(500).json({ error: 'Failed to delete absence record' });
  }
});

// ===== Salary Structure Routes =====

router.get('/api/salary-structure/:employeeId', isAuthenticated, async (req, res) => {
  try {
    const dbUser = req.dbUser as any;
    const reqEmployee = (req as any).employee;
    const userIsAdmin = dbUser?.role === 'admin' || dbUser?.role === 'super_admin';
    
    const isOwnRecord = reqEmployee?.id === req.params.employeeId || dbUser?.employeeId === req.params.employeeId;
    if (!userIsAdmin && !isOwnRecord) {
      return res.status(403).json({ error: 'You can only view your own salary structure' });
    }
    
    const structure = await storage.getSalaryStructure(req.params.employeeId, req.tenantId);
    const children = await storage.getSalaryChildren(req.params.employeeId, req.tenantId);
    const customComponents = await storage.getSalaryCustomComponents(req.params.employeeId, req.tenantId);
    
    res.json({ structure: structure || null, children, customComponents });
  } catch (error) {
    console.error('Failed to get salary structure:', error);
    res.status(500).json({ error: 'Failed to get salary structure' });
  }
});

router.put('/api/salary-structure/:employeeId', isAdmin, async (req, res) => {
  try {
    const employee = await storage.getEmployee(req.params.employeeId, req.tenantId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found in this organization' });
    }
    
    const { basicSalary, railwayPass, dogWalkingFees, carWashingFees, otherActivityFees, medicalInsurance, uniforms, childrenExpenditure } = req.body;

    // Read old structure and custom components BEFORE the save (no read-after-write)
    const [oldStructure, customComponents] = await Promise.all([
      storage.getSalaryStructure(req.params.employeeId, req.tenantId),
      storage.getSalaryCustomComponents(req.params.employeeId, req.tenantId),
    ]);

    const FIXED_KEYS = ['basicSalary', 'railwayPass', 'dogWalkingFees', 'carWashingFees', 'otherActivityFees', 'medicalInsurance', 'uniforms', 'childrenExpenditure'] as const;
    const LABELS: Record<string, string> = {
      basicSalary: 'Basic Salary',
      railwayPass: 'Railway Pass',
      dogWalkingFees: 'Dog Walking Fees',
      carWashingFees: 'Car Washing Fees',
      otherActivityFees: 'Other Activity Fees',
      medicalInsurance: 'Medical Insurance',
      uniforms: 'Uniforms',
      childrenExpenditure: 'Children Expenditure',
    };
    const newValues: Record<string, number> = { basicSalary: basicSalary ?? 0, railwayPass: railwayPass ?? 0, dogWalkingFees: dogWalkingFees ?? 0, carWashingFees: carWashingFees ?? 0, otherActivityFees: otherActivityFees ?? 0, medicalInsurance: medicalInsurance ?? 0, uniforms: uniforms ?? 0, childrenExpenditure: childrenExpenditure ?? 0 };

    const customTotal = customComponents.reduce((sum, c) => sum + c.monthlyAmount, 0);
    const oldFixedTotal = FIXED_KEYS.reduce((sum, k) => sum + ((oldStructure as any)?.[k] ?? 0), 0);
    const newFixedTotal = FIXED_KEYS.reduce((sum, k) => sum + newValues[k], 0);
    const oldGrand = oldFixedTotal + customTotal;
    const newGrand = newFixedTotal + customTotal;
    console.log(`[salary-structure PUT] emp=${req.params.employeeId} oldFixed=${oldFixedTotal} newFixed=${newFixedTotal} customTotal=${customTotal} oldGrand=${oldGrand} newGrand=${newGrand}`);

    const changedParts: string[] = [];
    for (const key of FIXED_KEYS) {
      const oldVal = (oldStructure as any)?.[key] ?? 0;
      const newVal = newValues[key];
      if (oldVal !== newVal) {
        changedParts.push(`${LABELS[key]}: ₹${Number(oldVal).toLocaleString('en-IN')} → ₹${Number(newVal).toLocaleString('en-IN')}`);
      }
    }
    const revisionNote = changedParts.length > 0 ? changedParts.join('; ') : 'Salary structure updated';

    const result = await storage.upsertSalaryStructure({
      tenantId: req.tenantId,
      employeeId: req.params.employeeId,
      basicSalary: basicSalary ?? 0,
      railwayPass: railwayPass ?? 0,
      dogWalkingFees: dogWalkingFees ?? 0,
      carWashingFees: carWashingFees ?? 0,
      otherActivityFees: otherActivityFees ?? 0,
      medicalInsurance: medicalInsurance ?? 0,
      uniforms: uniforms ?? 0,
      childrenExpenditure: childrenExpenditure ?? 0,
    });

    await recordRevisionIfChanged(oldGrand, newGrand, req.params.employeeId, req.tenantId, revisionNote);
    
    await logAction(req, 'update', 'salary_structure', req.params.employeeId, '', 'Updated salary structure');
    res.json(result);
  } catch (error) {
    console.error('Failed to update salary structure:', error);
    res.status(500).json({ error: 'Failed to update salary structure' });
  }
});

router.post('/api/salary-structure/:employeeId/children', isAdmin, async (req, res) => {
  try {
    const employee = await storage.getEmployee(req.params.employeeId, req.tenantId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found in this organization' });
    }
    const { childName } = req.body;
    if (!childName || !childName.trim()) {
      return res.status(400).json({ error: 'Child name is required' });
    }
    const result = await storage.createSalaryChild({
      tenantId: req.tenantId,
      employeeId: req.params.employeeId,
      childName: childName.trim(),
    });
    await logAction(req, 'create', 'salary_child', result.id, '', `Added child: ${childName}`);
    res.json(result);
  } catch (error) {
    console.error('Failed to add salary child:', error);
    res.status(500).json({ error: 'Failed to add child' });
  }
});

router.delete('/api/salary-structure/children/:id', isAdmin, async (req, res) => {
  try {
    const deleted = await storage.deleteSalaryChild(req.params.id, req.tenantId);
    if (!deleted) {
      return res.status(404).json({ error: 'Child record not found' });
    }
    await logAction(req, 'delete', 'salary_child', req.params.id, '', 'Deleted child record');
    res.json({ success: true });
  } catch (error) {
    console.error('Failed to delete salary child:', error);
    res.status(500).json({ error: 'Failed to delete child' });
  }
});

router.post('/api/salary-structure/:employeeId/custom-components', isAdmin, async (req, res) => {
  try {
    const employee = await storage.getEmployee(req.params.employeeId, req.tenantId);
    if (!employee) {
      return res.status(404).json({ error: 'Employee not found in this organization' });
    }
    const { componentName, monthlyAmount } = req.body;
    // Compute old total BEFORE save — new total is simply old + new component amount (no read-after-write)
    const oldTotal = await getGrandTotal(req.params.employeeId, req.tenantId);
    const result = await storage.createSalaryCustomComponent({
      tenantId: req.tenantId,
      employeeId: req.params.employeeId,
      componentName,
      monthlyAmount: monthlyAmount ?? 0,
    });
    const newTotal = oldTotal + (monthlyAmount ?? 0);
    await recordRevisionIfChanged(oldTotal, newTotal, req.params.employeeId, req.tenantId, `Added: ${componentName}`);
    await logAction(req, 'create', 'salary_custom_component', result.id, '', `Added custom component: ${componentName}`);
    res.json(result);
  } catch (error) {
    console.error('Failed to add custom component:', error);
    res.status(500).json({ error: 'Failed to add custom component' });
  }
});

router.put('/api/salary-structure/custom-components/:id', isAdmin, async (req, res) => {
  try {
    const { componentName, monthlyAmount } = req.body;
    // Fetch existing component to know the old amount and employeeId (read BEFORE update)
    const existing = await storage.getSalaryCustomComponentById(req.params.id, req.tenantId);
    const employeeId = existing?.employeeId;
    const oldAmount = existing?.monthlyAmount ?? 0;
    const oldTotal = employeeId ? await getGrandTotal(employeeId, req.tenantId) : 0;
    const result = await storage.updateSalaryCustomComponent(req.params.id, { componentName, monthlyAmount }, req.tenantId);
    if (!result) {
      return res.status(404).json({ error: 'Custom component not found' });
    }
    if (employeeId) {
      const newTotal = oldTotal + ((monthlyAmount ?? 0) - oldAmount);
      await recordRevisionIfChanged(oldTotal, newTotal, employeeId, req.tenantId, `Updated: ${componentName}`);
    }
    res.json(result);
  } catch (error) {
    console.error('Failed to update custom component:', error);
    res.status(500).json({ error: 'Failed to update custom component' });
  }
});

router.delete('/api/salary-structure/custom-components/:id', isAdmin, async (req, res) => {
  try {
    // Fetch the component by ID BEFORE deleting to know employeeId, name, and amount
    const componentRecord = await storage.getSalaryCustomComponentById(req.params.id, req.tenantId);
    const employeeId = componentRecord?.employeeId;
    const componentName = componentRecord?.componentName ?? '';
    const componentAmount = componentRecord?.monthlyAmount ?? 0;
    const oldTotal = employeeId ? await getGrandTotal(employeeId, req.tenantId) : 0;
    const deleted = await storage.deleteSalaryCustomComponent(req.params.id, req.tenantId);
    if (!deleted) {
      return res.status(404).json({ error: 'Custom component not found' });
    }
    if (employeeId) {
      const newTotal = oldTotal - componentAmount;
      await recordRevisionIfChanged(oldTotal, newTotal, employeeId, req.tenantId, `Removed: ${componentName}`);
    }
    await logAction(req, 'delete', 'salary_custom_component', req.params.id, '', 'Deleted custom component');
    res.json({ success: true });
  } catch (error) {
    console.error('Failed to delete custom component:', error);
    res.status(500).json({ error: 'Failed to delete custom component' });
  }
});

export default router;