import express from 'express';
import { createServer } from 'http';
import routes from './routes';
import { setupVite, serveStatic, log } from './vite';
import { setupAuth } from './replitAuth';
import { storage } from './storage';
import { bootstrapDatabase } from './db';
import { registerObjectStorageRoutes } from './replit_integrations/object_storage';
import { ObjectStorageService } from './replit_integrations/object_storage/objectStorage';

const app = express();
const server = createServer(app);
const isProduction = process.env.NODE_ENV === 'production';

// Middleware
app.use(express.json());

const PORT = parseInt(process.env.PORT || '5000', 10);

async function runStartupMaintenance() {
  // These tasks are useful but must not delay the server becoming available.
  try {
    await storage.getDefaultOrganization();
    log('✅ Default organization initialized');
  } catch (error) {
    console.error('❌ Failed to initialize default organization:', error);
  }

  try {
    const orgs = await storage.getAllOrganizations();
    if (orgs && Array.isArray(orgs)) {
      for (const org of orgs) {
        try {
          const result = await storage.processMonthlyDeductions(org.id);
          if (result.processed > 0) {
            log(`📊 Processed ${result.processed} monthly deductions for ${org.name}`);
          }
        } catch {
          // Skip individual organization errors.
        }
      }
    }
    log('✅ Monthly deduction check completed');
  } catch (error) {
    console.error('❌ Failed to process monthly deductions:', error);
  }

  try {
    const objectStorage = new ObjectStorageService();
    let expiredWalks: any[] = [];
    try {
      expiredWalks = await storage.getWalksWithExpiredPhotos(7) || [];
    } catch {
      expiredWalks = [];
    }
    let cleanedCount = 0;

    for (const walk of expiredWalks) {
      if (walk.photoUrl) {
        const deleted = await objectStorage.deleteObjectEntity(walk.photoUrl);
        if (deleted) {
          await storage.clearDogWalkPhoto(walk.id, walk.tenantId);
          cleanedCount++;
        }
      }
    }

    if (cleanedCount > 0) {
      log(`🗑️ Cleaned up ${cleanedCount} expired dog walk photos`);
    }
  } catch (error) {
    console.error('❌ Failed to cleanup expired photos:', error);
  }
}

async function startServer() {
  try {
    // Production schema is managed by Replit's Publish flow. Running DDL on
    // every production cold start delays readiness and is unnecessary.
    if (!isProduction) {
      await bootstrapDatabase();
    }
    
    // Setup authentication first (must be before any routes that use req.isAuthenticated)
    await setupAuth(app);
    
    // Health check endpoint for deployment readiness probes
    app.get('/health', (_req, res) => {
      res.status(200).json({ status: 'ok', timestamp: new Date().toISOString() });
    });
    
    // Register object storage routes for file uploads
    registerObjectStorageRoutes(app);
    
    // API Routes (after auth setup)
    // Mount routes for regular /api/* paths and tenant-scoped /t/:slug/api/* paths
    app.use('/t/:slug', routes); // for tenant-scoped routes
    app.use('/', routes); // for regular routes
    
    if (isProduction) {
      // In production, serve static files
      log('🏗️ Setting up production server with static files');
      serveStatic(app);
      server.listen(PORT, '0.0.0.0', () => {
        log(`🚀 Employee Manager server running on port ${PORT} (production)`);
        void runStartupMaintenance();
      });
    } else {
      // In development, setup Vite
      log('🏗️ Setting up development server with Vite');
      await setupVite(app, server);
      server.listen(PORT, '0.0.0.0', () => {
        log(`🚀 Employee Manager server running on port ${PORT} (development)`);
        void runStartupMaintenance();
      });
    }
  } catch (error) {
    console.error('Failed to setup server:', error);
    process.exit(1);
  }
}

startServer();