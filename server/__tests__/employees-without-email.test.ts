import { beforeEach, describe, expect, it, vi } from 'vitest';
import { insertEmployeeSchema, updateEmployeeSchema } from '../../shared/schema';
import { authMiddleware } from '../middleware';
import router from '../routes';

const storage = vi.hoisted(() => ({
  createEmployee: vi.fn(),
  getEmployee: vi.fn(),
  updateEmployee: vi.fn(),
  getUserByEmail: vi.fn(),
  getEmployeeByEmail: vi.fn(),
  updateUserEmployeeId: vi.fn(),
  createAuditLog: vi.fn(),
}));

vi.mock('../storage', () => ({ storage }));
vi.mock('../replitAuth', () => ({
  isAuthenticated: vi.fn(),
  isAdmin: vi.fn(),
  isSuperAdmin: vi.fn(),
  isSuperAdminEmail: () => false,
}));
vi.mock('../imageVerification', () => ({ verifyLocation: vi.fn() }));

const employeeData = {
  name: 'Test Employee',
  grossMonthlySalary: 15000,
  joinDate: '2026-10-01',
  email: '',
  mobileNumber: '+91 90000 00001',
};

function response() {
  const res: any = { status: vi.fn(), json: vi.fn() };
  res.status.mockReturnValue(res);
  return res;
}

function handler(path: string, method: string) {
  const layer = (router as any).stack.find((item: any) =>
    item.route?.path === path && item.route.methods[method],
  );
  return layer.route.stack.at(-1).handle;
}

beforeEach(() => vi.resetAllMocks());

describe('Employee contact validation', () => {
  it('accepts and trims work roles without making them account permissions', () => {
    for (const jobRole of ['Nanny 1', 'Nanny 2', 'Top work', 'Cook', 'Bathroom cleaner', 'Driver']) {
      expect(insertEmployeeSchema.parse({ ...employeeData, jobRole: ` ${jobRole} ` }).jobRole).toBe(jobRole);
    }
    expect(updateEmployeeSchema.parse({ jobRole: 'Cook', role: 'super_admin' })).toEqual({ jobRole: 'Cook' });
  });

  it('supports existing employees without a role and permits clearing a saved role', () => {
    expect(insertEmployeeSchema.safeParse(employeeData).success).toBe(true);
    expect(updateEmployeeSchema.parse({ jobRole: '  ' })).toEqual({ jobRole: null });
    expect(updateEmployeeSchema.parse({ jobRole: null })).toEqual({ jobRole: null });
    expect(updateEmployeeSchema.safeParse({ jobRole: 'x'.repeat(121) }).success).toBe(false);
  });
  it('normalizes a blank email to null and accepts a mobile-only employee', () => {
    expect(insertEmployeeSchema.parse(employeeData).email).toBeNull();
    expect(insertEmployeeSchema.parse({ ...employeeData, email: '  ' }).email).toBeNull();
  });

  it('accepts null or omitted email with a mobile number', () => {
    expect(insertEmployeeSchema.safeParse({ ...employeeData, email: null }).success).toBe(true);
    const { email, ...withoutEmail } = employeeData;
    expect(insertEmployeeSchema.safeParse(withoutEmail).success).toBe(true);
  });

  it('preserves email-based registration without a mobile number', () => {
    const parsed = insertEmployeeSchema.parse({
      ...employeeData, email: ' employee@example.test ', mobileNumber: '',
    });
    expect(parsed.email).toBe('employee@example.test');
    expect(parsed.mobileNumber).toBeNull();
  });

  it('rejects missing contact details, invalid email, and invalid mobile numbers', () => {
    expect(insertEmployeeSchema.safeParse({ ...employeeData, mobileNumber: '' }).success).toBe(false);
    expect(insertEmployeeSchema.safeParse({ ...employeeData, email: 'invalid' }).success).toBe(false);
    expect(insertEmployeeSchema.safeParse({ ...employeeData, mobileNumber: 'abc' }).success).toBe(false);
    expect(insertEmployeeSchema.safeParse({ ...employeeData, mobileNumber: '123' }).success).toBe(false);
  });

  it('validates edits against the existing contact details', () => {
    const existing = insertEmployeeSchema.parse({ ...employeeData, email: 'employee@example.test' });
    const patch = updateEmployeeSchema.parse({ email: '' });
    expect(insertEmployeeSchema.parse({ ...existing, ...patch }).email).toBeNull();
    expect(insertEmployeeSchema.safeParse({
      ...existing, ...updateEmployeeSchema.parse({ email: '', mobileNumber: '' }),
    }).success).toBe(false);
  });
});

describe('Employee API handlers', () => {
  it('creates a mobile-only employee in the requesting admin tenant, not a supplied tenant', async () => {
    storage.createEmployee.mockImplementation(async data => ({ id: 'employee-1', ...data }));
    const res = response();
    await handler('/api/employees', 'post')({
      tenantId: 'admin-tenant',
      body: { ...employeeData, tenantId: 'another-tenant' },
    }, res);
    expect(res.status).toHaveBeenCalledWith(201);
    expect(storage.createEmployee).toHaveBeenCalledWith(expect.objectContaining({
      tenantId: 'admin-tenant', email: null, mobileNumber: '+91 90000 00001',
    }));
    expect(storage.updateUserEmployeeId).not.toHaveBeenCalled();
  });

  it('does not save an employee with neither email nor mobile', async () => {
    const res = response();
    await handler('/api/employees', 'post')({
      tenantId: 'admin-tenant', body: { ...employeeData, mobileNumber: '' },
    }, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(storage.createEmployee).not.toHaveBeenCalled();
  });

  it('can remove email while retaining mobile and uses the tenant-scoped update', async () => {
    storage.getEmployee.mockResolvedValue({ ...employeeData, id: 'employee-1', email: 'employee@example.test' });
    storage.updateEmployee.mockResolvedValue({ ...employeeData, id: 'employee-1', email: null });
    const res = response();
    await handler('/api/employees/:id', 'put')({
      tenantId: 'admin-tenant', params: { id: 'employee-1' }, body: { email: '' },
    }, res);
    expect(storage.updateEmployee).toHaveBeenCalledWith('employee-1', { email: null }, 'admin-tenant');
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ email: null }));
  });

  it('does not allow editing away both contact methods', async () => {
    storage.getEmployee.mockResolvedValue(employeeData);
    const res = response();
    await handler('/api/employees/:id', 'put')({
      tenantId: 'admin-tenant', params: { id: 'employee-1' }, body: { mobileNumber: '' },
    }, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(storage.updateEmployee).not.toHaveBeenCalled();
  });

  it('prevents linking a no-email employee to a login', async () => {
    storage.getEmployee.mockResolvedValue({ ...employeeData, email: null });
    const res = response();
    await handler('/api/users/:id/employee', 'put')({
      tenantId: 'admin-tenant', params: { id: 'user-1' }, body: { employeeId: 'employee-1' },
    }, res);
    expect(res.status).toHaveBeenCalledWith(400);
    expect(storage.updateUserEmployeeId).not.toHaveBeenCalled();
  });

  it('saves role-only edits through the existing employee endpoint without changing salary', async () => {
    const existing = { ...employeeData, id: 'employee-1', email: null, jobRole: 'Nanny 1' };
    storage.getEmployee.mockResolvedValue(existing);
    storage.updateEmployee.mockImplementation(async (_id, changes) => ({ ...existing, ...changes }));
    const res = response();
    await handler('/api/employees/:id', 'put')({
      tenantId: 'admin-tenant', params: { id: 'employee-1' }, body: { jobRole: ' Cook ' },
    }, res);
    expect(storage.getEmployee).toHaveBeenCalledWith('employee-1', 'admin-tenant');
    expect(storage.updateEmployee).toHaveBeenCalledWith('employee-1', { jobRole: 'Cook' }, 'admin-tenant');
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ jobRole: 'Cook', grossMonthlySalary: 15000 }));
    expect(res.status).not.toHaveBeenCalledWith(400);
  });
});

describe('Access to admin-managed employee records', () => {
  function request() {
    return {
      originalUrl: '/api/employees',
      tenantId: 'admin-tenant',
      isAuthenticated: () => true,
      user: { claims: { email: 'employee@example.test' } },
    } as any;
  }

  it('denies a previously linked employee account after its employee email is removed', async () => {
    storage.getUserByEmail.mockResolvedValue({ active: true, role: 'employee', employeeId: 'employee-1' });
    storage.getEmployee.mockResolvedValue({ email: null, mobileNumber: '+91 90000 00001' });
    const res = response();
    const next = vi.fn();
    await authMiddleware(request(), res, next);
    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it('preserves admin access even if the admin is linked to a no-email record', async () => {
    storage.getUserByEmail.mockResolvedValue({ active: true, role: 'admin', employeeId: 'employee-1' });
    const next = vi.fn();
    await authMiddleware(request(), response(), next);
    expect(next).toHaveBeenCalledOnce();
  });

  it('preserves existing email-linked employee access', async () => {
    storage.getUserByEmail.mockResolvedValue({ active: true, role: 'employee', employeeId: 'employee-1' });
    storage.getEmployee.mockResolvedValue({ email: 'employee@example.test' });
    const next = vi.fn();
    await authMiddleware(request(), response(), next);
    expect(next).toHaveBeenCalledOnce();
  });
});