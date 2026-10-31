import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { LocationActionsMenu } from "../../client/src/components/LocationActionsMenu";

describe("Work location overflow actions", () => {
  it("shows only the three-dot trigger until opened", () => {
    const markup = renderToStaticMarkup(
      <LocationActionsMenu name="Main Office" onEdit={() => {}} onDelete={() => {}} />,
    );
    expect(markup.match(/<button/g)).toHaveLength(1);
    expect(markup).toContain('aria-label="Actions for Main Office"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).not.toContain('role="menuitem"');
  });
  it("retains the existing edit, delete and confirmation behaviour", () => {
    const source = readFileSync("client/src/pages/Locations.tsx", "utf8");
    expect(source).toContain("onEdit={() => handleEdit(location)}");
    expect(source).toContain("onDelete={() => handleDelete(location.id, location.name)}");
    expect(source).toContain('if (confirm(`Are you sure you want to delete "${name}"?`))');
    expect(source).not.toContain('title="Edit"');
    expect(source).not.toContain('title="Delete"');
    expect(source).toContain("overflow-visible");
  });
});
