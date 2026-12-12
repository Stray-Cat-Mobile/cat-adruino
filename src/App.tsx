import { useEffect, useState } from 'react';
import { CatAssistant } from './components/CatAssistant';
import { DailyQuizView } from './components/DailyQuizView';
import { LessonDetailView } from './components/LessonDetailView';
import { ResilientImage } from './components/MascotImage';
import { PinoutView } from './components/PinoutView';
import { PracticeLabView } from './components/PracticeLabView';
import { ProfileView } from './components/ProfileView';
import { RoadmapView } from './components/RoadmapView';
import { ASSETS, type AppRoute } from './data/esp32Data';

const DEFAULT_COMPLETED = ['lesson-1', 'lesson-2', 'lesson-4', 'lesson-5'];

interface PersistedProgress {
  completedLessonIds: string[];
  bookmarkedLessonIds: string[];
  streakDays: number;
  quizzesCompleted: number;
}

const DEFAULT_PROGRESS: PersistedProgress = {
  completedLessonIds: DEFAULT_COMPLETED,
  bookmarkedLessonIds: ['lesson-3'],
  streakDays: 5,
  quizzesCompleted: 2,
};

function loadProgress(): PersistedProgress {
  try {
    const raw = localStorage.getItem('esp32lab-progress');
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<PersistedProgress>;
    return {
      completedLessonIds: Array.isArray(parsed.completedLessonIds)
        ? parsed.completedLessonIds
        : DEFAULT_COMPLETED,
      bookmarkedLessonIds: Array.isArray(parsed.bookmarkedLessonIds)
        ? parsed.bookmarkedLessonIds
        : ['lesson-3'],
      streakDays: typeof parsed.streakDays === 'number' ? parsed.streakDays : 5,
      quizzesCompleted:
        typeof parsed.quizzesCompleted === 'number' ? parsed.quizzesCompleted : 2,
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

export default function App() {
  const [route, setRoute] = useState<AppRoute>('roadmap');
  const [previousTab, setPreviousTab] = useState<AppRoute>('roadmap');
  const [selectedLessonId, setSelectedLessonId] = useState<string>('lesson-3');
  const [progress, setProgress] = useState<PersistedProgress>(loadProgress);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem('esp32lab-theme') === 'dark';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('esp32lab-theme', isDark ? 'dark' : 'light');
    } catch {
      // Ignore storage error
    }
  }, [isDark]);

  useEffect(() => {
    try {
      localStorage.setItem('esp32lab-progress', JSON.stringify(progress));
    } catch {
      // Ignore storage error
    }
  }, [progress]);

  const handleNavigate = (nextRoute: AppRoute, lessonId?: string) => {
    if (route === 'roadmap' || route === 'pinout' || route === 'lab' || route === 'quiz') {
      setPreviousTab(route);
    }
    if (lessonId) {
      setSelectedLessonId(lessonId);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleToggleComplete = (lessonId: string) => {
    setProgress((prev) => {
      const exists = prev.completedLessonIds.includes(lessonId);
      return {
        ...prev,
        completedLessonIds: exists
          ? prev.completedLessonIds.filter((id) => id !== lessonId)
          : [...prev.completedLessonIds, lessonId],
      };
    });
  };

  const handleToggleBookmark = (lessonId: string) => {
    setProgress((prev) => {
      const exists = prev.bookmarkedLessonIds.includes(lessonId);
      return {
        ...prev,
        bookmarkedLessonIds: exists
          ? prev.bookmarkedLessonIds.filter((id) => id !== lessonId)
          : [...prev.bookmarkedLessonIds, lessonId],
      };
    });
  };

  const handleQuizComplete = () => {
    setProgress((prev) => ({
      ...prev,
      quizzesCompleted: prev.quizzesCompleted + 1,
    }));
  };

  const handleResetProgress = () => {
    setProgress(DEFAULT_PROGRESS);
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
          : 'ESP32 Lab';

  const navItems: { id: 'roadmap' | 'pinout' | 'lab' | 'quiz'; label: string; icon: string }[] = [
    { id: 'roadmap', label: 'Lộ trình', icon: 'route' },
    { id: 'pinout', label: 'Chân ESP32', icon: 'memory' },
    { id: 'lab', label: 'Thực hành', icon: 'code' },
    { id: 'quiz', label: 'Trắc nghiệm', icon: 'quiz' },
  ];

  return (
    <div className="min-h-screen bg-light-surface dark:bg-dark-surface text-light-on-surface dark:text-dark-on-surface flex flex-col">
      {/* Top App Header */}
      <header className="sticky top-0 z-20 bg-light-surface/95 dark:bg-dark-surface/95 backdrop-blur-sm border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="max-w-[430px] lg:max-w-6xl mx-auto px-4 lg:px-8 py-3 flex items-center justify-between gap-4">
          {/* Left: Brand / Profile trigger */}
          <button
            type="button"
            onClick={() => handleNavigate(route === 'roadmap' ? 'profile' : 'roadmap')}
            aria-label={route === 'roadmap' ? 'Mở hồ sơ cá nhân' : 'Về trang chủ lộ trình'}
            className="flex items-center gap-2.5 text-left hover:opacity-85 transition-opacity shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded-lg"
          >
            <ResilientImage
              src={ASSETS.mascot2d}
              alt="Mèo Kỹ Sư ESP32"
              className="w-9 h-9 rounded-full object-cover border border-light-primary dark:border-dark-primary shrink-0"
            />
            <div className="flex flex-col">
              <span className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface whitespace-nowrap">
                <span className="lg:hidden">{mobileHeaderTitle}</span>
                <span className="hidden lg:inline">ESP32 Lab</span>
              </span>
              {(route === 'roadmap' || route === 'lesson' || route === 'profile') && (
                <span className="font-label text-label-sm text-light-primary dark:text-dark-primary whitespace-nowrap lg:hidden">
                  Cùng Mèo Kỹ Sư
                </span>
              )}
            </div>
          </button>

          {/* Center on Desktop: 4 Primary Navigation Links */}
          <nav aria-label="Điều hướng máy tính" className="hidden lg:flex items-center gap-6">
            {navItems.map((item) => {
              const isCurrent = activeBottomTab === item.id;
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

          {/* Right: Contextual Pill / Streak + Theme Toggle */}
          <div className="flex items-center gap-2 shrink-0">
            {route === 'pinout' && (
              <span className="lg:hidden font-code text-code-sm px-2 py-1 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container tabular-nums">
                3.3V
              </span>
            )}
            {route === 'lab' && (
              <span className="lg:hidden font-code text-code-sm px-2 py-1 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container tabular-nums">
                4 dự án
              </span>
            )}
            {route === 'quiz' && (
              <span className="lg:hidden font-code text-code-sm px-2 py-1 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container tabular-nums">
                3 câu
              </span>
            )}

            <button
              type="button"
              onClick={() => handleNavigate('profile')}
              className={`${
                route === 'pinout' || route === 'lab' || route === 'quiz' ? 'hidden lg:inline-flex' : 'inline-flex'
              } items-center gap-1 px-3 py-1 rounded-full bg-warning-container text-on-warning-container border border-warning hover:opacity-90 transition-opacity`}
              aria-label="Xem hồ sơ và chuỗi ngày học"
            >
              <span
                className="material-symbols-outlined text-[16px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                local_fire_department
              </span>
              <span className="font-label text-label-sm tabular-nums whitespace-nowrap">
                {progress.streakDays} ngày
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              aria-label="Chuyển chế độ sáng / tối"
              className="inline-flex items-center justify-center w-9 h-9 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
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
            onNavigate={handleNavigate}
          />
        )}

        {route === 'lesson' && (
          <LessonDetailView
            lessonId={selectedLessonId}
            isCompleted={progress.completedLessonIds.includes(selectedLessonId)}
            isBookmarked={progress.bookmarkedLessonIds.includes(selectedLessonId)}
            onBack={() => handleNavigate(previousTab)}
            onToggleComplete={handleToggleComplete}
            onToggleBookmark={handleToggleBookmark}
          />
        )}

        {route === 'pinout' && <PinoutView />}

        {route === 'lab' && (
          <PracticeLabView
            onOpenLesson={(lessonId) => handleNavigate('lesson', lessonId)}
            onNavigate={handleNavigate}
          />
        )}

        {route === 'quiz' && (
          <DailyQuizView
            onQuizComplete={handleQuizComplete}
            onGoRoadmap={() => handleNavigate('roadmap')}
          />
        )}

        {route === 'profile' && (
          <ProfileView
            streakDays={progress.streakDays}
            completedLessonIds={progress.completedLessonIds}
            bookmarkedLessonIds={progress.bookmarkedLessonIds}
            quizzesCompleted={progress.quizzesCompleted}
            onBack={() => handleNavigate(previousTab)}
            onOpenLesson={(lessonId) => handleNavigate('lesson', lessonId)}
            onResetProgress={handleResetProgress}
          />
        )}
      </main>

      {/* Floating 3D Cat AI Assistant */}
      <CatAssistant currentRoute={route} />

      {/* Bottom Tab Bar Navigation (iOS 4-tab shell on mobile/tablet) */}
      <nav
        aria-label="Điều hướng chính"
        className="lg:hidden fixed bottom-0 left-0 right-0 z-30 max-w-[430px] mx-auto bg-light-surface-container-lowest/95 dark:bg-dark-surface-container-lowest/95 backdrop-blur-sm border-t border-light-outline-variant dark:border-dark-outline-variant"
      >
        <div className="grid grid-cols-4 py-1.5 px-1">
          {navItems.map((item) => {
            const active = activeBottomTab === item.id;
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
