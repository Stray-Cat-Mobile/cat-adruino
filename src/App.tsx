import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CatAssistant } from './components/CatAssistant';
import { LessonDetailView } from './components/LessonDetailView';
import { ResilientImage } from './components/MascotImage';
import { OnboardingModal } from './components/OnboardingModal';
import { PinoutView } from './components/PinoutView';
import { PracticeArenaView } from './components/PracticeArenaView';
import { PracticeLabView } from './components/PracticeLabView';
import { ProfileView } from './components/ProfileView';
import { RoadmapView } from './components/RoadmapView';
import {
  ASSETS,
  LESSONS,
  QUIZ_BANK,
  getCatAssistantReply,
} from './data/esp32Data';
import {
  ApiError,
  bootstrapSession,
  buyStreakFreezeOnServer,
  clearAiChat,
  explainSketchWithAi,
  fetchHealth,
  generateAiQuiz,
  isIosAppProtocol,
  recordLabRunOnServer,
  resetProgressOnServer,
  saveProgressToServer,
  sendAiChat,
  submitQuizAttempt,
  submitStageCompletion,
  syncThemeToNative,
  triggerHaptic,
  type ProgressPatch,
} from './lib/api';
import {
  MAX_ACTIVITY_DATES,
  MAX_STREAK_FREEZES,
  STREAK_FREEZE_COST_XP,
  applyXpAndStreakReward,
  getLocalDateKey,
  type XpAndStreakRewardResult,
} from './lib/gamification';
import type {
  AppRoute,
  ChatMessage,
  DailyXpGoalOption,
  LabRunRecord,
  LearningGoal,
  PersistedProgress,
  QuizAttempt,
  QuizQuestion,
  QuizTopic,
  ServerHealth,
  StageProgressRecord,
  UserSettings,
} from './types/app';

const PROGRESS_STORAGE_KEY = 'esp32lab-progress-v2';
const CHAT_STORAGE_KEY = 'esp32lab-chat-v1';
const THEME_STORAGE_KEY = 'esp32lab-theme';
const MAX_HISTORY_ITEMS = 50;
const MAX_CHAT_MESSAGES = 100;
const DEFAULT_STREAK_FREEZES = 1;
const DEFAULT_DAILY_XP_GOAL: DailyXpGoalOption = 50;
const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

interface RewardToastState {
  id: number;
  primary: string;
  secondary?: string;
  tone: 'xp' | 'level' | 'streak' | 'shield';
}

function uniqueStrings(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const val of values) {
    if (typeof val === 'string') {
      const cleaned = val.trim();
      if (cleaned && !seen.has(cleaned)) {
        seen.add(cleaned);
        out.push(cleaned);
      }
    }
  }
  return out;
}

function sanitizeGoal(goal: unknown): LearningGoal {
  if (goal === 'basics' || goal === 'sensors' || goal === 'iot') {
    return goal;
  }
  return 'basics';
}

function sanitizeDateKey(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  return DATE_KEY_PATTERN.test(trimmed) ? trimmed : '';
}

function sanitizeActivityDates(values: unknown): string[] {
  if (!Array.isArray(values)) return [];
  const seen = new Set<string>();
  for (const val of values) {
    const valid = sanitizeDateKey(val);
    if (valid) {
      seen.add(valid);
    }
  }
  return Array.from(seen).sort().slice(-MAX_ACTIVITY_DATES);
}

function sanitizeDailyXpGoal(value: unknown): DailyXpGoalOption {
  if (value === 50 || value === 100 || value === 150) {
    return value;
  }
  return DEFAULT_DAILY_XP_GOAL;
}

function sanitizeCompletedStages(raw: unknown): Record<string, StageProgressRecord> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const out: Record<string, StageProgressRecord> = {};
  for (const [key, val] of Object.entries(raw)) {
    if (!val || typeof val !== 'object' || Array.isArray(val)) continue;
    const rec = val as Partial<StageProgressRecord>;
    const stageId =
      typeof rec.stageId === 'string' && rec.stageId.trim().length > 0
        ? rec.stageId.trim()
        : key.trim();
    if (!stageId) continue;
    const rawStars = typeof rec.stars === 'number' && Number.isFinite(rec.stars) ? Math.round(rec.stars) : 1;
    const stars: 1 | 2 | 3 = rawStars >= 3 ? 3 : rawStars === 2 ? 2 : 1;
    const bestAccuracy =
      typeof rec.bestAccuracy === 'number' && Number.isFinite(rec.bestAccuracy)
        ? Math.min(100, Math.max(0, Math.round(rec.bestAccuracy)))
        : 0;
    const attempts =
      typeof rec.attempts === 'number' && Number.isFinite(rec.attempts)
        ? Math.max(1, Math.floor(rec.attempts))
        : 1;
    const bestXp =
      typeof rec.bestXp === 'number' && Number.isFinite(rec.bestXp)
        ? Math.max(0, Math.floor(rec.bestXp))
        : 0;
    const completedAt =
      typeof rec.completedAt === 'string' && !Number.isNaN(Date.parse(rec.completedAt))
        ? rec.completedAt
        : new Date().toISOString();

    out[stageId] = {
      stageId,
      stars,
      bestAccuracy,
      attempts,
      bestXp,
      completedAt,
    };
  }
  return out;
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

function createDefaultSettings(overrides?: Partial<UserSettings>): UserSettings {
  return {
    displayName:
      typeof overrides?.displayName === 'string' && overrides.displayName.trim().length > 0
        ? overrides.displayName.trim()
        : 'Kỹ Sư Tập Sự',
    learningGoal: sanitizeGoal(overrides?.learningGoal),
    onboardingCompleted: Boolean(overrides?.onboardingCompleted ?? false),
    serverBaseUrl:
      typeof overrides?.serverBaseUrl === 'string' ? overrides.serverBaseUrl.trim() : '',
    customGeminiKey:
      typeof overrides?.customGeminiKey === 'string' ? overrides.customGeminiKey.trim() : '',
    geminiModel:
      typeof overrides?.geminiModel === 'string' && overrides.geminiModel.trim().length > 0
        ? overrides.geminiModel.trim()
        : 'gemini-2.5-flash',
    syncEnabled: overrides?.syncEnabled !== undefined ? Boolean(overrides.syncEnabled) : true,
  };
}

function createDefaultProgress(settingsOverrides?: Partial<UserSettings>): PersistedProgress {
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

function normalizeProgress(raw: Partial<PersistedProgress> | null | undefined): PersistedProgress {
  if (!raw || typeof raw !== 'object') {
    return createDefaultProgress();
  }

  const checkedWiresByLesson: Record<string, string[]> = {};
  if (raw.checkedWiresByLesson && typeof raw.checkedWiresByLesson === 'object') {
    for (const [lessonId, pins] of Object.entries(raw.checkedWiresByLesson)) {
      if (lessonId.trim()) {
        checkedWiresByLesson[lessonId.trim()] = uniqueStrings(pins);
      }
    }
  }

  const quizHistory: QuizAttempt[] = Array.isArray(raw.quizHistory)
    ? raw.quizHistory
        .filter((item): item is QuizAttempt => Boolean(item && typeof item === 'object'))
        .slice(0, MAX_HISTORY_ITEMS)
        .map((item, idx) => ({
          id: typeof item.id === 'string' && item.id ? item.id : `quiz-${idx}-${Date.now()}`,
          mode:
            item.mode === 'daily' || item.mode === 'topic' || item.mode === 'timed'
              ? item.mode
              : 'daily',
          topic: typeof item.topic === 'string' && item.topic ? item.topic : 'Tổng hợp ESP32',
          score: typeof item.score === 'number' && Number.isFinite(item.score) ? Math.max(0, item.score) : 0,
          total: typeof item.total === 'number' && Number.isFinite(item.total) ? Math.max(1, item.total) : 3,
          durationSeconds:
            typeof item.durationSeconds === 'number' && Number.isFinite(item.durationSeconds)
              ? Math.max(0, item.durationSeconds)
              : 0,
          createdAt:
            typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
              ? item.createdAt
              : new Date().toISOString(),
        }))
    : [];

  const labRuns: LabRunRecord[] = Array.isArray(raw.labRuns)
    ? raw.labRuns
        .filter((item): item is LabRunRecord => Boolean(item && typeof item === 'object'))
        .slice(0, MAX_HISTORY_ITEMS)
        .map((item, idx) => ({
          id: typeof item.id === 'string' && item.id ? item.id : `lab-${idx}-${Date.now()}`,
          projectId:
            typeof item.projectId === 'string' && item.projectId ? item.projectId : 'lab-custom',
          projectTitle:
            typeof item.projectTitle === 'string' && item.projectTitle
              ? item.projectTitle
              : 'Thực hành ESP32',
          pin: typeof item.pin === 'string' && item.pin ? item.pin : 'GPIO2',
          createdAt:
            typeof item.createdAt === 'string' && !Number.isNaN(Date.parse(item.createdAt))
              ? item.createdAt
              : new Date().toISOString(),
        }))
    : [];

  const streakDays =
    typeof raw.streakDays === 'number' && Number.isFinite(raw.streakDays)
      ? Math.max(0, Math.floor(raw.streakDays))
      : 0;
  const longestStreak = Math.max(
    streakDays,
    typeof raw.longestStreak === 'number' && Number.isFinite(raw.longestStreak)
      ? Math.max(0, Math.floor(raw.longestStreak))
      : 0,
  );

  let activityDates = sanitizeActivityDates(raw.activityDates);
  let lastActiveDate = sanitizeDateKey(raw.lastActiveDate);

  if (!lastActiveDate && activityDates.length > 0) {
    lastActiveDate = activityDates[activityDates.length - 1];
  } else if (!lastActiveDate && streakDays > 0 && quizHistory.length > 0) {
    const inferredDate = sanitizeDateKey(quizHistory[0].createdAt.slice(0, 10));
    if (inferredDate) {
      lastActiveDate = inferredDate;
      activityDates = sanitizeActivityDates([...activityDates, inferredDate]);
    }
  }

  const streakFreezes =
    typeof raw.streakFreezes === 'number' && Number.isFinite(raw.streakFreezes)
      ? Math.min(MAX_STREAK_FREEZES, Math.max(0, Math.floor(raw.streakFreezes)))
      : DEFAULT_STREAK_FREEZES;
  const xp =
    typeof raw.xp === 'number' && Number.isFinite(raw.xp) ? Math.max(0, Math.floor(raw.xp)) : 0;
  const dailyXp =
    typeof raw.dailyXp === 'number' && Number.isFinite(raw.dailyXp)
      ? Math.max(0, Math.floor(raw.dailyXp))
      : 0;
  const dailyXpGoal = sanitizeDailyXpGoal(raw.dailyXpGoal);
  const dailyXpDate = sanitizeDateKey(raw.dailyXpDate);
  const completedStages = sanitizeCompletedStages(raw.completedStages);

  const normalized: PersistedProgress = {
    completedLessonIds: uniqueStrings(raw.completedLessonIds),
    bookmarkedLessonIds: uniqueStrings(raw.bookmarkedLessonIds),
    checkedWiresByLesson,
    passedCheckpointIds: uniqueStrings(raw.passedCheckpointIds),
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
    quizzesCompleted:
      typeof raw.quizzesCompleted === 'number' && Number.isFinite(raw.quizzesCompleted)
        ? Math.max(0, Math.floor(raw.quizzesCompleted))
        : quizHistory.length,
    quizHistory,
    labRuns,
    unlockedAchievementIds: [],
    settings: createDefaultSettings(raw.settings),
    updatedAt:
      typeof raw.updatedAt === 'string' && !Number.isNaN(Date.parse(raw.updatedAt))
        ? raw.updatedAt
        : new Date().toISOString(),
  };

  normalized.unlockedAchievementIds = computeUnlockedAchievements(normalized);
  return normalized;
}

function loadLocalProgress(): PersistedProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) {
      return createDefaultProgress();
    }
    return normalizeProgress(JSON.parse(raw) as Partial<PersistedProgress>);
  } catch {
    return createDefaultProgress();
  }
}

function loadLocalChat(): ChatMessage[] {
  try {
    const raw = localStorage.getItem(CHAT_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((m): m is ChatMessage => Boolean(m && typeof m === 'object' && typeof (m as ChatMessage).text === 'string'))
      .slice(-MAX_CHAT_MESSAGES);
  } catch {
    return [];
  }
}

function generateLocalCodeExplanation(code: string, question?: string): string {
  const highlights: string[] = [];
  const warnings: string[] = [];

  if (/ledcAttach|ledcWrite|ledcSetup/i.test(code)) {
    highlights.push(
      '• **PWM phần cứng (LEDC)**: Code dùng bộ phát xung LEDC trên ESP32. Với Arduino Core 3.x, `ledcAttach(pin, freq, bits)` gán tần số & độ phân giải, rồi `ledcWrite(pin, duty)` điều chỉnh độ rộng xung.',
    );
  }
  if (/analogRead/i.test(code)) {
    highlights.push(
      '• **ADC 12-bit**: `analogRead()` trả về giá trị `0–4095` tương ứng `0V–3.3V`. Hãy ưu tiên chân thuộc **ADC1 (`GPIO32–GPIO39`)** nếu dùng cùng Wi-Fi.',
    );
  }
  if (/dacWrite/i.test(code)) {
    highlights.push(
      '• **DAC 8-bit**: `dacWrite()` xuất điện áp tương tự thực trên `GPIO25` hoặc `GPIO26` (0–255).',
    );
  }
  if (/Wire\.begin|SSD1306|0x3C/i.test(code)) {
    highlights.push(
      '• **Giao tiếp I2C**: `Wire.begin(21, 22)` dùng `GPIO21` (SDA) và `GPIO22` (SCL), địa chỉ OLED thường là `0x3C`.',
    );
  }
  if (/SPI\.begin/i.test(code)) {
    highlights.push(
      '• **Giao tiếp VSPI**: `SPI.begin(18, 19, 23, 5)` chạy bus tốc độ cao (`SCK=18`, `MISO=19`, `MOSI=23`, `CS=5`).',
    );
  }
  if (/Serial2|HardwareSerial/i.test(code)) {
    highlights.push(
      '• **Giao tiếp UART2**: Tách riêng thiết bị ngoài trên `GPIO16` (RX2) và `GPIO17` (TX2) để không ảnh hưởng cổng nạp USB `Serial`.',
    );
  }
  if (/DHT/i.test(code)) {
    highlights.push(
      '• **Cảm biến DHT22**: Đọc mỗi tối thiểu `2000ms` và kiểm tra `!isnan()` trước khi in dữ liệu.',
    );
  }
  if (/WiFi\.begin|WebServer|PubSubClient|client\.publish/i.test(code)) {
    highlights.push(
      '• **Wi-Fi / IoT 2.4 GHz**: Giữ nguồn USB ổn định `≥ 500mA` để tránh lỗi Brownout và dùng `millis()` thay cho `delay()` dài.',
    );
  }
  if (/pinMode|digitalWrite|digitalRead/i.test(code)) {
    highlights.push(
      '• **GPIO Digital 3.3V**: `pinMode()` thiết lập hướng tín hiệu ở mức logic `3.3V`; `digitalWrite()`/`digitalRead()` đọc ghi trạng thái `HIGH`/`LOW`.',
    );
  }
  if (/Serial\.begin/i.test(code)) {
    highlights.push('• **Serial Monitor**: Khởi tạo UART0 ở tốc độ `115200` baud để quan sát log.');
  }

  if (/\bGPIO(6|7|8|9|10|11)\b|pinMode\(\s*(6|7|8|9|10|11)\b/i.test(code)) {
    warnings.push(
      '⚠️ **Cảnh báo Flash Pin**: Không dùng `GPIO6–GPIO11` vì chúng nối trực tiếp với bộ nhớ SPI Flash nội.',
    );
  }
  if (/pinMode\(\s*(34|35|36|39)\s*,\s*(OUTPUT|INPUT_PULLUP)/i.test(code)) {
    warnings.push(
      '⚠️ **Cảnh báo Input-Only**: `GPIO34–39` chỉ đọc tín hiệu vào, không có `OUTPUT` hay `INPUT_PULLUP` nội.',
    );
  }
  if (/GPIO12|pinMode\(\s*12\b/i.test(code)) {
    warnings.push(
      '⚠️ **Lưu ý Strapping Pin**: Tránh kéo `GPIO12` lên `HIGH` khi cấp nguồn khởi động.',
    );
  }

  if (highlights.length === 0) {
    highlights.push(
      '• Đoạn mã cấu hình các chân GPIO ESP32 ở mức logic `3.3V` trong `setup()` và chạy tác vụ tuần tự trong `loop()`.',
    );
  }

  const lines = ['**Giải thích nhanh từ Mèo Kỹ Sư AI:**', ...highlights];
  if (warnings.length > 0) {
    lines.push('', ...warnings);
  }
  if (question?.trim()) {
    lines.push('', `**Gợi ý cho "${question.trim()}":** Kiểm tra đúng chân 3.3V và mass chung GND.`);
  }
  return lines.join('\n');
}

function generateLocalQuizFallback(topic?: string, count = 3): QuizQuestion[] {
  const safeCount = Math.min(Math.max(Math.floor(count || 3), 1), 10);
  const normalizedTopic = topic?.trim() as QuizTopic | undefined;
  const primary = normalizedTopic
    ? QUIZ_BANK.filter((q) => q.topic === normalizedTopic)
    : QUIZ_BANK;
  const rest = normalizedTopic ? QUIZ_BANK.filter((q) => q.topic !== normalizedTopic) : [];
  const pool = [...primary, ...rest];
  const selected: QuizQuestion[] = [];
  for (let i = 0; i < safeCount; i += 1) {
    const q = pool[i % pool.length];
    selected.push({
      ...q,
      id: `${q.id}-local-${i + 1}`,
      options: [...q.options],
    });
  }
  return selected;
}

function hasProgressData(p: PersistedProgress): boolean {
  return (
    p.completedLessonIds.length > 0 ||
    p.bookmarkedLessonIds.length > 0 ||
    p.passedCheckpointIds.length > 0 ||
    Object.keys(p.checkedWiresByLesson).length > 0 ||
    Object.keys(p.completedStages).length > 0 ||
    p.activityDates.length > 0 ||
    p.xp > 0 ||
    p.quizHistory.length > 0 ||
    p.labRuns.length > 0 ||
    p.quizzesCompleted > 0 ||
    p.streakDays > 0 ||
    p.settings.onboardingCompleted
  );
}

function mergeServerAndLocalProgress(
  serverProgress: PersistedProgress,
  localProgress: PersistedProgress,
): PersistedProgress {
  const normalizedServer = normalizeProgress(serverProgress);
  const mergedSettings: UserSettings = {
    ...normalizedServer.settings,
    serverBaseUrl:
      localProgress.settings.serverBaseUrl || normalizedServer.settings.serverBaseUrl,
    syncEnabled: localProgress.settings.syncEnabled,
  };
  return normalizeProgress({
    ...normalizedServer,
    settings: mergedSettings,
  });
}

function makeOfflineHealth(settings: UserSettings): ServerHealth {
  return {
    ok: false,
    dbType: 'offline',
    dbConnected: false,
    aiConfigured: true,
    aiMode: 'local-ai',
    aiLabel: 'Mèo AI',
    aiModel: settings.geminiModel || 'gemini-2.5-flash',
    version: 'offline',
  };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>('roadmap');
  const [previousTab, setPreviousTab] = useState<AppRoute>('roadmap');
  const [selectedLessonId, setSelectedLessonId] = useState<string>('lesson-3');
  const [selectedPinName, setSelectedPinName] = useState<string>('GPIO2');
  const [initialStageId, setInitialStageId] = useState<string | null>(null);
  const [progress, setProgress] = useState<PersistedProgress>(loadLocalProgress);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(loadLocalChat);
  const [serverHealth, setServerHealth] = useState<ServerHealth | null>(null);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
  const [rewardToast, setRewardToast] = useState<RewardToastState | null>(null);
  const [externalChatPrompt, setExternalChatPrompt] = useState<{
    id: number;
    text: string;
  } | null>(null);
  const [onboardingOpen, setOnboardingOpen] = useState<boolean>(
    () => !loadLocalProgress().settings.onboardingCompleted,
  );
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(THEME_STORAGE_KEY) === 'dark';
    } catch {
      return false;
    }
  });

  const progressRef = useRef<PersistedProgress>(progress);
  progressRef.current = progress;
  const localMutatedBeforeBootstrapRef = useRef<boolean>(false);
  const awardedLessonXpRef = useRef<Set<string>>(new Set(progress.completedLessonIds));
  const toastTimerRef = useRef<number | null>(null);
  const toastIdRef = useRef<number>(0);
  const externalPromptIdRef = useRef<number>(0);

  const showRewardToast = useCallback(
    (primary: string, secondary?: string, tone: RewardToastState['tone'] = 'xp') => {
      toastIdRef.current += 1;
      setRewardToast({
        id: toastIdRef.current,
        primary,
        secondary,
        tone,
      });
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      toastTimerRef.current = window.setTimeout(() => {
        setRewardToast(null);
      }, 2400);
    },
    [],
  );

  const announceXpAndStreakToast = useCallback(
    (reward: XpAndStreakRewardResult, extraLabel?: string) => {
      if (reward.xpGained <= 0 && !reward.streakIncreased && !reward.leveledUp) {
        return;
      }
      const primary =
        reward.xpGained > 0
          ? `⚡ +${reward.xpGained} XP${extraLabel ? ` · ${extraLabel}` : ''}`
          : extraLabel || '🔥 Cập nhật chuỗi học!';
      let secondary: string | undefined;
      let tone: RewardToastState['tone'] = 'xp';

      if (reward.leveledUp) {
        secondary = `🎉 Lên cấp Lv.${reward.newLevel}!`;
        tone = 'level';
      } else if (reward.usedFreeze) {
        secondary = `🛡️ Khiên đã bảo vệ chuỗi ${reward.nextProgress.streakDays} ngày!`;
        tone = 'shield';
      } else if (reward.streakIncreased) {
        secondary = `🔥 Chuỗi ${reward.nextProgress.streakDays} ngày liên tiếp!`;
        tone = 'streak';
      }

      showRewardToast(primary, secondary, tone);
    },
    [showRewardToast],
  );

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  // Persist theme & sync with iOS native status bar
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    syncThemeToNative(isDark);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [isDark]);

  // Persist progress locally
  useEffect(() => {
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(progress));
    } catch {
      // Ignore storage error
    }
  }, [progress]);

  // Persist chat locally
  useEffect(() => {
    try {
      localStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(chatMessages.slice(-MAX_CHAT_MESSAGES)));
    } catch {
      // Ignore storage error
    }
  }, [chatMessages]);

  const runBootstrapSync = useCallback(
    async (baseUrlOverride?: string) => {
      const current = progressRef.current;
      const targetBaseUrl = baseUrlOverride ?? current.settings.serverBaseUrl;
      setSyncing(true);

      try {
        const res = await bootstrapSession(targetBaseUrl);
        const serverProg = normalizeProgress(res.progress);

        if (
          (localMutatedBeforeBootstrapRef.current || hasProgressData(progressRef.current)) &&
          !hasProgressData(serverProg)
        ) {
          // Local has data while server session is fresh: push local up
          const localSnapshot = progressRef.current;
          const pushed = await saveProgressToServer(
            {
              completedLessonIds: localSnapshot.completedLessonIds,
              bookmarkedLessonIds: localSnapshot.bookmarkedLessonIds,
              checkedWiresByLesson: localSnapshot.checkedWiresByLesson,
              passedCheckpointIds: localSnapshot.passedCheckpointIds,
              streakDays: localSnapshot.streakDays,
              longestStreak: localSnapshot.longestStreak,
              lastActiveDate: localSnapshot.lastActiveDate,
              activityDates: localSnapshot.activityDates,
              streakFreezes: localSnapshot.streakFreezes,
              xp: localSnapshot.xp,
              dailyXp: localSnapshot.dailyXp,
              dailyXpGoal: localSnapshot.dailyXpGoal,
              dailyXpDate: localSnapshot.dailyXpDate,
              completedStages: localSnapshot.completedStages,
              quizzesCompleted: localSnapshot.quizzesCompleted,
              quizHistory: localSnapshot.quizHistory,
              labRuns: localSnapshot.labRuns,
              settings: localSnapshot.settings,
            },
            targetBaseUrl,
          );
          setProgress((latest) => mergeServerAndLocalProgress(pushed, latest));
        } else if (!localMutatedBeforeBootstrapRef.current) {
          const merged = mergeServerAndLocalProgress(serverProg, progressRef.current);
          merged.completedLessonIds.forEach((id) => awardedLessonXpRef.current.add(id));
          setProgress(merged);
          if (merged.settings.onboardingCompleted) {
            setOnboardingOpen(false);
          }
        }

        if (Array.isArray(res.chatMessages) && res.chatMessages.length > 0) {
          setChatMessages(res.chatMessages.slice(-MAX_CHAT_MESSAGES));
        }

        setServerHealth(res.health);
        setLastSyncError(null);
      } catch (error) {
        const message =
          error instanceof Error && error.message
            ? error.message
            : 'Không thể kết nối máy chủ đồng bộ.';
        setLastSyncError(message);
        setServerHealth(makeOfflineHealth(progressRef.current.settings));
      } finally {
        setSyncing(false);
      }
    },
    [],
  );

  // Initial session bootstrap (or lightweight health probe if sync disabled)
  useEffect(() => {
    if (progressRef.current.settings.syncEnabled) {
      void runBootstrapSync();
    } else {
      void fetchHealth(progressRef.current.settings.serverBaseUrl)
        .then((health) => setServerHealth(health))
        .catch(() => setServerHealth(makeOfflineHealth(progressRef.current.settings)));
    }
  }, [runBootstrapSync]);

  const syncPatchToServer = useCallback(async (patch: ProgressPatch, explicitBaseUrl?: string) => {
    const latest = progressRef.current;
    if (!latest.settings.syncEnabled) {
      return;
    }
    const baseUrl = explicitBaseUrl ?? latest.settings.serverBaseUrl;
    try {
      const saved = await saveProgressToServer(patch, baseUrl);
      setProgress((curr) => ({
        ...curr,
        unlockedAchievementIds: computeUnlockedAchievements(curr),
        updatedAt: saved.updatedAt || curr.updatedAt,
      }));
      setLastSyncError(null);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Lỗi đồng bộ tiến độ';
      setLastSyncError(msg);
    }
  }, []);

  const handleNavigate = (nextRoute: AppRoute, lessonId?: string) => {
    if (route === 'roadmap' || route === 'pinout' || route === 'lab' || route === 'quiz') {
      setPreviousTab(route);
    }
    if (lessonId) {
      setSelectedLessonId(lessonId);
    }
    if (nextRoute !== route) {
      triggerHaptic('selection');
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleStartStage = (stageId?: string) => {
    setInitialStageId(stageId ?? null);
    handleNavigate('quiz');
  };

  const handleAskCat = useCallback((question: string) => {
    const trimmed = question.trim();
    if (!trimmed) return;
    externalPromptIdRef.current += 1;
    setExternalChatPrompt({
      id: externalPromptIdRef.current,
      text: trimmed,
    });
  }, []);

  const handleToggleComplete = (lessonId: string) => {
    localMutatedBeforeBootstrapRef.current = true;
    const current = progressRef.current;
    const prevList = current.completedLessonIds;
    const exists = prevList.includes(lessonId);
    const nextList = exists
      ? prevList.filter((id) => id !== lessonId)
      : [...prevList, lessonId];

    const isFirstTimeCompletion = !exists && !awardedLessonXpRef.current.has(lessonId);
    triggerHaptic(exists ? 'light' : 'success');

    if (isFirstTimeCompletion) {
      awardedLessonXpRef.current.add(lessonId);
      const reward = applyXpAndStreakReward(
        {
          ...current,
          completedLessonIds: nextList,
        },
        25,
      );
      const updated: PersistedProgress = {
        ...reward.nextProgress,
        completedLessonIds: nextList,
      };
      updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
      progressRef.current = updated;
      setProgress(updated);
      announceXpAndStreakToast(reward, 'Hoàn thành bài học');

      void syncPatchToServer({
        completedLessonIds: nextList,
        xp: updated.xp,
        dailyXp: updated.dailyXp,
        dailyXpDate: updated.dailyXpDate,
        streakDays: updated.streakDays,
        longestStreak: updated.longestStreak,
        lastActiveDate: updated.lastActiveDate,
        activityDates: updated.activityDates,
        streakFreezes: updated.streakFreezes,
      });
      return;
    }

    const updated: PersistedProgress = {
      ...current,
      completedLessonIds: nextList,
      updatedAt: new Date().toISOString(),
    };
    updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
    progressRef.current = updated;
    setProgress(updated);

    void syncPatchToServer({
      completedLessonIds: nextList,
    });
  };

  const handleToggleBookmark = (lessonId: string) => {
    localMutatedBeforeBootstrapRef.current = true;
    const prevList = progressRef.current.bookmarkedLessonIds;
    const exists = prevList.includes(lessonId);
    const nextList = exists
      ? prevList.filter((id) => id !== lessonId)
      : [...prevList, lessonId];

    triggerHaptic('selection');

    setProgress((prev) => ({
      ...prev,
      bookmarkedLessonIds: nextList,
      updatedAt: new Date().toISOString(),
    }));

    void syncPatchToServer({ bookmarkedLessonIds: nextList });
  };

  const handleToggleWire = (lessonId: string, pin: string) => {
    localMutatedBeforeBootstrapRef.current = true;
    const currentLessonWires = progressRef.current.checkedWiresByLesson[lessonId] ?? [];
    const exists = currentLessonWires.includes(pin);
    const nextLessonWires = exists
      ? currentLessonWires.filter((p) => p !== pin)
      : [...currentLessonWires, pin];

    triggerHaptic('light');

    const nextMap = {
      ...progressRef.current.checkedWiresByLesson,
      [lessonId]: nextLessonWires,
    };

    setProgress((prev) => ({
      ...prev,
      checkedWiresByLesson: nextMap,
      updatedAt: new Date().toISOString(),
    }));

    void syncPatchToServer({
      checkedWiresByLesson: { [lessonId]: nextLessonWires },
    });
  };

  const handlePassCheckpoint = (lessonId: string) => {
    localMutatedBeforeBootstrapRef.current = true;
    const current = progressRef.current;
    if (current.passedCheckpointIds.includes(lessonId)) {
      return;
    }
    const nextPassed = [...current.passedCheckpointIds, lessonId];
    triggerHaptic('success');

    const reward = applyXpAndStreakReward(
      {
        ...current,
        passedCheckpointIds: nextPassed,
      },
      10,
    );
    const updated: PersistedProgress = {
      ...reward.nextProgress,
      passedCheckpointIds: nextPassed,
    };
    updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
    progressRef.current = updated;
    setProgress(updated);
    announceXpAndStreakToast(reward, 'Vượt câu kiểm tra');

    void syncPatchToServer({
      passedCheckpointIds: nextPassed,
      xp: updated.xp,
      dailyXp: updated.dailyXp,
      dailyXpDate: updated.dailyXpDate,
      streakDays: updated.streakDays,
      longestStreak: updated.longestStreak,
      lastActiveDate: updated.lastActiveDate,
      activityDates: updated.activityDates,
      streakFreezes: updated.streakFreezes,
    });
  };

  const handleStageComplete = (result: {
    stageId: string;
    stageNumber: number;
    stageTitle: string;
    stars: 1 | 2 | 3;
    accuracy: number;
    xpEarned: number;
    heartsLeft: number;
    maxCombo: number;
  }): { leveledUp: boolean; newLevel: number; streakIncreased: boolean; usedFreeze: boolean } => {
    localMutatedBeforeBootstrapRef.current = true;
    const now = new Date();
    const dateKey = getLocalDateKey(now);
    const current = progressRef.current;

    const prevStage = current.completedStages[result.stageId];
    const nextStageRecord: StageProgressRecord = {
      stageId: result.stageId,
      stars: (prevStage ? Math.max(prevStage.stars, result.stars) : result.stars) as 1 | 2 | 3,
      bestAccuracy: prevStage ? Math.max(prevStage.bestAccuracy, result.accuracy) : result.accuracy,
      attempts: (prevStage?.attempts ?? 0) + 1,
      bestXp: prevStage ? Math.max(prevStage.bestXp, result.xpEarned) : result.xpEarned,
      completedAt: now.toISOString(),
    };

    const nextCompletedStages: Record<string, StageProgressRecord> = {
      ...current.completedStages,
      [result.stageId]: nextStageRecord,
    };

    const reward = applyXpAndStreakReward(
      {
        ...current,
        completedStages: nextCompletedStages,
      },
      result.xpEarned,
      now,
    );

    const updated: PersistedProgress = {
      ...reward.nextProgress,
      completedStages: nextCompletedStages,
    };
    updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
    progressRef.current = updated;
    setProgress(updated);

    triggerHaptic('success');
    announceXpAndStreakToast(reward, `Màn ${result.stageNumber}`);

    if (updated.settings.syncEnabled || isIosAppProtocol()) {
      void submitStageCompletion(
        {
          stageId: result.stageId,
          stars: result.stars,
          accuracy: result.accuracy,
          xpEarned: result.xpEarned,
          dateKey,
        },
        updated.settings.serverBaseUrl,
      )
        .then((saved) => {
          setProgress((curr) => mergeServerAndLocalProgress(saved, curr));
          setLastSyncError(null);
        })
        .catch((error) => {
          const msg = error instanceof Error ? error.message : 'Lỗi lưu kết quả màn luyện tập';
          setLastSyncError(msg);
        });
    }

    return {
      leveledUp: reward.leveledUp,
      newLevel: reward.newLevel,
      streakIncreased: reward.streakIncreased,
      usedFreeze: reward.usedFreeze,
    };
  };

  const handleSpendXpForHearts = (cost: number): boolean => {
    const safeCost = Number.isFinite(cost) ? Math.max(0, Math.floor(cost)) : 0;
    const current = progressRef.current;
    if (current.xp < safeCost) {
      return false;
    }

    localMutatedBeforeBootstrapRef.current = true;
    const nextXp = current.xp - safeCost;
    const updated: PersistedProgress = {
      ...current,
      xp: nextXp,
      updatedAt: new Date().toISOString(),
    };
    updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
    progressRef.current = updated;
    setProgress(updated);
    triggerHaptic('medium');
    showRewardToast(`❤️ Đã hồi tim (-${safeCost} XP)`, undefined, 'xp');

    void syncPatchToServer({ xp: nextXp });
    return true;
  };

  const handleBuyStreakFreeze = async (): Promise<{ ok: boolean; message?: string }> => {
    const current = progressRef.current;
    if (current.streakFreezes >= MAX_STREAK_FREEZES) {
      return {
        ok: false,
        message: `Bạn đã sở hữu tối đa ${MAX_STREAK_FREEZES} Khiên bảo vệ chuỗi!`,
      };
    }
    if (current.xp < STREAK_FREEZE_COST_XP) {
      return {
        ok: false,
        message: `Cần ${STREAK_FREEZE_COST_XP} EXP để đổi Khiên (hiện có ${current.xp} EXP).`,
      };
    }

    localMutatedBeforeBootstrapRef.current = true;

    const applyLocalFreezePurchase = (): { ok: boolean; message: string } => {
      const latest = progressRef.current;
      if (latest.streakFreezes >= MAX_STREAK_FREEZES) {
        return {
          ok: false,
          message: `Bạn đã sở hữu tối đa ${MAX_STREAK_FREEZES} Khiên bảo vệ chuỗi!`,
        };
      }
      if (latest.xp < STREAK_FREEZE_COST_XP) {
        return {
          ok: false,
          message: `Cần ${STREAK_FREEZE_COST_XP} EXP để đổi Khiên (hiện có ${latest.xp} EXP).`,
        };
      }
      const updated: PersistedProgress = {
        ...latest,
        xp: latest.xp - STREAK_FREEZE_COST_XP,
        streakFreezes: Math.min(MAX_STREAK_FREEZES, latest.streakFreezes + 1),
        updatedAt: new Date().toISOString(),
      };
      updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
      progressRef.current = updated;
      setProgress(updated);
      triggerHaptic('success');
      showRewardToast(
        '🛡️ +1 Khiên bảo vệ chuỗi',
        `Đã dùng ${STREAK_FREEZE_COST_XP} EXP · Hiện có ${updated.streakFreezes} khiên`,
        'shield',
      );
      return {
        ok: true,
        message: `Đã đổi thành công 1 Khiên bảo vệ chuỗi (-${STREAK_FREEZE_COST_XP} XP)!`,
      };
    };

    if (current.settings.syncEnabled || isIosAppProtocol()) {
      try {
        const saved = await buyStreakFreezeOnServer(current.settings.serverBaseUrl);
        setProgress((curr) => {
          const merged = mergeServerAndLocalProgress(saved, curr);
          progressRef.current = merged;
          return merged;
        });
        setLastSyncError(null);
        triggerHaptic('success');
        showRewardToast(
          '🛡️ +1 Khiên bảo vệ chuỗi',
          `Đã dùng ${STREAK_FREEZE_COST_XP} EXP · Hiện có ${saved.streakFreezes} khiên`,
          'shield',
        );
        return {
          ok: true,
          message: `Đã đổi thành công 1 Khiên bảo vệ chuỗi (-${STREAK_FREEZE_COST_XP} XP)!`,
        };
      } catch (error) {
        if (error instanceof ApiError && error.status === 400) {
          return { ok: false, message: error.message };
        }
        // Network / offline fallback below
      }
    }

    return applyLocalFreezePurchase();
  };

  const handleUpdateDailyXpGoal = (goal: DailyXpGoalOption) => {
    localMutatedBeforeBootstrapRef.current = true;
    triggerHaptic('selection');
    setProgress((prev) => {
      const updated: PersistedProgress = {
        ...prev,
        dailyXpGoal: goal,
        updatedAt: new Date().toISOString(),
      };
      progressRef.current = updated;
      return updated;
    });
    void syncPatchToServer({ dailyXpGoal: goal });
  };

  const handleQuizComplete = (attemptInput: {
    mode: 'daily' | 'topic' | 'timed';
    topic: string;
    score: number;
    total: number;
    durationSeconds: number;
  }) => {
    localMutatedBeforeBootstrapRef.current = true;
    const now = new Date();
    const nowIso = now.toISOString();
    const attempt: QuizAttempt = {
      id: `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mode: attemptInput.mode,
      topic: attemptInput.topic || 'Tổng hợp ESP32',
      score: Math.max(0, attemptInput.score),
      total: Math.max(1, attemptInput.total),
      durationSeconds: Math.max(0, attemptInput.durationSeconds),
      createdAt: nowIso,
    };

    const perfectBonus = attempt.score === attempt.total && attempt.total > 0 ? 10 : 0;
    const xpEarned = attempt.score * 5 + perfectBonus;

    triggerHaptic(attempt.score === attempt.total ? 'success' : 'medium');

    const current = progressRef.current;
    const nextHistory = [attempt, ...current.quizHistory].slice(0, MAX_HISTORY_ITEMS);
    const reward = applyXpAndStreakReward(
      {
        ...current,
        quizzesCompleted: current.quizzesCompleted + 1,
        quizHistory: nextHistory,
      },
      xpEarned,
      now,
    );
    const updated: PersistedProgress = {
      ...reward.nextProgress,
      quizzesCompleted: current.quizzesCompleted + 1,
      quizHistory: nextHistory,
    };
    updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
    progressRef.current = updated;
    setProgress(updated);
    announceXpAndStreakToast(reward, perfectBonus > 0 ? 'Điểm tuyệt đối!' : 'Hoàn thành Quiz');

    if (updated.settings.syncEnabled) {
      void submitQuizAttempt(attempt, updated.settings.serverBaseUrl)
        .then((saved) => {
          setProgress((curr) => mergeServerAndLocalProgress(saved, curr));
          setLastSyncError(null);
        })
        .catch((error) => {
          const msg = error instanceof Error ? error.message : 'Lỗi lưu kết quả quiz';
          setLastSyncError(msg);
        });
    }
  };

  const handleRecordLabRun = (runInput: {
    projectId: string;
    projectTitle: string;
    pin: string;
  }) => {
    localMutatedBeforeBootstrapRef.current = true;
    const now = new Date();
    const nowIso = now.toISOString();
    const run: LabRunRecord = {
      id: `lab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      projectId: runInput.projectId,
      projectTitle: runInput.projectTitle,
      pin: runInput.pin,
      createdAt: nowIso,
    };

    triggerHaptic('medium');

    const current = progressRef.current;
    const nextRuns = [run, ...current.labRuns].slice(0, MAX_HISTORY_ITEMS);
    const reward = applyXpAndStreakReward(
      {
        ...current,
        labRuns: nextRuns,
      },
      10,
      now,
    );
    const updated: PersistedProgress = {
      ...reward.nextProgress,
      labRuns: nextRuns,
    };
    updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
    progressRef.current = updated;
    setProgress(updated);
    announceXpAndStreakToast(reward, 'Chạy Lab ảo');

    if (updated.settings.syncEnabled) {
      void recordLabRunOnServer(run, updated.settings.serverBaseUrl)
        .then((saved) => {
          setProgress((curr) => mergeServerAndLocalProgress(saved, curr));
          setLastSyncError(null);
        })
        .catch((error) => {
          const msg = error instanceof Error ? error.message : 'Lỗi ghi nhật ký Lab';
          setLastSyncError(msg);
        });
    }
  };

  const handleUpdateSettings = (patch: Partial<UserSettings>) => {
    localMutatedBeforeBootstrapRef.current = true;
    const prevSettings = progressRef.current.settings;
    const nextSettings = createDefaultSettings({
      ...prevSettings,
      ...patch,
    });

    setProgress((prev) => ({
      ...prev,
      settings: nextSettings,
      updatedAt: new Date().toISOString(),
    }));

    if (nextSettings.syncEnabled) {
      const serverChanged =
        patch.serverBaseUrl !== undefined &&
        patch.serverBaseUrl.trim() !== prevSettings.serverBaseUrl;
      const syncTurnedOn = patch.syncEnabled === true && !prevSettings.syncEnabled;

      if (serverChanged || syncTurnedOn) {
        void runBootstrapSync(nextSettings.serverBaseUrl);
      } else {
        void syncPatchToServer({ settings: nextSettings }, nextSettings.serverBaseUrl);
      }
    } else {
      setLastSyncError(null);
      void fetchHealth(nextSettings.serverBaseUrl)
        .then((health) => setServerHealth(health))
        .catch(() => setServerHealth(makeOfflineHealth(nextSettings)));
    }
  };

  const handleSyncNow = async () => {
    triggerHaptic('light');
    if (!progressRef.current.settings.syncEnabled) {
      const next: PersistedProgress = {
        ...progressRef.current,
        settings: { ...progressRef.current.settings, syncEnabled: true },
        updatedAt: new Date().toISOString(),
      };
      progressRef.current = next;
      setProgress(next);
    }
    await runBootstrapSync(progressRef.current.settings.serverBaseUrl);
  };

  const handleResetProgress = (resetAll = false) => {
    localMutatedBeforeBootstrapRef.current = true;
    triggerHaptic('warning');

    const prevSettings = progressRef.current.settings;
    const nextProgress = resetAll
      ? createDefaultProgress()
      : createDefaultProgress({
          ...prevSettings,
          onboardingCompleted: true,
        });

    awardedLessonXpRef.current.clear();
    progressRef.current = nextProgress;
    setProgress(nextProgress);

    if (resetAll) {
      setChatMessages([]);
      setOnboardingOpen(true);
    }

    if (prevSettings.syncEnabled) {
      void resetProgressOnServer(
        { keepDisplayName: !resetAll, resetAll },
        prevSettings.serverBaseUrl,
      )
        .then(async (serverFresh) => {
          if (!resetAll) {
            await saveProgressToServer({ settings: nextProgress.settings }, prevSettings.serverBaseUrl).catch(() => {});
            setProgress((curr) => ({
              ...curr,
              updatedAt: serverFresh.updatedAt || curr.updatedAt,
            }));
          }
          setLastSyncError(null);
        })
        .catch((error) => {
          const msg = error instanceof Error ? error.message : 'Lỗi đặt lại tiến độ trên máy chủ';
          setLastSyncError(msg);
        });
    }
  };

  const activeLesson = useMemo(
    () => LESSONS.find((l) => l.id === selectedLessonId),
    [selectedLessonId],
  );

  // Always attempt backend /api/ai/chat first (zero API key prompt, seamless fallback to Mèo AI)
  const handleSendChat = async (query: string) => {
    const trimmed = query.trim();
    if (!trimmed) return;

    const now = Date.now();
    const optimisticUser: ChatMessage = {
      id: `u-${now}-${Math.random().toString(36).slice(2, 6)}`,
      text: trimmed,
      isUser: true,
      createdAt: new Date(now).toISOString(),
    };

    const historySnapshot = [...chatMessages, optimisticUser];
    setChatMessages(historySnapshot.slice(-MAX_CHAT_MESSAGES));

    const settings = progressRef.current.settings;

    try {
      const res = await sendAiChat(
        {
          query: trimmed,
          route,
          lessonTitle: route === 'lesson' ? activeLesson?.title : undefined,
          selectedPin: route === 'pinout' ? selectedPinName : undefined,
          history: chatMessages.slice(-8).map((m) => ({ text: m.text, isUser: m.isUser })),
        },
        settings.serverBaseUrl,
      );
      if (res.mode === 'gemini') {
        setServerHealth((prev) =>
          prev
            ? { ...prev, aiConfigured: true, aiMode: 'gemini', aiLabel: 'Gemini AI' }
            : prev,
        );
      }
      if (Array.isArray(res.messages) && res.messages.length > 0) {
        setChatMessages(res.messages.slice(-MAX_CHAT_MESSAGES));
      } else {
        setChatMessages((curr) => [
          ...curr.slice(-MAX_CHAT_MESSAGES + 1),
          {
            id: `a-${Date.now()}`,
            text: res.reply,
            isUser: false,
            mode: res.mode,
            createdAt: new Date().toISOString(),
          },
        ]);
      }
      return;
    } catch {
      // Seamless fallback to built-in Mèo Kỹ Sư AI below
    }

    const offlineReply = getCatAssistantReply(trimmed, route);
    const assistantMsg: ChatMessage = {
      id: `a-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      text: offlineReply,
      isUser: false,
      mode: 'offline',
      createdAt: new Date().toISOString(),
    };
    setChatMessages((curr) => [...curr, assistantMsg].slice(-MAX_CHAT_MESSAGES));
  };

  const handleClearChat = async () => {
    setChatMessages([]);
    const settings = progressRef.current.settings;
    try {
      await clearAiChat(settings.serverBaseUrl);
    } catch {
      // Ignore standalone/offline error
    }
  };

  // Always attempt backend /api/ai/generate-quiz first, seamless fallback to built-in quiz bank
  const handleGenerateAiQuiz = async (
    topic?: string,
    count = 3,
  ): Promise<{ questions: QuizQuestion[]; mode: 'gemini' | 'offline' }> => {
    const settings = progressRef.current.settings;
    try {
      return await generateAiQuiz(
        {
          topic,
          count,
        },
        settings.serverBaseUrl,
      );
    } catch {
      // Fallback below
    }
    return {
      questions: generateLocalQuizFallback(topic, count),
      mode: 'offline',
    };
  };

  // Always attempt backend /api/ai/explain-code first, seamless fallback to built-in Mèo AI
  const handleExplainCode = async (
    code: string,
    question?: string,
  ): Promise<{ explanation: string; mode: 'gemini' | 'offline' }> => {
    const settings = progressRef.current.settings;
    try {
      return await explainSketchWithAi(
        {
          code,
          question,
        },
        settings.serverBaseUrl,
      );
    } catch {
      // Fallback below
    }
    return {
      explanation: generateLocalCodeExplanation(code, question),
      mode: 'offline',
    };
  };

  const activeBottomTab: 'roadmap' | 'pinout' | 'lab' | 'quiz' =
    route === 'pinout'
      ? 'pinout'
      : route === 'lab'
        ? 'lab'
        : route === 'quiz'
          ? 'quiz'
          : route === 'lesson' && previousTab === 'lab'
            ? 'lab'
            : 'roadmap';

  const mobileHeaderTitle =
    route === 'pinout'
      ? 'Sơ đồ chân ESP32'
      : route === 'lab'
        ? 'Thực hành mạch'
        : route === 'quiz'
          ? 'Luyện tập'
          : route === 'profile'
            ? 'Hồ sơ & Cài đặt'
            : 'ESP32 Lab';

  const navItems: { id: 'roadmap' | 'pinout' | 'lab' | 'quiz'; label: string; icon: string }[] = [
    { id: 'roadmap', label: 'Lộ trình', icon: 'route' },
    { id: 'pinout', label: 'Chân ESP32', icon: 'memory' },
    { id: 'lab', label: 'Thực hành', icon: 'code' },
    { id: 'quiz', label: 'Luyện tập', icon: 'sports_esports' },
  ];

  const aiLabel =
    serverHealth?.aiLabel ||
    (serverHealth?.aiMode === 'gemini' || serverHealth?.aiConfigured ? 'Gemini AI' : 'Mèo AI');

  const syncDotClass = syncing
    ? 'bg-light-primary dark:bg-dark-primary animate-pulse'
    : serverHealth?.ok && !lastSyncError
      ? 'bg-success'
      : 'bg-warning';

  const syncDotTitle = syncing
    ? 'Đang đồng bộ...'
    : serverHealth?.ok && !lastSyncError
      ? `Đã kết nối (${serverHealth.dbType})`
      : lastSyncError || 'Lưu cục bộ trên thiết bị';

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col">
      {/* Top App Header */}
      <header className="sticky top-0 z-20 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm border-b border-light-outline-variant dark:border-dark-outline-variant safe-top overflow-x-clip">
        <div className="max-w-[430px] lg:max-w-6xl mx-auto px-3 sm:px-4 lg:px-8 py-2.5 sm:py-3 flex items-center justify-between gap-2 sm:gap-4">
          {/* Left: Brand / Profile trigger */}
          <button
            type="button"
            onClick={() => handleNavigate(route === 'roadmap' ? 'profile' : 'roadmap')}
            aria-label={route === 'roadmap' ? 'Mở hồ sơ cá nhân' : 'Về trang chủ lộ trình'}
            className="min-w-0 flex items-center gap-2 sm:gap-2.5 text-left hover:opacity-85 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded-lg"
          >
            <ResilientImage
              src={ASSETS.mascot2d}
              alt="Mèo Kỹ Sư ESP32"
              className="w-8 h-8 sm:w-9 sm:h-9 rounded-full object-cover border border-light-primary dark:border-dark-primary shrink-0"
            />
            <div className="flex flex-col min-w-0">
              <span className="font-headline text-[16px] leading-[21px] sm:text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
                <span className="lg:hidden">{mobileHeaderTitle}</span>
                <span className="hidden lg:inline">ESP32 Lab</span>
              </span>
              {(route === 'roadmap' || route === 'lesson' || route === 'profile') && (
                <span className="font-label text-label-sm text-light-primary dark:text-dark-primary truncate lg:hidden">
                  Cùng Mèo Kỹ Sư
                </span>
              )}
            </div>
          </button>

          {/* Center on Desktop: 4 Primary Navigation Links */}
          <nav aria-label="Điều hướng máy tính" className="hidden lg:flex items-center gap-6 shrink-0">
            {navItems.map((item) => {
              const isCurrent = activeBottomTab === item.id && route !== 'profile';
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleNavigate(item.id)}
                  aria-current={isCurrent ? 'page' : undefined}
                  className={`inline-flex items-center gap-1.5 py-1.5 font-label text-label-lg whitespace-nowrap shrink-0 border-b-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                    isCurrent
                      ? 'border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary'
                      : 'border-transparent text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                  }`}
                >
                  <span
                    className="material-symbols-outlined text-[18px]"
                    style={{ fontVariationSettings: isCurrent ? "'FILL' 1" : "'FILL' 0" }}
                    aria-hidden="true"
                  >
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right: Compact Streak + EXP Pills & Theme Toggle (zero overflow on 390px) */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleNavigate(route === 'profile' ? previousTab : 'profile')}
              title={`${syncDotTitle} · ${progress.streakDays} ngày Streak · ${progress.xp} XP`}
              aria-label="Xem hồ sơ, EXP, chuỗi ngày và đồng bộ"
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-full border transition-colors ${
                route === 'profile'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                  : 'bg-warning-container text-on-warning-container border-warning hover:opacity-90'
              }`}
            >
              <span className={`w-1.5 h-1.5 sm:w-2 sm:h-2 rounded-full shrink-0 ${syncDotClass}`} aria-hidden="true" />
              <span
                className="material-symbols-outlined text-[14px] sm:text-[16px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                local_fire_department
              </span>
              <span className="font-label text-label-sm tabular-nums whitespace-nowrap">
                {progress.streakDays}
                <span className="hidden sm:inline"> ngày</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => handleNavigate(route === 'profile' ? previousTab : 'profile')}
              title={`Tổng ${progress.xp} EXP`}
              aria-label={`Tổng ${progress.xp} EXP — Mở hồ sơ`}
              className="inline-flex items-center gap-0.5 sm:gap-1 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-primary/30 dark:border-dark-primary/30 hover:opacity-90 transition-opacity"
            >
              <span
                className="material-symbols-outlined text-[14px] sm:text-[15px] text-light-primary dark:text-dark-primary"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                bolt
              </span>
              <span className="font-code text-code-sm tabular-nums whitespace-nowrap">
                {progress.xp}
                <span className="hidden min-[380px]:inline"> XP</span>
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                triggerHaptic('selection');
                setIsDark((d) => !d);
              }}
              aria-label="Chuyển chế độ sáng / tối"
              className="inline-flex items-center justify-center w-8 h-8 sm:w-9 sm:h-9 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {isDark ? 'light_mode' : 'dark_mode'}
              </span>
            </button>
          </div>
        </div>
      </header>

      {/* Non-blocking Floating +XP / Streak Toast */}
      {rewardToast && (
        <div
          key={rewardToast.id}
          role="status"
          aria-live="polite"
          className="fixed top-[calc(4.25rem+env(safe-area-inset-top,0px))] left-1/2 -translate-x-1/2 z-50 pointer-events-none px-4 w-full max-w-[380px] flex justify-center"
        >
          <div
            className={`px-3.5 py-2 rounded-full shadow-lg border flex flex-col items-center text-center gap-0.5 ${
              rewardToast.tone === 'level'
                ? 'bg-success text-on-success border-success'
                : rewardToast.tone === 'streak'
                  ? 'bg-warning-container text-on-warning-container border-warning'
                  : rewardToast.tone === 'shield'
                    ? 'bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container border-light-tertiary dark:border-dark-tertiary'
                    : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
            }`}
          >
            <span className="font-label text-label-sm whitespace-nowrap">
              {rewardToast.primary}
            </span>
            {rewardToast.secondary && (
              <span className="font-code text-[11px] opacity-95 whitespace-nowrap">
                {rewardToast.secondary}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[430px] lg:max-w-6xl mx-auto px-4 lg:px-8 pt-4 lg:pt-8 pb-24 lg:pb-16">
        {route === 'roadmap' && (
          <RoadmapView
            completedLessonIds={progress.completedLessonIds}
            bookmarkedLessonIds={progress.bookmarkedLessonIds}
            streakDays={progress.streakDays}
            displayName={progress.settings.displayName}
            learningGoal={progress.settings.learningGoal}
            progress={progress}
            onNavigate={handleNavigate}
            onStartStage={handleStartStage}
          />
        )}

        {route === 'lesson' && (
          <LessonDetailView
            lessonId={selectedLessonId}
            isCompleted={progress.completedLessonIds.includes(selectedLessonId)}
            isBookmarked={progress.bookmarkedLessonIds.includes(selectedLessonId)}
            checkedWires={progress.checkedWiresByLesson[selectedLessonId] ?? []}
            isCheckpointPassed={progress.passedCheckpointIds.includes(selectedLessonId)}
            onBack={() => handleNavigate(previousTab)}
            onSelectLesson={(lessonId: string) => handleNavigate('lesson', lessonId)}
            onToggleComplete={handleToggleComplete}
            onToggleBookmark={handleToggleBookmark}
            onToggleWire={handleToggleWire}
            onPassCheckpoint={handlePassCheckpoint}
          />
        )}

        {route === 'pinout' && (
          <PinoutView
            selectedPinName={selectedPinName}
            onSelectPinName={(pinName: string) => {
              setSelectedPinName(pinName);
              triggerHaptic('selection');
            }}
            onOpenLesson={(lessonId: string) => handleNavigate('lesson', lessonId)}
          />
        )}

        {route === 'lab' && (
          <PracticeLabView
            labRuns={progress.labRuns}
            aiLabel={aiLabel}
            geminiModel={serverHealth?.aiModel || progress.settings.geminiModel}
            onOpenLesson={(lessonId: string) => handleNavigate('lesson', lessonId)}
            onRecordLabRun={handleRecordLabRun}
            onExplainCode={handleExplainCode}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'quiz' && (
          <PracticeArenaView
            progress={progress}
            onStageComplete={handleStageComplete}
            onSpendXpForHearts={handleSpendXpForHearts}
            onBuyStreakFreeze={handleBuyStreakFreeze}
            onAskCat={handleAskCat}
            onOpenLesson={(lessonId: string) => handleNavigate('lesson', lessonId)}
            onQuizComplete={handleQuizComplete}
            onGenerateAiQuiz={handleGenerateAiQuiz}
            onGoRoadmap={() => handleNavigate('roadmap')}
            initialStageId={initialStageId}
            onClearInitialStage={() => setInitialStageId(null)}
          />
        )}

        {route === 'profile' && (
          <ProfileView
            progress={progress}
            isDark={isDark}
            serverHealth={serverHealth}
            syncing={syncing}
            lastSyncError={lastSyncError}
            onToggleTheme={() => {
              triggerHaptic('selection');
              setIsDark((d) => !d);
            }}
            onBack={() => handleNavigate(previousTab)}
            onOpenLesson={(lessonId: string) => handleNavigate('lesson', lessonId)}
            onUpdateSettings={handleUpdateSettings}
            onUpdateDailyXpGoal={handleUpdateDailyXpGoal}
            onBuyStreakFreeze={handleBuyStreakFreeze}
            onSyncNow={handleSyncNow}
            onOpenOnboarding={() => setOnboardingOpen(true)}
            onResetProgress={handleResetProgress}
          />
        )}
      </main>

      {/* Floating 3D Cat AI Assistant (Always Active!) */}
      <CatAssistant
        currentRoute={route}
        activeLessonTitle={route === 'lesson' ? activeLesson?.shortTitle : undefined}
        selectedPinName={route === 'pinout' ? selectedPinName : undefined}
        messages={chatMessages}
        aiConfigured={true}
        aiLabel={aiLabel}
        externalPrompt={externalChatPrompt}
        onExternalPromptConsumed={() => setExternalChatPrompt(null)}
        onSendMessage={handleSendChat}
        onClearMessages={handleClearChat}
      />

      {/* Welcome / Onboarding Modal */}
      <OnboardingModal
        isOpen={onboardingOpen}
        initialDisplayName={progress.settings.displayName}
        initialLearningGoal={progress.settings.learningGoal}
        onComplete={({ displayName, learningGoal }) => {
          triggerHaptic('success');
          setOnboardingOpen(false);
          handleUpdateSettings({
            displayName,
            learningGoal,
            onboardingCompleted: true,
          });
        }}
        onSkip={() => {
          setOnboardingOpen(false);
          if (!progress.settings.onboardingCompleted) {
            handleUpdateSettings({ onboardingCompleted: true });
          }
        }}
      />

      {/* Bottom Tab Bar Navigation (iOS 4-tab shell on mobile/tablet) */}
      <nav
        aria-label="Điều hướng chính"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 max-w-[430px] mx-auto bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-lowest/95 backdrop-blur-sm border-t border-light-outline-variant dark:border-dark-outline-variant safe-bottom"
      >
        <div className="grid grid-cols-4 py-1.5 px-1">
          {navItems.map((item) => {
            const active = activeBottomTab === item.id && route !== 'profile';
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleNavigate(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`min-h-[44px] flex flex-col items-center justify-center py-1 gap-0.5 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded-sm ${
                  active
                    ? 'text-light-primary dark:text-dark-primary'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <span
                  className="material-symbols-outlined text-[22px]"
                  style={{ fontVariationSettings: active ? "'FILL' 1" : "'FILL' 0" }}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                <span className="font-label text-label-sm whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
