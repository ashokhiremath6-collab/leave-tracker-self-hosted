import type { User, Organization } from "@shared/schema";

type Membership = User & { organization: Organization };

/** Resolve a returning login without granting access to an unrelated tenant. */
export function returningMembership(memberships: Membership[], preferred?: string): Membership | undefined {
  const active = memberships.filter(member => member.active && member.organization.active);
  const remembered = active.find(member => member.organization.slug === preferred);
  if (remembered) return remembered;
  const superAdmin = active.find(member => member.role === "super_admin");
  if (superAdmin) return superAdmin;
  const recent = (member: Membership) => new Date(member.lastLoginAt || member.createdAt || 0).getTime();
  return [...active].sort((a, b) =>
    Number(b.role === "admin") - Number(a.role === "admin") || recent(b) - recent(a),
  )[0];
}
