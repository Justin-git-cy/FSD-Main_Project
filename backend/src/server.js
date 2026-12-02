require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');
const connectDB = require('./config/db');
const config = require('./config');

let server;

const startServer = async () => {
  await connectDB();

  server = app.listen(config.port, () => {
    console.log(`\n🌍 ViewPoint API Server`);
    console.log(`   Environment  : ${config.nodeEnv}`);
    console.log(`   Port         : ${config.port}`);
    console.log(`   URL          : http://localhost:${config.port}`);
    console.log(`   Health       : http://localhost:${config.port}/api/health`);
    console.log(`   Google OAuth : ${config.googleClientId ? 'Configured' : 'Not configured (set GOOGLE_CLIENT_ID)'}\n`);
  });
};

const shutdown = async (signal) => {
  console.log(`\nReceived ${signal}. Shutting down gracefully...`);
  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }
  await mongoose.connection.close();
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

startServer();
