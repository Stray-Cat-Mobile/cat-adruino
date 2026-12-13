import crypto from 'node:crypto';
import {
  Router,
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import type { ChatMessage, ServerHealth } from '../src/types/app.ts';
import {
  explainCode,
  generateCatReply,
  generateQuizQuestions,
  getAiStatus,
} from './geminiService.ts';
import {
  parseDateKeyToUtcMs,
  StoreValidationError,
  type AppStore,
  type ProgressPatch,
} from './store.ts';

const DEFAULT_SESSION_ID = 'default-learner';
const API_VERSION = '1.0.0';

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function sanitizeSessionId(raw?: string | null): string {
  if (!raw || typeof raw !== 'string') {
    return DEFAULT_SESSION_ID;
  }
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 80);
  return cleaned.length > 0 ? cleaned : DEFAULT_SESSION_ID;
}

function parseCookieValue(cookieHeader: string | undefined, name: string): string | undefined {
  if (!cookieHeader) {
    return undefined;
  }
  const parts = cookieHeader.split(';');
  for (const part of parts) {
    const eqIndex = part.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = part.slice(0, eqIndex).trim();
    if (key === name) {
      const rawVal = part.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(rawVal);
      } catch {
        return rawVal;
      }
    }
  }
  return undefined;
}

export function extractSessionId(req: Request): string {
  const headerToken = req.header('X-Session-Token');
  if (headerToken && headerToken.trim().length > 0) {
    return sanitizeSessionId(headerToken);
  }
  if (typeof req.query.sessionId === 'string' && req.query.sessionId.trim().length > 0) {
    return sanitizeSessionId(req.query.sessionId);
  }
  const cookieToken = parseCookieValue(req.header('Cookie'), 'esp32lab_session');
  if (cookieToken && cookieToken.trim().length > 0) {
    return sanitizeSessionId(cookieToken);
  }
  return DEFAULT_SESSION_ID;
}

function buildHealth(store: AppStore, overrideKey?: string, overrideModel?: string): ServerHealth {
  const aiStatus = getAiStatus(overrideKey, overrideModel);
  return {
    ok: true,
    dbType: store.dbType,
    dbConnected: store.isConnected(),
    aiConfigured: aiStatus.aiConfigured,
    aiModel: aiStatus.aiModel,
    aiMode: aiStatus.aiMode,
    aiLabel: aiStatus.aiConfigured ? 'Gemini AI' : 'Mèo AI Nội bộ',
    version: API_VERSION,
  };
}

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    void fn(req, res, next).catch((error: unknown) => {
      if (error instanceof StoreValidationError) {
        res.status(error.statusCode).json({ error: error.message });
        return;
      }
      next(error);
    });
  };
}

export function createApiRouter(store: AppStore): Router {
  const router = Router();

  router.use((req, res, next) => {
    const sessionId = extractSessionId(req);
    res.setHeader('X-Session-Token', sessionId);
    next();
  });

  router.get('/health', (_req, res) => {
    res.json(buildHealth(store));
  });

  router.get(
    '/bootstrap',
    asyncHandler(async (req, res) => {
      const sessionId = extractSessionId(req);
      const { progress, chatMessages } = await store.bootstrap(sessionId);
      const health = buildHealth(store, undefined, progress.settings.geminiModel);
      res.json({
        sessionId,
        progress,
        chatMessages,
        health,
      });
    }),
  );

  router.put(
    '/progress',
    asyncHandler(async (req, res) => {
      const sessionId = extractSessionId(req);
      const rawBody = req.body;
      const candidate =
        isPlainObject(rawBody) && isPlainObject(rawBody.progress) ? rawBody.progress : rawBody;

      if (!isPlainObject(candidate)) {
        res.status(400).json({ error: 'Invalid progress payload' });
        return;
      }

      const patch = candidate as ProgressPatch;
      const progress = await store.saveProgress(sessionId, patch);
      res.json({ progress });
    }),
  );

  router.post(
    '/progress/reset',
    asyncHandler(async (req, res) => {
      const sessionId = extractSessionId(req);
      const body = isPlainObject(req.body) ? req.body : {};
      const keepDisplayName = body.keepDisplayName !== false && body.resetAll !== true;
      const progress = await store.resetProgress(sessionId, { keepDisplayName });
      res.json({ progress });
    }),
  );

  router.post(
    '/quiz/submit',
    asyncHandler(async (req, res) => {
      const sessionId = extractSessionId(req);
      const body = isPlainObject(req.body) ? req.body : {};
      const rawScore = Number(body.score);
      const rawTotal = body.total !== undefined ? Number(body.total) : 3;

      if (!Number.isFinite(rawScore) || rawScore < 0) {
        res.status(400).json({ error: 'score must be a non-negative number' });
        return;
      }
      if (!Number.isFinite(rawTotal) || rawTotal <= 0) {
        res.status(400).json({ error: 'total must be a positive number' });
        return;
      }

      const mode =
        body.mode === 'daily' || body.mode === 'topic' || body.mode === 'timed'
          ? body.mode
          : 'daily';

      const progress = await store.recordQuizAttempt(sessionId, {
        id: typeof body.id === 'string' ? body.id : undefined,
        mode,
        topic: typeof body.topic === 'string' ? body.topic : 'Tổng hợp ESP32',
        score: rawScore,
        total: rawTotal,
        durationSeconds:
          typeof body.durationSeconds === 'number' ? body.durationSeconds : 0,
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : undefined,
      });

      res.json({ progress });
    }),
  );

  router.post(
    '/lab/run',
    asyncHandler(async (req, res) => {
      const sessionId = extractSessionId(req);
      const body = isPlainObject(req.body) ? req.body : {};
      const projectId = typeof body.projectId === 'string' ? body.projectId.trim() : '';
      if (!projectId) {
        res.status(400).json({ error: 'projectId is required' });
        return;
      }

      const progress = await store.recordLabRun(sessionId, {
        id: typeof body.id === 'string' ? body.id : undefined,
        projectId,
        projectTitle:
          typeof body.projectTitle === 'string' && body.projectTitle.trim().length > 0
            ? body.projectTitle.trim()
            : projectId,
        pin:
          typeof body.pin === 'string' && body.pin.trim().length > 0
            ? body.pin.trim()
            : 'GPIO2',
        createdAt: typeof body.createdAt === 'string' ? body.createdAt : undefined,
      });

      res.json({ progress });
    }),
  );

  router.post(
    '/practice/stage-complete',
    asyncHandler(async (req, res) => {
      const sessionId = extractSessionId(req);
      const body = isPlainObject(req.body) ? req.body : {};

      const stageId = typeof body.stageId === 'string' ? body.stageId.trim() : '';
      if (!stageId) {
        res.status(400).json({ error: 'stageId là bắt buộc' });
        return;
      }

      const rawStars = Number(body.stars);
      if (
        body.stars === undefined ||
        body.stars === null ||
        typeof body.stars === 'boolean' ||
        !Number.isFinite(rawStars) ||
        !Number.isInteger(rawStars) ||
        rawStars < 1 ||
        rawStars > 3
      ) {
        res.status(400).json({ error: 'stars phải là số nguyên từ 1 đến 3' });
        return;
      }

      const rawAccuracy = Number(body.accuracy);
      if (
        body.accuracy === undefined ||
        body.accuracy === null ||
        typeof body.accuracy === 'boolean' ||
        !Number.isFinite(rawAccuracy) ||
        rawAccuracy < 0 ||
        rawAccuracy > 100
      ) {
        res.status(400).json({ error: 'accuracy phải nằm trong khoảng 0 đến 100' });
        return;
      }

      const rawXpEarned = Number(body.xpEarned);
      if (
        body.xpEarned === undefined ||
        body.xpEarned === null ||
        typeof body.xpEarned === 'boolean' ||
        !Number.isFinite(rawXpEarned) ||
        rawXpEarned < 0
      ) {
        res.status(400).json({ error: 'xpEarned phải là số không âm' });
        return;
      }

      let dateKey: string | undefined;
      if (body.dateKey !== undefined && body.dateKey !== null && body.dateKey !== '') {
        if (typeof body.dateKey !== 'string' || parseDateKeyToUtcMs(body.dateKey) === null) {
          res.status(400).json({ error: 'dateKey phải có định dạng YYYY-MM-DD hợp lệ' });
          return;
        }
        dateKey = body.dateKey.trim();
      }

      const progress = await store.recordStageComplete(sessionId, {
        stageId,
        stars: rawStars,
        accuracy: rawAccuracy,
        xpEarned: rawXpEarned,
        dateKey,
      });

      res.json({ progress });
    }),
  );

  router.post(
    '/streak/buy-freeze',
    asyncHandler(async (req, res) => {
      const sessionId = extractSessionId(req);
      const progress = await store.buyStreakFreeze(sessionId);
      res.json({ progress });
    }),
  );

  router.post(
    '/ai/chat',
    asyncHandler(async (req, res) => {
      const sessionId = extractSessionId(req);
      const body = isPlainObject(req.body) ? req.body : {};
      const rawQuery =
        typeof body.query === 'string'
          ? body.query
          : typeof body.message === 'string'
            ? body.message
            : '';
      const query = rawQuery.trim();
      if (!query) {
        res.status(400).json({ error: 'query is required' });
        return;
      }

      const storedHistory = await store.getChatMessages(sessionId);
      const contextHistory =
        storedHistory.length > 0
          ? storedHistory
          : Array.isArray(body.history)
            ? body.history.filter(
                (m): m is Pick<ChatMessage, 'text' | 'isUser'> =>
                  isPlainObject(m) && typeof m.text === 'string',
              )
            : [];

      const { reply, mode } = await generateCatReply({
        query,
        route: typeof body.route === 'string' ? body.route : undefined,
        lessonTitle: typeof body.lessonTitle === 'string' ? body.lessonTitle : undefined,
        selectedPin: typeof body.selectedPin === 'string' ? body.selectedPin : undefined,
        history: contextHistory,
        apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
        model: typeof body.model === 'string' ? body.model : undefined,
      });

      const now = Date.now();
      const userMessage: ChatMessage = {
        id: `u-${now}-${crypto.randomUUID().slice(0, 8)}`,
        text: query,
        isUser: true,
        createdAt: new Date(now).toISOString(),
      };
      const assistantMessage: ChatMessage = {
        id: `a-${now + 1}-${crypto.randomUUID().slice(0, 8)}`,
        text: reply,
        isUser: false,
        mode,
        createdAt: new Date(now + 1).toISOString(),
      };

      const messages = await store.appendChatMessages(sessionId, [userMessage, assistantMessage]);
      res.json({ reply, mode, messages });
    }),
  );

  router.delete(
    '/ai/chat',
    asyncHandler(async (req, res) => {
      const sessionId = extractSessionId(req);
      await store.clearChatMessages(sessionId);
      res.json({ ok: true, messages: [] });
    }),
  );

  router.post(
    '/ai/generate-quiz',
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const result = await generateQuizQuestions({
        topic: typeof body.topic === 'string' ? body.topic : undefined,
        count: typeof body.count === 'number' ? body.count : undefined,
        apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
        model: typeof body.model === 'string' ? body.model : undefined,
      });
      res.json(result);
    }),
  );

  router.post(
    '/ai/explain-code',
    asyncHandler(async (req, res) => {
      const body = isPlainObject(req.body) ? req.body : {};
      const code = typeof body.code === 'string' ? body.code.trim() : '';
      if (!code) {
        res.status(400).json({ error: 'code is required' });
        return;
      }

      const result = await explainCode({
        code,
        question: typeof body.question === 'string' ? body.question : undefined,
        apiKey: typeof body.apiKey === 'string' ? body.apiKey : undefined,
        model: typeof body.model === 'string' ? body.model : undefined,
      });
      res.json(result);
    }),
  );

  return router;
}
