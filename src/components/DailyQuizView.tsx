import { useState } from 'react';
import { ASSETS, QUIZ_BANK } from '../data/esp32Data';
import { ResilientImage } from './MascotImage';

interface DailyQuizViewProps {
  onQuizComplete: (score: number, total: number) => void;
  onGoRoadmap: () => void;
}

export function DailyQuizView({ onQuizComplete, onGoRoadmap }: DailyQuizViewProps) {
  const [roundOffset, setRoundOffset] = useState(0);
  const [currentIdx, setCurrentIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [score, setScore] = useState(0);
  const [finished, setFinished] = useState(false);

  const roundQuestions = [
    QUIZ_BANK[roundOffset % QUIZ_BANK.length],
    QUIZ_BANK[(roundOffset + 1) % QUIZ_BANK.length],
    QUIZ_BANK[(roundOffset + 2) % QUIZ_BANK.length],
  ];

  const currentQuestion = roundQuestions[currentIdx];
  const answered = selectedOption !== null;
  const isCorrect = answered && selectedOption === currentQuestion.correctIndex;

  const handleSelectOption = (idx: number) => {
    if (answered) return;
    setSelectedOption(idx);
    if (idx === currentQuestion.correctIndex) {
      setScore((s) => s + 1);
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 < roundQuestions.length) {
      setCurrentIdx((i) => i + 1);
      setSelectedOption(null);
    } else {
      setFinished(true);
      onQuizComplete(score, roundQuestions.length);
    }
  };

  const handleRestart = () => {
    setRoundOffset((o) => (o + 3) % QUIZ_BANK.length);
    setCurrentIdx(0);
    setSelectedOption(null);
    setScore(0);
    setFinished(false);
  };

  if (finished) {
    return (
      <div className="flex flex-col gap-4 lg:max-w-xl lg:mx-auto w-full">
        <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-primary dark:border-dark-primary rounded-lg p-6 flex flex-col items-center text-center gap-4">
          <ResilientImage
            src={ASSETS.mascot2d}
            alt="Mèo Kỹ Sư chúc mừng"
            className="w-20 h-20 rounded-full object-cover border-2 border-light-primary dark:border-dark-primary"
          />
          <div className="flex flex-col gap-1">
            <span className="font-code text-code-sm text-light-primary dark:text-dark-primary">
              HOÀN THÀNH ÔN TẬP HÔM NAY
            </span>
            <h2 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
              {score} / {roundQuestions.length} câu đúng
            </h2>
            <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
              {score === roundQuestions.length
                ? 'Tuyệt vời! Bạn nắm cực chắc phần cứng ESP32 rồi đó.'
                : 'Rất tốt! Hãy ôn lại phần sơ đồ chân để đạt điểm tuyệt đối ở lượt sau nhé.'}
            </p>
          </div>

          <div className="w-full flex flex-col sm:flex-row gap-2 pt-2">
            <button
              type="button"
              onClick={handleRestart}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                refresh
              </span>
              <span className="font-label text-label-lg whitespace-nowrap">Làm 3 câu khác</span>
            </button>
            <button
              type="button"
              onClick={onGoRoadmap}
              className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors"
            >
              <span className="font-label text-label-lg whitespace-nowrap">Về lộ trình</span>
            </button>
          </div>
        </article>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 lg:max-w-2xl lg:mx-auto w-full">
      {/* Progress Header */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums">
          CÂU {currentIdx + 1} / {roundQuestions.length} · {currentQuestion.topic}
        </span>
        <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
          Điểm: {score}
        </span>
      </div>

      <div className="h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
        <div
          className="h-full bg-light-primary dark:bg-dark-primary rounded-full transition-all duration-200"
          style={{ width: `${((currentIdx + (answered ? 1 : 0)) / roundQuestions.length) * 100}%` }}
        />
      </div>

      {/* Question Card */}
      <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-4">
        <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface text-pretty">
          {currentQuestion.question}
        </h2>

        <div className="flex flex-col gap-2">
          {currentQuestion.options.map((option, idx) => {
            const isSelected = selectedOption === idx;
            const isRightOption = idx === currentQuestion.correctIndex;

            let styleClass =
              'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary';

            if (answered) {
              if (isRightOption) {
                styleClass = 'bg-success-container border-success text-on-success-container';
              } else if (isSelected) {
                styleClass =
                  'bg-light-error-container dark:bg-dark-error-container border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container';
              } else {
                styleClass =
                  'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-60';
              }
            }

            return (
              <button
                key={option}
                type="button"
                disabled={answered}
                onClick={() => handleSelectOption(idx)}
                className={`w-full min-h-[48px] px-3 py-2.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${styleClass}`}
              >
                <span className="font-body text-body-sm text-pretty">{option}</span>
                {answered && isRightOption && (
                  <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                    check_circle
                  </span>
                )}
                {answered && isSelected && !isRightOption && (
                  <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
                    cancel
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Mèo Kỹ Sư Explanation */}
        {answered && (
          <div className="bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3 flex items-start gap-3">
            <ResilientImage
              src={ASSETS.mascot2d}
              alt="Mèo Kỹ Sư giải thích"
              className="w-10 h-10 rounded-full object-cover border border-light-primary dark:border-dark-primary shrink-0"
            />
            <div className="flex flex-col gap-1">
              <span className="font-label text-label-sm">
                {isCorrect ? 'Chính xác! Mèo Kỹ Sư khen bạn:' : 'Chú ý nhé! Mèo Kỹ Sư giải thích:'}
              </span>
              <p className="font-body text-body-sm text-pretty">{currentQuestion.explanation}</p>
            </div>
          </div>
        )}
      </article>

      {answered && (
        <button
          type="button"
          onClick={handleNext}
          className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors"
        >
          <span className="font-label text-label-lg whitespace-nowrap">
            {currentIdx + 1 < roundQuestions.length ? 'Câu tiếp theo' : 'Xem kết quả'}
          </span>
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_forward
          </span>
        </button>
      )}
    </div>
  );
}
