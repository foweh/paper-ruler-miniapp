'use strict';

const { createApp } = require('./app');

const port = Number(process.env.PORT) || 8090;
const app = createApp();
const server = app.listen(port, '0.0.0.0', () => {
  console.log(`[paper-ruler] listening on http://127.0.0.1:${port}`);
});

function shutdown(signal) {
  console.log(`[paper-ruler] ${signal}, shutting down`);
  server.close(() => process.exit(0));
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));