import { useMemo, useState } from 'react';
import {
  ASSETS,
  CHAPTERS,
  LESSONS,
  PRACTICE_STAGES,
  type AppRoute,
  type LearningGoal,
  type Lesson,
  type PersistedProgress,
} from '../data/esp32Data';
import {
  getEffectiveDailyXp,
  getLast7DaysCalendar,
  getLevelInfo,
  getNextActiveStage,
} from '../lib/gamification';
import { ResilientImage } from './MascotImage';

export interface RoadmapViewProps {
  completedLessonIds: string[];
  bookmarkedLessonIds: string[];
  streakDays: number;
  displayName: string;
  learningGoal: LearningGoal;
  progress: PersistedProgress;
  onNavigate: (route: AppRoute, lessonId?: string) => void;
  onStartStage: (stageId?: string) => void;
}

type LessonStatusFilter = 'all' | 'pending' | 'done' | 'bookmarked';

const GOAL_META: Record<LearningGoal, { label: string; icon: string }> = {
  basics: { label: 'GPIO & Điện áp 3.3V', icon: 'bolt' },
  sensors: { label: 'Cảm biến & Giao tiếp Bus', icon: 'sensors' },
  iot: { label: 'IoT · Wi-Fi & MQTT', icon: 'wifi' },
};

const STATUS_FILTERS: { id: LessonStatusFilter; label: string }[] = [
  { id: 'all', label: 'Tất cả' },
  { id: 'pending', label: 'Chưa học' },
  { id: 'done', label: 'Đã xong' },
  { id: 'bookmarked', label: 'Đã lưu' },
];

function getEngineerLevel(completedCount: number): {
  title: string;
  icon: string;
  badgeClass: string;
} {
  if (completedCount >= 9) {
    return {
      title: 'Chuyên gia ESP32',
      icon: 'workspace_premium',
      badgeClass:
        'bg-success-container text-on-success-container border border-success/40',
    };
  }
  if (completedCount >= 4) {
    return {
      title: 'Kỹ sư Phần cứng',
      icon: 'engineering',
      badgeClass:
        'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-primary/30 dark:border-dark-primary/30',
    };
  }
  return {
    title: 'Kỹ sư Tập sự',
    icon: 'school',
    badgeClass:
      'bg-warning-container text-on-warning-container border border-warning/40',
  };
}

export function RoadmapView({
  completedLessonIds,
  bookmarkedLessonIds,
  streakDays,
  displayName,
  learningGoal,
  progress,
  onNavigate,
  onStartStage,
}: RoadmapViewProps) {
  const completedSet = useMemo(() => new Set(completedLessonIds), [completedLessonIds]);
  const bookmarkedSet = useMemo(() => new Set(bookmarkedLessonIds), [bookmarkedLessonIds]);

  const totalLessons = LESSONS.length;
  const completedCount = useMemo(
    () => LESSONS.filter((l) => completedSet.has(l.id)).length,
    [completedSet],
  );
  const progressPct = totalLessons > 0 ? Math.round((completedCount / totalLessons) * 100) : 0;
  const allDone = completedCount >= totalLessons;

  const activeLesson = useMemo<Lesson>(
    () => LESSONS.find((l) => !completedSet.has(l.id)) || LESSONS[LESSONS.length - 1],
    [completedSet],
  );

  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>(() => ({
    [`chapter-${activeLesson.chapterNumber}`]: true,
  }));
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<LessonStatusFilter>('all');

  const engineerLevel = getEngineerLevel(completedCount);
  const goalMeta = GOAL_META[learningGoal] || GOAL_META.basics;
  const safeName = displayName.trim() || 'Bạn mới';

  const levelInfo = useMemo(() => getLevelInfo(progress.xp), [progress.xp]);
  const todayXp = useMemo(() => getEffectiveDailyXp(progress), [progress]);
  const dailyGoal = Math.max(1, progress.dailyXpGoal || 50);
  const dailyXpPct = Math.min(100, Math.round((todayXp / dailyGoal) * 100));
  const dailyGoalReached = todayXp >= dailyGoal;
  const last7Days = useMemo(
    () => getLast7DaysCalendar(progress.activityDates),
    [progress.activityDates],
  );
  const nextStage = useMemo(
    () => getNextActiveStage(PRACTICE_STAGES, progress.completedStages),
    [progress.completedStages],
  );
  const completedStagesCount = Object.keys(progress.completedStages ?? {}).length;
  const allStagesDone = completedStagesCount >= PRACTICE_STAGES.length;

  const toggleChapter = (chapterId: string) => {
    setExpandedChapters((prev) => ({
      ...prev,
      [chapterId]: !prev[chapterId],
    }));
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isFiltering = normalizedQuery !== '' || statusFilter !== 'all';

  const matchesLesson = (lesson: Lesson): boolean => {
    const isDone = completedSet.has(lesson.id);
    const isBookmarked = bookmarkedSet.has(lesson.id);

    if (statusFilter === 'pending' && isDone) return false;
    if (statusFilter === 'done' && !isDone) return false;
    if (statusFilter === 'bookmarked' && !isBookmarked) return false;

    if (normalizedQuery !== '') {
      const haystack = [
        lesson.title,
        lesson.shortTitle,
        lesson.theoryHeading,
        lesson.simulatorTitle,
        lesson.specs.join(' '),
        `bài ${lesson.lessonNumber}`,
        `chương ${lesson.chapterNumber}`,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    }

    return true;
  };

  const filteredLessonCount = useMemo(
    () => LESSONS.filter(matchesLesson).length,
    [normalizedQuery, statusFilter, completedSet, bookmarkedSet],
  );

  const filterCounts: Record<LessonStatusFilter, number> = {
    all: totalLessons,
    pending: totalLessons - completedCount,
    done: completedCount,
    bookmarked: LESSONS.filter((l) => bookmarkedSet.has(l.id)).length,
  };

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start">
      {/* Left Column on Desktop: Progress Summary, Duolingo Streak/EXP Banner & Quick Access Grid */}
      <div className="flex flex-col gap-5 lg:col-span-5 lg:sticky lg:top-24">
        {/* Progress Summary Card */}
        <section aria-label="Tiến độ học tập">
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-label text-label-sm ${engineerLevel.badgeClass}`}
                  >
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {engineerLevel.icon}
                    </span>
                    <span>{engineerLevel.title}</span>
                  </span>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {goalMeta.icon}
                    </span>
                    <span className="truncate max-w-[165px]">{goalMeta.label}</span>
                  </span>
                </div>

                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                  Xin chào, <strong className="text-light-on-surface dark:text-dark-on-surface">{safeName}</strong>
                </p>

                <div className="flex items-baseline gap-2.5 flex-wrap">
                  <h2 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
                    {completedCount} / {totalLessons} bài
                  </h2>
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container border border-warning/40 font-label text-label-sm tabular-nums">
                    <span
                      className="material-symbols-outlined text-[14px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                      aria-hidden="true"
                    >
                      local_fire_department
                    </span>
                    <span>{streakDays} ngày</span>
                  </span>
                </div>
              </div>

              <ResilientImage
                src={ASSETS.mascot2d}
                alt="Linh vật Mèo Kỹ Sư cầm bo mạch ESP32"
                className="w-16 h-16 rounded-lg object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
              />
            </div>

            {/* Animated Progress Bar */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center gap-2.5">
                <div
                  role="progressbar"
                  aria-label="Phần trăm hoàn thành lộ trình"
                  aria-valuenow={progressPct}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  className="flex-1 h-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden"
                >
                  <div
                    className="h-full bg-light-primary dark:bg-dark-primary rounded-full transition-all duration-500 ease-out"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
                <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums shrink-0">
                  {progressPct}%
                </span>
              </div>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                {allDone
                  ? 'Mèo Kỹ Sư: Xuất sắc! Bạn đã hoàn thành toàn bộ 12 bài ESP32!'
                  : `Mèo Kỹ Sư: Tiếp theo là Chương 0${activeLesson.chapterNumber} — ${activeLesson.shortTitle}.`}
              </p>
            </div>

            {/* Primary CTA */}
            <button
              type="button"
              onClick={() => onNavigate('lesson', activeLesson.id)}
              className="w-full min-h-[46px] inline-flex items-center justify-between gap-3 px-4 py-2.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-primary dark:border-dark-primary hover:bg-light-primary-container dark:hover:opacity-90 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            >
              <span className="flex flex-col items-start min-w-0 text-left">
                <span className="font-label text-label-lg whitespace-nowrap">
                  {allDone ? 'Ôn lại bài đang học' : 'Tiếp tục bài đang học'}
                </span>
                <span className="font-body text-body-sm opacity-90 truncate max-w-full">
                  C{activeLesson.chapterNumber}.{activeLesson.lessonNumber}: {activeLesson.shortTitle}
                </span>
              </span>
              <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
                arrow_forward
              </span>
            </button>
          </article>
        </section>

        {/* Duolingo Daily Streak & EXP Banner Card */}
        <section aria-label="Chuỗi ngày và mục tiêu EXP hằng ngày">
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-primary/50 dark:border-dark-primary/50 rounded-lg p-4 flex flex-col gap-3.5">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container border border-light-tertiary/30 dark:border-dark-tertiary/30 font-label text-label-sm">
                  <span
                    className="material-symbols-outlined text-[14px]"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    bolt
                  </span>
                  <span className="tabular-nums">Lv.{levelInfo.level}</span>
                </span>
                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                  {levelInfo.title}
                </span>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-code text-code-sm tabular-nums">
                  {progress.xp} XP
                </span>
                {progress.streakFreezes > 0 && (
                  <span
                    title={`${progress.streakFreezes} Khiên bảo vệ chuỗi`}
                    className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container-high border border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary font-code text-code-sm tabular-nums"
                  >
                    <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                      shield
                    </span>
                    <span>{progress.streakFreezes}</span>
                  </span>
                )}
              </div>
            </div>

            {/* Daily XP Goal Bar */}
            <div className="flex flex-col gap-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center gap-1">
                  <span>Mục tiêu hôm nay</span>
                  {dailyGoalReached && (
                    <span className="inline-flex items-center gap-0.5 text-success font-code text-code-sm">
                      <span
                        className="material-symbols-outlined text-[14px]"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                        aria-hidden="true"
                      >
                        check_circle
                      </span>
                      Đạt mục tiêu!
                    </span>
                  )}
                </span>
                <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums">
                  {todayXp} / {dailyGoal} XP
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Mục tiêu EXP hằng ngày"
                aria-valuenow={dailyXpPct}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden"
              >
                <div
                  className={`h-full rounded-full transition-all duration-500 ease-out ${
                    dailyGoalReached ? 'bg-success' : 'bg-warning'
                  }`}
                  style={{ width: `${dailyXpPct}%` }}
                />
              </div>
            </div>

            {/* 7-Day Flame Dots Strip */}
            <div className="grid grid-cols-7 gap-1 pt-0.5" aria-label="Chuỗi luyện tập 7 ngày gần nhất">
              {last7Days.map((day) => (
                <div
                  key={day.dateKey}
                  className="flex flex-col items-center gap-1 min-w-0"
                >
                  <span
                    className={`font-label text-[10px] leading-tight ${
                      day.isToday
                        ? 'text-light-primary dark:text-dark-primary font-bold'
                        : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                    }`}
                  >
                    {day.weekdayLabel}
                  </span>
                  <div
                    title={`${day.weekdayLabel} (${day.dateKey})${day.active ? ' · Đã luyện tập' : ''}`}
                    className={`w-7 h-7 rounded-full flex items-center justify-center border transition-colors ${
                      day.active
                        ? 'bg-warning-container border-warning text-on-warning-container'
                        : day.isToday
                          ? 'bg-light-secondary-container/60 dark:bg-dark-secondary-container/50 border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary'
                          : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-outline dark:text-dark-outline'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[15px]"
                      style={{ fontVariationSettings: day.active ? "'FILL' 1" : "'FILL' 0" }}
                      aria-hidden="true"
                    >
                      local_fire_department
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* 1-Tap Next Duolingo Stage CTA */}
            <button
              type="button"
              onClick={() => onStartStage(nextStage.id)}
              className="w-full min-h-[46px] inline-flex items-center justify-between gap-2.5 px-3.5 py-2 rounded-lg bg-warning-container text-on-warning-container border border-warning hover:opacity-95 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-warning"
            >
              <span className="flex items-center gap-2 min-w-0 text-left">
                <span
                  className="material-symbols-outlined text-[20px] shrink-0"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  aria-hidden="true"
                >
                  {nextStage.isBoss ? 'military_tech' : 'sports_esports'}
                </span>
                <span className="flex flex-col min-w-0">
                  <span className="font-label text-label-sm truncate">
                    {allStagesDone ? 'Ôn' : 'Luyện'} Màn {nextStage.stageNumber}: {nextStage.title} (+{nextStage.xpReward} XP)
                  </span>
                  <span className="font-code text-[11px] opacity-85 tabular-nums truncate">
                    Chặng {nextStage.unitNumber} · {completedStagesCount}/{PRACTICE_STAGES.length} màn đã xong
                  </span>
                </span>
              </span>
              <span className="material-symbols-outlined text-[19px] shrink-0" aria-hidden="true">
                play_arrow
              </span>
            </button>
          </article>
        </section>

        {/* Quick Access Grid (4 Tools) */}
        <section aria-label="Công cụ nhanh" className="grid grid-cols-2 gap-3 items-stretch">
          <button
            type="button"
            onClick={() => onNavigate('pinout')}
            className="h-full min-h-[104px] text-left bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col justify-between gap-2.5 hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <div className="flex items-center justify-between w-full gap-2">
              <span className="w-9 h-9 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  memory
                </span>
              </span>
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                38 chân
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Sơ đồ chân ESP32
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Tra cứu GPIO, ADC, PWM
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onStartStage()}
            className="h-full min-h-[104px] text-left bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col justify-between gap-2.5 hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <div className="flex items-center justify-between w-full gap-2">
              <span className="w-9 h-9 rounded-sm bg-warning-container text-on-warning-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  sports_esports
                </span>
              </span>
              <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums">
                12 màn · Duolingo
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Luyện tập từng màn
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Cày EXP, giữ Streak &amp; Boss
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('lab')}
            className="h-full min-h-[104px] text-left bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col justify-between gap-2.5 hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <div className="flex items-center justify-between w-full gap-2">
              <span className="w-9 h-9 rounded-sm bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  science
                </span>
              </span>
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                6 dự án
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Phòng Lab mô phỏng
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Serial Monitor &amp; Code mẫu
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="h-full min-h-[104px] text-left bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col justify-between gap-2.5 hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <div className="flex items-center justify-between w-full gap-2">
              <span className="w-9 h-9 rounded-sm bg-success-container text-on-success-container flex items-center justify-center shrink-0">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  emoji_events
                </span>
              </span>
              <span className="font-code text-code-sm text-success tabular-nums">
                Huy hiệu
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Hồ sơ &amp; Thành tích
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Thành tựu &amp; đồng bộ
              </p>
            </div>
          </button>
        </section>
      </div>

      {/* Right Column on Desktop: Search/Filter & Learning Roadmap Chapters */}
      <section aria-label="Danh sách bài học" className="flex flex-col gap-3.5 lg:col-span-7">
        <div className="flex items-baseline justify-between gap-2">
          <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Lộ trình từng bước
          </h2>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {isFiltering
              ? `Tìm thấy ${filteredLessonCount} / ${totalLessons} bài`
              : `${CHAPTERS.length} chương · ${totalLessons} bài`}
          </span>
        </div>

        {/* Lesson Search & Status Filter Bar */}
        <div className="flex flex-col gap-2.5 bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3">
          <div className="relative flex items-center">
            <span
              className="material-symbols-outlined text-[18px] text-light-on-surface-variant dark:text-dark-on-surface-variant absolute left-3 pointer-events-none"
              aria-hidden="true"
            >
              search
            </span>
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm bài học (vd: PWM, DHT22, I2C, Servo, MQTT)..."
              aria-label="Tìm kiếm bài học"
              className="w-full min-h-[42px] pl-9 pr-9 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-body text-body-sm text-light-on-surface dark:text-dark-on-surface placeholder:text-light-on-surface-variant/70 dark:placeholder:text-dark-on-surface-variant/70 focus:outline-none focus:border-light-primary dark:focus:border-dark-primary focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
            />
            {searchQuery !== '' && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Xóa từ khóa tìm kiếm"
                className="absolute right-2 w-7 h-7 inline-flex items-center justify-center rounded-full text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container dark:hover:bg-dark-surface-container"
              >
                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                  close
                </span>
              </button>
            )}
          </div>

          <div
            role="group"
            aria-label="Lọc trạng thái bài học"
            className="flex flex-wrap items-center gap-1.5"
          >
            {STATUS_FILTERS.map((f) => {
              const pressed = statusFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => setStatusFilter(f.id)}
                  className={`min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-full border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                    pressed
                      ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
                  }`}
                >
                  <span className="font-label text-label-sm whitespace-nowrap">{f.label}</span>
                  <span
                    className={`font-code text-code-sm tabular-nums ${
                      pressed ? 'opacity-90' : 'opacity-70'
                    }`}
                  >
                    {filterCounts[f.id]}
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Empty Filter State */}
        {filteredLessonCount === 0 && (
          <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-6 flex flex-col items-center text-center gap-3">
            <span
              className="material-symbols-outlined text-[32px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
              aria-hidden="true"
            >
              search_off
            </span>
            <div className="flex flex-col gap-1">
              <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Chưa tìm thấy bài học phù hợp
              </p>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Thử đổi từ khóa hoặc chọn lại bộ lọc &ldquo;Tất cả&rdquo;.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setStatusFilter('all');
              }}
              className="min-h-[38px] px-4 py-1.5 rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm hover:opacity-90 transition-opacity"
            >
              Đặt lại bộ lọc
            </button>
          </div>
        )}

        {/* Chapters Accordion List */}
        {CHAPTERS.map((chapter) => {
          const allChapterLessons = LESSONS.filter((l) => chapter.lessonIds.includes(l.id));
          const visibleLessons = allChapterLessons.filter(matchesLesson);

          if (isFiltering && visibleLessons.length === 0) {
            return null;
          }

          const chapterDoneCount = allChapterLessons.filter((l) => completedSet.has(l.id)).length;
          const chapterDone =
            allChapterLessons.length > 0 && chapterDoneCount === allChapterLessons.length;
          const isCurrentChapter = !allDone && chapter.number === activeLesson.chapterNumber;
          const expanded = isFiltering
            ? true
            : Boolean(expandedChapters[chapter.id]);

          return (
            <article
              key={chapter.id}
              className={`rounded-lg p-4 flex flex-col gap-3 border transition-colors ${
                isCurrentChapter
                  ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-light-primary dark:border-dark-primary'
                  : chapterDone
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-light-outline-variant dark:border-dark-outline-variant'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant'
              }`}
            >
              <button
                type="button"
                onClick={() => toggleChapter(chapter.id)}
                aria-expanded={expanded}
                className="w-full text-left flex flex-col gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded-sm"
              >
                <div className="flex items-center justify-between gap-2 w-full flex-wrap">
                  <div className="flex items-center gap-2">
                    <span className="font-code text-code-sm text-light-primary dark:text-dark-primary">
                      CHƯƠNG 0{chapter.number}
                    </span>
                    <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      · {chapterDoneCount}/{allChapterLessons.length} bài
                    </span>
                  </div>

                  <div className="flex items-center gap-2">
                    {chapterDone ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-success-container text-on-success-container">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          check_circle
                        </span>
                        <span className="font-label text-label-sm">Đã xong</span>
                      </span>
                    ) : isCurrentChapter ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          play_circle
                        </span>
                        <span className="font-label text-label-sm">Đang học</span>
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        <span className="font-label text-label-sm">Sẵn sàng</span>
                      </span>
                    )}

                    <span
                      className={`material-symbols-outlined text-light-on-surface-variant dark:text-dark-on-surface-variant text-[20px] transition-transform duration-150 ${
                        expanded ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    >
                      expand_more
                    </span>
                  </div>
                </div>

                <div className="flex flex-col gap-0.5">
                  <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {chapter.title}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                    {chapter.summary}
                  </p>
                </div>
              </button>

              {expanded && (
                <ul className="pt-2.5 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
                  {visibleLessons.map((lesson) => {
                    const isDone = completedSet.has(lesson.id);
                    const isActive = !allDone && lesson.id === activeLesson.id;
                    const isBookmarked = bookmarkedSet.has(lesson.id);

                    return (
                      <li key={lesson.id}>
                        <button
                          type="button"
                          onClick={() => onNavigate('lesson', lesson.id)}
                          className={`w-full min-h-[46px] px-3 py-2 rounded-lg text-left flex items-center justify-between gap-2.5 border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                            isActive
                              ? 'bg-light-secondary-container/50 dark:bg-dark-secondary-container/30 border-light-primary/40 dark:border-dark-primary/40 hover:border-light-primary dark:hover:border-dark-primary'
                              : 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-transparent hover:border-light-outline-variant dark:hover:border-dark-outline-variant'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className={`material-symbols-outlined text-[20px] shrink-0 ${
                                isDone
                                  ? 'text-success'
                                  : isActive
                                    ? 'text-light-primary dark:text-dark-primary'
                                    : 'text-light-outline dark:text-dark-outline'
                              }`}
                              style={{
                                fontVariationSettings:
                                  isDone || isActive ? "'FILL' 1" : "'FILL' 0",
                              }}
                              aria-hidden="true"
                            >
                              {isDone
                                ? 'check_circle'
                                : isActive
                                  ? 'play_circle'
                                  : 'radio_button_unchecked'}
                            </span>

                            <div className="flex flex-col min-w-0">
                              <span className="font-body text-body-sm font-medium text-light-on-surface dark:text-dark-on-surface truncate">
                                Bài {lesson.lessonNumber}: {lesson.title}
                              </span>
                              <div className="flex items-center gap-2 flex-wrap">
                                <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                                  {lesson.specs[0]}
                                </span>
                                {isActive && (
                                  <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                                    · Đang học
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            {isBookmarked && (
                              <span
                                title="Đã lưu bài học"
                                aria-label="Đã lưu bài học"
                                className="material-symbols-outlined text-[16px] text-warning"
                                style={{ fontVariationSettings: "'FILL' 1" }}
                              >
                                bookmark
                              </span>
                            )}
                            <span
                              className={`font-code text-code-sm tabular-nums ${
                                isDone
                                  ? 'text-success'
                                  : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                              }`}
                            >
                              {isDone ? 'Đã xong' : lesson.duration}
                            </span>
                            <span
                              className="material-symbols-outlined text-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant"
                              aria-hidden="true"
                            >
                              chevron_right
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </article>
          );
        })}
      </section>
    </div>
  );
}
