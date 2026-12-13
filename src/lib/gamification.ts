import type {
  DailyXpGoalOption,
  PersistedProgress,
  PracticeStage,
  StageProgressRecord,
} from '../types/app';

export const STREAK_FREEZE_COST_XP = 100;
export const MAX_STREAK_FREEZES = 5;
export const MAX_ACTIVITY_DATES = 35;
export const DAILY_XP_GOAL_OPTIONS: readonly DailyXpGoalOption[] = [50, 100, 150] as const;

const DATE_KEY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 86_400_000;
const WEEKDAY_LABELS = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'] as const;

export interface LevelThreshold {
  level: number;
  minXp: number;
  title: string;
}

export interface LevelInfo {
  level: number;
  title: string;
  /** Minimum cumulative XP threshold required for the current level. */
  currentLevelXp: number;
  /** Cumulative XP threshold required to reach the next level (equals currentLevelXp at max level). */
  nextLevelXp: number;
  /** Percentage progress (0..100) through the current level. */
  progressPct: number;
  /** Remaining XP needed to reach the next level (0 at max level). */
  xpToNext: number;
  /** True when the learner has reached the highest defined level. */
  isMaxLevel: boolean;
}

export const LEVEL_THRESHOLDS: readonly LevelThreshold[] = [
  { level: 1, minXp: 0, title: 'Tân binh 3.3V' },
  { level: 2, minXp: 80, title: 'Thợ hàn Breadboard' },
  { level: 3, minXp: 180, title: 'Kỹ thuật viên GPIO' },
  { level: 4, minXp: 320, title: 'Chuyên gia PWM & ADC' },
  { level: 5, minXp: 500, title: 'Thợ săn Cảm biến' },
  { level: 6, minXp: 720, title: 'Bậc thầy Bus I2C/SPI' },
  { level: 7, minXp: 980, title: 'Kỹ sư Nhúng ESP32' },
  { level: 8, minXp: 1280, title: 'Chiến binh Wi-Fi IoT' },
  { level: 9, minXp: 1650, title: 'Thủ lĩnh Mạch Thông Minh' },
  { level: 10, minXp: 2100, title: 'Kiến trúc sư Silicon' },
] as const;

export interface StreakUpdateParams {
  currentStreak: number;
  longestStreak: number;
  lastActiveDate: string;
  activityDates: string[];
  streakFreezes: number;
  todayKey: string;
}

export interface StreakUpdateResult {
  streakDays: number;
  longestStreak: number;
  lastActiveDate: string;
  activityDates: string[];
  streakFreezes: number;
  usedFreeze: boolean;
  streakIncreased: boolean;
}

export interface XpAndStreakRewardResult {
  nextProgress: PersistedProgress;
  xpGained: number;
  leveledUp: boolean;
  newLevel: number;
  streakIncreased: boolean;
  usedFreeze: boolean;
}

export interface CalendarDayEntry {
  dateKey: string;
  weekdayLabel: string;
  dayNumber: number;
  active: boolean;
  isToday: boolean;
}

export function getLocalDateKey(date: Date = new Date()): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function parseDateKeyToUtcMs(dateKey: string): number | null {
  if (typeof dateKey !== 'string' || !DATE_KEY_PATTERN.test(dateKey.trim())) {
    return null;
  }
  const [yStr, mStr, dStr] = dateKey.trim().split('-');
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

function sanitizeActivityDates(dates: string[], extraDateKey?: string): string[] {
  const set = new Set<string>();
  if (Array.isArray(dates)) {
    for (const raw of dates) {
      if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (parseDateKeyToUtcMs(trimmed) !== null) {
          set.add(trimmed);
        }
      }
    }
  }
  if (extraDateKey && parseDateKeyToUtcMs(extraDateKey) !== null) {
    set.add(extraDateKey);
  }
  return Array.from(set).sort().slice(-MAX_ACTIVITY_DATES);
}

export function getLevelInfo(xp: number): LevelInfo {
  const safeXp = Number.isFinite(xp) ? Math.max(0, Math.floor(xp)) : 0;

  let currentIdx = 0;
  for (let i = 0; i < LEVEL_THRESHOLDS.length; i += 1) {
    if (safeXp >= LEVEL_THRESHOLDS[i].minXp) {
      currentIdx = i;
    } else {
      break;
    }
  }

  const current = LEVEL_THRESHOLDS[currentIdx];
  const next = LEVEL_THRESHOLDS[currentIdx + 1];

  if (!next) {
    return {
      level: current.level,
      title: current.title,
      currentLevelXp: current.minXp,
      nextLevelXp: current.minXp,
      progressPct: 100,
      xpToNext: 0,
      isMaxLevel: true,
    };
  }

  const span = Math.max(1, next.minXp - current.minXp);
  const earnedInLevel = Math.max(0, safeXp - current.minXp);
  const progressPct = Math.min(100, Math.max(0, Math.round((earnedInLevel / span) * 100)));
  const xpToNext = Math.max(0, next.minXp - safeXp);

  return {
    level: current.level,
    title: current.title,
    currentLevelXp: current.minXp,
    nextLevelXp: next.minXp,
    progressPct,
    xpToNext,
    isMaxLevel: false,
  };
}

export function computeDailyStreakUpdate(params: StreakUpdateParams): StreakUpdateResult {
  const currentStreak = Number.isFinite(params.currentStreak)
    ? Math.max(0, Math.floor(params.currentStreak))
    : 0;
  const prevLongest = Number.isFinite(params.longestStreak)
    ? Math.max(0, Math.floor(params.longestStreak))
    : 0;
  const initialFreezes = Number.isFinite(params.streakFreezes)
    ? Math.max(0, Math.floor(params.streakFreezes))
    : 0;

  const todayKey =
    parseDateKeyToUtcMs(params.todayKey) !== null
      ? params.todayKey.trim()
      : getLocalDateKey();
  const todayMs = parseDateKeyToUtcMs(todayKey)!;
  const lastActiveMs = parseDateKeyToUtcMs(params.lastActiveDate);

  let streakDays = currentStreak;
  let streakFreezes = initialFreezes;
  let usedFreeze = false;
  let streakIncreased = false;
  let nextLastActiveDate = todayKey;

  if (lastActiveMs === null) {
    streakDays = 1;
    streakIncreased = true;
  } else {
    const diffDays = Math.round((todayMs - lastActiveMs) / MS_PER_DAY);
    if (diffDays <= 0) {
      streakDays = Math.max(currentStreak, 1);
      streakIncreased = false;
      nextLastActiveDate = diffDays < 0 ? params.lastActiveDate.trim() : todayKey;
    } else if (diffDays === 1) {
      streakDays = currentStreak + 1;
      streakIncreased = true;
    } else if (diffDays === 2 && initialFreezes > 0) {
      streakFreezes = initialFreezes - 1;
      usedFreeze = true;
      streakDays = currentStreak + 1;
      streakIncreased = true;
    } else {
      streakDays = 1;
      streakIncreased = true;
    }
  }

  const activityDates = sanitizeActivityDates(params.activityDates, todayKey);
  const longestStreak = Math.max(prevLongest, streakDays);

  return {
    streakDays,
    longestStreak,
    lastActiveDate: nextLastActiveDate,
    activityDates,
    streakFreezes,
    usedFreeze,
    streakIncreased,
  };
}

export function getEffectiveDailyXp(
  progress: Pick<PersistedProgress, 'dailyXp' | 'dailyXpDate'>,
  todayKey: string = getLocalDateKey(),
): number {
  const safeDaily = Number.isFinite(progress.dailyXp) ? Math.max(0, Math.floor(progress.dailyXp)) : 0;
  return progress.dailyXpDate === todayKey ? safeDaily : 0;
}

export function applyXpAndStreakReward(
  progress: PersistedProgress,
  xpDelta: number,
  now: Date = new Date(),
): XpAndStreakRewardResult {
  const xpGained = Number.isFinite(xpDelta) ? Math.max(0, Math.floor(xpDelta)) : 0;
  const todayKey = getLocalDateKey(now);

  const prevXp = Number.isFinite(progress.xp) ? Math.max(0, Math.floor(progress.xp)) : 0;
  const prevLevel = getLevelInfo(prevXp).level;
  const nextXp = prevXp + xpGained;
  const newLevel = getLevelInfo(nextXp).level;
  const leveledUp = newLevel > prevLevel;

  const baseDailyXp = getEffectiveDailyXp(
    {
      dailyXp: progress.dailyXp ?? 0,
      dailyXpDate: progress.dailyXpDate ?? '',
    },
    todayKey,
  );
  const nextDailyXp = baseDailyXp + xpGained;
  const nextDailyXpGoal =
    Number.isFinite(progress.dailyXpGoal) && progress.dailyXpGoal > 0
      ? Math.floor(progress.dailyXpGoal)
      : 50;

  const streakResult = computeDailyStreakUpdate({
    currentStreak: progress.streakDays ?? 0,
    longestStreak: progress.longestStreak ?? progress.streakDays ?? 0,
    lastActiveDate: progress.lastActiveDate ?? '',
    activityDates: progress.activityDates ?? [],
    streakFreezes: progress.streakFreezes ?? 1,
    todayKey,
  });

  const nextProgress: PersistedProgress = {
    ...progress,
    xp: nextXp,
    dailyXp: nextDailyXp,
    dailyXpGoal: nextDailyXpGoal,
    dailyXpDate: todayKey,
    streakDays: streakResult.streakDays,
    longestStreak: streakResult.longestStreak,
    lastActiveDate: streakResult.lastActiveDate,
    activityDates: streakResult.activityDates,
    streakFreezes: streakResult.streakFreezes,
    completedStages: progress.completedStages ?? {},
    updatedAt: now.toISOString(),
  };

  return {
    nextProgress,
    xpGained,
    leveledUp,
    newLevel,
    streakIncreased: streakResult.streakIncreased,
    usedFreeze: streakResult.usedFreeze,
  };
}

export function getLast7DaysCalendar(
  activityDates: string[],
  todayKey: string = getLocalDateKey(),
): CalendarDayEntry[] {
  const validTodayKey =
    parseDateKeyToUtcMs(todayKey) !== null ? todayKey.trim() : getLocalDateKey();
  const baseUtcMs = parseDateKeyToUtcMs(validTodayKey)!;
  const activeSet = new Set(sanitizeActivityDates(activityDates));

  const entries: CalendarDayEntry[] = [];
  for (let offset = -6; offset <= 0; offset += 1) {
    const dt = new Date(baseUtcMs + offset * MS_PER_DAY);
    const year = dt.getUTCFullYear();
    const month = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const day = String(dt.getUTCDate()).padStart(2, '0');
    const dateKey = `${year}-${month}-${day}`;
    entries.push({
      dateKey,
      weekdayLabel: WEEKDAY_LABELS[dt.getUTCDay()],
      dayNumber: dt.getUTCDate(),
      active: activeSet.has(dateKey),
      isToday: offset === 0,
    });
  }

  return entries;
}

export function isStageUnlocked(
  stageNumber: number,
  completedStages: Record<string, StageProgressRecord>,
): boolean {
  if (!Number.isFinite(stageNumber) || stageNumber <= 1) {
    return true;
  }
  const prevStageId = `stage-${Math.floor(stageNumber) - 1}`;
  const currentStageId = `stage-${Math.floor(stageNumber)}`;
  return Boolean(completedStages?.[prevStageId] || completedStages?.[currentStageId]);
}

export function getNextActiveStage(
  stages: PracticeStage[],
  completedStages: Record<string, StageProgressRecord>,
): PracticeStage {
  const ordered = [...stages].sort((a, b) => a.stageNumber - b.stageNumber);
  const nextPending = ordered.find((stage) => !completedStages?.[stage.id]);
  return nextPending ?? ordered[ordered.length - 1];
}

export function calculateStageStars(
  accuracyPct: number,
  heartsLeft: number,
  maxHearts: number,
): 1 | 2 | 3 {
  const safeAccuracy = Number.isFinite(accuracyPct) ? accuracyPct : 0;
  if (safeAccuracy >= 95 || (maxHearts > 0 && heartsLeft >= maxHearts)) {
    return 3;
  }
  if (safeAccuracy >= 75) {
    return 2;
  }
  return 1;
}
