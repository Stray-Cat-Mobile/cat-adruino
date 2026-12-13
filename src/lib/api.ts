import type {
  AppRoute,
  ChatMessage,
  LabRunRecord,
  PersistedProgress,
  QuizAttempt,
  QuizQuestion,
  ServerHealth,
  StageProgressRecord,
  UserSettings,
} from '../types/app';

const SESSION_STORAGE_KEY = 'esp32lab-session-id';
const DEFAULT_TIMEOUT_MS = 10_000;
const AI_TIMEOUT_MS = 25_000;

export type HapticStyle =
  | 'light'
  | 'medium'
  | 'heavy'
  | 'soft'
  | 'rigid'
  | 'selection'
  | 'success'
  | 'warning'
  | 'error';

export interface ProgressPatch {
  completedLessonIds?: string[];
  bookmarkedLessonIds?: string[];
  checkedWiresByLesson?: Record<string, string[]>;
  passedCheckpointIds?: string[];
  streakDays?: number;
  longestStreak?: number;
  lastActiveDate?: string;
  activityDates?: string[];
  streakFreezes?: number;
  xp?: number;
  dailyXp?: number;
  dailyXpGoal?: number;
  dailyXpDate?: string;
  completedStages?: Record<string, StageProgressRecord>;
  quizzesCompleted?: number;
  quizHistory?: QuizAttempt[];
  labRuns?: LabRunRecord[];
  unlockedAchievementIds?: string[];
  settings?: Partial<UserSettings>;
}

export interface BootstrapResponse {
  sessionId: string;
  progress: PersistedProgress;
  chatMessages: ChatMessage[];
  health: ServerHealth;
}

export class ApiError extends Error {
  public readonly status: number;
  public readonly payload?: unknown;

  constructor(message: string, status = 0, payload?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.payload = payload;
  }
}

interface PendingIosRequest {
  resolve: (value: { status: number; data: unknown }) => void;
  reject: (reason?: unknown) => void;
  timer: ReturnType<typeof setTimeout>;
}

declare global {
  interface Window {
    __esp32LabIosResolve?: (requestId: string, status: number, payload: unknown) => void;
    webkit?: {
      messageHandlers?: {
        iosApi?: { postMessage: (payload: unknown) => void };
        haptics?: { postMessage: (payload: unknown) => void };
        theme?: { postMessage: (payload: unknown) => void };
      };
    };
  }
}

let cachedSessionId: string | null = null;
const pendingIosRequests = new Map<string, PendingIosRequest>();

function generateUuid(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return crypto.randomUUID();
    }
  } catch {
    // Fallback below
  }
  const segment = () => Math.floor((1 + Math.random()) * 0x10000).toString(16).slice(1);
  return `${segment()}${segment()}-${segment()}-4${segment().slice(1)}-${segment()}-${segment()}${segment()}${segment()}`;
}

export function getSessionId(): string {
  if (cachedSessionId) {
    return cachedSessionId;
  }

  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const existing = window.localStorage.getItem(SESSION_STORAGE_KEY)?.trim();
      if (existing) {
        cachedSessionId = existing;
        return existing;
      }
      const created = `esp32-${generateUuid()}`;
      window.localStorage.setItem(SESSION_STORAGE_KEY, created);
      cachedSessionId = created;
      return created;
    }
  } catch {
    // Ignore storage restrictions
  }

  const fallback = `esp32-${generateUuid()}`;
  cachedSessionId = fallback;
  return fallback;
}

export function resolveApiBaseUrl(serverBaseUrl?: string): string {
  const explicit = typeof serverBaseUrl === 'string' ? serverBaseUrl.trim() : '';
  if (explicit) {
    return explicit.replace(/\/+$/, '').replace(/\/api$/i, '');
  }

  const envBase =
    typeof import.meta !== 'undefined' &&
    import.meta.env &&
    typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim()
      : '';

  if (envBase && envBase !== 'MY_APP_URL') {
    return envBase.replace(/\/+$/, '').replace(/\/api$/i, '');
  }

  return '';
}

export function isIosAppProtocol(): boolean {
  return typeof window !== 'undefined' && window.location?.protocol === 'app:';
}

export function triggerHaptic(style: HapticStyle = 'light'): void {
  try {
    if (typeof window !== 'undefined') {
      window.webkit?.messageHandlers?.haptics?.postMessage({ style });
    }
  } catch {
    // No-op when running outside iOS WKWebView
  }
}

export function syncThemeToNative(isDark: boolean): void {
  try {
    if (typeof window !== 'undefined') {
      window.webkit?.messageHandlers?.theme?.postMessage({
        isDark,
        theme: isDark ? 'dark' : 'light',
      });
    }
  } catch {
    // No-op when running outside iOS WKWebView
  }
}

function ensureIosBridgeResolver(): void {
  if (typeof window === 'undefined') {
    return;
  }
  window.__esp32LabIosResolve = (requestId: string, status: number, payload: unknown) => {
    const pending = pendingIosRequests.get(requestId);
    if (!pending) {
      return;
    }
    pendingIosRequests.delete(requestId);
    clearTimeout(pending.timer);

    let parsedPayload = payload;
    if (typeof payload === 'string') {
      try {
        parsedPayload = JSON.parse(payload);
      } catch {
        parsedPayload = payload;
      }
    }

    pending.resolve({ status, data: parsedPayload });
  };
}

function extractErrorMessage(payload: unknown, fallback: string): string {
  if (payload && typeof payload === 'object' && 'error' in payload) {
    const errVal = (payload as { error?: unknown }).error;
    if (typeof errVal === 'string' && errVal.trim().length > 0) {
      return errVal.trim();
    }
  }
  if (typeof payload === 'string' && payload.trim().length > 0) {
    return payload.trim();
  }
  return fallback;
}

async function requestViaIosBridge<T>(
  method: string,
  path: string,
  body: unknown,
  sessionId: string,
  timeoutMs: number,
): Promise<T> {
  const iosApiHandler = window.webkit?.messageHandlers?.iosApi;
  if (!iosApiHandler || typeof iosApiHandler.postMessage !== 'function') {
    throw new ApiError('iOS API handler unavailable', 0);
  }

  ensureIosBridgeResolver();
  const requestId = `ios-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;

  const result = await new Promise<{ status: number; data: unknown }>((resolve, reject) => {
    const timer = setTimeout(() => {
      pendingIosRequests.delete(requestId);
      reject(new ApiError('Hết thời gian chờ phản hồi iOS SQLite', 408));
    }, timeoutMs);

    pendingIosRequests.set(requestId, { resolve, reject, timer });

    try {
      iosApiHandler.postMessage({
        id: requestId,
        requestId,
        method,
        path,
        headers: {
          'Content-Type': 'application/json',
          'X-Session-Token': sessionId,
        },
        sessionId,
        ...(body !== undefined ? { body } : {}),
      });
    } catch (error) {
      pendingIosRequests.delete(requestId);
      clearTimeout(timer);
      reject(error instanceof Error ? error : new ApiError('Không gửi được yêu cầu tới iOS bridge', 0));
    }
  });

  if (result.status < 200 || result.status >= 300) {
    throw new ApiError(
      extractErrorMessage(result.data, `Lỗi máy chủ cục bộ (${result.status})`),
      result.status,
      result.data,
    );
  }

  return result.data as T;
}

async function requestJson<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'DELETE';
    body?: unknown;
    serverBaseUrl?: string;
    timeoutMs?: number;
  } = {},
): Promise<T> {
  const method = options.method ?? 'GET';
  const normalizedPath = path.startsWith('/api')
    ? path
    : `/api${path.startsWith('/') ? path : `/${path}`}`;
  const baseUrl = resolveApiBaseUrl(options.serverBaseUrl);
  const sessionId = getSessionId();
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;

  if (isIosAppProtocol() && !baseUrl) {
    if (window.webkit?.messageHandlers?.iosApi?.postMessage) {
      try {
        return await requestViaIosBridge<T>(
          method,
          normalizedPath,
          options.body,
          sessionId,
          timeoutMs,
        );
      } catch (error) {
        if (error instanceof ApiError && error.status > 0) {
          throw error;
        }
        // Fallback to app://localhost/api/... fetch
      }
    }
  }

  const targetUrl = isIosAppProtocol() && !baseUrl
    ? `app://localhost${normalizedPath}`
    : `${baseUrl}${normalizedPath}`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const headers: Record<string, string> = {
      'X-Session-Token': sessionId,
    };
    if (options.body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(targetUrl, {
      method,
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
      signal: controller.signal,
    });

    const rawText = await response.text();
    let parsed: unknown = null;
    if (rawText) {
      try {
        parsed = JSON.parse(rawText);
      } catch {
        parsed = rawText;
      }
    }

    if (!response.ok) {
      throw new ApiError(
        extractErrorMessage(parsed, `Yêu cầu thất bại (${response.status})`),
        response.status,
        parsed,
      );
    }

    return parsed as T;
  } catch (error) {
    if (error instanceof ApiError) {
      throw error;
    }
    if (error instanceof Error && error.name === 'AbortError') {
      throw new ApiError('Kết nối tới máy chủ quá thời gian chờ', 408);
    }
    const message =
      error instanceof Error && error.message
        ? error.message
        : 'Không thể kết nối tới máy chủ';
    throw new ApiError(message, 0);
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function fetchHealth(serverBaseUrl?: string): Promise<ServerHealth> {
  return requestJson<ServerHealth>('/api/health', {
    method: 'GET',
    serverBaseUrl,
    timeoutMs: 5000,
  });
}

export async function bootstrapSession(serverBaseUrl?: string): Promise<BootstrapResponse> {
  return requestJson<BootstrapResponse>('/api/bootstrap', {
    method: 'GET',
    serverBaseUrl,
  });
}

export async function saveProgressToServer(
  patch: ProgressPatch,
  serverBaseUrl?: string,
): Promise<PersistedProgress> {
  const data = await requestJson<{ progress: PersistedProgress }>('/api/progress', {
    method: 'PUT',
    body: { progress: patch },
    serverBaseUrl,
  });
  return data.progress;
}

export async function resetProgressOnServer(
  options: { keepDisplayName?: boolean; resetAll?: boolean } = {},
  serverBaseUrl?: string,
): Promise<PersistedProgress> {
  const data = await requestJson<{ progress: PersistedProgress }>('/api/progress/reset', {
    method: 'POST',
    body: options,
    serverBaseUrl,
  });
  return data.progress;
}

export async function submitQuizAttempt(
  attempt: {
    id?: string;
    mode: 'daily' | 'topic' | 'timed';
    topic: string;
    score: number;
    total: number;
    durationSeconds: number;
    createdAt?: string;
  },
  serverBaseUrl?: string,
): Promise<PersistedProgress> {
  const data = await requestJson<{ progress: PersistedProgress }>('/api/quiz/submit', {
    method: 'POST',
    body: attempt,
    serverBaseUrl,
  });
  return data.progress;
}

export async function recordLabRunOnServer(
  run: {
    id?: string;
    projectId: string;
    projectTitle: string;
    pin: string;
    createdAt?: string;
  },
  serverBaseUrl?: string,
): Promise<PersistedProgress> {
  const data = await requestJson<{ progress: PersistedProgress }>('/api/lab/run', {
    method: 'POST',
    body: run,
    serverBaseUrl,
  });
  return data.progress;
}

export async function submitStageCompletion(
  payload: {
    stageId: string;
    stars: 1 | 2 | 3;
    accuracy: number;
    xpEarned: number;
    dateKey?: string;
  },
  serverBaseUrl?: string,
): Promise<PersistedProgress> {
  const data = await requestJson<{ progress: PersistedProgress }>('/api/practice/stage-complete', {
    method: 'POST',
    body: payload,
    serverBaseUrl,
  });
  return data.progress;
}

export async function buyStreakFreezeOnServer(
  serverBaseUrl?: string,
): Promise<PersistedProgress> {
  const data = await requestJson<{ progress: PersistedProgress }>('/api/streak/buy-freeze', {
    method: 'POST',
    body: {},
    serverBaseUrl,
  });
  return data.progress;
}

export async function sendAiChat(
  params: {
    query: string;
    route?: AppRoute | string;
    lessonTitle?: string;
    selectedPin?: string;
    history?: Array<Pick<ChatMessage, 'text' | 'isUser'>>;
    apiKey?: string;
    model?: string;
  },
  serverBaseUrl?: string,
): Promise<{ reply: string; mode: 'gemini' | 'offline'; messages: ChatMessage[] }> {
  return requestJson<{ reply: string; mode: 'gemini' | 'offline'; messages: ChatMessage[] }>(
    '/api/ai/chat',
    {
      method: 'POST',
      body: params,
      serverBaseUrl,
      timeoutMs: AI_TIMEOUT_MS,
    },
  );
}

export async function clearAiChat(
  serverBaseUrl?: string,
): Promise<{ ok: boolean; messages: ChatMessage[] }> {
  return requestJson<{ ok: boolean; messages: ChatMessage[] }>('/api/ai/chat', {
    method: 'DELETE',
    serverBaseUrl,
  });
}

export async function generateAiQuiz(
  params: {
    topic?: string;
    count?: number;
    apiKey?: string;
    model?: string;
  } = {},
  serverBaseUrl?: string,
): Promise<{ questions: QuizQuestion[]; mode: 'gemini' | 'offline' }> {
  return requestJson<{ questions: QuizQuestion[]; mode: 'gemini' | 'offline' }>(
    '/api/ai/generate-quiz',
    {
      method: 'POST',
      body: params,
      serverBaseUrl,
      timeoutMs: AI_TIMEOUT_MS,
    },
  );
}

export async function explainSketchWithAi(
  params: {
    code: string;
    question?: string;
    apiKey?: string;
    model?: string;
  },
  serverBaseUrl?: string,
): Promise<{ explanation: string; mode: 'gemini' | 'offline' }> {
  return requestJson<{ explanation: string; mode: 'gemini' | 'offline' }>(
    '/api/ai/explain-code',
    {
      method: 'POST',
      body: params,
      serverBaseUrl,
      timeoutMs: AI_TIMEOUT_MS,
    },
  );
}
