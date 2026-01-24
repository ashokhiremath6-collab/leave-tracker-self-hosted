import express from 'express';
import { createServer } from 'http';
import routes from './routes';
import { setupVite, serveStatic, log } from './vite';
import { setupAuth } from './replitAuth';
import { storage } from './storage';
import { bootstrapDatabase } from './db';
import { registerObjectStorageRoutes } from './replit_integrations/object_storage';

const app = express();
const server = createServer(app);
const isProduction = process.env.NODE_ENV === 'production';

// Middleware
app.use(express.json());

const PORT = parseInt(process.env.PORT || '5000', 10);

async function startServer() {
  try {
    // Bootstrap database schema for production
    await bootstrapDatabase();
    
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
    
    // Initialize default organization to ensure it exists in production
    try {
      await storage.getDefaultOrganization();
      log('✅ Default organization initialized');
    } catch (error) {
      console.error('❌ Failed to initialize default organization:', error);
    }
    
    // Process any pending monthly deductions on startup
    try {
      const orgs = await storage.getAllOrganizations();
      for (const org of orgs) {
        const result = await storage.processMonthlyDeductions(org.id);
        if (result.processed > 0) {
          log(`📊 Processed ${result.processed} monthly deductions for ${org.name}`);
        }
      }
      log('✅ Monthly deduction check completed');
    } catch (error) {
      console.error('❌ Failed to process monthly deductions:', error);
    }
    
    if (isProduction) {
      // In production, serve static files
      log('🏗️ Setting up production server with static files');
      serveStatic(app);
      server.listen(PORT, '0.0.0.0', () => {
        log(`🚀 Leave Tracker server running on port ${PORT} (production)`);
      });
    } else {
      // In development, setup Vite
      log('🏗️ Setting up development server with Vite');
      await setupVite(app, server);
      server.listen(PORT, '0.0.0.0', () => {
        log(`🚀 Leave Tracker server running on port ${PORT} (development)`);
      });
    }
  } catch (error) {
    console.error('Failed to setup server:', error);
    process.exit(1);
  }
}

startServer();