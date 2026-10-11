import { beforeEach, describe, expect, it, vi } from 'vitest';

const storage = vi.hoisted(() => ({
  getUserByEmailAcrossOrgs: vi.fn(),
  getDefaultOrganization: vi.fn(),
  getOrganizationBySlug: vi.fn(),
  updateLastLogin: vi.fn(),
  createOrganization: vi.fn(),
  createUser: vi.fn(),
}));

vi.mock('../storage', () => ({ storage }));

const existingAdmin = (slug: string, date: string) => ({
  id: `admin-${slug}`,
  tenantId: `org-${slug}`,
  active: true,
  role: 'admin',
  createdAt: new Date(date),
  organization: { id: `org-${slug}`, name: 'My Workplace', slug },
});

beforeEach(() => {
  vi.resetAllMocks();
  storage.getDefaultOrganization.mockResolvedValue({ id: 'default-org', name: 'Default', slug: 'default' });
  storage.getOrganizationBySlug.mockResolvedValue(undefined);
});

describe('Replit login organisation routing', () => {
  it('does not treat the removed member as a platform super admin', async () => {
    const { isSuperAdminEmail } = await import('../replitAuth');
    expect(isSuperAdminEmail('saanyamehra2@gmail.com')).toBe(false);
    expect(isSuperAdminEmail('SAANYAMEHRA2@GMAIL.COM')).toBe(false);
    expect(isSuperAdminEmail('ashokhiremath6@gmail.com')).toBe(true);
  });

  it('lets the removed member create her own organisation despite an inactive old membership', async () => {
    storage.getUserByEmailAcrossOrgs.mockResolvedValue([
      { ...existingAdmin('default', '2026-01-01'), tenantId: 'default-org', active: false, role: 'employee' },
    ]);
    storage.createOrganization.mockResolvedValue({ id: 'independent-org' });
    const { upsertUser } = await import('../replitAuth');
    expect(await upsertUser({ email: 'saanyamehra2@gmail.com' }, undefined, 'Independent Household')).toBe('independent-household');
    expect(storage.createUser).toHaveBeenCalledWith(expect.objectContaining({
      role: 'admin', tenantId: 'independent-org',
    }));
  });

  it('returns the removed member to her own active organisation on subsequent login', async () => {
    storage.getUserByEmailAcrossOrgs.mockResolvedValue([
      { ...existingAdmin('default', '2026-01-01'), tenantId: 'default-org', active: false, role: 'employee' },
      existingAdmin('independent-household', '2026-10-11'),
    ]);
    const { upsertUser } = await import('../replitAuth');
    expect(await upsertUser({ email: 'saanyamehra2@gmail.com' })).toBe('independent-household');
    expect(storage.updateLastLogin).toHaveBeenCalledWith('admin-independent-household', 'org-independent-household');
  });

  it('creates a separate organisation and makes a first-time recipient its admin', async () => {
    storage.getUserByEmailAcrossOrgs.mockResolvedValue([]);
    storage.createOrganization.mockResolvedValue({ id: 'recipient-org' });
    const { upsertUser } = await import('../replitAuth');
    expect(await upsertUser({ email: 'recipient@example.test', first_name: 'Recipient' }, undefined, 'Recipient Household')).toBe('recipient-household');
    expect(storage.createUser).toHaveBeenCalledWith(expect.objectContaining({
      email: 'recipient@example.test', role: 'admin', tenantId: 'recipient-org', employeeId: null,
    }));
    expect(storage.getDefaultOrganization).not.toHaveBeenCalled();
  });

  it('reuses the latest matching organisation rather than creating another on signup retry', async () => {
    storage.getUserByEmailAcrossOrgs.mockResolvedValue([
      existingAdmin('my-workplace', '2026-10-01'),
      existingAdmin('my-workplace-1', '2026-10-02'),
    ]);
    const { upsertUser } = await import('../replitAuth');
    const slug = await upsertUser({ email: 'friend@example.test' }, undefined, 'My Workplace');
    expect(slug).toBe('my-workplace-1');
    expect(storage.createOrganization).not.toHaveBeenCalled();
    expect(storage.createUser).not.toHaveBeenCalled();
    expect(storage.updateLastLogin).toHaveBeenCalledWith('admin-my-workplace-1', 'org-my-workplace-1');
  });

  it('takes an existing admin back to their latest organisation on ordinary login', async () => {
    storage.getUserByEmailAcrossOrgs.mockResolvedValue([
      existingAdmin('my-workplace', '2026-10-01'),
      existingAdmin('my-workplace-1', '2026-10-02'),
    ]);
    const { upsertUser } = await import('../replitAuth');
    expect(await upsertUser({ email: 'friend@example.test' })).toBe('my-workplace-1');
    expect(storage.createOrganization).not.toHaveBeenCalled();
  });

  it('still allows an admin to create an organisation with a different name', async () => {
    storage.getUserByEmailAcrossOrgs.mockResolvedValue([existingAdmin('my-workplace', '2026-10-01')]);
    storage.createOrganization.mockResolvedValue({ id: 'org-new' });
    const { upsertUser } = await import('../replitAuth');
    expect(await upsertUser({ email: 'friend@example.test' }, undefined, 'Another Workplace')).toBe('another-workplace');
    expect(storage.createUser).toHaveBeenCalledWith(expect.objectContaining({
      role: 'admin', tenantId: 'org-new',
    }));
  });
});