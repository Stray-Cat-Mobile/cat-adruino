import { ASSETS, LESSONS } from '../data/esp32Data';
import { ResilientImage } from './MascotImage';

interface ProfileViewProps {
  streakDays: number;
  completedLessonIds: string[];
  bookmarkedLessonIds: string[];
  quizzesCompleted: number;
  onBack: () => void;
  onOpenLesson: (lessonId: string) => void;
  onResetProgress: () => void;
}

export function ProfileView({
  streakDays,
  completedLessonIds,
  bookmarkedLessonIds,
  quizzesCompleted,
  onBack,
  onOpenLesson,
  onResetProgress,
}: ProfileViewProps) {
  const bookmarkedLessons = LESSONS.filter((l) => bookmarkedLessonIds.includes(l.id));
  const progressPct = Math.round((completedLessonIds.length / LESSONS.length) * 100);

  return (
    <div className="flex flex-col gap-4 lg:max-w-2xl lg:mx-auto w-full">
      <div className="flex items-center gap-3 pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
        <button
          type="button"
          onClick={onBack}
          aria-label="Quay lại"
          className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            arrow_back
          </span>
        </button>
        <div className="flex flex-col">
          <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            HỒ SƠ HỌC TẬP
          </span>
          <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
            Kỹ Sư Tập Sự ESP32
          </h2>
        </div>
      </div>

      {/* Profile Header Card */}
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex items-center gap-4">
        <ResilientImage
          src={ASSETS.mascot2d}
          alt="Ảnh đại diện Mèo Kỹ Sư"
          className="w-16 h-16 rounded-full object-cover border-2 border-light-primary dark:border-dark-primary shrink-0"
        />
        <div className="flex flex-col gap-1">
          <h3 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Bạn đồng hành: Mèo Kỹ Sư
          </h3>
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            Đã hoàn thành {completedLessonIds.length} / {LESSONS.length} bài học ({progressPct}%)
          </p>
        </div>
      </article>

      {/* Stats Grid */}
      <div className="grid grid-cols-3 gap-2">
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Chuỗi học
          </span>
          <span className="font-headline text-headline-md text-warning tabular-nums">
            {streakDays} ngày
          </span>
        </div>
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Bài đã xong
          </span>
          <span className="font-headline text-headline-md text-light-primary dark:text-dark-primary tabular-nums">
            {completedLessonIds.length}/{LESSONS.length}
          </span>
        </div>
        <div className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col gap-1">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Lượt quiz
          </span>
          <span className="font-headline text-headline-md text-success tabular-nums">
            {quizzesCompleted}
          </span>
        </div>
      </div>

      {/* Bookmarked Lessons */}
      <section className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
        <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
          Bài học đã lưu ({bookmarkedLessons.length})
        </h3>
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
                  <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                    Bài {lesson.lessonNumber}: {lesson.title}
                  </span>
                  <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                    chevron_right
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <button
        type="button"
        onClick={onResetProgress}
        className="self-start min-h-[40px] px-3 py-2 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-error dark:hover:text-dark-error hover:border-light-error dark:hover:border-dark-error font-label text-label-sm transition-colors"
      >
        Đặt lại tiến độ học tập
      </button>
    </div>
  );
}
