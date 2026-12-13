import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ACHIEVEMENTS,
  ASSETS,
  LESSONS,
  type LearningGoal,
  type PersistedProgress,
  type ServerHealth,
  type UserSettings,
} from '../data/esp32Data';
import { ResilientImage } from './MascotImage';

export interface ProfileViewProps {
  progress: PersistedProgress;
  isDark: boolean;
  serverHealth: ServerHealth | null;
  syncing: boolean;
  lastSyncError: string | null;
  onToggleTheme: () => void;
  onBack: () => void;
  onOpenLesson: (lessonId: string) => void;
  onUpdateSettings: (patch: Partial<UserSettings>) => void;
  onSyncNow: () => Promise<void>;
  onOpenOnboarding: () => void;
  onResetProgress: (resetAll?: boolean) => void;
}

const LEARNING_GOALS: { id: LearningGoal; label: string; desc: string }[] = [
  { id: 'basics', label: 'Nền tảng GPIO', desc: '3.3V, LED, Nút bấm' },
  { id: 'sensors', label: 'Cảm biến & PWM', desc: 'ADC1, DHT22, OLED' },
  { id: 'iot', label: 'IoT & Wi-Fi/MQTT', desc: 'WebServer, Servo, MQTT' },
];

function formatDateTime(iso?: string): string {
  if (!iso) return 'Chưa đồng bộ';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Vừa xong';
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
}

function getEngineerLevel(completedCount: number): string {
  if (completedCount >= 10) return 'Chuyên gia ESP32';
  if (completedCount >= 4) return 'Kỹ sư Phần cứng';
  return 'Kỹ sư Tập sự';
}

function getDbLabel(health: ServerHealth | null): string {
  if (!health || health.dbType === 'offline') return 'Lưu cục bộ (Offline)';
  if (health.dbType === 'mongodb') return 'MongoDB Database';
  return 'Express Server (JSON Store)';
}

export function ProfileView({
  progress,
  isDark,
  serverHealth,
  syncing,
  lastSyncError,
  onToggleTheme,
  onBack,
  onOpenLesson,
  onUpdateSettings,
  onSyncNow,
  onOpenOnboarding,
  onResetProgress,
}: ProfileViewProps) {
  const { settings } = progress;

  // Inline displayName editing
  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(settings.displayName);

  // Saved lessons & quiz history tab
  const [archiveTab, setArchiveTab] = useState<'bookmarks' | 'quizHistory'>('bookmarks');

  // Collapsible Server & Gemini AI config
  const [aiConfigOpen, setAiConfigOpen] = useState(false);
  const [serverUrlDraft, setServerUrlDraft] = useState(settings.serverBaseUrl);
  const [geminiKeyDraft, setGeminiKeyDraft] = useState(settings.customGeminiKey);
  const [geminiModelDraft, setGeminiModelDraft] = useState(
    settings.geminiModel === 'gemini-2.5-pro' ? 'gemini-2.5-pro' : 'gemini-2.5-flash',
  );
  const [showKey, setShowKey] = useState(false);
  const [configSavedNotice, setConfigSavedNotice] = useState(false);

  // Two-step inline reset confirmation (no window.confirm)
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);

  useEffect(() => {
    setNameDraft(settings.displayName);
  }, [settings.displayName]);

  useEffect(() => {
    setServerUrlDraft(settings.serverBaseUrl);
    setGeminiKeyDraft(settings.customGeminiKey);
    setGeminiModelDraft(
      settings.geminiModel === 'gemini-2.5-pro' ? 'gemini-2.5-pro' : 'gemini-2.5-flash',
    );
  }, [settings.serverBaseUrl, settings.customGeminiKey, settings.geminiModel]);

  const bookmarkedLessons = useMemo(
    () => LESSONS.filter((l) => progress.bookmarkedLessonIds.includes(l.id)),
    [progress.bookmarkedLessonIds],
  );

  const completedCount = progress.completedLessonIds.length;
  const progressPct = Math.round((completedCount / LESSONS.length) * 100);
  const engineerLevel = getEngineerLevel(completedCount);

  const quizAccuracyPct = useMemo(() => {
    const totalCorrect = progress.quizHistory.reduce((sum, item) => sum + item.score, 0);
    const totalQuestions = progress.quizHistory.reduce((sum, item) => sum + item.total, 0);
    return totalQuestions > 0 ? Math.round((totalCorrect / totalQuestions) * 100) : 0;
  }, [progress.quizHistory]);

  const unlockedSet = useMemo(
    () => new Set(progress.unlockedAchievementIds),
    [progress.unlockedAchievementIds],
  );

  const handleSaveName = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = nameDraft.trim();
    if (trimmed) {
      onUpdateSettings({ displayName: trimmed });
    } else {
      setNameDraft(settings.displayName);
    }
    setEditingName(false);
  };

  const handleSaveAiConfig = (e: FormEvent) => {
    e.preventDefault();
    onUpdateSettings({
      serverBaseUrl: serverUrlDraft.trim(),
      customGeminiKey: geminiKeyDraft.trim(),
      geminiModel: geminiModelDraft,
    });
    setConfigSavedNotice(true);
    window.setTimeout(() => setConfigSavedNotice(false), 2000);
  };

  const handleExportJson = () => {
    const safeExport: PersistedProgress = {
      ...progress,
      settings: {
        ...progress.settings,
        customGeminiKey: '',
      },
    };
    const blob = new Blob([JSON.stringify(safeExport, null, 2)], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateStamp = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `esp32lab-progress-${dateStamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.setTimeout(() => URL.revokeObjectURL(url), 500);
  };

  const aiReady = Boolean(serverHealth?.aiConfigured || settings.customGeminiKey.trim());
  const activeModelLabel = settings.customGeminiKey.trim()
    ? settings.geminiModel || 'gemini-2.5-flash'
    : serverHealth?.aiModel || settings.geminiModel || 'gemini-2.5-flash';

  return (
    <div className="flex flex-col gap-5 lg:max-w-3xl lg:mx-auto w-full">
      {/* Header with Back Button + Title */}
      <header className="flex items-center justify-between gap-3 pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <div className="flex flex-col min-w-0">
            <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              HỒ SƠ & CÀI ĐẶT
            </span>
            <h1 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
              {settings.displayName}
            </h1>
          </div>
        </div>

        <span className="font-code text-code-sm px-2.5 py-1 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container shrink-0">
          {engineerLevel}
        </span>
      </header>

      {/* Editable Learner Card */}
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
        <div className="flex items-start gap-4">
          <ResilientImage
            src={ASSETS.mascot2d}
            alt="Ảnh đại diện Mèo Kỹ Sư"
            className="w-16 h-16 rounded-full object-cover border-2 border-light-primary dark:border-dark-primary shrink-0"
          />

          <div className="flex-1 min-w-0 flex flex-col gap-1.5">
            {editingName ? (
              <form onSubmit={handleSaveName} className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  maxLength={40}
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      setNameDraft(settings.displayName);
                      setEditingName(false);
                    }
                  }}
                  aria-label="Tên hiển thị"
                  autoFocus
                  className="flex-1 min-w-[160px] min-h-[38px] px-3 py-1 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-primary dark:border-dark-primary font-title text-title-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none"
                />
                <button
                  type="submit"
                  aria-label="Lưu tên hiển thị"
                  className="min-h-[38px] px-3 py-1 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary inline-flex items-center gap-1"
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    check
                  </span>
                  <span className="font-label text-label-sm">Lưu</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setNameDraft(settings.displayName);
                    setEditingName(false);
                  }}
                  className="min-h-[38px] px-2.5 py-1 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant font-label text-label-sm"
                >
                  Hủy
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface truncate">
                  {settings.displayName}
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingName(true)}
                  aria-label="Chỉnh sửa tên hiển thị"
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant text-light-primary dark:text-dark-primary hover:border-light-primary dark:hover:border-dark-primary font-label text-label-sm"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    edit
                  </span>
                  <span>Sửa tên</span>
                </button>
              </div>
            )}

            <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              Đã hoàn thành {completedCount} / {LESSONS.length} bài học ({progressPct}%) ·{' '}
              {progress.labRuns.length} lượt chạy Lab
            </p>

            <div className="h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
              <div
                className="h-full bg-light-primary dark:bg-dark-primary rounded-full transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>
        </div>

        {/* Learning Goal Selector */}
        <div className="flex flex-col gap-2 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Mục tiêu học tập ưu tiên
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {LEARNING_GOALS.map((goal) => {
              const selected = settings.learningGoal === goal.id;
              return (
                <button
                  key={goal.id}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => onUpdateSettings({ learningGoal: goal.id })}
                  className={`px-3 py-2 rounded-lg border text-left transition-colors flex flex-col gap-0.5 ${
                    selected
                      ? 'bg-light-secondary-container dark:bg-dark-secondary-container border-light-primary dark:border-dark-primary text-light-on-secondary-container dark:text-dark-on-secondary-container'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary'
                  }`}
                >
                  <span className="font-label text-label-sm">{goal.label}</span>
                  <span className="font-body text-body-sm opacity-80">{goal.desc}</span>
                </button>
              );
            })}
          </div>
        </div>
      </article>

      {/* 4-Card Stats Grid */}
      <section aria-label="Thống kê học tập" className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Chuỗi học
          </span>
          <span className="font-headline text-headline-md text-warning tabular-nums">
            {progress.streakDays} ngày
          </span>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Bài đã xong
          </span>
          <span className="font-headline text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
            {completedCount}/{LESSONS.length}
          </span>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Lượt quiz
          </span>
          <span className="font-headline text-headline-md text-success tabular-nums">
            {progress.quizzesCompleted}
          </span>
        </div>

        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Độ chính xác %
          </span>
          <span className="font-headline text-headline-md text-light-tertiary dark:text-dark-tertiary tabular-nums">
            {quizAccuracyPct}%
          </span>
        </div>
      </section>

      {/* Achievements Section */}
      <section
        aria-label="Huy hiệu Kỹ Sư"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3"
      >
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[20px] text-warning" aria-hidden="true">
              workspace_premium
            </span>
            <span>Huy hiệu Kỹ Sư</span>
          </h3>
          <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums">
            {ACHIEVEMENTS.filter((a) => unlockedSet.has(a.id)).length}/{ACHIEVEMENTS.length} đã mở
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {ACHIEVEMENTS.map((ach) => {
            const unlocked = unlockedSet.has(ach.id);
            return (
              <article
                key={ach.id}
                className={`rounded-lg border p-3 flex items-start gap-3 transition-colors ${
                  unlocked
                    ? 'bg-light-secondary-container/35 dark:bg-dark-secondary-container/30 border-light-primary dark:border-dark-primary'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant opacity-75'
                }`}
              >
                <div
                  className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 border ${
                    unlocked
                      ? 'bg-warning-container border-warning text-on-warning-container'
                      : 'bg-light-surface-container dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {unlocked ? ach.icon : 'lock'}
                  </span>
                </div>

                <div className="flex flex-col gap-1 min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-1.5 flex-wrap">
                    <h4 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface text-pretty">
                      {ach.title}
                    </h4>
                    <span
                      className={`font-code text-[10px] px-1.5 py-0.5 rounded-full shrink-0 ${
                        unlocked
                          ? 'bg-success-container text-on-success-container'
                          : 'bg-light-surface-container dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {unlocked ? 'Đã đạt' : ach.requirementLabel}
                    </span>
                  </div>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                    {ach.description}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Saved Lessons & Recent Quiz History Tabs */}
      <section
        aria-label="Bài học đã lưu và lịch sử quiz"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3"
      >
        <div
          role="tablist"
          aria-label="Kho lưu trữ học tập"
          className="grid grid-cols-2 bg-light-surface-container-low dark:bg-dark-surface-container-low p-1 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant gap-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={archiveTab === 'bookmarks'}
            onClick={() => setArchiveTab('bookmarks')}
            className={`min-h-[38px] px-3 py-1.5 rounded-sm font-label text-label-sm transition-colors ${
              archiveTab === 'bookmarks'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
            }`}
          >
            Bài học đã lưu ({bookmarkedLessons.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={archiveTab === 'quizHistory'}
            onClick={() => setArchiveTab('quizHistory')}
            className={`min-h-[38px] px-3 py-1.5 rounded-sm font-label text-label-sm transition-colors ${
              archiveTab === 'quizHistory'
                ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant'
                : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
            }`}
          >
            Lịch sử Quiz gần đây ({progress.quizHistory.length})
          </button>
        </div>

        {archiveTab === 'bookmarks' ? (
          <div role="tabpanel" aria-label="Bài học đã lưu">
            {bookmarkedLessons.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Chưa có bài học nào được đánh dấu. Nhấn biểu tượng dấu trang trong chi tiết bài học để lưu lại nhé.
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {bookmarkedLessons.map((lesson) => (
                  <li key={lesson.id}>
                    <button
                      type="button"
                      onClick={() => onOpenLesson(lesson.id)}
                      className="w-full min-h-[44px] px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2 text-left hover:border-light-primary dark:hover:border-dark-primary transition-colors"
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                          Bài {lesson.lessonNumber}: {lesson.title}
                        </span>
                        <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                          Chương {lesson.chapterNumber} · {lesson.duration}
                        </span>
                      </div>
                      <span
                        className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary shrink-0"
                        aria-hidden="true"
                      >
                        chevron_right
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        ) : (
          <div role="tabpanel" aria-label="Lịch sử Quiz gần đây">
            {progress.quizHistory.length === 0 ? (
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Chưa có lượt trắc nghiệm nào. Hãy thử làm 1 lượt Quiz ở tab Trắc nghiệm nhé!
              </p>
            ) : (
              <ul className="flex flex-col gap-2">
                {progress.quizHistory.slice(0, 8).map((attempt) => {
                  const pct =
                    attempt.total > 0 ? Math.round((attempt.score / attempt.total) * 100) : 0;
                  return (
                    <li
                      key={attempt.id}
                      className="px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant flex items-center justify-between gap-2"
                    >
                      <div className="flex flex-col min-w-0">
                        <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                          {attempt.topic}
                        </span>
                        <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                          {formatDateTime(attempt.createdAt)} · {attempt.durationSeconds}s
                        </span>
                      </div>
                      <span
                        className={`font-code text-code-sm tabular-nums shrink-0 ${
                          pct === 100
                            ? 'text-success'
                            : pct >= 60
                              ? 'text-light-primary dark:text-dark-primary'
                              : 'text-warning'
                        }`}
                      >
                        {attempt.score}/{attempt.total} ({pct}%)
                      </span>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        )}
      </section>

      {/* System, Server Sync & Gemini AI Settings */}
      <section
        aria-label="Cài đặt Hệ thống, Server và Gemini AI"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4"
      >
        <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
          <span className="material-symbols-outlined text-[20px] text-light-primary dark:text-dark-primary" aria-hidden="true">
            settings
          </span>
          <span>Cài đặt Hệ thống, Server & Gemini AI</span>
        </h3>

        {/* Theme Switch */}
        <div className="flex items-center justify-between gap-3 py-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex flex-col">
            <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
              Giao diện Sáng / Tối
            </span>
            <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              {isDark ? 'Đang dùng giao diện tối (Deep Slate)' : 'Đang dùng giao diện sáng (Ocean Blue)'}
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={isDark}
            onClick={onToggleTheme}
            className={`min-h-[38px] px-3 py-1.5 rounded-full border inline-flex items-center gap-1.5 transition-colors ${
              isDark
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant'
            }`}
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              {isDark ? 'dark_mode' : 'light_mode'}
            </span>
            <span className="font-label text-label-sm">{isDark ? 'Tối' : 'Sáng'}</span>
          </button>
        </div>

        {/* Server & MongoDB Sync Status Card */}
        <div className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3.5 flex flex-col gap-3">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-col gap-1">
              <div className="flex items-center gap-2">
                <span
                  className={`w-2.5 h-2.5 rounded-full shrink-0 ${
                    serverHealth?.dbConnected
                      ? 'bg-success'
                      : serverHealth?.ok
                        ? 'bg-warning'
                        : 'bg-light-outline dark:bg-dark-outline'
                  }`}
                />
                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                  {getDbLabel(serverHealth)}
                </span>
              </div>
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Trạng thái AI: {aiReady ? `Sẵn sàng (${activeModelLabel})` : 'Chế độ Offline'}
              </span>
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                Cập nhật lần cuối: {formatDateTime(progress.updatedAt)}
              </span>
            </div>

            <button
              type="button"
              disabled={syncing}
              onClick={() => void onSyncNow()}
              className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container disabled:opacity-60 transition-colors"
            >
              <span
                className={`material-symbols-outlined text-[18px] ${syncing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              >
                sync
              </span>
              <span className="font-label text-label-sm whitespace-nowrap">
                {syncing ? 'Đang đồng bộ...' : 'Đồng bộ ngay'}
              </span>
            </button>
          </div>

          {lastSyncError && (
            <div
              role="alert"
              className="rounded-sm px-3 py-2 bg-light-error-container dark:bg-dark-error-container border border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container font-body text-body-sm"
            >
              Lỗi đồng bộ: {lastSyncError}
            </div>
          )}

          <div className="flex items-center justify-between gap-3 pt-1 border-t border-light-outline-variant dark:border-dark-outline-variant">
            <div className="flex flex-col">
              <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface">
                Tự động đồng bộ tiến độ lên máy chủ
              </span>
              <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Lưu tiến độ song song vào localStorage & MongoDB/Server
              </span>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.syncEnabled}
              onClick={() => onUpdateSettings({ syncEnabled: !settings.syncEnabled })}
              className={`min-h-[34px] px-3 py-1 rounded-full border font-label text-label-sm transition-colors shrink-0 ${
                settings.syncEnabled
                  ? 'bg-success border-success text-on-success'
                  : 'bg-light-surface-container-lowest dark:bg-dark-surface-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant'
              }`}
            >
              {settings.syncEnabled ? 'Đang bật' : 'Đã tắt'}
            </button>
          </div>
        </div>

        {/* Collapsible Server & Gemini AI Configuration */}
        <div className="border border-light-outline-variant dark:border-dark-outline-variant rounded-lg overflow-hidden">
          <button
            type="button"
            aria-expanded={aiConfigOpen}
            onClick={() => setAiConfigOpen((open) => !open)}
            className="w-full px-3.5 py-3 bg-light-surface-container-low dark:bg-dark-surface-container-low flex items-center justify-between gap-2 text-left hover:bg-light-surface-container dark:hover:bg-dark-surface-container transition-colors"
          >
            <div className="flex flex-col">
              <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Cấu hình Server & Gemini AI nâng cao
              </span>
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {settings.customGeminiKey.trim()
                  ? `Đã nhập API Key riêng · ${settings.geminiModel}`
                  : `Model: ${settings.geminiModel || 'gemini-2.5-flash'}`}
              </span>
            </div>
            <span
              className={`material-symbols-outlined text-[20px] text-light-on-surface-variant dark:text-dark-on-surface-variant transition-transform duration-150 ${
                aiConfigOpen ? 'rotate-180' : ''
              }`}
              aria-hidden="true"
            >
              expand_more
            </span>
          </button>

          {aiConfigOpen && (
            <form onSubmit={handleSaveAiConfig} className="p-3.5 flex flex-col gap-3 border-t border-light-outline-variant dark:border-dark-outline-variant">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Server Base URL (tùy chọn)
                </span>
                <input
                  type="url"
                  value={serverUrlDraft}
                  onChange={(e) => setServerUrlDraft(e.target.value)}
                  placeholder="Để trống để dùng mặc định (/api cùng origin)"
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Custom Gemini API Key (lưu cục bộ trên thiết bị)
                </span>
                <div className="flex items-center gap-2">
                  <input
                    type={showKey ? 'text' : 'password'}
                    autoComplete="off"
                    value={geminiKeyDraft}
                    onChange={(e) => setGeminiKeyDraft(e.target.value)}
                    placeholder="AIza..."
                    className="flex-1 min-h-[40px] px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                  />
                  <button
                    type="button"
                    onClick={() => setShowKey((s) => !s)}
                    aria-label={showKey ? 'Ẩn API Key' : 'Hiện API Key'}
                    className="min-h-[40px] w-10 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant flex items-center justify-center"
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {showKey ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  Mô hình Gemini AI
                </span>
                <select
                  value={geminiModelDraft}
                  onChange={(e) => setGeminiModelDraft(e.target.value)}
                  className="min-h-[40px] px-3 py-1.5 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant font-code text-code-sm text-light-on-surface dark:text-dark-on-surface focus:outline-none focus:border-light-primary dark:focus:border-dark-primary"
                >
                  <option value="gemini-2.5-flash">gemini-2.5-flash (Nhanh & Tối ưu)</option>
                  <option value="gemini-2.5-pro">gemini-2.5-pro (Phân tích chuyên sâu)</option>
                </select>
              </label>

              <div className="flex items-center justify-between gap-2 pt-1">
                <span className="font-body text-body-sm text-success">
                  {configSavedNotice ? 'Đã lưu cấu hình Server & Gemini AI!' : ''}
                </span>
                <button
                  type="submit"
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container font-label text-label-sm transition-colors"
                >
                  Lưu cấu hình AI & Server
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Action Utilities Row */}
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <button
            type="button"
            onClick={onOpenOnboarding}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary font-label text-label-sm transition-colors"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              waving_hand
            </span>
            <span>Xem lại hướng dẫn bắt đầu</span>
          </button>

          <button
            type="button"
            onClick={handleExportJson}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-primary dark:text-dark-primary hover:border-light-primary dark:hover:border-dark-primary font-label text-label-sm transition-colors"
          >
            <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
              download
            </span>
            <span>Xuất dữ liệu JSON</span>
          </button>

          {!confirmResetOpen && (
            <button
              type="button"
              onClick={() => setConfirmResetOpen(true)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:border-light-error dark:hover:border-dark-error font-label text-label-sm transition-colors"
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                restart_alt
              </span>
              <span>Đặt lại tiến độ</span>
            </button>
          )}
        </div>

        {/* Clean Two-Step Inline Confirmation Box (NO window.confirm) */}
        {confirmResetOpen && (
          <div
            role="alertdialog"
            aria-label="Xác nhận đặt lại tiến độ"
            className="rounded-lg border border-light-error dark:border-dark-error bg-light-error-container/55 dark:bg-dark-error-container/40 p-3.5 flex flex-col gap-3"
          >
            <div className="flex items-start gap-2">
              <span
                className="material-symbols-outlined text-[20px] text-light-error dark:text-dark-error shrink-0 mt-0.5"
                aria-hidden="true"
              >
                warning
              </span>
              <div className="flex flex-col gap-1">
                <span className="font-title text-title-sm text-light-on-error-container dark:text-dark-on-error-container">
                  Xác nhận đặt lại dữ liệu học tập
                </span>
                <p className="font-body text-body-sm text-light-on-error-container dark:text-dark-on-error-container text-pretty">
                  Chọn mức độ đặt lại: chỉ xóa bài đã học, lịch sử quiz/lab và huy hiệu, hoặc đặt lại toàn bộ về trạng thái ban đầu.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  onResetProgress(false);
                  setConfirmResetOpen(false);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-lg bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error font-label text-label-sm hover:opacity-90 transition-opacity"
              >
                Chỉ đặt lại tiến độ học
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetProgress(true);
                  setConfirmResetOpen(false);
                }}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container bg-light-surface-container-lowest dark:bg-dark-surface-container font-label text-label-sm hover:opacity-90 transition-opacity"
              >
                Đặt lại toàn bộ (gồm cài đặt)
              </button>
              <button
                type="button"
                onClick={() => setConfirmResetOpen(false)}
                className="min-h-[38px] px-3 py-1.5 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-on-surface dark:text-dark-on-surface font-label text-label-sm"
              >
                Hủy
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
