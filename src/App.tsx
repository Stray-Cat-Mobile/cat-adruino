import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CatAssistant } from './components/CatAssistant';
import { DailyQuizView } from './components/DailyQuizView';
import { LessonDetailView } from './components/LessonDetailView';
import { ResilientImage } from './components/MascotImage';
import { OnboardingModal } from './components/OnboardingModal';
import { PinoutView } from './components/PinoutView';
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
  bootstrapSession,
  clearAiChat,
  explainSketchWithAi,
  generateAiQuiz,
  isIosAppProtocol,
  recordLabRunOnServer,
  resetProgressOnServer,
  saveProgressToServer,
  sendAiChat,
  submitQuizAttempt,
  syncThemeToNative,
  triggerHaptic,
  type ProgressPatch,
} from './lib/api';
import type {
  AppRoute,
  ChatMessage,
  LabRunRecord,
  LearningGoal,
  PersistedProgress,
  QuizAttempt,
  QuizQuestion,
  QuizTopic,
  ServerHealth,
  UserSettings,
} from './types/app';

const PROGRESS_STORAGE_KEY = 'esp32lab-progress-v2';
const CHAT_STORAGE_KEY = 'esp32lab-chat-v1';
const THEME_STORAGE_KEY = 'esp32lab-theme';
const MAX_HISTORY_ITEMS = 50;
const MAX_CHAT_MESSAGES = 100;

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

  const normalized: PersistedProgress = {
    completedLessonIds: uniqueStrings(raw.completedLessonIds),
    bookmarkedLessonIds: uniqueStrings(raw.bookmarkedLessonIds),
    checkedWiresByLesson,
    passedCheckpointIds: uniqueStrings(raw.passedCheckpointIds),
    streakDays:
      typeof raw.streakDays === 'number' && Number.isFinite(raw.streakDays)
        ? Math.max(0, Math.floor(raw.streakDays))
        : 0,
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

  const lines = ['**Giải thích nhanh từ Mèo Kỹ Sư (Offline):**', ...highlights];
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
    // Express server deliberately strips customGeminiKey; preserve local key
    customGeminiKey:
      normalizedServer.settings.customGeminiKey || localProgress.settings.customGeminiKey,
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
    aiConfigured: Boolean(settings.customGeminiKey.trim()),
    aiModel: settings.geminiModel || 'gemini-2.5-flash',
    version: 'offline',
  };
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>('roadmap');
  const [previousTab, setPreviousTab] = useState<AppRoute>('roadmap');
  const [selectedLessonId, setSelectedLessonId] = useState<string>('lesson-3');
  const [selectedPinName, setSelectedPinName] = useState<string>('GPIO2');
  const [progress, setProgress] = useState<PersistedProgress>(loadLocalProgress);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(loadLocalChat);
  const [serverHealth, setServerHealth] = useState<ServerHealth | null>(null);
  const [syncing, setSyncing] = useState<boolean>(false);
  const [lastSyncError, setLastSyncError] = useState<string | null>(null);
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

  // Initial session bootstrap
  useEffect(() => {
    if (progressRef.current.settings.syncEnabled) {
      void runBootstrapSync();
    } else {
      setServerHealth(makeOfflineHealth(progressRef.current.settings));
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

  const handleToggleComplete = (lessonId: string) => {
    localMutatedBeforeBootstrapRef.current = true;
    const prevList = progressRef.current.completedLessonIds;
    const exists = prevList.includes(lessonId);
    const nextList = exists
      ? prevList.filter((id) => id !== lessonId)
      : [...prevList, lessonId];
    const nextStreak =
      !exists && progressRef.current.streakDays < 1 ? 1 : progressRef.current.streakDays;

    triggerHaptic(exists ? 'light' : 'success');

    setProgress((prev) => {
      const updated: PersistedProgress = {
        ...prev,
        completedLessonIds: nextList,
        streakDays: nextStreak,
        updatedAt: new Date().toISOString(),
      };
      updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
      return updated;
    });

    void syncPatchToServer({
      completedLessonIds: nextList,
      streakDays: nextStreak,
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
    if (progressRef.current.passedCheckpointIds.includes(lessonId)) {
      return;
    }
    const nextPassed = [...progressRef.current.passedCheckpointIds, lessonId];
    triggerHaptic('success');

    setProgress((prev) => {
      const updated: PersistedProgress = {
        ...prev,
        passedCheckpointIds: nextPassed,
        streakDays: Math.max(prev.streakDays, 1),
        updatedAt: new Date().toISOString(),
      };
      updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
      return updated;
    });

    void syncPatchToServer({
      passedCheckpointIds: nextPassed,
      streakDays: Math.max(progressRef.current.streakDays, 1),
    });
  };

  const handleQuizComplete = (attemptInput: {
    mode: 'daily' | 'topic' | 'timed';
    topic: string;
    score: number;
    total: number;
    durationSeconds: number;
  }) => {
    localMutatedBeforeBootstrapRef.current = true;
    const nowIso = new Date().toISOString();
    const attempt: QuizAttempt = {
      id: `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      mode: attemptInput.mode,
      topic: attemptInput.topic || 'Tổng hợp ESP32',
      score: Math.max(0, attemptInput.score),
      total: Math.max(1, attemptInput.total),
      durationSeconds: Math.max(0, attemptInput.durationSeconds),
      createdAt: nowIso,
    };

    triggerHaptic(attempt.score === attempt.total ? 'success' : 'medium');

    setProgress((prev) => {
      const nextStreak = computeNextStreakDays(prev, nowIso);
      const nextHistory = [attempt, ...prev.quizHistory].slice(0, MAX_HISTORY_ITEMS);
      const updated: PersistedProgress = {
        ...prev,
        quizzesCompleted: prev.quizzesCompleted + 1,
        streakDays: nextStreak,
        quizHistory: nextHistory,
        updatedAt: nowIso,
      };
      updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
      return updated;
    });

    if (progressRef.current.settings.syncEnabled) {
      void submitQuizAttempt(attempt, progressRef.current.settings.serverBaseUrl)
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
    const nowIso = new Date().toISOString();
    const run: LabRunRecord = {
      id: `lab-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      projectId: runInput.projectId,
      projectTitle: runInput.projectTitle,
      pin: runInput.pin,
      createdAt: nowIso,
    };

    triggerHaptic('medium');

    setProgress((prev) => {
      const nextRuns = [run, ...prev.labRuns].slice(0, MAX_HISTORY_ITEMS);
      const updated: PersistedProgress = {
        ...prev,
        labRuns: nextRuns,
        streakDays: Math.max(prev.streakDays, 1),
        updatedAt: nowIso,
      };
      updated.unlockedAchievementIds = computeUnlockedAchievements(updated);
      return updated;
    });

    if (progressRef.current.settings.syncEnabled) {
      void recordLabRunOnServer(run, progressRef.current.settings.serverBaseUrl)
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
      setServerHealth(makeOfflineHealth(nextSettings));
      setLastSyncError(null);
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
            // Keep onboardingCompleted & user settings intact on server too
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
    const shouldCallBackend =
      settings.syncEnabled ||
      isIosAppProtocol() ||
      Boolean(settings.customGeminiKey.trim());

    if (shouldCallBackend) {
      try {
        const res = await sendAiChat(
          {
            query: trimmed,
            route,
            lessonTitle: route === 'lesson' ? activeLesson?.title : undefined,
            selectedPin: route === 'pinout' ? selectedPinName : undefined,
            history: chatMessages.slice(-8).map((m) => ({ text: m.text, isUser: m.isUser })),
            apiKey: settings.customGeminiKey.trim() || undefined,
            model: settings.geminiModel || undefined,
          },
          settings.serverBaseUrl,
        );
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
        // Graceful fallback to local deterministic Cat Assistant below
      }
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
    if (settings.syncEnabled || isIosAppProtocol()) {
      try {
        await clearAiChat(settings.serverBaseUrl);
      } catch {
        // Ignore offline error
      }
    }
  };

  const handleGenerateAiQuiz = async (
    topic?: string,
    count = 3,
  ): Promise<{ questions: QuizQuestion[]; mode: 'gemini' | 'offline' }> => {
    const settings = progressRef.current.settings;
    if (settings.syncEnabled || isIosAppProtocol() || Boolean(settings.customGeminiKey.trim())) {
      try {
        return await generateAiQuiz(
          {
            topic,
            count,
            apiKey: settings.customGeminiKey.trim() || undefined,
            model: settings.geminiModel || undefined,
          },
          settings.serverBaseUrl,
        );
      } catch {
        // Fallback below
      }
    }
    return {
      questions: generateLocalQuizFallback(topic, count),
      mode: 'offline',
    };
  };

  const handleExplainCode = async (
    code: string,
    question?: string,
  ): Promise<{ explanation: string; mode: 'gemini' | 'offline' }> => {
    const settings = progressRef.current.settings;
    if (settings.syncEnabled || isIosAppProtocol() || Boolean(settings.customGeminiKey.trim())) {
      try {
        return await explainSketchWithAi(
          {
            code,
            question,
            apiKey: settings.customGeminiKey.trim() || undefined,
            model: settings.geminiModel || undefined,
          },
          settings.serverBaseUrl,
        );
      } catch {
        // Fallback below
      }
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
          ? 'Trắc nghiệm nhanh'
          : route === 'profile'
            ? 'Hồ sơ & Cài đặt'
            : 'ESP32 Lab';

  const navItems: { id: 'roadmap' | 'pinout' | 'lab' | 'quiz'; label: string; icon: string }[] = [
    { id: 'roadmap', label: 'Lộ trình', icon: 'route' },
    { id: 'pinout', label: 'Chân ESP32', icon: 'memory' },
    { id: 'lab', label: 'Thực hành', icon: 'code' },
    { id: 'quiz', label: 'Trắc nghiệm', icon: 'quiz' },
  ];

  const aiConfigured = Boolean(
    serverHealth?.aiConfigured || progress.settings.customGeminiKey.trim(),
  );

  const syncDotClass = syncing
    ? 'bg-light-primary dark:bg-dark-primary animate-pulse'
    : serverHealth?.ok && !lastSyncError
      ? 'bg-success'
      : 'bg-warning';

  const syncDotTitle = syncing
    ? 'Đang đồng bộ...'
    : serverHealth?.ok && !lastSyncError
      ? `Đã kết nối (${serverHealth.dbType})`
      : lastSyncError || 'Chế độ ngoại tuyến';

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
              <span className="font-headline text-[17px] leading-[22px] sm:text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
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

          {/* Right: Contextual Pill / Streak + Profile Sync Badge + Theme Toggle */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {route === 'pinout' && (
              <span className="lg:hidden font-code text-code-sm px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container tabular-nums whitespace-nowrap">
                3.3V
              </span>
            )}
            {route === 'lab' && (
              <span className="lg:hidden font-code text-code-sm px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container tabular-nums whitespace-nowrap">
                6 dự án
              </span>
            )}
            {route === 'quiz' && (
              <span className="lg:hidden font-code text-code-sm px-1.5 sm:px-2 py-0.5 sm:py-1 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container tabular-nums whitespace-nowrap">
                20 câu
              </span>
            )}

            <button
              type="button"
              onClick={() => handleNavigate(route === 'profile' ? previousTab : 'profile')}
              title={syncDotTitle}
              aria-label="Xem hồ sơ, huy hiệu và đồng bộ"
              className={`inline-flex items-center gap-1 sm:gap-1.5 px-2 sm:px-3 py-1 sm:py-1.5 rounded-full border transition-colors ${
                route === 'profile'
                  ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                  : 'bg-warning-container text-on-warning-container border-warning hover:opacity-90'
              }`}
            >
              <span className={`w-2 h-2 rounded-full shrink-0 ${syncDotClass}`} aria-hidden="true" />
              <span
                className="material-symbols-outlined text-[15px] sm:text-[16px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                local_fire_department
              </span>
              <span className="font-label text-label-sm tabular-nums whitespace-nowrap">
                {progress.streakDays}
                <span className="hidden min-[415px]:inline"> ngày</span>
              </span>
              {progress.unlockedAchievementIds.length > 0 && (
                <span className="hidden sm:inline font-code text-code-sm px-1.5 py-0.5 rounded-full bg-black/10 dark:bg-white/15 tabular-nums">
                  {progress.unlockedAchievementIds.length}★
                </span>
              )}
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

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[430px] lg:max-w-6xl mx-auto px-4 lg:px-8 pt-4 lg:pt-8 pb-24 lg:pb-16">
        {route === 'roadmap' && (
          <RoadmapView
            completedLessonIds={progress.completedLessonIds}
            bookmarkedLessonIds={progress.bookmarkedLessonIds}
            streakDays={progress.streakDays}
            displayName={progress.settings.displayName}
            learningGoal={progress.settings.learningGoal}
            onNavigate={handleNavigate}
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
            customGeminiKey={progress.settings.customGeminiKey}
            geminiModel={progress.settings.geminiModel}
            onOpenLesson={(lessonId: string) => handleNavigate('lesson', lessonId)}
            onRecordLabRun={handleRecordLabRun}
            onExplainCode={handleExplainCode}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'quiz' && (
          <DailyQuizView
            quizHistory={progress.quizHistory}
            customGeminiKey={progress.settings.customGeminiKey}
            geminiModel={progress.settings.geminiModel}
            onQuizComplete={handleQuizComplete}
            onGenerateAiQuiz={handleGenerateAiQuiz}
            onGoRoadmap={() => handleNavigate('roadmap')}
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
            onSyncNow={handleSyncNow}
            onOpenOnboarding={() => setOnboardingOpen(true)}
            onResetProgress={handleResetProgress}
          />
        )}
      </main>

      {/* Floating 3D Cat AI Assistant */}
      <CatAssistant
        currentRoute={route}
        activeLessonTitle={route === 'lesson' ? activeLesson?.shortTitle : undefined}
        selectedPinName={route === 'pinout' ? selectedPinName : undefined}
        messages={chatMessages}
        aiConfigured={aiConfigured}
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
