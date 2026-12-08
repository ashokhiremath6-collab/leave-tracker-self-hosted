import { afterAll, describe, expect, it } from "vitest";
import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { organizations } from "../../shared/schema";
import { db, pool } from "../db";
import { storage } from "../storage";

const enabled =
  process.env.RUN_DATABASE_TESTS === "true" && process.env.NODE_ENV !== "production";

describe.skipIf(!enabled)("Main database client boolean decoding", () => {
  const tempOrgId = `test-org-${randomUUID()}`;
  const tempSlug = `test-slug-${randomUUID()}`;

  afterAll(async () => {
    await db.delete(organizations).where(eq(organizations.id, tempOrgId));
    await pool.end();
  });

  it("decodes active and overtimeEnabled as true for the default organisation", async () => {
    const org = await storage.getOrganizationBySlug("default");
    expect(org).toBeDefined();
    expect(org?.slug).toBe("default");
    expect(org?.active).toBe(true);
    expect(org?.overtimeEnabled).toBe(true);
  });

  it("returns undefined for a non-existent organisation slug", async () => {
    const org = await storage.getOrganizationBySlug(`nonexistent-${randomUUID()}`);
    expect(org).toBeUndefined();
  });

  it("accurately round-trips true and false boolean columns through the main db client", async () => {
    const [inserted] = await db
      .insert(organizations)
      .values({
        id: tempOrgId,
        name: "Boolean Test Organization",
        slug: tempSlug,
        active: true,
        overtimeEnabled: false,
      })
      .returning();

    expect(inserted.active).toBe(true);
    expect(inserted.overtimeEnabled).toBe(false);

    const fetched = await storage.getOrganizationBySlug(tempSlug);
    expect(fetched?.active).toBe(true);
    expect(fetched?.overtimeEnabled).toBe(false);

    const [updated] = await db
      .update(organizations)
      .set({ active: false, overtimeEnabled: true })
      .where(eq(organizations.id, tempOrgId))
      .returning();

    expect(updated.active).toBe(false);
    expect(updated.overtimeEnabled).toBe(true);
  });
});
