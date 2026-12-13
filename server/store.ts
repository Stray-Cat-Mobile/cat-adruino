import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { MongoClient, type Collection, type Db } from 'mongodb';
import type {
  ChatMessage,
  LabRunRecord,
  LearningGoal,
  PersistedProgress,
  QuizAttempt,
  UserSettings,
} from '../src/types/app.ts';

export interface ProgressPatch {
  completedLessonIds?: string[];
  bookmarkedLessonIds?: string[];
  checkedWiresByLesson?: Record<string, string[]>;
  passedCheckpointIds?: string[];
  streakDays?: number;
  quizzesCompleted?: number;
  quizHistory?: QuizAttempt[];
  labRuns?: LabRunRecord[];
  unlockedAchievementIds?: string[];
  settings?: Partial<UserSettings>;
}

export interface BootstrapData {
  progress: PersistedProgress;
  chatMessages: ChatMessage[];
}

export interface AppStore {
  dbType: 'mongodb' | 'memory';
  isConnected(): boolean;
  bootstrap(sessionId: string): Promise<BootstrapData>;
  saveProgress(sessionId: string, patch: ProgressPatch): Promise<PersistedProgress>;
  resetProgress(
    sessionId: string,
    options?: { keepDisplayName?: boolean },
  ): Promise<PersistedProgress>;
  recordQuizAttempt(
    sessionId: string,
    attempt: Partial<QuizAttempt>,
  ): Promise<PersistedProgress>;
  recordLabRun(
    sessionId: string,
    run: Partial<LabRunRecord>,
  ): Promise<PersistedProgress>;
  getChatMessages(sessionId: string): Promise<ChatMessage[]>;
  appendChatMessages(sessionId: string, messages: ChatMessage[]): Promise<ChatMessage[]>;
  clearChatMessages(sessionId: string): Promise<void>;
  close(): Promise<void>;
}

export interface CreateStoreOptions {
  mongoUri?: string;
  forceMemory?: boolean;
}

const MAX_HISTORY_ITEMS = 50;
const MAX_CHAT_MESSAGES = 100;

interface ProgressDoc extends PersistedProgress {
  _id: string;
  sessionId: string;
}

interface ChatHistoryDoc {
  _id: string;
  sessionId: string;
  messages: ChatMessage[];
  updatedAt: string;
}

function sanitizeStringArray(input: unknown): string[] {
  if (!Array.isArray(input)) {
    return [];
  }
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of input) {
    if (typeof item === 'string') {
      const trimmed = item.trim();
      if (trimmed.length > 0 && !seen.has(trimmed)) {
        seen.add(trimmed);
        out.push(trimmed);
      }
    }
  }
  return out;
}

function sanitizeCheckedWires(input: unknown): Record<string, string[]> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {};
  }
  const out: Record<string, string[]> = {};
  for (const [lessonId, wires] of Object.entries(input)) {
    const cleanKey = lessonId.trim();
    if (cleanKey.length > 0) {
      out[cleanKey] = sanitizeStringArray(wires);
    }
  }
  return out;
}

function sanitizeLearningGoal(goal: unknown): LearningGoal {
  if (goal === 'basics' || goal === 'sensors' || goal === 'iot') {
    return goal;
  }
  return 'basics';
}

function sanitizeNonNegativeInt(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, Math.floor(value));
  }
  return fallback;
}

function sanitizeQuizAttempt(input: Partial<QuizAttempt>): QuizAttempt {
  const mode =
    input.mode === 'daily' || input.mode === 'topic' || input.mode === 'timed'
      ? input.mode
      : 'daily';
  const total = Math.max(1, sanitizeNonNegativeInt(input.total, 3));
  const rawScore = sanitizeNonNegativeInt(input.score, 0);
  const score = Math.min(rawScore, total);
  const durationSeconds = sanitizeNonNegativeInt(input.durationSeconds, 0);
  const topic =
    typeof input.topic === 'string' && input.topic.trim().length > 0
      ? input.topic.trim()
      : 'Tổng hợp ESP32';
  const createdAt =
    typeof input.createdAt === 'string' && !Number.isNaN(Date.parse(input.createdAt))
      ? new Date(input.createdAt).toISOString()
      : new Date().toISOString();
  const id =
    typeof input.id === 'string' && input.id.trim().length > 0
      ? input.id.trim()
      : `quiz-${crypto.randomUUID()}`;

  return {
    id,
    mode,
    topic,
    score,
    total,
    durationSeconds,
    createdAt,
  };
}

function sanitizeLabRun(input: Partial<LabRunRecord>): LabRunRecord {
  const projectId =
    typeof input.projectId === 'string' && input.projectId.trim().length > 0
      ? input.projectId.trim()
      : 'custom-lab';
  const projectTitle =
    typeof input.projectTitle === 'string' && input.projectTitle.trim().length > 0
      ? input.projectTitle.trim()
      : projectId;
  const pin =
    typeof input.pin === 'string' && input.pin.trim().length > 0
      ? input.pin.trim()
      : 'GPIO2';
  const createdAt =
    typeof input.createdAt === 'string' && !Number.isNaN(Date.parse(input.createdAt))
      ? new Date(input.createdAt).toISOString()
      : new Date().toISOString();
  const id =
    typeof input.id === 'string' && input.id.trim().length > 0
      ? input.id.trim()
      : `lab-${crypto.randomUUID()}`;

  return {
    id,
    projectId,
    projectTitle,
    pin,
    createdAt,
  };
}

function sanitizeChatMessage(input: ChatMessage): ChatMessage {
  const text = typeof input.text === 'string' ? input.text : '';
  const id =
    typeof input.id === 'string' && input.id.trim().length > 0
      ? input.id.trim()
      : `msg-${crypto.randomUUID()}`;
  const createdAt =
    typeof input.createdAt === 'string' && !Number.isNaN(Date.parse(input.createdAt))
      ? new Date(input.createdAt).toISOString()
      : new Date().toISOString();
  const base: ChatMessage = {
    id,
    text,
    isUser: Boolean(input.isUser),
    createdAt,
  };
  if (input.mode === 'gemini' || input.mode === 'offline') {
    base.mode = input.mode;
  }
  return base;
}

export function createDefaultSettings(overrides?: Partial<UserSettings>): UserSettings {
  const defaultModel = (process.env.GEMINI_MODEL || 'gemini-2.5-flash').trim() || 'gemini-2.5-flash';
  return {
    displayName:
      typeof overrides?.displayName === 'string' && overrides.displayName.trim().length > 0
        ? overrides.displayName.trim()
        : 'Kỹ Sư Tập Sự',
    learningGoal: sanitizeLearningGoal(overrides?.learningGoal),
    onboardingCompleted: Boolean(overrides?.onboardingCompleted ?? false),
    serverBaseUrl: typeof overrides?.serverBaseUrl === 'string' ? overrides.serverBaseUrl.trim() : '',
    customGeminiKey: '',
    geminiModel:
      typeof overrides?.geminiModel === 'string' && overrides.geminiModel.trim().length > 0
        ? overrides.geminiModel.trim()
        : defaultModel,
    syncEnabled: overrides?.syncEnabled !== undefined ? Boolean(overrides.syncEnabled) : true,
  };
}

export function computeUnlockedAchievements(progress: {
  completedLessonIds: string[];
  passedCheckpointIds: string[];
  quizzesCompleted: number;
  quizHistory: QuizAttempt[];
  labRuns: LabRunRecord[];
  streakDays: number;
}): string[] {
  const completed = new Set(progress.completedLessonIds);
  const unlocked: string[] = [];

  if (
    progress.completedLessonIds.length >= 1 ||
    progress.labRuns.length >= 1 ||
    progress.passedCheckpointIds.length >= 1
  ) {
    unlocked.push('first-spark');
  }

  if (
    progress.completedLessonIds.length >= 4 ||
    (completed.has('lesson-1') && completed.has('lesson-2') && completed.has('lesson-3'))
  ) {
    unlocked.push('gpio-master');
  }

  if (
    completed.has('lesson-5') ||
    (completed.has('lesson-4') && completed.has('lesson-5')) ||
    progress.labRuns.some(
      (run) => run.projectId === 'lab-dht22' || run.projectId === 'lab-adc-pot',
    ) ||
    progress.labRuns.length >= 2
  ) {
    unlocked.push('sensor-builder');
  }

  if (
    progress.quizzesCompleted >= 3 ||
    progress.quizHistory.length >= 3 ||
    progress.quizHistory.some((attempt) => attempt.total > 0 && attempt.score / attempt.total >= 0.8)
  ) {
    unlocked.push('quiz-ace');
  }

  if (
    completed.has('lesson-9') ||
    completed.has('lesson-10') ||
    completed.has('lesson-12') ||
    progress.labRuns.some(
      (run) => run.projectId === 'lab-mqtt' || run.projectId === 'lab-webserver',
    ) ||
    progress.completedLessonIds.length >= 9
  ) {
    unlocked.push('iot-explorer');
  }

  if (progress.streakDays >= 7) {
    unlocked.push('streak-7');
  }

  return unlocked;
}

export function createDefaultProgress(settingsOverrides?: Partial<UserSettings>): PersistedProgress {
  const base: PersistedProgress = {
    completedLessonIds: [],
    bookmarkedLessonIds: [],
    checkedWiresByLesson: {},
    passedCheckpointIds: [],
    streakDays: 0,
    quizzesCompleted: 0,
    quizHistory: [],
    labRuns: [],
    unlockedAchievementIds: [],
    settings: createDefaultSettings(settingsOverrides),
    updatedAt: new Date().toISOString(),
  };
  base.unlockedAchievementIds = computeUnlockedAchievements(base);
  return base;
}

function normalizeProgress(raw: Partial<PersistedProgress>): PersistedProgress {
  const completedLessonIds = sanitizeStringArray(raw.completedLessonIds);
  const bookmarkedLessonIds = sanitizeStringArray(raw.bookmarkedLessonIds);
  const checkedWiresByLesson = sanitizeCheckedWires(raw.checkedWiresByLesson);
  const passedCheckpointIds = sanitizeStringArray(raw.passedCheckpointIds);
  const streakDays = sanitizeNonNegativeInt(raw.streakDays, 0);
  const quizzesCompleted = sanitizeNonNegativeInt(raw.quizzesCompleted, 0);
  const quizHistory = Array.isArray(raw.quizHistory)
    ? raw.quizHistory.slice(0, MAX_HISTORY_ITEMS).map((item) => sanitizeQuizAttempt(item))
    : [];
  const labRuns = Array.isArray(raw.labRuns)
    ? raw.labRuns.slice(0, MAX_HISTORY_ITEMS).map((item) => sanitizeLabRun(item))
    : [];
  const settings = createDefaultSettings(raw.settings);
  const updatedAt =
    typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt))
      ? new Date(raw.updatedAt).toISOString()
      : new Date().toISOString();

  const normalized: PersistedProgress = {
    completedLessonIds,
    bookmarkedLessonIds,
    checkedWiresByLesson,
    passedCheckpointIds,
    streakDays,
    quizzesCompleted,
    quizHistory,
    labRuns,
    unlockedAchievementIds: [],
    settings,
    updatedAt,
  };
  normalized.unlockedAchievementIds = computeUnlockedAchievements(normalized);
  return normalized;
}

function mergeProgress(current: PersistedProgress, patch: ProgressPatch): PersistedProgress {
  const mergedCheckedWires =
    patch.checkedWiresByLesson !== undefined
      ? {
          ...current.checkedWiresByLesson,
          ...sanitizeCheckedWires(patch.checkedWiresByLesson),
        }
      : current.checkedWiresByLesson;

  const merged: PersistedProgress = {
    completedLessonIds:
      patch.completedLessonIds !== undefined
        ? sanitizeStringArray(patch.completedLessonIds)
        : current.completedLessonIds,
    bookmarkedLessonIds:
      patch.bookmarkedLessonIds !== undefined
        ? sanitizeStringArray(patch.bookmarkedLessonIds)
        : current.bookmarkedLessonIds,
    checkedWiresByLesson: mergedCheckedWires,
    passedCheckpointIds:
      patch.passedCheckpointIds !== undefined
        ? sanitizeStringArray(patch.passedCheckpointIds)
        : current.passedCheckpointIds,
    streakDays:
      patch.streakDays !== undefined
        ? sanitizeNonNegativeInt(patch.streakDays, current.streakDays)
        : current.streakDays,
    quizzesCompleted:
      patch.quizzesCompleted !== undefined
        ? sanitizeNonNegativeInt(patch.quizzesCompleted, current.quizzesCompleted)
        : current.quizzesCompleted,
    quizHistory:
      patch.quizHistory !== undefined
        ? patch.quizHistory.slice(0, MAX_HISTORY_ITEMS).map((item) => sanitizeQuizAttempt(item))
        : current.quizHistory,
    labRuns:
      patch.labRuns !== undefined
        ? patch.labRuns.slice(0, MAX_HISTORY_ITEMS).map((item) => sanitizeLabRun(item))
        : current.labRuns,
    unlockedAchievementIds: [],
    settings: createDefaultSettings({
      ...current.settings,
      ...(patch.settings ?? {}),
      customGeminiKey: '',
    }),
    updatedAt: new Date().toISOString(),
  };

  merged.unlockedAchievementIds = computeUnlockedAchievements(merged);
  return merged;
}

function computeNextStreakDays(current: PersistedProgress, attemptIso: string): number {
  if (current.streakDays <= 0) {
    return 1;
  }
  const previousAttempt = current.quizHistory[0];
  if (!previousAttempt) {
    return current.streakDays;
  }
  const prevDay = Date.parse(`${previousAttempt.createdAt.slice(0, 10)}T00:00:00.000Z`);
  const nextDay = Date.parse(`${attemptIso.slice(0, 10)}T00:00:00.000Z`);
  if (Number.isNaN(prevDay) || Number.isNaN(nextDay)) {
    return current.streakDays;
  }
  const diffDays = Math.round((nextDay - prevDay) / 86_400_000);
  if (diffDays === 1) {
    return current.streakDays + 1;
  }
  if (diffDays > 1) {
    return 1;
  }
  return current.streakDays;
}

function cloneProgress(progress: PersistedProgress): PersistedProgress {
  return structuredClone(progress);
}

function sanitizeSessionKey(sessionId: string): string {
  const clean = typeof sessionId === 'string' ? sessionId.trim() : '';
  return clean.length > 0 ? clean.slice(0, 80) : 'default-learner';
}

function redactUriCredentials(message: string): string {
  return message.replace(/(mongodb(?:\+srv)?:\/\/)[^@\s]+@/gi, '$1***@');
}

class MemoryAppStore implements AppStore {
  public readonly dbType = 'memory' as const;
  private closed = false;
  private readonly progressBySession = new Map<string, PersistedProgress>();
  private readonly chatBySession = new Map<string, ChatMessage[]>();
  private readonly persistFilePath?: string;

  constructor(persistFilePath?: string) {
    this.persistFilePath = persistFilePath;
    if (this.persistFilePath) {
      this.loadFromDisk();
    }
  }

  private loadFromDisk(): void {
    if (!this.persistFilePath) return;
    try {
      if (!fs.existsSync(this.persistFilePath)) return;
      const raw = fs.readFileSync(this.persistFilePath, 'utf8');
      const parsed = JSON.parse(raw) as {
        progressBySession?: Record<string, Partial<PersistedProgress>>;
        chatBySession?: Record<string, ChatMessage[]>;
      };
      if (parsed.progressBySession && typeof parsed.progressBySession === 'object') {
        for (const [k, val] of Object.entries(parsed.progressBySession)) {
          this.progressBySession.set(k, normalizeProgress(val));
        }
      }
      if (parsed.chatBySession && typeof parsed.chatBySession === 'object') {
        for (const [k, msgs] of Object.entries(parsed.chatBySession)) {
          if (Array.isArray(msgs)) {
            this.chatBySession.set(
              k,
              msgs.slice(-MAX_CHAT_MESSAGES).map((m) => sanitizeChatMessage(m)),
            );
          }
        }
      }
    } catch {
      // Ignore corrupt/unreadable fallback file
    }
  }

  private saveToDisk(): void {
    if (!this.persistFilePath || this.closed) return;
    try {
      fs.mkdirSync(path.dirname(this.persistFilePath), { recursive: true });
      const payload = {
        progressBySession: Object.fromEntries(this.progressBySession.entries()),
        chatBySession: Object.fromEntries(this.chatBySession.entries()),
      };
      const tmpPath = `${this.persistFilePath}.tmp`;
      fs.writeFileSync(tmpPath, JSON.stringify(payload, null, 2), 'utf8');
      fs.renameSync(tmpPath, this.persistFilePath);
    } catch {
      // Ignore write error so runtime never crashes
    }
  }

  isConnected(): boolean {
    return !this.closed;
  }

  private async ensureProgress(sessionId: string): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    let existing = this.progressBySession.get(key);
    if (!existing) {
      existing = createDefaultProgress();
      this.progressBySession.set(key, existing);
      this.saveToDisk();
    }
    return existing;
  }

  async bootstrap(sessionId: string): Promise<BootstrapData> {
    const progress = await this.ensureProgress(sessionId);
    const chatMessages = await this.getChatMessages(sessionId);
    return {
      progress: cloneProgress(progress),
      chatMessages,
    };
  }

  async saveProgress(sessionId: string, patch: ProgressPatch): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const next = mergeProgress(current, patch);
    this.progressBySession.set(key, next);
    this.saveToDisk();
    return cloneProgress(next);
  }

  async resetProgress(
    sessionId: string,
    options?: { keepDisplayName?: boolean },
  ): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const keepDisplayName = options?.keepDisplayName !== false;
    const fresh = createDefaultProgress(
      keepDisplayName ? { displayName: current.settings.displayName } : undefined,
    );
    this.progressBySession.set(key, fresh);
    this.saveToDisk();
    return cloneProgress(fresh);
  }

  async recordQuizAttempt(
    sessionId: string,
    attemptInput: Partial<QuizAttempt>,
  ): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const attempt = sanitizeQuizAttempt(attemptInput);
    const nextStreak = computeNextStreakDays(current, attempt.createdAt);
    const next = mergeProgress(current, {
      quizzesCompleted: current.quizzesCompleted + 1,
      streakDays: nextStreak,
      quizHistory: [attempt, ...current.quizHistory].slice(0, MAX_HISTORY_ITEMS),
    });
    this.progressBySession.set(key, next);
    this.saveToDisk();
    return cloneProgress(next);
  }

  async recordLabRun(
    sessionId: string,
    runInput: Partial<LabRunRecord>,
  ): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const run = sanitizeLabRun(runInput);
    const next = mergeProgress(current, {
      labRuns: [run, ...current.labRuns].slice(0, MAX_HISTORY_ITEMS),
    });
    this.progressBySession.set(key, next);
    this.saveToDisk();
    return cloneProgress(next);
  }

  async getChatMessages(sessionId: string): Promise<ChatMessage[]> {
    const key = sanitizeSessionKey(sessionId);
    const messages = this.chatBySession.get(key) ?? [];
    return structuredClone(messages);
  }

  async appendChatMessages(sessionId: string, messages: ChatMessage[]): Promise<ChatMessage[]> {
    const key = sanitizeSessionKey(sessionId);
    const existing = this.chatBySession.get(key) ?? [];
    const sanitized = messages.map((msg) => sanitizeChatMessage(msg));
    const combined = [...existing, ...sanitized].slice(-MAX_CHAT_MESSAGES);
    this.chatBySession.set(key, combined);
    this.saveToDisk();
    return structuredClone(combined);
  }

  async clearChatMessages(sessionId: string): Promise<void> {
    const key = sanitizeSessionKey(sessionId);
    this.chatBySession.delete(key);
    this.saveToDisk();
  }

  async close(): Promise<void> {
    this.closed = true;
    this.progressBySession.clear();
    this.chatBySession.clear();
  }
}

class MongoAppStore implements AppStore {
  public readonly dbType = 'mongodb' as const;
  private connected = true;
  private closed = false;
  private readonly progressCol: Collection<ProgressDoc>;
  private readonly chatCol: Collection<ChatHistoryDoc>;

  constructor(
    private readonly client: MongoClient,
    db: Db,
  ) {
    this.progressCol = db.collection<ProgressDoc>('user_progress');
    this.chatCol = db.collection<ChatHistoryDoc>('chat_history');
    this.client.on('close', () => {
      this.connected = false;
    });
  }

  isConnected(): boolean {
    return this.connected && !this.closed;
  }

  private async ensureProgress(sessionId: string): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const existing = await this.progressCol.findOne({ _id: key });
    if (existing) {
      return normalizeProgress(existing);
    }
    const fresh = createDefaultProgress();
    await this.progressCol.replaceOne(
      { _id: key },
      { sessionId: key, ...fresh },
      { upsert: true },
    );
    return fresh;
  }

  async bootstrap(sessionId: string): Promise<BootstrapData> {
    const progress = await this.ensureProgress(sessionId);
    const chatMessages = await this.getChatMessages(sessionId);
    return { progress, chatMessages };
  }

  async saveProgress(sessionId: string, patch: ProgressPatch): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const next = mergeProgress(current, patch);
    await this.progressCol.replaceOne(
      { _id: key },
      { sessionId: key, ...next },
      { upsert: true },
    );
    return next;
  }

  async resetProgress(
    sessionId: string,
    options?: { keepDisplayName?: boolean },
  ): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const keepDisplayName = options?.keepDisplayName !== false;
    const fresh = createDefaultProgress(
      keepDisplayName ? { displayName: current.settings.displayName } : undefined,
    );
    await this.progressCol.replaceOne(
      { _id: key },
      { sessionId: key, ...fresh },
      { upsert: true },
    );
    return fresh;
  }

  async recordQuizAttempt(
    sessionId: string,
    attemptInput: Partial<QuizAttempt>,
  ): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const attempt = sanitizeQuizAttempt(attemptInput);
    const nextStreak = computeNextStreakDays(current, attempt.createdAt);
    const next = mergeProgress(current, {
      quizzesCompleted: current.quizzesCompleted + 1,
      streakDays: nextStreak,
      quizHistory: [attempt, ...current.quizHistory].slice(0, MAX_HISTORY_ITEMS),
    });
    await this.progressCol.replaceOne(
      { _id: key },
      { sessionId: key, ...next },
      { upsert: true },
    );
    return next;
  }

  async recordLabRun(
    sessionId: string,
    runInput: Partial<LabRunRecord>,
  ): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const run = sanitizeLabRun(runInput);
    const next = mergeProgress(current, {
      labRuns: [run, ...current.labRuns].slice(0, MAX_HISTORY_ITEMS),
    });
    await this.progressCol.replaceOne(
      { _id: key },
      { sessionId: key, ...next },
      { upsert: true },
    );
    return next;
  }

  async getChatMessages(sessionId: string): Promise<ChatMessage[]> {
    const key = sanitizeSessionKey(sessionId);
    const doc = await this.chatCol.findOne({ _id: key });
    if (!doc || !Array.isArray(doc.messages)) {
      return [];
    }
    return doc.messages.map((msg) => sanitizeChatMessage(msg));
  }

  async appendChatMessages(sessionId: string, messages: ChatMessage[]): Promise<ChatMessage[]> {
    const key = sanitizeSessionKey(sessionId);
    const existing = await this.getChatMessages(key);
    const sanitized = messages.map((msg) => sanitizeChatMessage(msg));
    const combined = [...existing, ...sanitized].slice(-MAX_CHAT_MESSAGES);
    await this.chatCol.replaceOne(
      { _id: key },
      {
        sessionId: key,
        messages: combined,
        updatedAt: new Date().toISOString(),
      },
      { upsert: true },
    );
    return combined;
  }

  async clearChatMessages(sessionId: string): Promise<void> {
    const key = sanitizeSessionKey(sessionId);
    await this.chatCol.deleteOne({ _id: key });
  }

  async close(): Promise<void> {
    if (this.closed) {
      return;
    }
    this.closed = true;
    this.connected = false;
    await this.client.close();
  }
}

export async function createStore(options: CreateStoreOptions = {}): Promise<AppStore> {
  const uri = (options.mongoUri ?? process.env.MONGODB_URI ?? '').trim();
  if (options.forceMemory) {
    return new MemoryAppStore();
  }
  const fallbackFile = path.resolve(process.cwd(), 'data', 'esp32lab-store.json');
  if (uri.length === 0) {
    return new MemoryAppStore(fallbackFile);
  }

  const dbName = (process.env.MONGODB_DB || 'esp32_lab').trim() || 'esp32_lab';
  let client: MongoClient | null = null;

  try {
    client = new MongoClient(uri, {
      serverSelectionTimeoutMS: 4000,
      connectTimeoutMS: 4000,
    });
    await client.connect();
    const db = client.db(dbName);
    await db.command({ ping: 1 });
    return new MongoAppStore(client, db);
  } catch (error) {
    if (client) {
      await client.close().catch(() => {});
    }
    const reason = error instanceof Error ? redactUriCredentials(error.message) : 'Connection failed';
    console.warn(`[store] MongoDB unreachable (${reason}); using disk-backed local store.`);
    return new MemoryAppStore(fallbackFile);
  }
}
