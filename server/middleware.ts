import { Request, Response, NextFunction } from 'express';
import { storage } from './storage';
import { User, Employee } from '@shared/schema';

// Utility function to securely parse pathname from URL
export function getPathname(url: string): string {
  try {
    // Remove query parameters and fragments by finding the first ? or #
    const queryStart = url.indexOf('?');
    const fragmentStart = url.indexOf('#');
    
    let endIndex = url.length;
    if (queryStart !== -1) endIndex = Math.min(endIndex, queryStart);
    if (fragmentStart !== -1) endIndex = Math.min(endIndex, fragmentStart);
    
    return url.substring(0, endIndex);
  } catch (error) {
    console.error('Error parsing pathname from URL:', url, error);
    return url; // Fallback to original URL if parsing fails
  }
}

// Function to check if a path is an API route
export function isApiRoute(pathname: string): boolean {
  // Check for exact /api or /api/ prefix, or tenant-scoped API routes like /t/slug/api
  return pathname === '/api' || 
         pathname.startsWith('/api/') || 
         /^\/t\/[^\/]+\/api(\/|$)/.test(pathname);
}

// Function to check if a path matches public routes
export function isPublicRoute(pathname: string): boolean {
  const publicRoutes = [
    '/api/auth/login',
    '/api/auth/logout', 
    '/api/auth/callback',
    '/api/auth/user'
  ];
  
  // Check exact match for regular API routes
  for (const route of publicRoutes) {
    if (pathname === route) {
      return true;
    }
    
    // Check tenant-scoped routes: /t/{slug}/api/auth/*
    const tenantRoutePattern = new RegExp(`^/t/[^/]+${route.replace('/api', '')}$`);
    if (tenantRoutePattern.test(pathname)) {
      return true;
    }
  }
  
  // Allow 1-click magic sign-in links (both root and tenant-scoped)
  if (pathname.startsWith('/api/auth/magic/') || /^\/t\/[^/]+\/api\/auth\/magic\//.test(pathname)) {
    return true;
  }

  return false;
}

// Extend Express Request to include tenantId and authenticated user
declare global {
  namespace Express {
    interface Request {
      tenantId: string;
      dbUser?: User; // The authenticated user from our database
      employee?: Employee; // The employee record (if user is an employee)
    }
  }
}

// Tenant middleware that determines tenant from URL slug and injects tenantId
export async function tenantMiddleware(req: Request, res: Response, next: NextFunction) {
  try {
    let organization: any = null;
    let tenantSlug: string | null = null;
    
    // Prefer req.params.slug when present (from /t/:slug mount)
    if (req.params.slug) {
      tenantSlug = req.params.slug;
    } else {
      // Fallback to parsing req.originalUrl
      const tenantMatch = req.originalUrl.match(/^\/t\/([^\/]+)/);
      if (tenantMatch) {
        tenantSlug = tenantMatch[1];
      }
    }
    
    if (tenantSlug) {
      organization = await storage.getOrganizationBySlug(tenantSlug);
      
      if (!organization || !organization.active) {
        return res.status(404).json({ error: 'Organization not found' });
      }
    } else {
      // Default to getDefaultOrganization when absent
      organization = await storage.getDefaultOrganization();
    }
    
    req.tenantId = organization.id;
    
    next();
  } catch (error) {
    console.error('Tenant middleware error:', error);
    res.status(500).json({ error: 'Failed to determine tenant' });
  }
}

// Authentication middleware - checks if user is logged in and adds user info to request
export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  // Parse pathname securely from originalUrl
  const pathname = getPathname(req.originalUrl);
  
  // Only apply auth to API routes, not frontend routes
  if (!isApiRoute(pathname)) {
    return next();
  }

  // Skip auth for public API routes (handle both regular and tenant-scoped paths)
  if (isPublicRoute(pathname)) {
    return next();
  }

  const user = req.user as any;
  
  if (!req.isAuthenticated() || !user?.claims?.email) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    const userEmail = user.claims.email;
    
    // Check if user is a super admin - they get global access to all tenants
    const { isSuperAdminEmail } = await import('./replitAuth');
    if (isSuperAdminEmail(userEmail)) {
      // Super admins have access to all organizations
      // Get their record from the default org (where super admins are stored)
      const defaultOrg = await storage.getDefaultOrganization();
      const superAdminUser = await storage.getUserByEmail(userEmail, defaultOrg.id);
      
      if (superAdminUser) {
        // If superadmin exists but is inactive, deny access
        if (!superAdminUser.active) {
          return res.status(401).json({ message: "Account deactivated" });
        }
        
        // Active superadmin - grant access
        req.dbUser = superAdminUser;
        return next();
      }
      
      // If superadmin doesn't have a user record, create one
      console.warn(`Super admin ${userEmail} not found in default org, creating record`);
      const newSuperAdmin = await storage.createUser({
        email: userEmail,
        name: userEmail,
        role: 'super_admin',
        employeeId: null,
        tenantId: defaultOrg.id,
      });
      req.dbUser = newSuperAdmin;
      return next();
    }
    
    // Regular users: check if they have access to this specific tenant
    const dbUser = await storage.getUserByEmail(userEmail, req.tenantId);
    
    console.log('[authMiddleware] User lookup:', {
      email: userEmail,
      tenantId: req.tenantId,
      found: !!dbUser,
      employeeId: dbUser?.employeeId
    });
    
    if (!dbUser || !dbUser.active) {
      return res.status(401).json({ message: "User not found or inactive" });
    }

    // Removing an employee's email also prevents any previously linked account
    // from accessing their now admin-managed record. Admin access is unchanged.
    if (dbUser.role === 'employee' && dbUser.employeeId) {
      const linkedEmployee = await storage.getEmployee(dbUser.employeeId, req.tenantId);
      if (linkedEmployee && !linkedEmployee.email) {
        return res.status(403).json({ message: "This employee record is admin-managed and has no app access" });
      }
    }

    // For employees: also get their employee record using email matching
    const employee = await storage.getEmployeeByEmail(userEmail, req.tenantId);
    
    // Attach user info and employee info to request for use in routes
    req.dbUser = dbUser;
    (req as any).employee = employee; // Add employee record to request
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
}