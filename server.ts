import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import express, {
  type Express,
  type NextFunction,
  type Request,
  type Response,
} from 'express';
import type { ViteDevServer } from 'vite';
import { createApiRouter } from './server/routes.ts';
import { createStore, type AppStore } from './server/store.ts';

export interface CreateAppOptions {
  mongoUri?: string;
  forceMemory?: boolean;
}

export interface AppInstance {
  app: Express;
  store: AppStore;
  close: () => Promise<void>;
}

function getConfiguredCustomOrigins(): string[] {
  const raw = [
    process.env.CORS_ORIGINS,
    process.env.CORS_ORIGIN,
    process.env.APP_URL,
  ]
    .filter((v): v is string => typeof v === 'string' && v.trim().length > 0)
    .join(',');

  if (!raw) {
    return [];
  }

  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0 && origin !== 'MY_APP_URL');
}

function isAllowedOrigin(origin: string, customOrigins: string[]): boolean {
  if (customOrigins.includes('*')) {
    return true;
  }
  if (
    origin === 'app://localhost' ||
    origin.startsWith('app://localhost:') ||
    origin === 'capacitor://localhost' ||
    origin === 'ionic://localhost' ||
    /^https?:\/\/localhost(:\d+)?$/i.test(origin) ||
    /^https?:\/\/127\.0\.0\.1(:\d+)?$/i.test(origin)
  ) {
    return true;
  }
  if (customOrigins.includes(origin)) {
    return true;
  }
  if (customOrigins.length === 0 && /^https?:\/\/.+$/i.test(origin)) {
    return true;
  }
  return false;
}

export async function createApp(options: CreateAppOptions = {}): Promise<AppInstance> {
  const app = express();
  const store = await createStore({
    mongoUri: options.mongoUri,
    forceMemory: options.forceMemory,
  });

  const customOrigins = getConfiguredCustomOrigins();

  app.use('/api', (req: Request, res: Response, next: NextFunction) => {
    const origin = req.headers.origin;
    if (typeof origin === 'string' && isAllowedOrigin(origin, customOrigins)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Access-Control-Allow-Credentials', 'true');
      res.setHeader('Vary', 'Origin');
    } else if (!origin) {
      res.setHeader('Access-Control-Allow-Origin', '*');
    }

    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
    res.setHeader(
      'Access-Control-Allow-Headers',
      'Content-Type, Authorization, X-Session-Token',
    );
    res.setHeader('Access-Control-Expose-Headers', 'X-Session-Token');

    if (req.method === 'OPTIONS') {
      res.sendStatus(204);
      return;
    }
    next();
  });

  app.use('/api', express.json({ limit: '1mb' }));
  app.use('/api', createApiRouter(store));

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API route not found' });
  });

  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof SyntaxError && 'status' in err) {
      res.status(400).json({ error: 'Invalid JSON request body' });
      return;
    }
    res.status(500).json({ error: 'Internal server error' });
  });

  let viteServer: ViteDevServer | undefined;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const disableHmr = process.env.DISABLE_HMR === 'true';
    viteServer = await createViteServer({
      server: {
        middlewareMode: true,
        ...(disableHmr ? { hmr: false, ws: false } : {}),
      },
      appType: 'spa',
    });
    app.use(viteServer.middlewares);
  } else {
    const rootDir = path.dirname(fileURLToPath(import.meta.url));
    const distDir = path.resolve(rootDir, 'dist');
    const indexHtml = path.join(distDir, 'index.html');

    app.use(express.static(distDir));
    app.get('*', (req: Request, res: Response, next: NextFunction) => {
      if (req.path.startsWith('/api')) {
        next();
        return;
      }
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
        return;
      }
      res.status(404).send('Frontend build not found. Run npm run build first.');
    });
  }

  let closed = false;
  const close = async (): Promise<void> => {
    if (closed) {
      return;
    }
    closed = true;
    await Promise.allSettled([
      viteServer ? viteServer.close() : Promise.resolve(),
      store.close(),
    ]);
  };

  return { app, store, close };
}

async function startServer(): Promise<void> {
  const port = Number(process.env.PORT) || 3000;
  const { app, store, close } = await createApp();

  const server = app.listen(port, '0.0.0.0', () => {
    console.log(
      `[server] ESP32 Lab running at http://0.0.0.0:${port} (db=${store.dbType}, env=${process.env.NODE_ENV || 'development'})`,
    );
  });

  let shuttingDown = false;
  const shutdown = (signal: string) => {
    if (shuttingDown) {
      return;
    }
    shuttingDown = true;
    console.log(`[server] Received ${signal}, shutting down cleanly...`);

    const forceTimer = setTimeout(() => {
      process.exit(1);
    }, 5000);
    forceTimer.unref();

    server.close(() => {
      void close().finally(() => {
        clearTimeout(forceTimer);
        process.exit(0);
      });
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

const isMainModule =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isMainModule) {
  startServer().catch((error: unknown) => {
    const message = error instanceof Error ? error.message : 'Startup failed';
    console.error(`[server] Fatal startup error: ${message}`);
    process.exit(1);
  });
}
