import { useState } from 'react';
import { ASSETS, LESSONS } from '../data/esp32Data';
import { ResilientImage } from './MascotImage';

interface LessonDetailViewProps {
  lessonId: string;
  isCompleted: boolean;
  isBookmarked: boolean;
  onBack: () => void;
  onToggleComplete: (lessonId: string) => void;
  onToggleBookmark: (lessonId: string) => void;
}

type LessonTab = 'theory' | 'code' | 'circuit';

export function LessonDetailView({
  lessonId,
  isCompleted,
  isBookmarked,
  onBack,
  onToggleComplete,
  onToggleBookmark,
}: LessonDetailViewProps) {
  const [activeTab, setActiveTab] = useState<LessonTab>('theory');
  const [dutyValue, setDutyValue] = useState(128);
  const [copied, setCopied] = useState(false);

  const lesson = LESSONS.find((l) => l.id === lessonId) || LESSONS[2];
  const dutyPct = Math.round((dutyValue / 255) * 100);
  const ledOpacity = 0.15 + (dutyValue / 255) * 0.85;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(lesson.code);
    } catch {
      // Clipboard fallback ignored cleanly in restricted iframes
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="flex flex-col gap-4 lg:max-w-3xl lg:mx-auto w-full">
      {/* Lesson Top Context Bar */}
      <div className="flex items-center justify-between gap-3 pb-2 border-b border-light-outline-variant dark:border-dark-outline-variant">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBack}
            aria-label="Quay lại lộ trình"
            className="inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              arrow_back
            </span>
          </button>
          <div className="flex flex-col min-w-0">
            <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              BÀI {lesson.lessonNumber} · CHƯƠNG {lesson.chapterNumber}
            </span>
            <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
              {lesson.shortTitle}
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={() => onToggleBookmark(lesson.id)}
          aria-label={isBookmarked ? 'Bỏ lưu bài học' : 'Lưu bài học'}
          aria-pressed={isBookmarked}
          className={`inline-flex items-center justify-center w-10 h-10 rounded-lg bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border transition-colors duration-150 shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
            isBookmarked
              ? 'text-light-primary dark:text-dark-primary border-light-primary dark:border-dark-primary'
              : 'text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
          }`}
        >
          <span
            className="material-symbols-outlined text-[20px]"
            style={{ fontVariationSettings: isBookmarked ? "'FILL' 1" : "'FILL' 0" }}
            aria-hidden="true"
          >
            bookmark
          </span>
        </button>
      </div>

      {/* Lesson Title & Specs */}
      <section className="flex flex-col gap-2">
        <h1 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface text-balance">
          {lesson.title}
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          {lesson.specs.map((spec, idx) =>
            idx === 0 ? (
              <span
                key={spec}
                className="font-code text-code-sm px-2 py-1 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container"
              >
                {spec}
              </span>
            ) : idx === 1 ? (
              <span
                key={spec}
                className="font-code text-code-sm px-2 py-1 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant tabular-nums"
              >
                {spec}
              </span>
            ) : (
              <span
                key={spec}
                className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums"
              >
                {spec}
              </span>
            )
          )}
        </div>
      </section>

      {/* Lesson Content Tabs */}
      <div className="flex flex-col gap-3">
        <div
          role="tablist"
          aria-label="Phần bài học"
          className="grid grid-cols-3 bg-light-surface-container-low dark:bg-dark-surface-container-low p-1 rounded-lg border border-light-outline-variant dark:border-dark-outline-variant gap-1"
        >
          {(
            [
              { id: 'theory', label: 'Nguyên lý' },
              { id: 'code', label: 'Code mẫu' },
              { id: 'circuit', label: 'Đấu dây' },
            ] as const
          ).map((tab) => {
            const selected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={selected}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[40px] py-2 px-3 rounded-sm text-center transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
                  selected
                    ? 'bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant'
                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
                }`}
              >
                <span className="font-label text-label-sm whitespace-nowrap">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Panel 1: Theory */}
        {activeTab === 'theory' && (
          <section role="tabpanel" aria-label="Nguyên lý" className="flex flex-col gap-3">
            <div className="bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex items-center gap-3">
              <ResilientImage
                src={ASSETS.mascot2d}
                alt="Mèo Kỹ Sư gợi ý"
                className="w-11 h-11 rounded-full object-cover border border-light-primary dark:border-dark-primary shrink-0"
              />
              <p className="font-body text-body-sm text-pretty">
                <strong>Mèo Kỹ Sư:</strong> {lesson.catTip}
              </p>
            </div>

            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                {lesson.theoryHeading}
              </h2>
              <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface text-pretty">
                {lesson.theoryBody}
              </p>
              <div className="grid grid-cols-3 gap-2 pt-1">
                {lesson.statBoxes.map((box) => (
                  <div
                    key={box.label}
                    className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-sm p-2 flex flex-col gap-1"
                  >
                    <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                      {box.label}
                    </span>
                    <span className="font-code text-code-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                      {box.value}
                    </span>
                  </div>
                ))}
              </div>
            </article>

            {/* Interactive Duty Cycle Preview */}
            {lesson.hasPwmSimulator && (
              <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface">
                    Mô phỏng độ sáng LED (GPIO2)
                  </h3>
                  <span className="font-code text-code-md text-light-primary dark:text-dark-primary tabular-nums">
                    Duty: {dutyValue} ({dutyPct}%)
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div
                    className="w-10 h-10 rounded-full bg-light-primary dark:bg-dark-primary border border-light-outline-variant dark:border-dark-outline-variant shrink-0 flex items-center justify-center text-light-on-primary dark:text-dark-on-primary transition-opacity duration-150"
                    style={{ opacity: ledOpacity }}
                  >
                    <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                      lightbulb
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={255}
                    value={dutyValue}
                    onChange={(e) => setDutyValue(Number(e.target.value))}
                    aria-label="Điều chỉnh giá trị Duty Cycle"
                    className="w-full accent-light-primary dark:accent-dark-primary cursor-pointer"
                  />
                </div>
              </article>
            )}
          </section>
        )}

        {/* Panel 2: Sample Code */}
        {activeTab === 'code' && (
          <section role="tabpanel" aria-label="Code mẫu" className="flex flex-col gap-3">
            <article className="bg-light-inverse-surface dark:bg-dark-surface-container-lowest text-light-inverse-on-surface dark:text-dark-on-surface border border-light-outline dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
              <div className="flex items-center justify-between gap-2">
                <span className="font-code text-code-sm opacity-80">{lesson.codeFile}</span>
                <button
                  type="button"
                  onClick={handleCopy}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1.5 rounded-sm bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:opacity-90 transition-opacity"
                >
                  <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                    {copied ? 'check' : 'content_copy'}
                  </span>
                  <span className="font-label text-label-sm whitespace-nowrap">
                    {copied ? 'Đã sao chép' : 'Sao chép code'}
                  </span>
                </button>
              </div>
              <pre className="font-code text-code-md overflow-x-auto leading-relaxed">
                <code>{lesson.code}</code>
              </pre>
            </article>
          </section>
        )}

        {/* Panel 3: Wiring */}
        {activeTab === 'circuit' && (
          <section role="tabpanel" aria-label="Đấu dây" className="flex flex-col gap-3">
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3">
              <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
                Sơ đồ đấu dây thực tế
              </h2>
              <ul className="flex flex-col gap-2">
                {lesson.wiringRows.map((row, idx) => (
                  <li
                    key={row.pin}
                    className={`flex items-center justify-between gap-3 py-2 ${
                      idx < lesson.wiringRows.length - 1
                        ? 'border-b border-light-outline-variant dark:border-dark-outline-variant'
                        : ''
                    }`}
                  >
                    <span
                      className={`font-code text-code-md shrink-0 ${
                        row.isPrimary
                          ? 'text-light-primary dark:text-dark-primary'
                          : 'text-light-on-surface dark:text-dark-on-surface'
                      }`}
                    >
                      {row.pin}
                    </span>
                    <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface text-right">
                      {row.target}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-container-low dark:bg-dark-surface-container-low p-3 rounded-sm border border-light-outline-variant dark:border-dark-outline-variant">
                {lesson.wiringNote}
              </p>
            </article>
          </section>
        )}
      </div>

      {/* Primary Completion CTA */}
      <button
        type="button"
        onClick={() => onToggleComplete(lesson.id)}
        className={`w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg border transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${
          isCompleted
            ? 'bg-success border-success text-on-success'
            : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary hover:bg-light-primary-container'
        }`}
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          check_circle
        </span>
        <span className="font-label text-label-lg whitespace-nowrap">
          {isCompleted ? `Đã hoàn thành bài ${lesson.lessonNumber}` : `Hoàn thành bài ${lesson.lessonNumber}`}
        </span>
      </button>
    </div>
  );
}
