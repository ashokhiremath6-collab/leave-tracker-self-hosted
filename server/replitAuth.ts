import * as client from "openid-client";
import { Strategy, type VerifyFunction } from "openid-client/passport";
import passport from "passport";
import session from "express-session";
import type { Express, RequestHandler } from "express";
import memoize from "memoizee";
import connectPg from "connect-pg-simple";
import { storage } from "./storage";
import { pool } from "./db";
import { getPublicAppOrigin } from "./app-url";
import { redeemAccessLinkToken } from "./magic-login";
import type { User, Organization } from "@shared/schema";

if (!process.env.REPLIT_DOMAINS) {
  throw new Error("Environment variable REPLIT_DOMAINS not provided");
}

// Centralized super admin whitelist
const SUPER_ADMIN_EMAILS = ["ashokhiremath6@gmail.com"];

// Admin email whitelist — these users automatically get admin role on first login
const ADMIN_EMAILS = ["bhushanmalap1997@gmail.com"];

export function isSuperAdminEmail(email: string): boolean {
  return SUPER_ADMIN_EMAILS.includes(email.toLowerCase());
}

export function isAdminEmail(email: string): boolean {
  return ADMIN_EMAILS.includes(email.toLowerCase());
}

const getOidcConfig = memoize(
  async () => {
    return await client.discovery(
      new URL(process.env.ISSUER_URL ?? "https://replit.com/oidc"),
      process.env.REPL_ID!
    );
  },
  { maxAge: 3600 * 1000 }
);

export function getSession() {
  const sessionTtlMs = 365 * 24 * 60 * 60 * 1000; // 1 year
  const sessionTtlSeconds = Math.floor(sessionTtlMs / 1000);
  const isProduction = process.env.NODE_ENV === 'production';
  
  // Use PostgreSQL session store if DATABASE_URL is available, otherwise use memory store
  let sessionStore;
  const dbUrl = process.env.DATABASE_URL || process.env.NEON_DATABASE_URL;
  if (dbUrl) {
    const pgStore = connectPg(session);
    sessionStore = new pgStore({
      conString: dbUrl,
      createTableIfMissing: true, // Allow table creation for easier setup
      ttl: sessionTtlSeconds,
      tableName: "sessions",
    });
  } // Let express-session use default memory store if no DATABASE_URL
  
  // Ensure SESSION_SECRET is set in production
  const sessionSecret = process.env.SESSION_SECRET;
  if (!sessionSecret) {
    if (isProduction) {
      throw new Error('SESSION_SECRET environment variable is required in production');
    }
    console.warn('Using development session secret. Set SESSION_SECRET environment variable for production.');
  }

  return session({
    secret: sessionSecret || 'leave-tracker-dev-secret',
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    rolling: true, // Reset cookie maxAge on every response — keeps active users logged in
    cookie: {
      httpOnly: true,
      secure: isProduction, // Only secure cookies in production
      sameSite: 'lax', // CSRF protection
      maxAge: sessionTtlMs,
    },
  });
}

function updateUserSession(
  user: any,
  tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers
) {
  user.claims = tokens.claims();
  user.access_token = tokens.access_token;
  user.refresh_token = tokens.refresh_token;
  user.expires_at = user.claims?.exp;
}

function generateOrgSlug(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '') || 'org';
}

async function findUniqueSlug(baseslug: string): Promise<string> {
  let slug = baseslug;
  let attempt = 0;
  while (true) {
    const existing = await storage.getOrganizationBySlug(slug);
    if (!existing) return slug;
    attempt++;
    slug = `${baseslug}-${attempt}`;
  }
}

// A repeated OAuth round-trip must not create another copy of an organisation
// the same admin has already created. Prefer the most recently created match,
// which is the organisation used by the most recent signup attempt.
function matchingAdminOrg(users: (User & { organization: Organization })[], name: string) {
  return users
    .filter(user => user.active && user.role === 'admin' &&
      user.organization.name.trim().toLowerCase() === name.trim().toLowerCase())
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
}

export async function upsertUser(claims: any, tenantSlug?: string, pendingOrgName?: string): Promise<string | undefined> {
  const userEmail = claims["email"];
  const isSuperAdminUser = isSuperAdminEmail(userEmail);
  
  // First, check if the user already exists in ANY organization
  // This is critical for admins who were pre-created when their organization was set up
  const existingUsersAcrossOrgs = await storage.getUserByEmailAcrossOrgs(userEmail);
  
  // Super admins are ALWAYS stored in the default org
  if (isSuperAdminUser) {
    const defaultOrg = await storage.getDefaultOrganization();
    const existingInDefault = existingUsersAcrossOrgs.find(u => u.tenantId === defaultOrg.id);
    
    if (existingInDefault) {
      await storage.updateLastLogin(existingInDefault.id, defaultOrg.id);
      console.log(`✅ Super admin ${userEmail} logged in to default org`);
      return undefined;
    } else {
      await storage.createUser({
        email: userEmail,
        name: `${claims["first_name"] || ""} ${claims["last_name"] || ""}`.trim() || userEmail,
        role: "super_admin",
        employeeId: null,
        tenantId: defaultOrg.id,
      });
      console.log(`✅ Created new super_admin user: ${userEmail} in default org`);
      return undefined;
    }
  }
  
  // Signup takes priority over any other organisation the user belongs to, but
  // retrying signup for the same name should return the existing organisation.
  if (pendingOrgName) {
    const existingOrg = matchingAdminOrg(existingUsersAcrossOrgs, pendingOrgName);
    if (existingOrg) {
      await storage.updateLastLogin(existingOrg.id, existingOrg.tenantId);
      return existingOrg.organization.slug;
    }
    const baseSlug = generateOrgSlug(pendingOrgName);
    const slug = await findUniqueSlug(baseSlug);
    const newOrg = await storage.createOrganization({
      name: pendingOrgName,
      slug,
    });
    await storage.createUser({
      email: userEmail,
      name: `${claims["first_name"] || ""} ${claims["last_name"] || ""}`.trim() || userEmail,
      role: "admin",
      employeeId: null,
      tenantId: newOrg.id,
    });
    console.log(`✅ Self-service org created: "${pendingOrgName}" (slug: ${slug}) — admin: ${userEmail}`);
    return slug;
  }

  // Determine target organization from URL slug first
  let targetOrg;
  if (tenantSlug) {
    targetOrg = await storage.getOrganizationBySlug(tenantSlug);
    if (!targetOrg) {
      console.warn(`⚠️ Organization not found for slug: ${tenantSlug}, falling back to default`);
      targetOrg = await storage.getDefaultOrganization();
    }
  } else {
    targetOrg = await storage.getDefaultOrganization();
  }
  
  // Check if user already exists in the target organization (prefer URL-based org)
  const existingUserInTarget = existingUsersAcrossOrgs.find(u => u.tenantId === targetOrg.id && u.active);
  
  if (existingUserInTarget) {
    await storage.updateLastLogin(existingUserInTarget.id, targetOrg.id);
    
    // If user doesn't have an employeeId linked, try to find matching employee
    if (!existingUserInTarget.employeeId) {
      const matchingEmployee = await storage.getEmployeeByEmail(userEmail, targetOrg.id);
      if (matchingEmployee) {
        await storage.updateUserEmployeeId(existingUserInTarget.id, matchingEmployee.id, targetOrg.id);
        console.log(`✅ Linked existing user ${userEmail} to employee ${matchingEmployee.id}`);
        return undefined;
      }
    }
    
    console.log(`✅ User ${userEmail} (${existingUserInTarget.role}) logged in to org: ${targetOrg.name}`);
    return undefined;
  }
  
  // User doesn't exist in URL-based org, check if they're an admin in another org
  // This handles the case where an admin was pre-created for a new org but no URL slug was provided
  const existingAdminUser = existingUsersAcrossOrgs
    .filter(u => u.role === 'admin' && u.active)
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())[0];
  if (existingAdminUser && !tenantSlug) {
    // Only fall back to admin org if no tenant slug was specified in URL
    await storage.updateLastLogin(existingAdminUser.id, existingAdminUser.tenantId);
    console.log(`✅ Admin ${userEmail} logged in to org: ${existingAdminUser.organization.name} (${existingAdminUser.organization.slug})`);
    return existingAdminUser.organization.slug;
  }

  // User doesn't exist - only create them if they have a matching employee record
  // OR are on the admin email whitelist. This prevents arbitrary Replit users from
  // self-registering in any org just by knowing its URL slug.
  const existingEmployee = await storage.getEmployeeByEmail(userEmail, targetOrg.id);

  if (!existingEmployee && !isAdminEmail(userEmail)) {
    console.warn(`⚠️ Blocked self-registration: ${userEmail} has no employee record in org "${targetOrg.name}". An admin must add their email as an employee first.`);
    return undefined;
  }

  let role: "employee" | "admin" = isAdminEmail(userEmail) ? "admin" : "employee";
  const employeeId: string | null = existingEmployee ? existingEmployee.id : null;
  
  const newUser = await storage.createUser({
    email: userEmail,
    name: `${claims["first_name"] || ""} ${claims["last_name"] || ""}`.trim() || userEmail,
    role,
    employeeId,
    tenantId: targetOrg.id,
  });
  console.log(`✅ Created new ${role} user: ${userEmail} in org: ${targetOrg.name} ${employeeId ? `(linked to employee ${employeeId})` : ''}`);
  return undefined;
}

export async function setupAuth(app: Express) {
  // Revoke the former default-organisation super-admin membership before
  // accepting requests; a long-lived session must not retain that access.
  const { revokeRemovedSuperAdminAccess } = await import("./organisation-access-revocation");
  const { householdPool } = await import("./household-db");
  await revokeRemovedSuperAdminAccess(householdPool);
  const { configureSeaFacePark } = await import("./seaface-park-setup");
  await configureSeaFacePark(householdPool);
  if (process.env.NODE_ENV === "production") {
    const { copyDeepakToSeaFacePark } = await import("./deepak-employee-copy");
    try {
      const records = await copyDeepakToSeaFacePark(householdPool);
      if (records !== null) console.info(`Employee copy completed (${records} linked records); source admin access removed.`);
    } catch (error) {
      console.error("Employee copy did not complete; no records or access were changed by it:", error instanceof Error ? error.message : "Unknown error");
    }
    const { copyDeepakNovemberOvertime } = await import("./deepak-november-overtime-copy");
    try {
      const copied = await copyDeepakNovemberOvertime(householdPool);
      if (copied !== null) console.info(`Approved November overtime correction completed (${copied} entries copied).`);
    } catch (error) {
      console.error("November overtime correction rolled back:", error instanceof Error ? error.message : "Unknown error");
    }
  }

  app.set("trust proxy", 1);
  app.use(getSession());
  app.use(passport.initialize());
  app.use(passport.session());

  const config = await getOidcConfig();

  const verify = async (
    req: any,
    tokens: client.TokenEndpointResponse & client.TokenEndpointResponseHelpers,
    verified: passport.AuthenticateCallback
  ) => {
    const user = {};
    updateUserSession(user, tokens);
    
    // Extract tenant slug from session returnUrl
    const returnUrl = req.session?.returnUrl || '/';
    const tenantMatch = returnUrl.match(/\/t\/([^\/]+)/);
    const tenantSlug = tenantMatch ? tenantMatch[1] : undefined;
    
    // Extract pending org name for self-service sign-up
    const pendingOrgName = (req.session as any)?.pendingOrgName;
    
    const newOrgSlug = await upsertUser(tokens.claims(), tenantSlug, pendingOrgName);
    
    // Passport regenerates the session during authentication. Keep the destination
    // on the request itself so it survives both Passport login steps.
    (req as any).authRedirectTo = newOrgSlug
      ? `/t/${newOrgSlug}/dashboard`
      : returnUrl;

    // If a new or existing admin org was resolved, clear the pending name.
    if (newOrgSlug) {
      delete (req.session as any).pendingOrgName;
    }
    
    verified(null, user);
  };

  for (const domain of process.env.REPLIT_DOMAINS!.split(",")) {
    const strategy = new Strategy(
      {
        name: `replitauth:${domain}`,
        config,
        scope: "openid email profile offline_access",
        callbackURL: `https://${domain}/api/auth/callback`,
        passReqToCallback: true,
      },
      verify,
    );
    passport.use(strategy);
  }

  passport.serializeUser((user: Express.User, cb) => cb(null, user));
  passport.deserializeUser((user: Express.User, cb) => cb(null, user));

  app.get("/api/auth/login", (req, res, next) => {
    // Extract tenant slug from referring URL and redirect to dashboard
    const referer = String(req.get('Referer') || req.query.returnUrl || '/');
    const tenantMatch = referer.match(/\/t\/([^\/]+)/);
    const returnUrl = tenantMatch ? `/t/${tenantMatch[1]}/dashboard` : '/';
    (req.session as any).returnUrl = returnUrl;
    if (tenantMatch) {
      (req.session as any).activeOrganizationSlug = tenantMatch[1];
    }

    // Explicitly wait for the session to save before redirecting to OAuth
    req.session.save((saveErr) => {
      if (saveErr) return next(saveErr);
      passport.authenticate(`replitauth:${req.hostname}`, {
        scope: ["openid", "email", "profile", "offline_access"],
      })(req, res, next);
    });
  });

  // Self-service sign-up: create a new organisation on first login
  app.get("/api/auth/signup", (req, res, next) => {
    const orgName = String(req.query.orgName || '').trim();
    if (!orgName) return res.redirect('/?error=missing-org-name');
    (req.session as any).pendingOrgName = orgName;
    (req.session as any).returnUrl = '/';
    
    // Explicitly save session to DB BEFORE redirecting to OAuth provider,
    // so pendingOrgName survives the round-trip through replit.com/oidc
    req.session.save((saveErr) => {
      if (saveErr) return next(saveErr);
      passport.authenticate(`replitauth:${req.hostname}`, {
        scope: ["openid", "email", "profile", "offline_access"],
      })(req, res, next);
    });
  });

  app.get("/api/auth/callback", (req, res, next) => {
    passport.authenticate(`replitauth:${req.hostname}`, (err: any, user: any) => {
      if (err) return next(err);
      if (!user) return res.redirect('/api/auth/login');
      // The session may have been regenerated by Passport already; verify()
      // saved the destination on this request before that happened.
      const redirectTo = (req as any).authRedirectTo || '/';
      const slugMatch = redirectTo.match(/^\/t\/([^/]+)/);
      req.logIn(user, (loginErr) => {
        if (loginErr) return next(loginErr);
        if (slugMatch) {
          (req.session as any).activeOrganizationSlug = slugMatch[1];
        }
        req.session.save((saveErr) => {
          if (saveErr) return next(saveErr);
          res.redirect(redirectTo);
        });
      });
    })(req, res, next);
  });

  // Single-use, 30-minute admin-generated 1-click sign-in link
  app.get("/api/auth/magic/:token(*)", async (req, res, next) => {
    // Do not consume single-use tokens on HEAD link-preview probes
    if (req.method === "HEAD") {
      return res.status(200).end();
    }
    try {
      const redeemed = await redeemAccessLinkToken(pool, req.params.token);
      if (!redeemed) {
        return res.redirect('/?error=invalid-or-expired-link');
      }

      const [targetUser, org] = await Promise.all([
        storage.getUser(redeemed.userId, redeemed.tenantId),
        storage.getOrganizationById(redeemed.tenantId),
      ]);

      if (!targetUser || !targetUser.active || !org || !org.active) {
        return res.redirect('/?error=invalid-or-expired-link');
      }

      if (targetUser.role === 'employee' && targetUser.employeeId) {
        const linkedEmployee = await storage.getEmployee(targetUser.employeeId, redeemed.tenantId);
        if (linkedEmployee && !linkedEmployee.email) {
          return res.redirect('/?error=invalid-or-expired-link');
        }
      }

      await storage.updateLastLogin(targetUser.id, redeemed.tenantId);

      const sessionUser = {
        claims: {
          email: targetUser.email,
          first_name: targetUser.name,
        },
        expires_at: Math.floor(Date.now() / 1000) + 365 * 24 * 3600,
      };

      const redirectTo = `/t/${org.slug}/dashboard`;
      req.logIn(sessionUser, (loginErr) => {
        if (loginErr) return next(loginErr);
        (req.session as any).activeOrganizationSlug = org.slug;
        req.session.save((saveErr) => {
          if (saveErr) return next(saveErr);
          res.redirect(redirectTo);
        });
      });
    } catch (error) {
      next(error);
    }
  });

  app.get("/api/auth/logout", (req, res) => {
    req.logout(() => {
      res.redirect(
        client.buildEndSessionUrl(config, {
          client_id: process.env.REPL_ID!,
          post_logout_redirect_uri: getPublicAppOrigin(req),
        }).href
      );
    });
  });
}

export const isAuthenticated: RequestHandler = async (req, res, next) => {
  const user = req.user as any;
  const requestPath = req.path;

  if (!req.isAuthenticated() || !user?.expires_at) {
    console.log(`[Auth] 401 on ${requestPath}: Not authenticated or no expires_at`);
    return res.status(401).json({ message: "Unauthorized" });
  }

  const now = Math.floor(Date.now() / 1000);
  if (now <= user.expires_at) {
    return next();
  }

  console.log(`[Auth] Token expired for ${user.claims?.email} on ${requestPath}, attempting refresh...`);
  const refreshToken = user.refresh_token;
  if (!refreshToken) {
    console.log(`[Auth] 401 on ${requestPath}: No refresh token available`);
    res.status(401).json({ message: "Unauthorized" });
    return;
  }

  try {
    const config = await getOidcConfig();
    const tokenResponse = await client.refreshTokenGrant(config, refreshToken);
    updateUserSession(user, tokenResponse);
    
    // Save the session to persist the new tokens
    if (req.session) {
      req.session.save((err) => {
        if (err) {
          console.log(`[Auth] Warning: Failed to save session after token refresh:`, err);
        }
      });
    }
    
    console.log(`[Auth] Token refresh successful for ${user.claims?.email}`);
    return next();
  } catch (error) {
    // Token refresh failed (e.g. invalid_grant) but the user's session cookie is still
    // valid — they are authenticated. We do not use the Replit access token to call any
    // external API, so it is safe to let them continue. Extend expires_at by 1 hour so
    // we don't re-attempt the failing refresh on every single request.
    console.log(`[Auth] Token refresh failed for ${user.claims?.email} on ${requestPath} — keeping session alive:`, (error as any)?.error || error);
    user.expires_at = Math.floor(Date.now() / 1000) + 365 * 24 * 3600; // preserve the authenticated app session for one year
    // Save extended expires_at to the session store so it persists across server restarts
    if (req.session) {
      req.session.save((err) => {
        if (err) {
          console.log(`[Auth] Warning: Failed to save session after refresh failure:`, err);
        }
      });
    }
    return next();
  }
};

// Role-based authorization middleware
export const isAdmin: RequestHandler = async (req, res, next) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  // Use the user from authMiddleware instead of re-querying
  const dbUser = req.dbUser as any;
  // Allow both admin and super_admin roles
  if (!dbUser || (dbUser.role !== "admin" && dbUser.role !== "super_admin")) {
    return res.status(403).json({ message: "Admin access required" });
  }

  next();
};

// Super admin middleware - for platform-wide operations like organization management
export const isSuperAdmin: RequestHandler = async (req, res, next) => {
  if (!req.isAuthenticated()) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  const user = req.user as any;
  const email = user?.claims?.email;
  
  // Use centralized super admin check
  if (!email || !isSuperAdminEmail(email)) {
    return res.status(403).json({ message: "Super admin access required" });
  }

  next();
};