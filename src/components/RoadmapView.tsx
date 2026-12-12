import { useState } from 'react';
import { ASSETS, CHAPTERS, LESSONS, type AppRoute } from '../data/esp32Data';
import { ResilientImage } from './MascotImage';

interface RoadmapViewProps {
  completedLessonIds: string[];
  onNavigate: (route: AppRoute, lessonId?: string) => void;
}

export function RoadmapView({ completedLessonIds, onNavigate }: RoadmapViewProps) {
  const [expandedChapters, setExpandedChapters] = useState<Record<string, boolean>>({});

  const totalLessons = LESSONS.length;
  const completedCount = completedLessonIds.length;
  const progressPct = Math.round((completedCount / totalLessons) * 100);

  const toggleChapter = (chapterId: string) => {
    setExpandedChapters((prev) => ({
      ...prev,
      [chapterId]: !prev[chapterId],
    }));
  };

  // Find active lesson (defaults to lesson-3 if not completed, else next incomplete)
  const activeLesson =
    LESSONS.find((l) => l.id === 'lesson-3' && !completedLessonIds.includes(l.id)) ||
    LESSONS.find((l) => !completedLessonIds.includes(l.id)) ||
    LESSONS[2];

  const isChapterDone = (lessonIds: string[]) =>
    lessonIds.every((id) => completedLessonIds.includes(id));

  return (
    <div className="flex flex-col gap-6 lg:grid lg:grid-cols-12 lg:gap-8 lg:items-start">
      {/* Left Column on Desktop: Progress & Quick Tools */}
      <div className="flex flex-col gap-6 lg:col-span-5 lg:sticky lg:top-24">
        {/* Progress Summary Card */}
        <section aria-label="Tiến độ học tập">
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant uppercase">
                  Tiến độ lộ trình
                </span>
                <h2 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
                  {completedCount} / {totalLessons} bài
                </h2>
                <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {completedCount >= totalLessons
                    ? 'Mèo Kỹ Sư: Xuất sắc! Bạn đã hoàn thành toàn bộ lộ trình!'
                    : `Mèo Kỹ Sư: Học tiếp Chương ${activeLesson.chapterNumber} nhé!`}
                </p>
              </div>
              <ResilientImage
                src={ASSETS.mascot2d}
                alt="Linh vật Mèo Kỹ Sư cầm bo mạch ESP32"
                className="w-16 h-16 rounded-lg object-cover border border-light-outline-variant dark:border-dark-outline-variant shrink-0"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="flex-1 h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                <div
                  className="h-full bg-light-primary dark:bg-dark-primary rounded-full transition-all duration-200"
                  style={{ width: `${progressPct}%` }}
                />
              </div>
              <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums">
                {progressPct}%
              </span>
            </div>
          </article>
        </section>

        {/* Quick Access: Pinout & Daily Quiz */}
        <section aria-label="Công cụ nhanh" className="grid grid-cols-2 gap-3 items-stretch">
          <button
            type="button"
            onClick={() => onNavigate('pinout')}
            className="h-full text-left bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col justify-between gap-3 hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <div className="flex items-center justify-between w-full">
              <span className="w-9 h-9 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  memory
                </span>
              </span>
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                38 chân
              </span>
            </div>
            <div className="flex flex-col gap-1">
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
            onClick={() => onNavigate('quiz')}
            className="h-full text-left bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex flex-col justify-between gap-3 hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <div className="flex items-center justify-between w-full">
              <span className="w-9 h-9 rounded-sm bg-warning-container text-on-warning-container flex items-center justify-center">
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  quiz
                </span>
              </span>
              <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums">
                3 câu
              </span>
            </div>
            <div className="flex flex-col gap-1">
              <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                Trắc nghiệm nhanh
              </h3>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Ôn tập 2 phút hôm nay
              </p>
            </div>
          </button>
        </section>
      </div>

      {/* Right Column on Desktop: Learning Roadmap Modules */}
      <section aria-label="Danh sách bài học" className="flex flex-col gap-3 lg:col-span-7">
        <div className="flex items-baseline justify-between">
          <h2 className="font-headline text-headline-md text-light-on-surface dark:text-dark-on-surface">
            Lộ trình từng bước
          </h2>
          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
            {CHAPTERS.length} chương
          </span>
        </div>

        {CHAPTERS.map((chapter) => {
          const chapterLessons = LESSONS.filter((l) => chapter.lessonIds.includes(l.id));
          const done = isChapterDone(chapter.lessonIds);
          const isCurrentChapter = chapter.number === activeLesson.chapterNumber;
          const expanded = Boolean(expandedChapters[chapter.id]);

          // Chapter 2 active featured card (exact Stitch design)
          if (isCurrentChapter) {
            return (
              <article
                key={chapter.id}
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-primary dark:border-dark-primary rounded-lg p-4 flex flex-col gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-code text-code-sm text-light-primary dark:text-dark-primary">
                    CHƯƠNG 0{chapter.number} · ĐANG HỌC
                  </span>
                  <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    {activeLesson.duration}
                  </span>
                </div>
                <div className="flex flex-col gap-1">
                  <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    Bài {activeLesson.lessonNumber}: {activeLesson.title}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
                    {activeLesson.id === 'lesson-3'
                      ? 'Cấu hình tần số 5000 Hz và độ phân giải 8-bit để điều chỉnh độ sáng LED trên chân GPIO2.'
                      : activeLesson.theoryBody}
                  </p>
                </div>

                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => onNavigate('lesson', activeLesson.id)}
                    className="w-full min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border border-light-primary dark:border-dark-primary hover:bg-light-primary-container transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
                  >
                    <span className="font-label text-label-lg whitespace-nowrap">Học bài tiếp theo</span>
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => toggleChapter(chapter.id)}
                    aria-expanded={expanded}
                    className="w-full py-1.5 flex items-center justify-between text-left text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface"
                  >
                    <span className="font-label text-label-sm">
                      Xem tất cả {chapterLessons.length} bài trong Chương 0{chapter.number}
                    </span>
                    <span
                      className={`material-symbols-outlined text-[18px] transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    >
                      expand_more
                    </span>
                  </button>
                </div>

                {expanded && (
                  <ul className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
                    {chapterLessons.map((lesson, idx) => {
                      const lDone = completedLessonIds.includes(lesson.id);
                      return (
                        <li key={lesson.id}>
                          <button
                            type="button"
                            onClick={() => onNavigate('lesson', lesson.id)}
                            className="w-full min-h-[40px] px-2 py-1.5 rounded-sm text-left flex items-center justify-between gap-2 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors"
                          >
                            <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                              {idx + 1}. {lesson.title}
                            </span>
                            <span className="font-code text-code-sm text-light-primary dark:text-dark-primary shrink-0">
                              {lDone ? 'Đã xong' : lesson.duration}
                            </span>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </article>
            );
          }

          // Completed Chapter Card (e.g., Chapter 1)
          if (done) {
            return (
              <article
                key={chapter.id}
                className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-2"
              >
                <button
                  type="button"
                  onClick={() => toggleChapter(chapter.id)}
                  aria-expanded={expanded}
                  className="w-full text-left flex flex-col gap-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded-sm"
                >
                  <div className="flex items-center justify-between gap-2 w-full">
                    <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {chapter.label}
                    </span>
                    <span className="inline-flex items-center gap-1 px-2 py-1 rounded-sm bg-success-container text-on-success-container">
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        check_circle
                      </span>
                      <span className="font-label text-label-sm">Đã xong</span>
                    </span>
                  </div>
                  <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {chapter.title}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {chapter.summary}
                  </p>
                </button>

                {expanded && (
                  <ul className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
                    {chapterLessons.map((lesson, idx) => (
                      <li key={lesson.id}>
                        <button
                          type="button"
                          onClick={() => onNavigate('lesson', lesson.id)}
                          className="w-full min-h-[40px] px-2 py-1.5 rounded-sm text-left flex items-center justify-between gap-2 hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors"
                        >
                          <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface">
                            {idx + 1}. {lesson.title}
                          </span>
                          <span className="font-code text-code-sm text-success shrink-0">Ôn lại</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            );
          }

          // Upcoming Chapters (Chapter 3 & 4)
          return (
            <article
              key={chapter.id}
              className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-2"
            >
              <button
                type="button"
                onClick={() => toggleChapter(chapter.id)}
                aria-expanded={expanded}
                className="w-full text-left flex items-center justify-between gap-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary rounded-sm"
              >
                <div className="flex flex-col gap-1">
                  <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {chapter.label}
                  </span>
                  <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                    {chapter.title}
                  </h3>
                  <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                    {chapter.summary}
                  </p>
                </div>
                <span
                  className={`material-symbols-outlined text-light-on-surface-variant dark:text-dark-on-surface-variant text-[20px] shrink-0 transition-transform duration-150 ${expanded ? 'rotate-180' : ''}`}
                  aria-hidden="true"
                >
                  expand_more
                </span>
              </button>

              {expanded && (
                <ul className="pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
                  {chapterLessons.map((lesson, idx) => {
                    const lDone = completedLessonIds.includes(lesson.id);
                    return (
                      <li key={lesson.id}>
                        <button
                          type="button"
                          onClick={() => onNavigate('lesson', lesson.id)}
                          className="w-full min-h-[40px] px-2 py-1.5 rounded-sm text-left flex items-center justify-between gap-2 hover:bg-light-surface-container-lowest dark:hover:bg-dark-surface-container transition-colors"
                        >
                          <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                            {idx + 1}. {lesson.title}
                          </span>
                          <span className="font-code text-code-sm text-light-primary dark:text-dark-primary shrink-0">
                            {lDone ? 'Đã xong' : lesson.duration}
                          </span>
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
