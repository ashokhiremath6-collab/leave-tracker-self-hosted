import express from 'express';
import { createServer } from 'http';
import routes from './routes';
import { setupVite, log } from './vite';

const app = express();
const server = createServer(app);

// Middleware
app.use(express.json());

// API Routes (before Vite middleware)
app.use(routes);

const PORT = process.env.PORT || 5000;

// Setup Vite in development
setupVite(app, server).then(() => {
  server.listen(PORT, () => {
    log(`🚀 Leave Tracker server running on port ${PORT}`);
  });
}).catch(error => {
  console.error('Failed to setup server:', error);
  process.exit(1);
});