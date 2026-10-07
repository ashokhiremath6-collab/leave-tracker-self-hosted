---
name: Database connector verification
description: Non-obvious verification requirement for the database gateway used by this project.
---

Verify a connector against empty result sets, returned rows from writes, and boolean values before using it for a new database-backed feature. A successful SELECT 1 is insufficient.

**Why:** The existing HTTP database connector successfully executed queries and inserted records but lost write-returned rows, mishandled empty results, and decoded active organisations as inactive on the development gateway. The standard PostgreSQL protocol preserved those semantics.

**How to apply:** Prefer the standard PostgreSQL connection for new finance data access, using the same existing database. Do not migrate data or broadly replace legacy storage as part of an unrelated feature. Use database-backed CRUD tests that include a tenant with no records.
