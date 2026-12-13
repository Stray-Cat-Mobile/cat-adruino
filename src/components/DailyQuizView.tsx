import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ASSETS,
  QUIZ_BANK,
  type QuizAttempt,
  type QuizQuestion,
  type QuizTopic,
} from '../data/esp32Data';
import { ResilientImage } from './MascotImage';

export interface DailyQuizViewProps {
  quizHistory: QuizAttempt[];
  onQuizComplete: (attempt: {
    mode: 'daily' | 'topic' | 'timed';
    topic: string;
    score: number;
    total: number;
    durationSeconds: number;
  }) => void;
  onGenerateAiQuiz: (
    topic?: string,
    count?: number,
  ) => Promise<{ questions: QuizQuestion[]; mode: 'gemini' | 'offline' }>;
  onGoRoadmap: () => void;
}

type QuizMode = 'daily' | 'topic' | 'timed';

const QUIZ_TOPICS: QuizTopic[] = [
  'GPIO & Điện áp',
  'ADC & DAC',
  'PWM & Servo',
  'I2C / SPI / UART',
  'Wi-Fi & MQTT',
  'Strapping & Flash',
];

const TIMED_LIMIT_SECONDS = 120;
const OPTION_LETTERS = ['A', 'B', 'C', 'D'];

function pickDailyQuestions(offset: number): QuizQuestion[] {
  return [0, 1, 2].map((i) => QUIZ_BANK[(offset + i) % QUIZ_BANK.length]);
}

function pickTopicQuestions(topic: QuizTopic): QuizQuestion[] {
  const matched = QUIZ_BANK.filter((q) => q.topic === topic);
  return matched.length > 0 ? matched : QUIZ_BANK.slice(0, 3);
}

function pickTimedQuestions(seed: number): QuizQuestion[] {
  const out: QuizQuestion[] = [];
  const usedIds = new Set<string>();
  // Pick 5 diverse questions across topics first
  for (let i = 0; i < QUIZ_TOPICS.length && out.length < 5; i++) {
    const topic = QUIZ_TOPICS[(seed + i) % QUIZ_TOPICS.length];
    const pool = QUIZ_BANK.filter((q) => q.topic === topic);
    if (pool.length > 0) {
      const chosen = pool[seed % pool.length];
      if (!usedIds.has(chosen.id)) {
        usedIds.add(chosen.id);
        out.push(chosen);
      }
    }
  }
  let idx = seed;
  while (out.length < 5 && out.length < QUIZ_BANK.length) {
    const candidate = QUIZ_BANK[idx % QUIZ_BANK.length];
    if (!usedIds.has(candidate.id)) {
      usedIds.add(candidate.id);
      out.push(candidate);
    }
    idx += 1;
  }
  return out;
}

function formatClock(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const mins = Math.floor(clamped / 60);
  const secs = clamped % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function formatDurationLabel(seconds: number): string {
  const s = Math.max(0, Math.round(seconds));
  if (s < 60) return `${s} giây`;
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return rem > 0 ? `${mins} phút ${rem} giây` : `${mins} phút`;
}

function formatAttemptTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'Vừa xong';
  return d.toLocaleString('vi-VN', {
    hour: '2-digit',
    minute: '2-digit',
    day: '2-digit',
    month: '2-digit',
  });
}

function modeLabel(mode: QuizMode): string {
  if (mode === 'timed') return 'Tốc độ';
  if (mode === 'topic') return 'Chủ đề';
  return 'Hằng ngày';
}

export function DailyQuizView({
  quizHistory,
  onQuizComplete,
  onGenerateAiQuiz,
  onGoRoadmap,
}: DailyQuizViewProps) {
  const [mode, setMode] = useState<QuizMode>('daily');
  const [selectedTopic, setSelectedTopic] = useState<QuizTopic>(QUIZ_TOPICS[0]);
  const [roundOffset, setRoundOffset] = useState<number>(0);

  const [roundQuestions, setRoundQuestions] = useState<QuizQuestion[]>(() =>
    pickDailyQuestions(0),
  );
  const [roundTopicLabel, setRoundTopicLabel] = useState<string>('Ôn tập hằng ngày');
  const [aiSourceMode, setAiSourceMode] = useState<'gemini' | 'offline' | null>(null);

  const [currentIdx, setCurrentIdx] = useState<number>(0);
  const [answers, setAnswers] = useState<(number | null)[]>(() => [null, null, null]);
  const [score, setScore] = useState<number>(0);
  const [finished, setFinished] = useState<boolean>(false);
  const [timeLeft, setTimeLeft] = useState<number>(TIMED_LIMIT_SECONDS);
  const [completedElapsed, setCompletedElapsed] = useState<number>(0);

  const [generatingAi, setGeneratingAi] = useState<boolean>(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const startTimeRef = useRef<number>(Date.now());
  const submittedRef = useRef<boolean>(false);

  const startNewRound = useCallback(
    (
      nextMode: QuizMode,
      questions: QuizQuestion[],
      topicLabel: string,
      sourceMode: 'gemini' | 'offline' | null = null,
    ) => {
      setMode(nextMode);
      setRoundQuestions(questions);
      setRoundTopicLabel(topicLabel);
      setAiSourceMode(sourceMode);
      setCurrentIdx(0);
      setAnswers(Array.from({ length: questions.length }, () => null));
      setScore(0);
      setFinished(false);
      setTimeLeft(TIMED_LIMIT_SECONDS);
      setCompletedElapsed(0);
      setAiError(null);
      startTimeRef.current = Date.now();
      submittedRef.current = false;
    },
    [],
  );

  const finalizeRound = useCallback(
    (finalScore: number, elapsedSeconds: number) => {
      if (submittedRef.current) return;
      submittedRef.current = true;
      setCompletedElapsed(elapsedSeconds);
      setFinished(true);
      onQuizComplete({
        mode,
        topic: roundTopicLabel,
        score: finalScore,
        total: roundQuestions.length,
        durationSeconds: elapsedSeconds,
      });
    },
    [mode, onQuizComplete, roundQuestions.length, roundTopicLabel],
  );

  // Live countdown timer for 'timed' mode
  useEffect(() => {
    if (mode !== 'timed' || finished || generatingAi) return;
    const interval = window.setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(interval);
  }, [mode, finished, generatingAi]);

  // Auto-finish when countdown hits 0
  useEffect(() => {
    if (mode === 'timed' && !finished && timeLeft === 0) {
      finalizeRound(score, TIMED_LIMIT_SECONDS);
    }
  }, [mode, finished, timeLeft, score, finalizeRound]);

  const handleSelectMode = (nextMode: QuizMode) => {
    const nextOffset = (roundOffset + 1) % QUIZ_BANK.length;
    setRoundOffset(nextOffset);
    if (nextMode === 'daily') {
      startNewRound('daily', pickDailyQuestions(nextOffset), 'Ôn tập hằng ngày', null);
    } else if (nextMode === 'topic') {
      startNewRound('topic', pickTopicQuestions(selectedTopic), selectedTopic, null);
    } else {
      startNewRound('timed', pickTimedQuestions(nextOffset), 'Thử thách tốc độ', null);
    }
  };

  const handleSelectTopic = (topic: QuizTopic) => {
    setSelectedTopic(topic);
    startNewRound('topic', pickTopicQuestions(topic), topic, null);
  };

  const handleGenerateAiClick = async () => {
    if (generatingAi) return;
    setGeneratingAi(true);
    setAiError(null);
    try {
      const result = await onGenerateAiQuiz(selectedTopic, 3);
      if (result.questions && result.questions.length > 0) {
        startNewRound(
          'topic',
          result.questions,
          `${selectedTopic} · Mèo AI`,
          result.mode,
        );
      } else {
        setAiError('Mèo AI chưa tạo được bộ câu hỏi mới, giữ nguyên đề hiện tại nhé.');
      }
    } catch (err) {
      setAiError(
        err instanceof Error
          ? err.message
          : 'Không thể tạo đề bằng AI lúc này, bạn thử lại hoặc luyện từ ngân hàng câu hỏi nhé!',
      );
    } finally {
      setGeneratingAi(false);
    }
  };

  const currentQuestion = roundQuestions[currentIdx] || roundQuestions[0];
  const selectedOption = answers[currentIdx] ?? null;
  const answered = selectedOption !== null;
  const isCorrect = answered && selectedOption === currentQuestion.correctIndex;

  const handleSelectOption = (idx: number) => {
    if (answered || finished) return;
    setAnswers((prev) => {
      const next = [...prev];
      next[currentIdx] = idx;
      return next;
    });
    if (idx === currentQuestion.correctIndex) {
      setScore((s) => s + 1);
    }
  };

  const handleNext = () => {
    if (currentIdx + 1 < roundQuestions.length) {
      setCurrentIdx((i) => i + 1);
    } else {
      const elapsed =
        mode === 'timed'
          ? Math.max(1, TIMED_LIMIT_SECONDS - timeLeft)
          : Math.max(1, Math.round((Date.now() - startTimeRef.current) / 1000));
      finalizeRound(score, elapsed);
    }
  };

  const handleRestart = () => {
    const nextOffset = (roundOffset + 3) % QUIZ_BANK.length;
    setRoundOffset(nextOffset);
    if (mode === 'daily') {
      startNewRound('daily', pickDailyQuestions(nextOffset), 'Ôn tập hằng ngày', null);
    } else if (mode === 'topic') {
      startNewRound('topic', pickTopicQuestions(selectedTopic), selectedTopic, null);
    } else {
      startNewRound('timed', pickTimedQuestions(nextOffset), 'Thử thách tốc độ', null);
    }
  };

  const historyStats = useMemo(() => {
    if (quizHistory.length === 0) {
      return { totalAttempts: 0, avgPct: 0, bestPct: 0 };
    }
    const totalScore = quizHistory.reduce((sum, a) => sum + a.score, 0);
    const totalQuestions = quizHistory.reduce((sum, a) => sum + a.total, 0);
    const avgPct = totalQuestions > 0 ? Math.round((totalScore / totalQuestions) * 100) : 0;
    const bestPct = Math.max(
      ...quizHistory.map((a) => (a.total > 0 ? Math.round((a.score / a.total) * 100) : 0)),
    );
    return { totalAttempts: quizHistory.length, avgPct, bestPct };
  }, [quizHistory]);

  const answeredCount = answers.filter((a) => a !== null).length;
  const finalPct =
    roundQuestions.length > 0 ? Math.round((score / roundQuestions.length) * 100) : 0;
  const baseXpEarned = score * 5;
  const perfectBonusXp =
    roundQuestions.length > 0 && score === roundQuestions.length ? 10 : 0;
  const totalXpEarned = baseXpEarned + perfectBonusXp;

  return (
    <div className="flex flex-col gap-5 lg:max-w-3xl lg:mx-auto w-full">
      {/* Mode Selection & AI Quiz Generator Bar */}
      <section
        aria-label="Chế độ trắc nghiệm"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-3.5 flex flex-col gap-3"
      >
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <button
            type="button"
            aria-pressed={mode === 'daily' && !aiSourceMode}
            onClick={() => handleSelectMode('daily')}
            className={`min-h-[48px] px-3 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors ${
              mode === 'daily' && !aiSourceMode
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
            }`}
          >
            <div className="flex flex-col">
              <span className="font-label text-label-lg">Ôn tập hằng ngày</span>
              <span className="font-code text-code-sm opacity-85">3 câu ngẫu nhiên</span>
            </div>
            <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
              today
            </span>
          </button>

          <button
            type="button"
            aria-pressed={mode === 'topic'}
            onClick={() => handleSelectMode('topic')}
            className={`min-h-[48px] px-3 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors ${
              mode === 'topic'
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
            }`}
          >
            <div className="flex flex-col">
              <span className="font-label text-label-lg">Luyện theo chủ đề</span>
              <span className="font-code text-code-sm opacity-85">6 chủ đề ESP32</span>
            </div>
            <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
              category
            </span>
          </button>

          <button
            type="button"
            aria-pressed={mode === 'timed'}
            onClick={() => handleSelectMode('timed')}
            className={`min-h-[48px] px-3 py-2 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors ${
              mode === 'timed'
                ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
            }`}
          >
            <div className="flex flex-col">
              <span className="font-label text-label-lg">Thử thách tốc độ</span>
              <span className="font-code text-code-sm opacity-85">5 câu · 120s</span>
            </div>
            <span className="material-symbols-outlined text-[20px] shrink-0" aria-hidden="true">
              timer
            </span>
          </button>
        </div>

        {/* Topic Picker + AI Generator Row */}
        <div className="flex flex-col gap-2.5 pt-2 border-t border-light-outline-variant dark:border-dark-outline-variant">
          <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Chọn chủ đề">
            {QUIZ_TOPICS.map((topic) => {
              const active = selectedTopic === topic;
              return (
                <button
                  key={topic}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectTopic(topic)}
                  className={`min-h-[32px] px-2.5 py-1 rounded-full border font-label text-label-sm transition-colors ${
                    active
                      ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border-light-primary dark:border-dark-primary'
                      : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface-variant dark:text-dark-on-surface-variant border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
                  }`}
                >
                  {topic}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
              Chủ đề AI: <strong className="text-light-on-surface dark:text-dark-on-surface">{selectedTopic}</strong>
              {' · '}
              <span className="text-light-tertiary dark:text-dark-tertiary font-semibold">
                Mèo AI sẵn sàng
              </span>
            </span>

            <button
              type="button"
              disabled={generatingAi}
              onClick={handleGenerateAiClick}
              className="min-h-[38px] inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-light-tertiary dark:bg-dark-tertiary text-light-on-tertiary dark:text-dark-on-tertiary hover:opacity-90 disabled:opacity-60 transition-opacity"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {generatingAi ? 'hourglass_top' : 'auto_awesome'}
              </span>
              <span className="font-label text-label-sm whitespace-nowrap">
                {generatingAi ? 'Mèo AI đang soạn đề...' : 'Tạo đề bằng Mèo AI'}
              </span>
            </button>
          </div>

          {aiError && (
            <p className="font-body text-body-sm text-light-error dark:text-dark-error">
              {aiError}
            </p>
          )}
        </div>
      </section>

      {/* Finished Results View */}
      {finished ? (
        <section aria-label="Kết quả lượt trắc nghiệm" className="flex flex-col gap-4">
          <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-primary dark:border-dark-primary rounded-lg p-5 flex flex-col items-center text-center gap-4">
            <ResilientImage
              src={ASSETS.mascot2d}
              alt="Mèo Kỹ Sư chúc mừng"
              className="w-20 h-20 rounded-full object-cover border-2 border-light-primary dark:border-dark-primary"
            />
            <div className="flex flex-col items-center gap-2">
              <div className="flex flex-wrap items-center justify-center gap-2">
                <span className="font-code text-code-sm px-2.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                  {roundTopicLabel}
                </span>
                {aiSourceMode && (
                  <span className="font-code text-code-sm px-2.5 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container border border-light-tertiary/30 dark:border-dark-tertiary/30">
                    {aiSourceMode === 'gemini' ? 'Gemini AI' : 'Mèo AI'}
                  </span>
                )}
              </div>

              <h2 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {score} / {roundQuestions.length} câu đúng ({finalPct}%)
              </h2>

              {/* Earned XP Pill */}
              <div className="flex flex-col items-center gap-1">
                <span className="inline-flex items-center gap-1.5 px-3.5 py-1 rounded-full bg-warning-container text-on-warning-container border border-warning/40 font-label text-label-lg tabular-nums">
                  <span
                    className="material-symbols-outlined text-[18px] text-warning"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    bolt
                  </span>
                  <span>+{totalXpEarned} XP</span>
                </span>
                <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  +{baseXpEarned} XP ({score} × 5 XP)
                  {perfectBonusXp > 0 ? ` + ${perfectBonusXp} XP hoàn hảo!` : ''}
                </span>
              </div>

              <div className="flex items-center gap-3 font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                <span>Thời gian: {formatDurationLabel(completedElapsed)}</span>
                <span>·</span>
                <span>Chế độ: {modeLabel(mode)}</span>
              </div>

              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty max-w-md pt-1">
                {finalPct === 100
                  ? 'Tuyệt vời! Bạn đạt điểm tuyệt đối và nắm cực chắc kiến thức ESP32!'
                  : finalPct >= 60
                    ? 'Rất tốt! Xem lại phần giải thích bên dưới để chắc chắn không nhầm ở lượt sau nhé.'
                    : 'Đừng lo, Mèo Kỹ Sư đã ghi chú chi tiết từng câu bên dưới để bạn ôn lại ngay!'}
              </p>
            </div>

            <div className="w-full flex flex-col sm:flex-row gap-2 pt-1">
              <button
                type="button"
                onClick={handleRestart}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary hover:bg-light-primary-container transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  refresh
                </span>
                <span className="font-label text-label-lg whitespace-nowrap">Làm lượt mới</span>
              </button>
              <button
                type="button"
                onClick={onGoRoadmap}
                className="flex-1 min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  route
                </span>
                <span className="font-label text-label-lg whitespace-nowrap">Về lộ trình</span>
              </button>
            </div>
          </article>

          {/* Review All Answered Questions Breakdown */}
          <section
            aria-label="Chi tiết đáp án và giải thích"
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3"
          >
            <h3 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface">
              Xem lại toàn bộ {roundQuestions.length} câu hỏi
            </h3>
            <div className="flex flex-col gap-3">
              {roundQuestions.map((q, idx) => {
                const userPick = answers[idx] ?? null;
                const right = userPick === q.correctIndex;
                return (
                  <article
                    key={`${q.id}-${idx}`}
                    className={`rounded-lg border p-3.5 flex flex-col gap-2 ${
                      right
                        ? 'bg-success-container/35 border-success'
                        : 'bg-light-error-container/30 dark:bg-dark-error-container/25 border-light-error dark:border-dark-error'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        Câu {idx + 1} · {q.topic}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 font-label text-label-sm px-2 py-0.5 rounded-full ${
                          right
                            ? 'bg-success-container text-on-success-container'
                            : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                        }`}
                      >
                        <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                          {right ? 'check_circle' : 'cancel'}
                        </span>
                        <span>
                          {right ? 'Đúng' : userPick === null ? 'Hết giờ / Chưa chọn' : 'Sai'}
                        </span>
                      </span>
                    </div>

                    <p className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface text-pretty">
                      {q.question}
                    </p>

                    <div className="flex flex-col gap-1 text-body-sm font-body">
                      <p className="text-light-on-surface dark:text-dark-on-surface">
                        <strong>Bạn chọn:</strong>{' '}
                        {userPick !== null
                          ? `${OPTION_LETTERS[userPick]}. ${q.options[userPick]}`
                          : 'Chưa trả lời'}
                      </p>
                      {!right && (
                        <p className="text-success">
                          <strong>Đáp án đúng:</strong>{' '}
                          {OPTION_LETTERS[q.correctIndex]}. {q.options[q.correctIndex]}
                        </p>
                      )}
                    </div>

                    <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant bg-light-surface-container-lowest dark:bg-dark-surface-container rounded-sm p-2.5 border border-light-outline-variant dark:border-dark-outline-variant text-pretty">
                      <strong>Mèo Kỹ Sư:</strong> {q.explanation}
                    </p>
                  </article>
                );
              })}
            </div>
          </section>
        </section>
      ) : (
        /* Active Quiz Card */
        <section aria-label="Câu hỏi đang làm" className="flex flex-col gap-3">
          {/* Progress Header */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums">
                CÂU {currentIdx + 1} / {roundQuestions.length} · {currentQuestion.topic}
              </span>
              {aiSourceMode && (
                <span className="font-code text-code-sm px-2 py-0.5 rounded-full bg-light-tertiary-container dark:bg-dark-tertiary-container text-light-on-tertiary-container dark:text-dark-on-tertiary-container border border-light-tertiary/30 dark:border-dark-tertiary/30">
                  {aiSourceMode === 'gemini' ? 'Gemini AI' : 'Mèo AI'}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2">
              {mode === 'timed' && (
                <span
                  className={`inline-flex items-center gap-1 font-code text-code-sm px-2.5 py-0.5 rounded-full border tabular-nums ${
                    timeLeft <= 15
                      ? 'bg-light-error-container dark:bg-dark-error-container border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container animate-pulse'
                      : timeLeft <= 35
                        ? 'bg-warning-container border-warning text-on-warning-container'
                        : 'bg-light-secondary-container dark:bg-dark-secondary-container border-light-outline-variant dark:border-dark-outline-variant text-light-on-secondary-container dark:text-dark-on-secondary-container'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    timer
                  </span>
                  <span>{formatClock(timeLeft)}</span>
                </span>
              )}
              <span className="inline-flex items-center gap-0.5 font-code text-code-sm px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container tabular-nums">
                <span
                  className="material-symbols-outlined text-[13px] text-warning"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  aria-hidden="true"
                >
                  bolt
                </span>
                <span>+5 XP/câu</span>
              </span>
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                Điểm: {score}
              </span>
            </div>
          </div>

          <div className="h-2 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
            <div
              className="h-full bg-light-primary dark:bg-dark-primary rounded-full transition-all duration-200"
              style={{
                width: `${
                  roundQuestions.length > 0
                    ? Math.round((answeredCount / roundQuestions.length) * 100)
                    : 0
                }%`,
              }}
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
                    key={`${currentQuestion.id}-opt-${idx}`}
                    type="button"
                    disabled={answered}
                    onClick={() => handleSelectOption(idx)}
                    className={`w-full min-h-[48px] px-3 py-2.5 rounded-lg border text-left flex items-center justify-between gap-2 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${styleClass}`}
                  >
                    <div className="flex items-start gap-2.5">
                      <span className="font-code text-code-sm px-1.5 py-0.5 rounded-sm bg-light-surface-container-lowest/80 dark:bg-dark-surface-container/80 border border-current/20 shrink-0">
                        {OPTION_LETTERS[idx] || idx + 1}
                      </span>
                      <span className="font-body text-body-sm text-pretty">{option}</span>
                    </div>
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
                    {isCorrect
                      ? 'Chính xác! Mèo Kỹ Sư khen bạn:'
                      : 'Chú ý nhé! Mèo Kỹ Sư giải thích:'}
                  </span>
                  <p className="font-body text-body-sm text-pretty">
                    {currentQuestion.explanation}
                  </p>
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
        </section>
      )}

      {/* Quiz History Summary List */}
      <section
        aria-label="Lịch sử làm trắc nghiệm"
        className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-lg p-4 flex flex-col gap-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-1.5">
            <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
              leaderboard
            </span>
            <span>Lịch sử Quiz gần đây</span>
          </h3>

          {quizHistory.length > 0 && (
            <div className="flex items-center gap-2 font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
              <span>{historyStats.totalAttempts} lượt</span>
              <span>·</span>
              <span>TB {historyStats.avgPct}%</span>
              <span>·</span>
              <span className="text-success">Cao nhất {historyStats.bestPct}%</span>
            </div>
          )}
        </div>

        {quizHistory.length === 0 ? (
          <p className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Chưa có lượt làm bài nào được lưu. Hoàn thành 1 lượt ở trên để xem thống kê độ chính xác nhé!
          </p>
        ) : (
          <ul className="flex flex-col gap-2">
            {quizHistory.slice(0, 6).map((attempt) => {
              const pct =
                attempt.total > 0 ? Math.round((attempt.score / attempt.total) * 100) : 0;
              return (
                <li
                  key={attempt.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-sm bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant"
                >
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-code text-code-sm px-1.5 py-0.5 rounded-sm bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container">
                        {modeLabel(attempt.mode)}
                      </span>
                      <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                        {attempt.topic}
                      </span>
                    </div>
                    <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums pt-0.5">
                      {formatAttemptTime(attempt.createdAt)} · {attempt.durationSeconds}s
                    </span>
                  </div>

                  <span
                    className={`font-code text-code-md tabular-nums shrink-0 ${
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
      </section>
    </div>
  );
}
