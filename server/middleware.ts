import { Request, Response, NextFunction } from 'express';
import { storage } from './storage';

// Extend Express Request to include tenantId
declare global {
  namespace Express {
    interface Request {
      tenantId: string;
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

// Simple auth middleware placeholder - will integrate with Replit auth
export function authMiddleware(req: Request, res: Response, next: NextFunction) {
  // TODO: Add actual authentication check
  // For now, allow all requests through
  next();
}