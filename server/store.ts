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
  StageProgressRecord,
  UserSettings,
} from '../src/types/app.ts';

export const STREAK_FREEZE_COST_XP = 100;
export const MAX_STREAK_FREEZES = 5;
export const DEFAULT_STREAK_FREEZES = 1;
export const DEFAULT_DAILY_XP_GOAL = 50;
export const MAX_ACTIVITY_DATES = 35;

export class StoreValidationError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'StoreValidationError';
    this.statusCode = statusCode;
  }
}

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

export interface StageCompleteInput {
  stageId: string;
  stars: number;
  accuracy: number;
  xpEarned: number;
  dateKey?: string;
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
  recordStageComplete(
    sessionId: string,
    payload: StageCompleteInput,
  ): Promise<PersistedProgress>;
  buyStreakFreeze(sessionId: string): Promise<PersistedProgress>;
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
const MS_PER_DAY = 86_400_000;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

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

function getTodayDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function parseDateKeyToUtcMs(dateKey: unknown): number | null {
  if (typeof dateKey !== 'string') {
    return null;
  }
  const trimmed = dateKey.trim();
  if (!DATE_KEY_PATTERN.test(trimmed)) {
    return null;
  }
  const [yStr, mStr, dStr] = trimmed.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  const day = Number(dStr);
  if (!Number.isInteger(year) || !Number.isInteger(month) || !Number.isInteger(day)) {
    return null;
  }
  const ms = Date.UTC(year, month - 1, day);
  const check = new Date(ms);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return ms;
}

function sanitizeDateKey(input: unknown, fallback = ''): string {
  if (typeof input === 'string') {
    const trimmed = input.trim();
    if (parseDateKeyToUtcMs(trimmed) !== null) {
      return trimmed;
    }
  }
  return fallback;
}

function sanitizeActivityDates(input: unknown): string[] {
  if (!Array.isArray(input)) {
    return [];
  }
  const seen = new Set<string>();
  for (const item of input) {
    const valid = sanitizeDateKey(item);
    if (valid) {
      seen.add(valid);
    }
  }
  return Array.from(seen).sort().slice(-MAX_ACTIVITY_DATES);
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

function sanitizeDailyXpGoal(value: unknown, fallback = DEFAULT_DAILY_XP_GOAL): number {
  if (value === 50 || value === 100 || value === 150) {
    return value;
  }
  return fallback;
}

function sanitizeStreakFreezes(value: unknown, fallback = DEFAULT_STREAK_FREEZES): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(MAX_STREAK_FREEZES, Math.max(0, Math.floor(value)));
  }
  return fallback;
}

function sanitizeStageStars(value: unknown): 1 | 2 | 3 {
  if (typeof value === 'number' && Number.isFinite(value)) {
    const rounded = Math.round(value);
    if (rounded >= 3) return 3;
    if (rounded === 2) return 2;
  }
  return 1;
}

function sanitizeAccuracy(value: unknown): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.min(100, Math.max(0, Math.round(value)));
  }
  return 0;
}

function sanitizeStageRecord(
  stageIdKey: string,
  input: unknown,
): StageProgressRecord | null {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return null;
  }
  const raw = input as Partial<StageProgressRecord>;
  const stageId =
    typeof raw.stageId === 'string' && raw.stageId.trim().length > 0
      ? raw.stageId.trim()
      : stageIdKey.trim();
  if (!stageId) {
    return null;
  }
  const completedAt =
    typeof raw.completedAt === 'string' && !Number.isNaN(Date.parse(raw.completedAt))
      ? new Date(raw.completedAt).toISOString()
      : new Date().toISOString();

  return {
    stageId,
    stars: sanitizeStageStars(raw.stars),
    bestAccuracy: sanitizeAccuracy(raw.bestAccuracy),
    attempts: Math.max(1, sanitizeNonNegativeInt(raw.attempts, 1)),
    bestXp: sanitizeNonNegativeInt(raw.bestXp, 0),
    completedAt,
  };
}

function sanitizeCompletedStages(input: unknown): Record<string, StageProgressRecord> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {};
  }
  const out: Record<string, StageProgressRecord> = {};
  for (const [key, val] of Object.entries(input)) {
    const record = sanitizeStageRecord(key, val);
    if (record) {
      out[record.stageId] = record;
    }
  }
  return out;
}

function mergeCompletedStages(
  current: Record<string, StageProgressRecord>,
  incoming: Record<string, StageProgressRecord>,
): Record<string, StageProgressRecord> {
  const merged: Record<string, StageProgressRecord> = { ...current };
  for (const [stageId, nextRec] of Object.entries(incoming)) {
    const prev = merged[stageId];
    if (!prev) {
      merged[stageId] = nextRec;
      continue;
    }
    const prevMs = Date.parse(prev.completedAt);
    const nextMs = Date.parse(nextRec.completedAt);
    const completedAt =
      !Number.isNaN(nextMs) && (Number.isNaN(prevMs) || nextMs >= prevMs)
        ? nextRec.completedAt
        : prev.completedAt;

    merged[stageId] = {
      stageId,
      stars: Math.max(prev.stars, nextRec.stars) as 1 | 2 | 3,
      bestAccuracy: Math.max(prev.bestAccuracy, nextRec.bestAccuracy),
      attempts: Math.max(prev.attempts, nextRec.attempts),
      bestXp: Math.max(prev.bestXp, nextRec.bestXp),
      completedAt,
    };
  }
  return merged;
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
  longestStreak?: number;
  xp?: number;
  completedStages?: Record<string, StageProgressRecord>;
}): string[] {
  const completed = new Set(progress.completedLessonIds);
  const completedStagesCount = progress.completedStages
    ? Object.keys(progress.completedStages).length
    : 0;
  const unlocked: string[] = [];

  if (
    progress.completedLessonIds.length >= 1 ||
    progress.labRuns.length >= 1 ||
    progress.passedCheckpointIds.length >= 1 ||
    completedStagesCount >= 1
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

  if (Math.max(progress.streakDays, progress.longestStreak ?? 0) >= 7) {
    unlocked.push('streak-7');
  }

  if (completedStagesCount >= 6) {
    unlocked.push('stage-champion');
  }

  if ((progress.xp ?? 0) >= 500) {
    unlocked.push('xp-500');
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
    longestStreak: 0,
    lastActiveDate: '',
    activityDates: [],
    streakFreezes: DEFAULT_STREAK_FREEZES,
    xp: 0,
    dailyXp: 0,
    dailyXpGoal: DEFAULT_DAILY_XP_GOAL,
    dailyXpDate: '',
    completedStages: {},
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

export function normalizeProgress(raw: Partial<PersistedProgress>): PersistedProgress {
  const completedLessonIds = sanitizeStringArray(raw.completedLessonIds);
  const bookmarkedLessonIds = sanitizeStringArray(raw.bookmarkedLessonIds);
  const checkedWiresByLesson = sanitizeCheckedWires(raw.checkedWiresByLesson);
  const passedCheckpointIds = sanitizeStringArray(raw.passedCheckpointIds);
  const streakDays = sanitizeNonNegativeInt(raw.streakDays, 0);
  const longestStreak = Math.max(sanitizeNonNegativeInt(raw.longestStreak, 0), streakDays);
  const quizzesCompleted = sanitizeNonNegativeInt(raw.quizzesCompleted, 0);
  const quizHistory = Array.isArray(raw.quizHistory)
    ? raw.quizHistory.slice(0, MAX_HISTORY_ITEMS).map((item) => sanitizeQuizAttempt(item))
    : [];
  const labRuns = Array.isArray(raw.labRuns)
    ? raw.labRuns.slice(0, MAX_HISTORY_ITEMS).map((item) => sanitizeLabRun(item))
    : [];

  let activityDates = sanitizeActivityDates(raw.activityDates);
  let lastActiveDate = sanitizeDateKey(raw.lastActiveDate, '');

  // Backward compatibility for legacy documents missing lastActiveDate/activityDates
  if (!lastActiveDate && activityDates.length > 0) {
    lastActiveDate = activityDates[activityDates.length - 1];
  } else if (!lastActiveDate && streakDays > 0 && quizHistory.length > 0) {
    const inferredDate = sanitizeDateKey(quizHistory[0].createdAt.slice(0, 10), '');
    if (inferredDate) {
      lastActiveDate = inferredDate;
      activityDates = sanitizeActivityDates([...activityDates, inferredDate]);
    }
  }

  const streakFreezes = sanitizeStreakFreezes(raw.streakFreezes, DEFAULT_STREAK_FREEZES);
  const xp = sanitizeNonNegativeInt(raw.xp, 0);
  const dailyXp = sanitizeNonNegativeInt(raw.dailyXp, 0);
  const dailyXpGoal = sanitizeDailyXpGoal(raw.dailyXpGoal, DEFAULT_DAILY_XP_GOAL);
  const dailyXpDate = sanitizeDateKey(raw.dailyXpDate, '');
  const completedStages = sanitizeCompletedStages(raw.completedStages);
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
    longestStreak,
    lastActiveDate,
    activityDates,
    streakFreezes,
    xp,
    dailyXp,
    dailyXpGoal,
    dailyXpDate,
    completedStages,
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

  const nextStreakDays =
    patch.streakDays !== undefined
      ? sanitizeNonNegativeInt(patch.streakDays, current.streakDays)
      : current.streakDays;

  const rawLongestStreak =
    patch.longestStreak !== undefined
      ? sanitizeNonNegativeInt(patch.longestStreak, current.longestStreak)
      : current.longestStreak;
  const nextLongestStreak = Math.max(rawLongestStreak, nextStreakDays);

  const nextLastActiveDate =
    patch.lastActiveDate !== undefined
      ? patch.lastActiveDate === ''
        ? ''
        : sanitizeDateKey(patch.lastActiveDate, current.lastActiveDate)
      : current.lastActiveDate;

  const nextActivityDates =
    patch.activityDates !== undefined
      ? sanitizeActivityDates(patch.activityDates)
      : current.activityDates;

  const nextStreakFreezes =
    patch.streakFreezes !== undefined
      ? sanitizeStreakFreezes(patch.streakFreezes, current.streakFreezes)
      : current.streakFreezes;

  const nextXp =
    patch.xp !== undefined ? sanitizeNonNegativeInt(patch.xp, current.xp) : current.xp;

  const nextDailyXp =
    patch.dailyXp !== undefined
      ? sanitizeNonNegativeInt(patch.dailyXp, current.dailyXp)
      : current.dailyXp;

  const nextDailyXpGoal =
    patch.dailyXpGoal !== undefined
      ? sanitizeDailyXpGoal(patch.dailyXpGoal, current.dailyXpGoal)
      : current.dailyXpGoal;

  const nextDailyXpDate =
    patch.dailyXpDate !== undefined
      ? patch.dailyXpDate === ''
        ? ''
        : sanitizeDateKey(patch.dailyXpDate, current.dailyXpDate)
      : current.dailyXpDate;

  const nextCompletedStages =
    patch.completedStages !== undefined
      ? mergeCompletedStages(current.completedStages, sanitizeCompletedStages(patch.completedStages))
      : current.completedStages;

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
    streakDays: nextStreakDays,
    longestStreak: nextLongestStreak,
    lastActiveDate: nextLastActiveDate,
    activityDates: nextActivityDates,
    streakFreezes: nextStreakFreezes,
    xp: nextXp,
    dailyXp: nextDailyXp,
    dailyXpGoal: nextDailyXpGoal,
    dailyXpDate: nextDailyXpDate,
    completedStages: nextCompletedStages,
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

function buildXpAndStreakPatch(
  current: PersistedProgress,
  xpDelta: number,
  dateKeyInput?: string,
): ProgressPatch {
  const safeXpDelta = sanitizeNonNegativeInt(xpDelta, 0);
  const dateKey = sanitizeDateKey(dateKeyInput) || getTodayDateKey();
  const todayMs = parseDateKeyToUtcMs(dateKey)!;
  const lastActiveMs = parseDateKeyToUtcMs(current.lastActiveDate);

  let streakDays = current.streakDays;
  let streakFreezes = current.streakFreezes;
  let lastActiveDate = dateKey;

  if (lastActiveMs === null) {
    streakDays = 1;
  } else {
    const diffDays = Math.round((todayMs - lastActiveMs) / MS_PER_DAY);
    if (diffDays <= 0) {
      streakDays = Math.max(current.streakDays, 1);
      lastActiveDate = diffDays < 0 ? current.lastActiveDate : dateKey;
    } else if (diffDays === 1) {
      streakDays = current.streakDays + 1;
    } else if (diffDays === 2 && current.streakFreezes > 0) {
      streakFreezes = current.streakFreezes - 1;
      streakDays = current.streakDays + 1;
    } else {
      streakDays = 1;
    }
  }

  const longestStreak = Math.max(current.longestStreak, current.streakDays, streakDays);
  const activityDates = sanitizeActivityDates([...current.activityDates, dateKey]);

  const xp = current.xp + safeXpDelta;
  let dailyXp = current.dailyXp;
  let dailyXpDate = current.dailyXpDate;

  if (!dailyXpDate || dateKey > dailyXpDate) {
    dailyXp = safeXpDelta;
    dailyXpDate = dateKey;
  } else if (dateKey === dailyXpDate) {
    dailyXp = current.dailyXp + safeXpDelta;
  }

  return {
    xp,
    dailyXp,
    dailyXpDate,
    streakDays,
    longestStreak,
    lastActiveDate,
    activityDates,
    streakFreezes,
  };
}

function applyQuizAttemptTransition(
  current: PersistedProgress,
  attemptInput: Partial<QuizAttempt>,
): PersistedProgress {
  const attempt = sanitizeQuizAttempt(attemptInput);
  const perfectBonus = attempt.score === attempt.total && attempt.total > 0 ? 10 : 0;
  const xpEarned = attempt.score * 5 + perfectBonus;
  const dateKey = sanitizeDateKey(attempt.createdAt.slice(0, 10)) || getTodayDateKey();
  const activityPatch = buildXpAndStreakPatch(current, xpEarned, dateKey);

  return mergeProgress(current, {
    ...activityPatch,
    quizzesCompleted: current.quizzesCompleted + 1,
    quizHistory: [attempt, ...current.quizHistory].slice(0, MAX_HISTORY_ITEMS),
  });
}

function applyLabRunTransition(
  current: PersistedProgress,
  runInput: Partial<LabRunRecord>,
): PersistedProgress {
  const run = sanitizeLabRun(runInput);
  const dateKey = sanitizeDateKey(run.createdAt.slice(0, 10)) || getTodayDateKey();
  const activityPatch = buildXpAndStreakPatch(current, 10, dateKey);

  return mergeProgress(current, {
    ...activityPatch,
    labRuns: [run, ...current.labRuns].slice(0, MAX_HISTORY_ITEMS),
  });
}

function applyStageCompleteTransition(
  current: PersistedProgress,
  payload: StageCompleteInput,
): PersistedProgress {
  const stageId = typeof payload.stageId === 'string' ? payload.stageId.trim() : '';
  if (!stageId) {
    throw new StoreValidationError('stageId là bắt buộc', 400);
  }
  const stars = sanitizeStageStars(payload.stars);
  const accuracy = sanitizeAccuracy(payload.accuracy);
  const xpEarned = sanitizeNonNegativeInt(payload.xpEarned, 0);
  const dateKey = sanitizeDateKey(payload.dateKey) || getTodayDateKey();
  const completedAt = new Date().toISOString();

  const prev = current.completedStages[stageId];
  const updatedStage: StageProgressRecord = {
    stageId,
    stars: (prev ? Math.max(prev.stars, stars) : stars) as 1 | 2 | 3,
    bestAccuracy: prev ? Math.max(prev.bestAccuracy, accuracy) : accuracy,
    attempts: (prev?.attempts ?? 0) + 1,
    bestXp: prev ? Math.max(prev.bestXp, xpEarned) : xpEarned,
    completedAt,
  };

  const activityPatch = buildXpAndStreakPatch(current, xpEarned, dateKey);

  return mergeProgress(current, {
    ...activityPatch,
    completedStages: {
      ...current.completedStages,
      [stageId]: updatedStage,
    },
  });
}

function applyBuyStreakFreezeTransition(current: PersistedProgress): PersistedProgress {
  if (current.streakFreezes >= MAX_STREAK_FREEZES) {
    throw new StoreValidationError(
      `Bạn đã sở hữu tối đa ${MAX_STREAK_FREEZES} Khiên đóng băng Streak!`,
      400,
    );
  }
  if (current.xp < STREAK_FREEZE_COST_XP) {
    throw new StoreValidationError(
      `Không đủ EXP! Cần ${STREAK_FREEZE_COST_XP} EXP để mua Khiên đóng băng Streak (hiện có ${current.xp} EXP).`,
      400,
    );
  }

  return mergeProgress(current, {
    xp: current.xp - STREAK_FREEZE_COST_XP,
    streakFreezes: current.streakFreezes + 1,
  });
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
    const next = applyQuizAttemptTransition(current, attemptInput);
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
    const next = applyLabRunTransition(current, runInput);
    this.progressBySession.set(key, next);
    this.saveToDisk();
    return cloneProgress(next);
  }

  async recordStageComplete(
    sessionId: string,
    payload: StageCompleteInput,
  ): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const next = applyStageCompleteTransition(current, payload);
    this.progressBySession.set(key, next);
    this.saveToDisk();
    return cloneProgress(next);
  }

  async buyStreakFreeze(sessionId: string): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const next = applyBuyStreakFreezeTransition(current);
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

  private async persistProgress(key: string, next: PersistedProgress): Promise<PersistedProgress> {
    await this.progressCol.replaceOne(
      { _id: key },
      { sessionId: key, ...next },
      { upsert: true },
    );
    return next;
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
    return this.persistProgress(key, next);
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
    return this.persistProgress(key, fresh);
  }

  async recordQuizAttempt(
    sessionId: string,
    attemptInput: Partial<QuizAttempt>,
  ): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const next = applyQuizAttemptTransition(current, attemptInput);
    return this.persistProgress(key, next);
  }

  async recordLabRun(
    sessionId: string,
    runInput: Partial<LabRunRecord>,
  ): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const next = applyLabRunTransition(current, runInput);
    return this.persistProgress(key, next);
  }

  async recordStageComplete(
    sessionId: string,
    payload: StageCompleteInput,
  ): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const next = applyStageCompleteTransition(current, payload);
    return this.persistProgress(key, next);
  }

  async buyStreakFreeze(sessionId: string): Promise<PersistedProgress> {
    const key = sanitizeSessionKey(sessionId);
    const current = await this.ensureProgress(key);
    const next = applyBuyStreakFreezeTransition(current);
    return this.persistProgress(key, next);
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
