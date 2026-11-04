'use strict';
/** KRYOFALCON server entry point. */
const config = require('./src/config');
const { createApp } = require('./src/app');
const logger = require('./src/logger');

const app = createApp();

const server = app.listen(config.app.port, '0.0.0.0', () => {
  logger.info('server_started', { port: config.app.port, env: config.env, url: config.app.url });
  console.log(`\n  KRYOFALCON server running at ${config.app.url}  (env: ${config.env})\n`);
});

function shutdown(signal) {
  logger.info('server_stopping', { signal });
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(1), 5000).unref();
}
process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('unhandledRejection', (err) => logger.error('unhandled_rejection', { message: err && err.message }));
process.on('uncaughtException', (err) => {
  logger.error('uncaught_exception', { message: err && err.message, stack: (err && err.stack || '').split('\n').slice(0, 3).join(' | ') });
});
