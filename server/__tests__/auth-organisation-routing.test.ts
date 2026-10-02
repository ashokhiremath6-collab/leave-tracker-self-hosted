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