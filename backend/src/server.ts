import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import { closeDatabase, getDbPath, initDatabase } from './db';
import { seedDemoWorkoutsIfEmpty } from './db/seed';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';
import alarmsRouter from './routes/alarms';
import authRouter from './routes/auth';
import backupRouter from './routes/backup';
import goalsRouter from './routes/goals';
import nutritionRouter from './routes/nutrition';
import predictionsRouter from './routes/predictions';
import scheduleRouter from './routes/schedule';
import workoutsRouter from './routes/workouts';

const PORT = Number(process.env.PORT || 4000);
const CORS_ORIGIN = process.env.CORS_ORIGIN || '*';
const SEED_DEMO = process.env.SEED_DEMO_DATA !== 'false';

async function bootstrap() {
  const { isNew, dbPath } = await initDatabase();
  if (SEED_DEMO) {
    const seeded = seedDemoWorkoutsIfEmpty(false);
    if (seeded > 0) {
      console.log(`[SQLite] Seeded ${seeded} sample morning workouts into ${dbPath}`);
    }
  }
  console.log(`[SQLite] Database ready (${isNew ? 'created' : 'loaded'}): ${dbPath}`);

  const app = express();

  app.use(
    cors({
      origin: CORS_ORIGIN === '*' ? true : CORS_ORIGIN.split(',').map((o) => o.trim()),
      methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    })
  );
  app.use(express.json({ limit: '5mb' }));

  // Health endpoint for Render/Railway/Android APK connectivity checks
  app.get('/api/health', (_req, res) => {
    res.json({
      status: 'ok',
      service: 'morning-stride-api',
      database: 'sqlite',
      dbFile: path.basename(getDbPath()),
      timestamp: new Date().toISOString(),
    });
  });

  app.use('/api/auth', authRouter);
  app.use('/api/workouts', workoutsRouter);
  app.use('/api/alarms', alarmsRouter);
  app.use('/api/schedule', scheduleRouter);
  app.use('/api/nutrition', nutritionRouter);
  app.use('/api/goals', goalsRouter);
  app.use('/api/predictions', predictionsRouter);
  app.use('/api/backup', backupRouter);

  // Optional single-server production mode: serve built frontend if present
  const frontendDist = path.resolve(process.cwd(), '../frontend/dist');
  if (fs.existsSync(frontendDist)) {
    app.use(express.static(frontendDist));
    app.get(/^(?!\/api).*/, (_req, res) => {
      res.sendFile(path.join(frontendDist, 'index.html'));
    });
  }

  app.use('/api/*', notFoundHandler);
  app.use(errorHandler);

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`[Morning Stride API] Running at http://localhost:${PORT}`);
    console.log(`[Morning Stride API] Healthcheck: http://localhost:${PORT}/api/health`);
  });

  const shutdown = () => {
    console.log('\n[Morning Stride API] Shutting down cleanly...');
    server.close(() => {
      closeDatabase();
      process.exit(0);
    });
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

bootstrap().catch((err) => {
  console.error('[Fatal] Failed to start Morning Stride API:', err);
  process.exit(1);
});
