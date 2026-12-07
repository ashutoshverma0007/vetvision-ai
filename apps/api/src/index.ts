import express, { Express } from 'express';
import { createApp } from './app.js';
import { config } from '@vetvision/config';
import { logger } from './logger.js';

let initializedApp: Express;

try {
  initializedApp = createApp();
} catch (error) {
  const errMsg = error instanceof Error ? error.message : 'Unknown initialization error';
  console.error('CRITICAL: Failed to initialize VetVision AI Express app:', error);
  const fallbackApp = express();
  fallbackApp.use((_req, res) => {
    res.status(500).json({
      success: false,
      error: {
        code: 'API_INIT_FAILED',
        message: `Server initialization failed: ${errMsg}`
      }
    });
  });
  initializedApp = fallbackApp;
}

export const app = initializedApp;

if (typeof module !== 'undefined' && module.exports) {
  module.exports = app;
  (module.exports as any).app = app;
  (module.exports as any).default = app;
}

export default app;

if (!process.env.VERCEL) {
  const server = app.listen(config.PORT, () => {
    logger.info(`🚀 VetVision AI API server running on port ${config.PORT} [${config.NODE_ENV}]`);
    logger.info(`👉 API Health Endpoint: http://localhost:${config.PORT}/api/v1/health`);
  });

  process.on('SIGTERM', () => {
    logger.info('SIGTERM received. Initiating graceful shutdown...');
    server.close(() => {
      logger.info('Server closed gracefully');
      process.exit(0);
    });
  });
}
