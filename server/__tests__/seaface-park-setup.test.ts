import { describe, expect, it, vi } from "vitest";
import { configureSeaFacePark } from "../seaface-park-setup";

function fixture(results: unknown[]) {
  const query = vi.fn();
  results.forEach(result => query.mockResolvedValueOnce(result));
  const release = vi.fn();
  return { query, release, pool: { connect: vi.fn().mockResolvedValue({ query, release }) } };
}
describe("Requested SeaFace Park admin setup", () => {
  it("adds Varun only to Saanya's existing independent organisation and fixes name casing", async () => {
    const { pool, query, release } = fixture([
      {}, { rows: [{ id: "independent-org" }] }, {}, { rows: [] },
      { rows: [{ id: "new-admin" }] }, {},
    ]);
    expect(await configureSeaFacePark(pool as any)).toBe(1);
    expect(query.mock.calls[1][1]).toEqual(["seaface-park", "SeaFace Park", "saanyamehra2@gmail.com"]);
    expect(query.mock.calls[2][1]).toEqual(["independent-org", "SeaFace Park"]);
    const [sql, params] = query.mock.calls[4];
    expect(sql).toContain("'admin', true");
    expect(sql).not.toContain("super_admin");
    expect(sql).toContain("INSERT INTO users");
    expect(sql).not.toMatch(/DELETE|UPDATE users/i);
    expect(params).toEqual(["independent-org", "hiremathvarun@gmail.com", "default-org-id"]);
    expect(query.mock.calls[5][0]).toBe("COMMIT");
    expect(release).toHaveBeenCalledOnce();
  });

  it("does not create a duplicate organisation when the target is absent", async () => {
    const { pool, query, release } = fixture([{}, { rows: [] }, {}]);
    expect(await configureSeaFacePark(pool as any)).toBe(0);
    expect(query).toHaveBeenCalledTimes(3);
    expect(release).toHaveBeenCalledOnce();
  });

  it("is idempotent and leaves subsequent membership role/access changes intact", async () => {
    const { pool, query } = fixture([
      {}, { rows: [{ id: "independent-org" }] }, {}, { rows: [{ id: "existing-member" }] }, {},
    ]);
    expect(await configureSeaFacePark(pool as any)).toBe(0);
    expect(query.mock.calls.map(call => call[0]).join("\n")).not.toContain("INSERT INTO users");
    expect(query.mock.calls.at(-1)?.[0]).toBe("COMMIT");
  });

  it("rolls back instead of leaving a partially applied setup", async () => {
    const { pool, query, release } = fixture([
      {}, { rows: [{ id: "independent-org" }] }, {}, { rows: [] }, { rows: [] }, {},
    ]);
    await expect(configureSeaFacePark(pool as any)).rejects.toThrow("Could not add");
    expect(query.mock.calls.at(-1)?.[0]).toBe("ROLLBACK");
    expect(release).toHaveBeenCalledOnce();
  });
});
