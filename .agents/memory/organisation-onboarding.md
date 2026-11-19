---
name: Organisation onboarding and remembered login
description: Product requirements for sharing the app and avoiding repeated admin sign-in.
---

Recipients must be able to create their own independent organisation, rather than join the creator's organisation. Admin sign-in should persist for one year on the same browser/device, rather than require login on each use.

**Why:** The user requested a link for recipients to create their own organisation and explicitly required login to persist for one year.

**How to apply:** Keep public onboarding separate from remembered-organisation redirects. Tell recipients to use their own account. Grant recipient administrators access to their own organisation, not global super-admin access. Adding an admin membership in another organisation does not remove existing memberships unless the user explicitly requests it. Explain that logout, clearing browser data, private browsing or switching devices requires signing in again; remembered access is appropriate only on trusted devices.

## Restoring a returning session

A neutral entry URL must resolve the signed-in user's active organisation, not assume membership of the creator's default organisation. Remember only a validated organisation choice. Temporary network failures must offer retry, not report logout.

**Why:** An independent admin can have an inactive membership in the creator's organisation while their one-year session and own organisation remain valid. Checking only that inactive membership makes a valid session look logged out.

**How to apply:** Keep organisation identity in authentication cache keys, validate remembered choices against the account's memberships, and separate unavailable sign-in checks from confirmed missing sessions.

Authentication credential detection does not establish which provider the app actually uses.

**Why:** Managed Clerk status was available while the running app still used Replit Auth. Provider settings must not be changed based solely on credential status.

**How to apply:** Inspect the active sign-in routes and authentication middleware before configuring session duration or directing the user to a provider dashboard.

## One-time employee copies between organisations

Keep the source history unchanged when the user chooses a copy. Verify the new employee's linked records before removing any separately approved access to the source organisation. Record completion once rather than reapplying permissions on every startup.

**Why:** Another organisation's admin may need one employee's history without retaining broad access to the original organisation. A recurring startup role change can undo a later access decision.

**How to apply:** Scope both organisations and the employee explicitly. Copy only linked records; don't move other user accounts or infer ownership of organisation-wide activity from a display name. Commit the copy and approved access change together, and use a persistent completion marker to prevent repeats.
