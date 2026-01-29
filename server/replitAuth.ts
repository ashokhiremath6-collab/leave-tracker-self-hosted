import * as client from "openid-client";
import { Strategy, type VerifyFunction } from "openid-client/passport";
import passport from "passport";
import session from "express-session";
import type { Express, RequestHandler } from "express";
import memoize from "memoizee";
import connectPg from "connect-pg-simple";
import { storage } from "./storage";

if (!process.env.REPLIT_DOMAINS) {
  throw new Error("Environment variable REPLIT_DOMAINS not provided");
}

// Centralized super admin whitelist
const SUPER_ADMIN_EMAILS = ["ashokhiremath6@gmail.com", "saanyamehra2@gmail.com"];

export function isSuperAdminEmail(email: string): boolean {
  return SUPER_ADMIN_EMAILS.includes(email.toLowerCase());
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
  const sessionTtl = 7 * 24 * 60 * 60 * 1000; // 1 week
  const isProduction = process.env.NODE_ENV === 'production';
  
  // Use PostgreSQL session store if DATABASE_URL is available, otherwise use memory store
  let sessionStore;
  if (process.env.DATABASE_URL) {
    const pgStore = connectPg(session);
    sessionStore = new pgStore({
      conString: process.env.DATABASE_URL,
      createTableIfMissing: true, // Allow table creation for easier setup
      ttl: sessionTtl,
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
    cookie: {
      httpOnly: true,
      secure: isProduction, // Only secure cookies in production
      sameSite: 'lax', // CSRF protection
      maxAge: sessionTtl,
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

async function upsertUser(claims: any, tenantSlug?: string) {
  const userEmail = claims["email"];
  const isSuperAdmin = isSuperAdminEmail(userEmail);
  
  // Super admins are ALWAYS stored in the default org, regardless of which tenant they access
  // Regular users are stored in the specific tenant they're accessing
  let targetOrg;
  if (isSuperAdmin) {
    targetOrg = await storage.getDefaultOrganization();
  } else if (tenantSlug) {
    targetOrg = await storage.getOrganizationBySlug(tenantSlug);
    if (!targetOrg) {
      console.warn(`⚠️ Organization not found for slug: ${tenantSlug}, falling back to default`);
      targetOrg = await storage.getDefaultOrganization();
    }
  } else {
    targetOrg = await storage.getDefaultOrganization();
  }
  
  // Check if user already exists in this organization
  const existingUser = await storage.getUserByEmail(userEmail, targetOrg.id);
  
  if (existingUser) {
    // Update last login time
    await storage.updateLastLogin(existingUser.id, targetOrg.id);
    
    // If user doesn't have an employeeId linked, try to find matching employee
    if (!existingUser.employeeId) {
      const matchingEmployee = await storage.getEmployeeByEmail(userEmail, targetOrg.id);
      if (matchingEmployee) {
        // Link user to employee
        await storage.updateUserEmployeeId(existingUser.id, matchingEmployee.id, targetOrg.id);
        console.log(`✅ Linked existing user ${userEmail} to employee ${matchingEmployee.id}`);
        return { ...existingUser, employeeId: matchingEmployee.id };
      }
    }
    
    return existingUser;
  } else {
    // Check if this user corresponds to an existing employee in this organization
    const existingEmployee = await storage.getEmployeeByEmail(userEmail, targetOrg.id);
    
    let role: "employee" | "admin" | "super_admin" = "employee"; // Default role
    let employeeId: string | null = null;
    
    // Super admin check
    if (isSuperAdmin) {
      role = "super_admin";
    } else if (existingEmployee) {
      // Link user to existing employee record
      employeeId = existingEmployee.id;
      role = "employee";
    }
    // All other users get employee role by default
    
    const newUser = await storage.createUser({
      email: userEmail,
      name: `${claims["first_name"] || ""} ${claims["last_name"] || ""}`.trim() || userEmail,
      role,
      employeeId,
      tenantId: targetOrg.id,
    });
    console.log(`✅ Created new ${role} user: ${userEmail} in org: ${targetOrg.name} ${employeeId ? `(linked to employee ${employeeId})` : ''}`);
    return newUser;
  }
}

export async function setupAuth(app: Express) {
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
    
    await upsertUser(tokens.claims(), tenantSlug);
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
    const referer = req.get('Referer') || req.query.returnUrl || '/';
    const tenantMatch = referer.match(/\/t\/([^\/]+)/);
    const returnUrl = tenantMatch ? `/t/${tenantMatch[1]}/dashboard` : '/';
    req.session.returnUrl = returnUrl;
    
    passport.authenticate(`replitauth:${req.hostname}`, {
      prompt: "login consent",
      scope: ["openid", "email", "profile", "offline_access"],
    })(req, res, next);
  });

  app.get("/api/auth/callback", (req, res, next) => {
    passport.authenticate(`replitauth:${req.hostname}`, {
      successReturnToOrRedirect: req.session.returnUrl || "/",
      failureRedirect: "/api/auth/login",
    })(req, res, next);
  });

  app.get("/api/auth/logout", (req, res) => {
    req.logout(() => {
      res.redirect(
        client.buildEndSessionUrl(config, {
          client_id: process.env.REPL_ID!,
          post_logout_redirect_uri: `${req.protocol}://${req.hostname}`,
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
    console.log(`[Auth] 401 on ${requestPath}: Token refresh failed -`, error);
    res.status(401).json({ message: "Unauthorized" });
    return;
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