---
name: Schema-faithful SQL tests
description: Preserve actual PostgreSQL column types in temporary-table integration tests.
---

Temporary-table integration fixtures must use the same column types as the real schema, not substitute text for every string column.

**Why:** A production startup operation failed with conflicting PostgreSQL parameter types even though its integration test passed. Simplified all-text fixtures concealed the distinction between text expressions and varchar destination columns.

**How to apply:** When verifying parameterised SQL against temporary tables, preserve the real column types and relevant constraints so type inference is exercised faithfully.
