import { Request, Response, NextFunction } from 'express';
import { storage } from './storage';
import { User } from '@shared/schema';

// Extend Express Request to include tenantId and authenticated user
declare global {
  namespace Express {
    interface Request {
      tenantId: string;
      dbUser?: User; // The authenticated user from our database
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
  // Skip auth for public routes
  const publicRoutes = ['/api/login', '/api/logout', '/api/callback'];
  if (publicRoutes.includes(req.path)) {
    return next();
  }

  const isDevelopment = process.env.NODE_ENV === 'development';
  
  // In development, allow fallback to test user if no authentication
  if (isDevelopment && !req.isAuthenticated()) {
    try {
      const dbUser = await storage.getUserByEmail('admin@example.com', req.tenantId);
      if (dbUser && dbUser.active) {
        req.dbUser = dbUser;
        console.log('🔧 Development mode: Using fallback admin user');
        return next();
      }
    } catch (error) {
      console.error("Development fallback error:", error);
    }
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
    
    // Attach user info to request for use in routes
    req.dbUser = dbUser;
    next();
  } catch (error) {
    console.error('Auth middleware error:', error);
    res.status(500).json({ error: 'Authentication failed' });
  }
}