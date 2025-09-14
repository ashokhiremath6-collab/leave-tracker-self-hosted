import { Request, Response, NextFunction } from 'express';
import { storage } from './storage';
import { User, Employee } from '@shared/schema';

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

// Tenant middleware that ensures default organization exists and injects tenantId
export async function tenantMiddleware(req: Request, res: Response, next: NextFunction) {
  try {
    // For now, always use default organization (single-tenant deployment)
    const defaultOrg = await storage.getDefaultOrganization();
    req.tenantId = defaultOrg.id;
    next();
  } catch (error) {
    console.error('Tenant middleware error:', error);
    res.status(500).json({ error: 'Failed to determine tenant' });
  }
}

// Authentication middleware - checks if user is logged in and adds user info to request
export async function authMiddleware(req: Request, res: Response, next: NextFunction) {
  // Only apply auth to API routes, not frontend routes
  if (!req.path.startsWith('/api/')) {
    return next();
  }

  // Skip auth for public API routes
  const publicRoutes = ['/api/auth/login', '/api/auth/logout', '/api/auth/callback', '/api/auth/user'];
  if (publicRoutes.some(route => req.path.startsWith(route))) {
    return next();
  }

  const user = req.user as any;
  
  if (!req.isAuthenticated() || !user?.claims?.email) {
    return res.status(401).json({ message: "Unauthorized" });
  }

  try {
    // Get the user from our database
    const dbUser = await storage.getUserByEmail(user.claims.email, req.tenantId);
    
    if (!dbUser || !dbUser.active) {
      return res.status(401).json({ message: "User not found or inactive" });
    }

    // For employees: also get their employee record using email matching
    const employee = await storage.getEmployeeByEmail(user.claims.email, req.tenantId);
    
    // Attach user info and employee info to request for use in routes
    req.dbUser = dbUser;
    (req as any).employee = employee; // Add employee record to request
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
}