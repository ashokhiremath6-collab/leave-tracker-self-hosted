import express from 'express';
import { createServer } from 'http';
import routes from './routes';
import { setupVite, serveStatic, log } from './vite';

const app = express();
const server = createServer(app);
const isProduction = process.env.NODE_ENV === 'production';

// Middleware
app.use(express.json());

// API Routes (before static/Vite middleware)
app.use(routes);

const PORT = process.env.PORT || 5000;

async function startServer() {
  try {
    if (isProduction) {
      // In production, serve static files
      log('🏗️ Setting up production server with static files');
      serveStatic(app);
      server.listen(PORT, () => {
        log(`🚀 Leave Tracker server running on port ${PORT} (production)`);
      });
    } else {
      // In development, setup Vite
      log('🏗️ Setting up development server with Vite');
      await setupVite(app, server);
      server.listen(PORT, () => {
        log(`🚀 Leave Tracker server running on port ${PORT} (development)`);
      });
    }
  } catch (error) {
    console.error('Failed to setup server:', error);
    process.exit(1);
  }
}

startServer();