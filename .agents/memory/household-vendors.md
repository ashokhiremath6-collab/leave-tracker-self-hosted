---
name: Household vendor workflow
description: Category allocation, regular-vendor data entry, and one-off vendor names in Household Expenses.
---

Regular vendors are entered in a data-entry step and allocated to one or more categories or subcategories. Choosing a category automatically presents its vendors in a dropdown. Choosing “Other” asks for the new vendor's name.

**Why:** The user requested reusable vendors for various categories rather than typing every vendor on every expense.

**How to apply:** A main-category allocation also applies to its selected descendants; a subcategory-specific vendor is offered when that subcategory is selected. Make adding subcategories explicit, rather than relying only on a parent selector.

Past expense names remain as recorded when a regular vendor is renamed, archived, or reallocated. “Other” saves a name with the expense; it does not automatically register a regular vendor.

**Why:** Preserve the historical record and keep the regular-vendor data-entry step distinct from one-off expense entry.

**How to apply:** Do not silently rewrite old vendor labels or turn one-off names into regular vendors. Follow a later explicit user instruction if they want automatic registration instead.
