import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ASSETS,
  LESSONS,
  PRACTICE_STAGES,
  type CodeFillExercise,
  type MatchPairsExercise,
  type McqExercise,
  type PersistedProgress,
  type PinPickExercise,
  type PracticeExercise,
  type PracticeStage,
  type QuizQuestion,
  type TrueFalseExercise,
} from '../data/esp32Data';
import {
  LEVEL_THRESHOLDS,
  MAX_STREAK_FREEZES,
  STREAK_FREEZE_COST_XP,
  calculateStageStars,
  getEffectiveDailyXp,
  getLast7DaysCalendar,
  getLevelInfo,
  getNextActiveStage,
  isStageUnlocked,
} from '../lib/gamification';
import { DailyQuizView } from './DailyQuizView';
import { ResilientImage } from './MascotImage';

export interface PracticeArenaViewProps {
  progress: PersistedProgress;
  onStageComplete: (result: {
    stageId: string;
    stageNumber: number;
    stageTitle: string;
    stars: 1 | 2 | 3;
    accuracy: number;
    xpEarned: number;
    heartsLeft: number;
    maxCombo: number;
  }) => { leveledUp: boolean; newLevel: number; streakIncreased: boolean; usedFreeze: boolean };
  onSpendXpForHearts: (cost: number) => boolean;
  onBuyStreakFreeze: () => Promise<{ ok: boolean; message?: string }>;
  onAskCat: (question: string) => void;
  onOpenLesson: (lessonId: string) => void;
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
  initialStageId?: string | null;
  onClearInitialStage?: () => void;
}

type ArenaTab = 'stages' | 'quiz';

interface StageRewardSummary {
  stars: 1 | 2 | 3;
  accuracy: number;
  baseXp: number;
  comboBonus: number;
  perfectBonus: number;
  totalXp: number;
  heartsLeft: number;
  maxCombo: number;
  leveledUp: boolean;
  newLevel: number;
  streakIncreased: boolean;
  usedFreeze: boolean;
}

const MAX_HEARTS = 5;
const HEART_REFILL_COST_XP = 20;
const HEART_REFILL_AMOUNT = 3;
const OPTION_LETTERS = ['A', 'B', 'C', 'D'] as const;

const UNIT_THEMES: Record<
  number,
  {
    bannerBg: string;
    badgeBg: string;
    accentRing: string;
    subtitle: string;
  }
> = {
  1: {
    bannerBg: 'bg-[#004B71] dark:bg-[#0A3A57] border-[#006494]',
    badgeBg: 'bg-white/15 text-white',
    accentRing: 'ring-[#006494]/40',
    subtitle: 'Nền tảng logic 3.3V, LED, nút nhấn & chân cấm',
  },
  2: {
    bannerBg: 'bg-[#005049] dark:bg-[#0B423D] border-[#0F766E]',
    badgeBg: 'bg-white/15 text-white',
    accentRing: 'ring-[#0F766E]/40',
    subtitle: 'LEDC PWM Core 3.x, ADC1 12-bit, DHT22 & DAC',
  },
  3: {
    bannerBg: 'bg-[#1E3A5F] dark:bg-[#162C47] border-[#2563EB]',
    badgeBg: 'bg-white/15 text-white',
    accentRing: 'ring-[#2563EB]/40',
    subtitle: 'OLED I2C, VSPI tốc độ cao & cầu nối UART2',
  },
  4: {
    bannerBg: 'bg-[#14532D] dark:bg-[#123D24] border-[#15803D]',
    badgeBg: 'bg-white/15 text-white',
    accentRing: 'ring-[#15803D]/40',
    subtitle: 'Wi-Fi 2.4GHz, Servo 50Hz, MQTT & Debug toàn diện',
  },
};

const EXERCISE_TYPE_META: Record<
  PracticeExercise['type'],
  { label: string; icon: string }
> = {
  mcq: { label: 'Trắc nghiệm', icon: 'quiz' },
  'code-fill': { label: 'Lắp ghép Code', icon: 'code' },
  'match-pairs': { label: 'Ghép cặp', icon: 'compare_arrows' },
  'true-false': { label: 'Đúng / Sai', icon: 'fact_check' },
  'pin-pick': { label: 'Chọn chân GPIO', icon: 'memory' },
};

function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function deterministicShuffle<T>(items: readonly T[], seedKey: string): T[] {
  const arr = [...items];
  let seed = hashString(seedKey) || 1;
  for (let i = arr.length - 1; i > 0; i -= 1) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const j = seed % (i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function formatRightAnswerText(exercise: PracticeExercise): string {
  switch (exercise.type) {
    case 'mcq':
      return `${OPTION_LETTERS[exercise.correctIndex] || exercise.correctIndex + 1}. ${
        exercise.options[exercise.correctIndex] ?? ''
      }`;
    case 'code-fill':
      return exercise.blanks.join('  →  ');
    case 'true-false':
      return exercise.isTrue ? 'ĐÚNG' : 'SAI';
    case 'pin-pick':
      return exercise.correctPin;
    case 'match-pairs':
      return exercise.pairs.map((p) => `${p.left} = ${p.right}`).join(' · ');
  }
}

function buildAskCatPrompt(stage: PracticeStage, exercise: PracticeExercise): string {
  const rightAnswer = formatRightAnswerText(exercise);
  const extra =
    exercise.type === 'true-false'
      ? ` Phát biểu: "${exercise.statement}"`
      : exercise.type === 'pin-pick'
        ? ` Tình huống: ${exercise.scenario}`
        : '';
  return `Mèo Kỹ Sư ơi, giải thích kỹ hơn giúp mình câu này ở Màn ${stage.stageNumber} (${stage.title}): "${exercise.prompt}".${extra} Đáp án đúng là "${rightAnswer}". Tại sao lại chọn như vậy và cần lưu ý gì khi đấu mạch ESP32 thật?`;
}

function renderStarsRow(earned: number, sizeClass = 'text-[16px]') {
  return (
    <div className="inline-flex items-center gap-0.5" aria-label={`Đạt ${earned} trên 3 sao`}>
      {[1, 2, 3].map((starIdx) => {
        const filled = starIdx <= earned;
        return (
          <span
            key={starIdx}
            className={`material-symbols-outlined ${sizeClass} ${
              filled
                ? 'text-amber-500 dark:text-amber-400'
                : 'text-light-outline-variant dark:text-dark-outline-variant'
            }`}
            style={{ fontVariationSettings: filled ? "'FILL' 1" : "'FILL' 0" }}
            aria-hidden="true"
          >
            star
          </span>
        );
      })}
    </div>
  );
}

export function PracticeArenaView({
  progress,
  onStageComplete,
  onSpendXpForHearts,
  onBuyStreakFreeze,
  onAskCat,
  onOpenLesson,
  onQuizComplete,
  onGenerateAiQuiz,
  onGoRoadmap,
  initialStageId,
  onClearInitialStage,
}: PracticeArenaViewProps) {
  const [activeTab, setActiveTab] = useState<ArenaTab>('stages');
  const [previewStage, setPreviewStage] = useState<PracticeStage | null>(null);
  const [lockedTooltipStageId, setLockedTooltipStageId] = useState<string | null>(null);

  // Streak Freeze purchase feedback
  const [buyingFreeze, setBuyingFreeze] = useState(false);
  const [freezeNotice, setFreezeNotice] = useState<{ ok: boolean; text: string } | null>(null);
  const freezeTimerRef = useRef<number | null>(null);

  // Active Duolingo Stage Runner state
  const [activeStage, setActiveStage] = useState<PracticeStage | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [heartsLeft, setHeartsLeft] = useState(MAX_HEARTS);
  const [currentCombo, setCurrentCombo] = useState(0);
  const [maxCombo, setMaxCombo] = useState(0);
  const [correctSteps, setCorrectSteps] = useState(0);
  const [totalMistakes, setTotalMistakes] = useState(0);
  const [stepMatchMistakes, setStepMatchMistakes] = useState(0);
  const [checked, setChecked] = useState(false);
  const [lastCheckCorrect, setLastCheckCorrect] = useState(false);
  const [healError, setHealError] = useState<string | null>(null);
  const [stageReward, setStageReward] = useState<StageRewardSummary | null>(null);

  // Per-exercise interactive state
  const [selectedMcq, setSelectedMcq] = useState<number | null>(null);
  const [selectedTrueFalse, setSelectedTrueFalse] = useState<boolean | null>(null);
  const [selectedPin, setSelectedPin] = useState<string | null>(null);
  const [filledSlots, setFilledSlots] = useState<(number | null)[]>([]);
  const [focusedSlot, setFocusedSlot] = useState<number | null>(null);
  const [selectedLeftId, setSelectedLeftId] = useState<string | null>(null);
  const [selectedRightId, setSelectedRightId] = useState<string | null>(null);
  const [matchedPairIds, setMatchedPairIds] = useState<string[]>([]);
  const [wrongFlash, setWrongFlash] = useState<{ leftId: string; rightId: string } | null>(null);

  const stageSubmittedRef = useRef(false);
  const wrongFlashTimerRef = useRef<number | null>(null);
  const runnerTopRef = useRef<HTMLDivElement>(null);

  // Clean up timers on unmount
  useEffect(() => {
    return () => {
      if (freezeTimerRef.current !== null) window.clearTimeout(freezeTimerRef.current);
      if (wrongFlashTimerRef.current !== null) window.clearTimeout(wrongFlashTimerRef.current);
    };
  }, []);

  // Close stage preview modal on Escape
  useEffect(() => {
    if (!previewStage) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewStage(null);
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [previewStage]);

  const completedStages = useMemo(
    () => progress.completedStages ?? {},
    [progress.completedStages],
  );
  const levelInfo = useMemo(() => getLevelInfo(progress.xp), [progress.xp]);
  const effectiveDailyXp = useMemo(
    () => getEffectiveDailyXp({ dailyXp: progress.dailyXp, dailyXpDate: progress.dailyXpDate }),
    [progress.dailyXp, progress.dailyXpDate],
  );
  const dailyXpGoal = Math.max(10, progress.dailyXpGoal || 50);
  const dailyGoalPct = Math.min(100, Math.round((effectiveDailyXp / dailyXpGoal) * 100));
  const dailyGoalReached = effectiveDailyXp >= dailyXpGoal;

  const calendarDays = useMemo(
    () => getLast7DaysCalendar(progress.activityDates ?? []),
    [progress.activityDates],
  );

  const nextActiveStage = useMemo(
    () => getNextActiveStage(PRACTICE_STAGES, completedStages),
    [completedStages],
  );

  const completedStageCount = useMemo(
    () => PRACTICE_STAGES.filter((s) => Boolean(completedStages[s.id])).length,
    [completedStages],
  );

  const totalStarsEarned = useMemo(
    () =>
      PRACTICE_STAGES.reduce((sum, s) => sum + (completedStages[s.id]?.stars ?? 0), 0),
    [completedStages],
  );

  const groupedUnits = useMemo(() => {
    const map = new Map<number, { unitNumber: number; unitTitle: string; stages: PracticeStage[] }>();
    for (const stage of PRACTICE_STAGES) {
      const existing = map.get(stage.unitNumber);
      if (existing) {
        existing.stages.push(stage);
      } else {
        map.set(stage.unitNumber, {
          unitNumber: stage.unitNumber,
          unitTitle: stage.unitTitle,
          stages: [stage],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => a.unitNumber - b.unitNumber);
  }, []);

  const resetExerciseInputs = useCallback((exercise: PracticeExercise | undefined) => {
    if (wrongFlashTimerRef.current !== null) {
      window.clearTimeout(wrongFlashTimerRef.current);
      wrongFlashTimerRef.current = null;
    }
    setChecked(false);
    setLastCheckCorrect(false);
    setHealError(null);
    setSelectedMcq(null);
    setSelectedTrueFalse(null);
    setSelectedPin(null);
    setSelectedLeftId(null);
    setSelectedRightId(null);
    setMatchedPairIds([]);
    setWrongFlash(null);
    setStepMatchMistakes(0);
    if (exercise && exercise.type === 'code-fill') {
      setFilledSlots(Array.from({ length: exercise.blanks.length }, () => null));
      setFocusedSlot(0);
    } else {
      setFilledSlots([]);
      setFocusedSlot(null);
    }
  }, []);

  const launchStage = useCallback(
    (stage: PracticeStage) => {
      stageSubmittedRef.current = false;
      setActiveTab('stages');
      setPreviewStage(null);
      setLockedTooltipStageId(null);
      setActiveStage(stage);
      setStepIdx(0);
      setHeartsLeft(MAX_HEARTS);
      setCurrentCombo(0);
      setMaxCombo(0);
      setCorrectSteps(0);
      setTotalMistakes(0);
      setStageReward(null);
      resetExerciseInputs(stage.exercises[0]);
      window.requestAnimationFrame(() => {
        runnerTopRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    },
    [resetExerciseInputs],
  );

  // Auto-launch stage when initialStageId prop arrives
  useEffect(() => {
    if (!initialStageId) return;
    const found = PRACTICE_STAGES.find((s) => s.id === initialStageId);
    if (found && isStageUnlocked(found.stageNumber, completedStages)) {
      launchStage(found);
    } else if (found) {
      setActiveTab('stages');
      setLockedTooltipStageId(found.id);
    }
    onClearInitialStage?.();
  }, [initialStageId, completedStages, launchStage, onClearInitialStage]);

  const currentExercise: PracticeExercise | undefined = activeStage
    ? activeStage.exercises[stepIdx]
    : undefined;

  // Deterministic shuffled word bank for code-fill
  const shuffledWordBank = useMemo(() => {
    if (!currentExercise || currentExercise.type !== 'code-fill') return [];
    return deterministicShuffle(currentExercise.wordBank, `${currentExercise.id}-bank`);
  }, [currentExercise]);

  // Deterministic shuffled right column for match-pairs (guaranteed non-identical order)
  const shuffledRightPairs = useMemo(() => {
    if (!currentExercise || currentExercise.type !== 'match-pairs') return [];
    const shuffled = deterministicShuffle(currentExercise.pairs, `${currentExercise.id}-right`);
    if (
      shuffled.length > 1 &&
      shuffled.every((item, idx) => item.id === currentExercise.pairs[idx].id)
    ) {
      return [...shuffled.slice(1), shuffled[0]];
    }
    return shuffled;
  }, [currentExercise]);

  // Streak Freeze buy handler
  const handleBuyFreezeClick = async () => {
    if (buyingFreeze) return;
    setBuyingFreeze(true);
    setFreezeNotice(null);
    try {
      const res = await onBuyStreakFreeze();
      setFreezeNotice({
        ok: res.ok,
        text:
          res.message ||
          (res.ok
            ? 'Đã đổi +1 Khiên bảo vệ chuỗi (-100 XP)!'
            : 'Chưa thể đổi Khiên lúc này, kiểm tra lại EXP hoặc giới hạn 5 khiên nhé!'),
      });
      if (freezeTimerRef.current !== null) window.clearTimeout(freezeTimerRef.current);
      freezeTimerRef.current = window.setTimeout(() => setFreezeNotice(null), 4000);
    } catch {
      setFreezeNotice({
        ok: false,
        text: 'Không thể đổi Khiên lúc này, bạn thử lại sau nhé.',
      });
    } finally {
      setBuyingFreeze(false);
    }
  };

  // Code-fill interaction handlers
  const handleWordBankTap = (bankIndex: number) => {
    if (checked || heartsLeft <= 0 || !currentExercise || currentExercise.type !== 'code-fill') {
      return;
    }
    if (filledSlots.includes(bankIndex)) return;

    setFilledSlots((prev) => {
      const next = [...prev];
      const targetSlot =
        focusedSlot !== null && focusedSlot < next.length && next[focusedSlot] === null
          ? focusedSlot
          : next.findIndex((val) => val === null);
      if (targetSlot === -1) return prev;
      next[targetSlot] = bankIndex;
      const nextEmpty = next.findIndex((val) => val === null);
      setFocusedSlot(nextEmpty === -1 ? null : nextEmpty);
      return next;
    });
  };

  const handleBlankSlotTap = (slotIndex: number) => {
    if (checked || heartsLeft <= 0) return;
    if (filledSlots[slotIndex] !== null) {
      setFilledSlots((prev) => {
        const next = [...prev];
        next[slotIndex] = null;
        return next;
      });
      setFocusedSlot(slotIndex);
    } else {
      setFocusedSlot(slotIndex);
    }
  };

  const handleResetCodeFill = () => {
    if (checked || !currentExercise || currentExercise.type !== 'code-fill') return;
    setFilledSlots(Array.from({ length: currentExercise.blanks.length }, () => null));
    setFocusedSlot(0);
  };

  // Match-pairs evaluation helper
  const evaluatePairSelection = (leftId: string, rightId: string, exercise: MatchPairsExercise) => {
    if (leftId === rightId) {
      const nextMatched = [...matchedPairIds, leftId];
      setMatchedPairIds(nextMatched);
      setSelectedLeftId(null);
      setSelectedRightId(null);

      if (nextMatched.length >= exercise.pairs.length) {
        // Exercise passed automatically once all pairs are matched!
        setChecked(true);
        setLastCheckCorrect(true);
        setCorrectSteps((c) => c + 1);
        if (stepMatchMistakes === 0) {
          setCurrentCombo((prev) => {
            const nextCombo = prev + 1;
            setMaxCombo((m) => Math.max(m, nextCombo));
            return nextCombo;
          });
        }
      }
    } else {
      // Wrong match -> flash red & deduct 1 heart
      setWrongFlash({ leftId, rightId });
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setCurrentCombo(0);
      setTotalMistakes((m) => m + 1);
      setStepMatchMistakes((m) => m + 1);
      setHeartsLeft((h) => Math.max(0, h - 1));

      if (wrongFlashTimerRef.current !== null) {
        window.clearTimeout(wrongFlashTimerRef.current);
      }
      wrongFlashTimerRef.current = window.setTimeout(() => {
        setWrongFlash(null);
      }, 650);
    }
  };

  const handleMatchLeftTap = (pairId: string) => {
    if (checked || heartsLeft <= 0 || !currentExercise || currentExercise.type !== 'match-pairs') {
      return;
    }
    if (matchedPairIds.includes(pairId)) return;
    if (selectedLeftId === pairId) {
      setSelectedLeftId(null);
      return;
    }
    if (selectedRightId !== null) {
      evaluatePairSelection(pairId, selectedRightId, currentExercise);
    } else {
      setSelectedLeftId(pairId);
    }
  };

  const handleMatchRightTap = (pairId: string) => {
    if (checked || heartsLeft <= 0 || !currentExercise || currentExercise.type !== 'match-pairs') {
      return;
    }
    if (matchedPairIds.includes(pairId)) return;
    if (selectedRightId === pairId) {
      setSelectedRightId(null);
      return;
    }
    if (selectedLeftId !== null) {
      evaluatePairSelection(selectedLeftId, pairId, currentExercise);
    } else {
      setSelectedRightId(pairId);
    }
  };

  // Check current answer for mcq, code-fill, true-false, pin-pick
  const canCheckCurrent = useMemo(() => {
    if (!currentExercise || checked || heartsLeft <= 0) return false;
    switch (currentExercise.type) {
      case 'mcq':
        return selectedMcq !== null;
      case 'code-fill':
        return (
          filledSlots.length === currentExercise.blanks.length &&
          filledSlots.every((slot) => slot !== null)
        );
      case 'true-false':
        return selectedTrueFalse !== null;
      case 'pin-pick':
        return selectedPin !== null;
      case 'match-pairs':
        return false;
    }
  }, [
    currentExercise,
    checked,
    heartsLeft,
    selectedMcq,
    filledSlots,
    selectedTrueFalse,
    selectedPin,
  ]);

  const handleCheckAnswer = () => {
    if (!currentExercise || !canCheckCurrent) return;

    let isRight = false;
    if (currentExercise.type === 'mcq') {
      isRight = selectedMcq === currentExercise.correctIndex;
    } else if (currentExercise.type === 'code-fill') {
      isRight = currentExercise.blanks.every(
        (expected, idx) =>
          filledSlots[idx] !== null && shuffledWordBank[filledSlots[idx]!] === expected,
      );
    } else if (currentExercise.type === 'true-false') {
      isRight = selectedTrueFalse === currentExercise.isTrue;
    } else if (currentExercise.type === 'pin-pick') {
      isRight = selectedPin === currentExercise.correctPin;
    }

    setChecked(true);
    setLastCheckCorrect(isRight);

    if (isRight) {
      setCorrectSteps((c) => c + 1);
      setCurrentCombo((prev) => {
        const nextCombo = prev + 1;
        setMaxCombo((m) => Math.max(m, nextCombo));
        return nextCombo;
      });
    } else {
      setCurrentCombo(0);
      setTotalMistakes((m) => m + 1);
      setHeartsLeft((h) => Math.max(0, h - 1));
    }
  };

  // Finish stage & award XP strictly ONCE
  const finishActiveStage = () => {
    if (!activeStage || stageSubmittedRef.current) return;
    stageSubmittedRef.current = true;

    const accuracy = Math.min(
      100,
      Math.max(0, Math.round((correctSteps / Math.max(1, correctSteps + totalMistakes)) * 100)),
    );
    const stars = calculateStageStars(accuracy, heartsLeft, MAX_HEARTS);
    const baseXp = activeStage.xpReward;
    const comboBonus = maxCombo >= 2 ? maxCombo * 3 : 0;
    const perfectBonus = totalMistakes === 0 ? 15 : 0;
    const totalXp = baseXp + comboBonus + perfectBonus;

    const callbackResult = onStageComplete({
      stageId: activeStage.id,
      stageNumber: activeStage.stageNumber,
      stageTitle: activeStage.title,
      stars,
      accuracy,
      xpEarned: totalXp,
      heartsLeft,
      maxCombo,
    });

    setStageReward({
      stars,
      accuracy,
      baseXp,
      comboBonus,
      perfectBonus,
      totalXp,
      heartsLeft,
      maxCombo,
      leveledUp: callbackResult.leveledUp,
      newLevel: callbackResult.newLevel,
      streakIncreased: callbackResult.streakIncreased,
      usedFreeze: callbackResult.usedFreeze,
    });
  };

  const handleContinueStep = () => {
    if (!activeStage) return;
    if (stepIdx + 1 < activeStage.exercises.length) {
      const nextStep = stepIdx + 1;
      setStepIdx(nextStep);
      resetExerciseInputs(activeStage.exercises[nextStep]);
    } else {
      finishActiveStage();
    }
  };

  const handleHealHearts = () => {
    setHealError(null);
    const ok = onSpendXpForHearts(HEART_REFILL_COST_XP);
    if (!ok) {
      setHealError(
        `Bạn cần tối thiểu ${HEART_REFILL_COST_XP} XP để hồi ${HEART_REFILL_AMOUNT} tim (hiện có ${progress.xp} XP). Bạn có thể chơi lại từ đầu màn miễn phí!`,
      );
      return;
    }
    setHeartsLeft(HEART_REFILL_AMOUNT);
    // Resume current step cleanly: keep matched pairs if match-pairs, otherwise let user retry current step
    if (currentExercise && currentExercise.type !== 'match-pairs') {
      resetExerciseInputs(currentExercise);
    } else {
      setWrongFlash(null);
      setSelectedLeftId(null);
      setSelectedRightId(null);
      setHealError(null);
    }
  };

  const handleExitToMap = () => {
    setActiveStage(null);
    setStageReward(null);
    setPreviewStage(null);
  };

  const getRelatedLesson = (lessonId?: string) =>
    lessonId ? LESSONS.find((l) => l.id === lessonId) : undefined;

  // =========================================================================
  // RENDER: STAGE CLEAR CELEBRATION SCREEN
  // =========================================================================
  if (activeStage && stageReward) {
    const nextStage = PRACTICE_STAGES.find(
      (s) => s.stageNumber === activeStage.stageNumber + 1,
    );
    const relatedLesson = getRelatedLesson(activeStage.relatedLessonId);
    const latestLevelInfo = getLevelInfo(progress.xp);
    const promotedLevelTitle =
      LEVEL_THRESHOLDS.find((t) => t.level === stageReward.newLevel)?.title ??
      latestLevelInfo.title;

    return (
      <div
        ref={runnerTopRef}
        className="flex flex-col gap-5 lg:max-w-2xl lg:mx-auto w-full"
      >
        <section
          aria-label="Hoàn thành màn luyện tập"
          className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-2 border-success rounded-xl p-5 flex flex-col items-center text-center gap-4"
        >
          <div className="relative">
            <ResilientImage
              src={ASSETS.mascot2d}
              alt="Mèo Kỹ Sư chúc mừng vượt màn"
              className="w-24 h-24 rounded-full object-cover border-4 border-success"
            />
            <span className="absolute -bottom-1 -right-1 w-8 h-8 rounded-full bg-amber-400 text-[#451A03] flex items-center justify-center border-2 border-light-surface-container-lowest dark:border-dark-surface-container-lowest">
              <span
                className="material-symbols-outlined text-[18px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                {activeStage.isBoss ? 'emoji_events' : 'check_circle'}
              </span>
            </span>
          </div>

          <div className="flex flex-col items-center gap-1.5">
            <span className="font-code text-code-sm px-2.5 py-0.5 rounded-full bg-success-container text-on-success-container">
              MÀN {activeStage.stageNumber} · {activeStage.isBoss ? 'BOSS CHẶNG' : `CHẶNG ${activeStage.unitNumber}`}
            </span>
            <h2 className="font-display text-display-lg-mobile text-light-on-surface dark:text-dark-on-surface text-balance">
              Hoàn thành: {activeStage.title}!
            </h2>

            <div className="pt-1 flex flex-col items-center gap-1">
              {renderStarsRow(stageReward.stars, 'text-[34px]')}
              <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                {stageReward.stars === 3
                  ? 'Hoàn hảo tuyệt đối! Mèo Kỹ Sư cực kỳ tự hào!'
                  : stageReward.stars === 2
                    ? 'Làm tốt lắm! Chỉ còn một chút nữa là chạm mốc 3 sao!'
                    : 'Đã vượt màn! Chơi lại bất kỳ lúc nào để nâng lên 3 sao nhé!'}
              </span>
            </div>
          </div>

          {/* Dynamic Level-Up / Streak / Freeze Celebration Banners */}
          {(stageReward.leveledUp || stageReward.usedFreeze || stageReward.streakIncreased) && (
            <div className="w-full flex flex-col gap-2">
              {stageReward.leveledUp && (
                <div className="w-full rounded-lg bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary px-3.5 py-2.5 flex items-center justify-center gap-2">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    celebration
                  </span>
                  <span className="font-label text-label-lg">
                    Thăng cấp Lv.{stageReward.newLevel} · {promotedLevelTitle}!
                  </span>
                </div>
              )}

              {stageReward.usedFreeze ? (
                <div className="w-full rounded-lg bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-primary/40 dark:border-dark-primary/40 px-3.5 py-2.5 flex items-center justify-center gap-2">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    shield
                  </span>
                  <span className="font-label text-label-sm">
                    Khiên bảo vệ đã cứu chuỗi học của bạn! Chuỗi hiện tại: {progress.streakDays} ngày
                  </span>
                </div>
              ) : stageReward.streakIncreased ? (
                <div className="w-full rounded-lg bg-warning-container text-on-warning-container border border-warning/40 px-3.5 py-2.5 flex items-center justify-center gap-2">
                  <span
                    className="material-symbols-outlined text-[20px] text-warning"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    local_fire_department
                  </span>
                  <span className="font-label text-label-sm">
                    Chuỗi lửa rực cháy! Bạn đang duy trì {progress.streakDays} ngày học liên tiếp!
                  </span>
                </div>
              ) : null}
            </div>
          )}

          {/* Key Performance Stats */}
          <div className="w-full grid grid-cols-3 gap-2">
            <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-col items-center">
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Chính xác
              </span>
              <span className="font-display text-headline-md text-success tabular-nums">
                {stageReward.accuracy}%
              </span>
            </div>
            <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-col items-center">
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Combo max
              </span>
              <span className="font-display text-headline-md text-warning tabular-nums">
                x{Math.max(1, stageReward.maxCombo)}
              </span>
            </div>
            <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-2.5 flex flex-col items-center">
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Tim còn
              </span>
              <span className="font-display text-headline-md text-light-error dark:text-dark-error tabular-nums">
                {stageReward.heartsLeft}/{MAX_HEARTS}
              </span>
            </div>
          </div>

          {/* XP Breakdown Card */}
          <div className="w-full rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex flex-col gap-2 text-left">
            <div className="flex items-center justify-between text-body-sm font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span>XP cơ bản (Màn {activeStage.stageNumber})</span>
              <span className="font-code text-code-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                +{stageReward.baseXp} XP
              </span>
            </div>
            <div className="flex items-center justify-between text-body-sm font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span>Thưởng Combo (tối đa x{Math.max(1, stageReward.maxCombo)})</span>
              <span className="font-code text-code-md text-warning tabular-nums">
                +{stageReward.comboBonus} XP
              </span>
            </div>
            <div className="flex items-center justify-between text-body-sm font-body text-light-on-surface-variant dark:text-dark-on-surface-variant">
              <span>Thưởng Hoàn hảo (không mất tim)</span>
              <span className="font-code text-code-md text-success tabular-nums">
                +{stageReward.perfectBonus} XP
              </span>
            </div>
            <div className="border-t border-light-outline-variant dark:border-dark-outline-variant pt-2 flex items-center justify-between">
              <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface">
                Tổng EXP nhận được
              </span>
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-display text-title-md tabular-nums">
                <span
                  className="material-symbols-outlined text-[16px] text-warning"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  aria-hidden="true"
                >
                  bolt
                </span>
                +{stageReward.totalXp} XP
              </span>
            </div>
          </div>

          {/* CTAs */}
          <div className="w-full flex flex-col sm:flex-row gap-2.5 pt-1">
            {nextStage && (
              <button
                type="button"
                onClick={() => launchStage(nextStage)}
                className="flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-success text-on-success border-b-4 border-[#0F5A2B] active:border-b-0 active:translate-y-0.5 transition-all"
              >
                <span className="font-label text-label-lg whitespace-nowrap">
                  Màn tiếp theo (Màn {nextStage.stageNumber})
                </span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  arrow_forward
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExitToMap}
              className={`flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border transition-colors ${
                nextStage
                  ? 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary'
                  : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-light-primary dark:border-dark-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                map
              </span>
              <span className="font-label text-label-lg whitespace-nowrap">
                Về bản đồ hành trình
              </span>
            </button>
          </div>

          {relatedLesson && (
            <button
              type="button"
              onClick={() => onOpenLesson(relatedLesson.id)}
              className="inline-flex items-center gap-1.5 font-label text-label-sm text-light-primary dark:text-dark-primary hover:underline pt-1"
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                menu_book
              </span>
              <span>Ôn lại Bài {relatedLesson.lessonNumber}: {relatedLesson.shortTitle}</span>
            </button>
          )}
        </section>
      </div>
    );
  }

  // =========================================================================
  // RENDER: FULL-FOCUS DUOLINGO STAGE RUNNER
  // =========================================================================
  if (activeStage && currentExercise) {
    const totalSteps = activeStage.exercises.length;
    const progressPct = Math.round(((stepIdx + (checked ? 1 : 0)) / totalSteps) * 100);
    const typeMeta = EXERCISE_TYPE_META[currentExercise.type];
    const isOutOfHearts = heartsLeft <= 0;

    return (
      <div
        ref={runnerTopRef}
        className="flex flex-col gap-4 lg:max-w-2xl lg:mx-auto w-full"
      >
        {/* Runner Top Bar: Exit + Animated Progress Bar + Combo + 5 Hearts */}
        <header className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-xl px-3 py-2.5 flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleExitToMap}
            aria-label="Thoát màn luyện tập về bản đồ"
            className="min-w-[40px] min-h-[40px] rounded-lg flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low transition-colors shrink-0"
          >
            <span className="material-symbols-outlined text-[22px]" aria-hidden="true">
              close
            </span>
          </button>

          <div className="flex-1 min-w-0 flex flex-col gap-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant truncate">
                Màn {activeStage.stageNumber} · {stepIdx + 1}/{totalSteps}
              </span>
              {currentCombo >= 2 && (
                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm shrink-0">
                  <span
                    className="material-symbols-outlined text-[14px] text-warning"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    local_fire_department
                  </span>
                  <span>Combo x{currentCombo}</span>
                </span>
              )}
            </div>
            <div
              className="h-3 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden"
              role="progressbar"
              aria-valuenow={progressPct}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Tiến độ màn chơi"
            >
              <div
                className="h-full rounded-full bg-success transition-all duration-300 relative"
                style={{ width: `${Math.max(8, progressPct)}%` }}
              >
                <div className="absolute inset-x-1.5 top-0.5 h-1 rounded-full bg-white/30" />
              </div>
            </div>
          </div>

          <div
            className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border font-code text-code-md tabular-nums shrink-0 ${
              heartsLeft <= 1
                ? 'bg-light-error-container dark:bg-dark-error-container border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container'
                : 'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface'
            }`}
            aria-label={`Còn ${heartsLeft} trên ${MAX_HEARTS} tim`}
          >
            <span
              className="material-symbols-outlined text-[18px] text-red-600 dark:text-red-400"
              style={{ fontVariationSettings: heartsLeft > 0 ? "'FILL' 1" : "'FILL' 0" }}
              aria-hidden="true"
            >
              favorite
            </span>
            <span>
              {heartsLeft}/{MAX_HEARTS}
            </span>
          </div>
        </header>

        {/* Out-of-Hearts Recovery Panel */}
        {isOutOfHearts ? (
          <section
            aria-label="Hết tim luyện tập"
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border-2 border-light-error dark:border-dark-error rounded-xl p-5 flex flex-col items-center text-center gap-4"
          >
            <ResilientImage
              src={ASSETS.mascot2d}
              alt="Mèo Kỹ Sư tiếp sức"
              className="w-20 h-20 rounded-full object-cover border-2 border-light-error dark:border-dark-error"
            />
            <div className="flex flex-col gap-1.5">
              <span className="font-code text-code-sm text-light-error dark:text-dark-error">
                0/{MAX_HEARTS} TIM · THỬ THÁCH {stepIdx + 1}/{totalSteps}
              </span>
              <h2 className="font-display text-headline-lg text-light-on-surface dark:text-dark-on-surface">
                Hết tim rồi! Mèo Kỹ Sư tiếp sức nhé
              </h2>
              <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty max-w-md">
                Đừng nản chí! Bạn có thể dùng <strong>{HEART_REFILL_COST_XP} XP</strong> để hồi ngay{' '}
                <strong>{HEART_REFILL_AMOUNT} tim</strong> và làm tiếp thử thách hiện tại, hoặc chơi lại từ đầu màn miễn phí.
              </p>
              <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums">
                EXP hiện có của bạn: {progress.xp} XP
              </span>
            </div>

            {healError && (
              <p className="w-full rounded-lg bg-light-error-container/60 dark:bg-dark-error-container/60 text-light-on-error-container dark:text-dark-on-error-container px-3 py-2 font-body text-body-sm">
                {healError}
              </p>
            )}

            <div className="w-full flex flex-col gap-2.5">
              <button
                type="button"
                onClick={handleHealHearts}
                className="w-full min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-b-4 border-[#003351] dark:border-[#4BA3E3] active:border-b-0 active:translate-y-0.5 transition-all"
              >
                <span
                  className="material-symbols-outlined text-[19px]"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  aria-hidden="true"
                >
                  favorite
                </span>
                <span className="font-label text-label-lg">
                  Hồi {HEART_REFILL_AMOUNT} tim ({HEART_REFILL_COST_XP} XP)
                </span>
              </button>

              <button
                type="button"
                onClick={() => launchStage(activeStage)}
                className="w-full min-h-[46px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary transition-colors"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  refresh
                </span>
                <span className="font-label text-label-lg">Chơi lại từ đầu màn</span>
              </button>

              <button
                type="button"
                onClick={handleExitToMap}
                className="w-full min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface transition-colors"
              >
                <span className="font-label text-label-sm">Thoát về bản đồ</span>
              </button>
            </div>
          </section>
        ) : (
          /* Active Exercise Card */
          <>
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 sm:p-5 flex flex-col gap-4">
              {/* Exercise Type Badge + Prompt */}
              <div className="flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-label text-label-sm">
                    <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                      {typeMeta.icon}
                    </span>
                    <span>{typeMeta.label}</span>
                  </span>
                  <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                    +{currentExercise.xp ?? 10} XP
                  </span>
                </div>

                <h2 className="font-title text-title-md sm:text-headline-md text-light-on-surface dark:text-dark-on-surface text-pretty">
                  {currentExercise.prompt}
                </h2>
              </div>

              {/* 1. MCQ EXERCISE */}
              {currentExercise.type === 'mcq' && (
                <McqExerciseBody
                  exercise={currentExercise}
                  selectedIndex={selectedMcq}
                  checked={checked}
                  onSelect={(idx) => setSelectedMcq(idx)}
                />
              )}

              {/* 2. CODE-FILL (DUOLINGO WORD-BANK) EXERCISE */}
              {currentExercise.type === 'code-fill' && (
                <CodeFillExerciseBody
                  exercise={currentExercise}
                  shuffledWordBank={shuffledWordBank}
                  filledSlots={filledSlots}
                  focusedSlot={focusedSlot}
                  checked={checked}
                  onSlotTap={handleBlankSlotTap}
                  onWordTap={handleWordBankTap}
                  onReset={handleResetCodeFill}
                />
              )}

              {/* 3. MATCH-PAIRS EXERCISE */}
              {currentExercise.type === 'match-pairs' && (
                <MatchPairsExerciseBody
                  exercise={currentExercise}
                  rightItems={shuffledRightPairs}
                  selectedLeftId={selectedLeftId}
                  selectedRightId={selectedRightId}
                  matchedPairIds={matchedPairIds}
                  wrongFlash={wrongFlash}
                  onTapLeft={handleMatchLeftTap}
                  onTapRight={handleMatchRightTap}
                />
              )}

              {/* 4. TRUE / FALSE EXERCISE */}
              {currentExercise.type === 'true-false' && (
                <TrueFalseExerciseBody
                  exercise={currentExercise}
                  selectedValue={selectedTrueFalse}
                  checked={checked}
                  onSelect={(val) => setSelectedTrueFalse(val)}
                />
              )}

              {/* 5. PIN-PICK EXERCISE */}
              {currentExercise.type === 'pin-pick' && (
                <PinPickExerciseBody
                  exercise={currentExercise}
                  selectedPin={selectedPin}
                  checked={checked}
                  onSelect={(pin) => setSelectedPin(pin)}
                />
              )}
            </article>

            {/* Primary Check CTA (for non-match-pairs before checking) */}
            {!checked && currentExercise.type !== 'match-pairs' && (
              <button
                type="button"
                disabled={!canCheckCurrent}
                onClick={handleCheckAnswer}
                className={`w-full min-h-[50px] rounded-xl font-label text-label-lg transition-all flex items-center justify-center gap-2 ${
                  canCheckCurrent
                    ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-b-4 border-[#003351] dark:border-[#4BA3E3] active:border-b-0 active:translate-y-0.5'
                    : 'bg-light-surface-container dark:bg-dark-surface-container text-light-outline dark:text-dark-outline border border-light-outline-variant dark:border-dark-outline-variant cursor-not-allowed'
                }`}
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  check_circle
                </span>
                <span>Kiểm tra</span>
              </button>
            )}

            {/* Instant Duolingo Bottom Feedback Banner */}
            {checked && (
              <section
                aria-live="polite"
                className={`rounded-xl border-2 p-4 flex flex-col gap-3 ${
                  lastCheckCorrect
                    ? 'bg-success-container border-success text-on-success-container'
                    : 'bg-light-error-container dark:bg-dark-error-container border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container'
                }`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <span
                      className="material-symbols-outlined text-[22px]"
                      style={{ fontVariationSettings: "'FILL' 1" }}
                      aria-hidden="true"
                    >
                      {lastCheckCorrect ? 'check_circle' : 'cancel'}
                    </span>
                    <span className="font-display text-title-md">
                      {lastCheckCorrect
                        ? `Chính xác! +${currentExercise.xp ?? 10} XP`
                        : 'Chưa đúng — Mất 1 tim'}
                    </span>
                  </div>

                  {lastCheckCorrect && currentCombo >= 2 && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-warning-container text-on-warning-container font-label text-label-sm">
                      <span
                        className="material-symbols-outlined text-[14px] text-warning"
                        style={{ fontVariationSettings: "'FILL' 1" }}
                        aria-hidden="true"
                      >
                        local_fire_department
                      </span>
                      <span>Combo x{currentCombo}!</span>
                    </span>
                  )}
                </div>

                {!lastCheckCorrect && (
                  <div className="rounded-lg bg-light-surface-container-lowest/85 dark:bg-dark-surface-container/85 px-3 py-2 border border-current/20 text-light-on-surface dark:text-dark-on-surface">
                    <span className="font-label text-label-sm block opacity-80">Đáp án đúng:</span>
                    <span className="font-code text-code-md break-words">
                      {formatRightAnswerText(currentExercise)}
                    </span>
                  </div>
                )}

                <div className="flex items-start gap-2.5 rounded-lg bg-light-surface-container-lowest/75 dark:bg-dark-surface-container/75 p-2.5 text-light-on-surface dark:text-dark-on-surface">
                  <ResilientImage
                    src={ASSETS.mascot2d}
                    alt="Mèo Kỹ Sư giải thích"
                    className="w-9 h-9 rounded-full object-cover border border-current/20 shrink-0"
                  />
                  <p className="font-body text-body-sm text-pretty leading-relaxed">
                    <strong className="font-semibold">Mèo Kỹ Sư: </strong>
                    {currentExercise.explanation}
                  </p>
                </div>

                <div className="flex flex-col sm:flex-row gap-2">
                  {!lastCheckCorrect && (
                    <button
                      type="button"
                      onClick={() => onAskCat(buildAskCatPrompt(activeStage, currentExercise))}
                      className="sm:flex-1 min-h-[46px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-light-surface-container-lowest dark:bg-dark-surface-container text-light-primary dark:text-dark-primary border border-light-primary/40 dark:border-dark-primary/40 hover:bg-light-secondary-container/40 transition-colors"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        smart_toy
                      </span>
                      <span className="font-label text-label-lg whitespace-nowrap">
                        Hỏi Mèo AI thêm
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={handleContinueStep}
                    className={`sm:flex-1 min-h-[48px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl font-label text-label-lg border-b-4 active:border-b-0 active:translate-y-0.5 transition-all ${
                      lastCheckCorrect
                        ? 'bg-success text-on-success border-[#0F5A2B]'
                        : 'bg-light-error dark:bg-dark-error text-light-on-error dark:text-dark-on-error border-[#7A1010] dark:border-[#C95C50]'
                    }`}
                  >
                    <span>
                      {stepIdx + 1 < totalSteps ? 'Tiếp tục' : 'Hoàn thành màn'}
                    </span>
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      arrow_forward
                    </span>
                  </button>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    );
  }

  // =========================================================================
  // RENDER: MAIN ARENA VIEW (SEGMENTED MODE BAR + STAGE MAP OR DAILY QUIZ)
  // =========================================================================
  const canAffordFreeze =
    progress.xp >= STREAK_FREEZE_COST_XP && progress.streakFreezes < MAX_STREAK_FREEZES;

  return (
    <div className="flex flex-col gap-5 lg:max-w-4xl lg:mx-auto w-full">
      {/* Top Segmented Mode Bar */}
      <nav
        aria-label="Chế độ luyện tập"
        className="bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-1 grid grid-cols-2 gap-1"
      >
        <button
          type="button"
          aria-pressed={activeTab === 'stages'}
          onClick={() => setActiveTab('stages')}
          className={`min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-center gap-1.5 font-label text-label-lg transition-colors ${
            activeTab === 'stages'
              ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
            map
          </span>
          <span className="truncate">Hành trình 12 màn</span>
        </button>

        <button
          type="button"
          aria-pressed={activeTab === 'quiz'}
          onClick={() => setActiveTab('quiz')}
          className={`min-h-[44px] px-3 py-2 rounded-lg flex items-center justify-center gap-1.5 font-label text-label-lg transition-colors ${
            activeTab === 'quiz'
              ? 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary shadow-sm'
              : 'text-light-on-surface-variant dark:text-dark-on-surface-variant hover:text-light-on-surface dark:hover:text-dark-on-surface'
          }`}
        >
          <span className="material-symbols-outlined text-[18px] shrink-0" aria-hidden="true">
            auto_awesome
          </span>
          <span className="truncate">Ôn tập &amp; Đề AI</span>
        </button>
      </nav>

      {activeTab === 'quiz' ? (
        <DailyQuizView
          quizHistory={progress.quizHistory}
          onQuizComplete={onQuizComplete}
          onGenerateAiQuiz={onGenerateAiQuiz}
          onGoRoadmap={onGoRoadmap}
        />
      ) : (
        <div className="flex flex-col gap-5">
          {/* Gamification Header Strip */}
          <section
            aria-label="Cấp độ, EXP và chuỗi học tập"
            className="grid grid-cols-1 md:grid-cols-2 gap-3"
          >
            {/* Card 1: Level + Total EXP + Daily XP Goal */}
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 flex flex-col justify-between gap-3.5">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div className="w-11 h-11 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary flex flex-col items-center justify-center shrink-0">
                    <span className="font-code text-[10px] leading-none opacity-80">LV</span>
                    <span className="font-display text-title-md leading-tight tabular-nums">
                      {levelInfo.level}
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <span className="font-label text-label-sm text-light-primary dark:text-dark-primary">
                      Lv.{levelInfo.level} · Cấp kỹ sư
                    </span>
                    <h2 className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface truncate">
                      {levelInfo.title}
                    </h2>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-warning-container text-on-warning-container font-code text-code-md tabular-nums shrink-0">
                  <span
                    className="material-symbols-outlined text-[15px] text-warning"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    bolt
                  </span>
                  <span>{progress.xp} XP</span>
                </span>
              </div>

              {/* Level Progress Bar */}
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between text-code-sm font-code text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                  <span>
                    {levelInfo.isMaxLevel
                      ? 'Đã chạm đỉnh Lv.10!'
                      : `Tiến tới Lv.${levelInfo.level + 1}`}
                  </span>
                  <span>
                    {levelInfo.isMaxLevel
                      ? `${progress.xp} XP`
                      : `${progress.xp} / ${levelInfo.nextLevelXp} XP`}
                  </span>
                </div>
                <div className="h-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                  <div
                    className="h-full rounded-full bg-light-primary dark:bg-dark-primary transition-all duration-300"
                    style={{ width: `${levelInfo.progressPct}%` }}
                  />
                </div>
              </div>

              {/* Daily XP Goal Bar */}
              <div className="pt-2.5 border-t border-light-outline-variant dark:border-dark-outline-variant flex flex-col gap-1.5">
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="font-label text-label-sm text-light-on-surface dark:text-dark-on-surface flex items-center gap-1">
                    <span
                      className={`material-symbols-outlined text-[15px] ${
                        dailyGoalReached
                          ? 'text-success'
                          : 'text-light-primary dark:text-dark-primary'
                      }`}
                      style={{ fontVariationSettings: "'FILL' 1" }}
                      aria-hidden="true"
                    >
                      {dailyGoalReached ? 'verified' : 'flag'}
                    </span>
                    <span>Mục tiêu hôm nay</span>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {dailyGoalReached && (
                      <span className="px-2 py-0.5 rounded-full bg-success-container text-on-success-container font-label text-[10px]">
                        Đạt mục tiêu!
                      </span>
                    )}
                    <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      {effectiveDailyXp} / {dailyXpGoal} XP
                    </span>
                  </div>
                </div>
                <div className="h-2.5 rounded-full bg-light-surface-container dark:bg-dark-surface-container overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-all duration-300 ${
                      dailyGoalReached
                        ? 'bg-success'
                        : 'bg-amber-500 dark:bg-amber-400'
                    }`}
                    style={{ width: `${dailyGoalPct}%` }}
                  />
                </div>
              </div>
            </article>

            {/* Card 2: 7-Day Streak Flame Strip + Streak Freeze */}
            <article className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-4 flex flex-col justify-between gap-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                      progress.streakDays > 0
                        ? 'bg-warning-container text-warning'
                        : 'bg-light-surface-container dark:bg-dark-surface-container text-light-outline dark:text-dark-outline'
                    }`}
                  >
                    <span
                      className="material-symbols-outlined text-[26px]"
                      style={{ fontVariationSettings: progress.streakDays > 0 ? "'FILL' 1" : "'FILL' 0" }}
                      aria-hidden="true"
                    >
                      local_fire_department
                    </span>
                  </div>
                  <div className="flex flex-col min-w-0">
                    <div className="flex items-baseline gap-1.5">
                      <span className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface tabular-nums">
                        {progress.streakDays} ngày
                      </span>
                      <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                        chuỗi lửa
                      </span>
                    </div>
                    <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                      Kỷ lục: {Math.max(progress.longestStreak, progress.streakDays)} ngày
                    </span>
                  </div>
                </div>

                <span
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container font-code text-code-sm tabular-nums shrink-0"
                  title="Khiên bảo vệ chuỗi (tự kích hoạt nếu bạn lỡ nghỉ 1 ngày)"
                >
                  <span
                    className="material-symbols-outlined text-[15px] text-light-primary dark:text-dark-primary"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    shield
                  </span>
                  <span>
                    {progress.streakFreezes}/{MAX_STREAK_FREEZES}
                  </span>
                </span>
              </div>

              {/* 7-Day Calendar Flame Circles */}
              <div className="grid grid-cols-7 gap-1" role="list" aria-label="Chuỗi học 7 ngày gần nhất">
                {calendarDays.map((day) => (
                  <div
                    key={day.dateKey}
                    role="listitem"
                    className="flex flex-col items-center gap-1"
                  >
                    <span
                      className={`font-code text-[10px] ${
                        day.isToday
                          ? 'text-light-primary dark:text-dark-primary font-bold'
                          : 'text-light-on-surface-variant dark:text-dark-on-surface-variant'
                      }`}
                    >
                      {day.weekdayLabel}
                    </span>
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${
                        day.active
                          ? 'bg-gradient-to-br from-amber-400 to-orange-500 text-white shadow-sm shadow-orange-500/30'
                          : day.isToday
                            ? 'border-2 border-dashed border-light-primary dark:border-dark-primary text-light-primary dark:text-dark-primary'
                            : 'bg-light-surface-container-low dark:bg-dark-surface-container text-light-outline dark:text-dark-outline'
                      }`}
                      title={`${day.weekdayLabel} (${day.dateKey}): ${
                        day.active ? 'Đã học' : day.isToday ? 'Hôm nay' : 'Chưa học'
                      }`}
                    >
                      {day.active ? (
                        <span
                          className="material-symbols-outlined text-[17px]"
                          style={{ fontVariationSettings: "'FILL' 1" }}
                          aria-hidden="true"
                        >
                          local_fire_department
                        </span>
                      ) : (
                        <span className="font-code text-[11px] tabular-nums">{day.dayNumber}</span>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Quick Streak Freeze Buy Action */}
              <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-light-outline-variant dark:border-dark-outline-variant flex-wrap">
                <span className="font-body text-body-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
                  {progress.streakFreezes >= MAX_STREAK_FREEZES
                    ? 'Khiên đã đầy tối đa (5/5)'
                    : progress.xp < STREAK_FREEZE_COST_XP
                      ? `Thiếu ${STREAK_FREEZE_COST_XP - progress.xp} XP để đổi Khiên`
                      : 'Tự động cứu chuỗi nếu nghỉ 1 ngày'}
                </span>
                <button
                  type="button"
                  disabled={!canAffordFreeze || buyingFreeze}
                  onClick={handleBuyFreezeClick}
                  className={`min-h-[34px] inline-flex items-center gap-1 px-3 py-1 rounded-lg font-label text-label-sm transition-colors ${
                    canAffordFreeze && !buyingFreeze
                      ? 'bg-light-secondary-container dark:bg-dark-secondary-container text-light-on-secondary-container dark:text-dark-on-secondary-container border border-light-primary/40 dark:border-dark-primary/40 hover:bg-light-primary hover:text-light-on-primary dark:hover:bg-dark-primary dark:hover:text-dark-on-primary'
                      : 'bg-light-surface-container dark:bg-dark-surface-container text-light-outline dark:text-dark-outline border border-light-outline-variant dark:border-dark-outline-variant cursor-not-allowed'
                  }`}
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    shield
                  </span>
                  <span className="whitespace-nowrap">
                    {buyingFreeze ? 'Đang đổi...' : `Đổi Khiên (${STREAK_FREEZE_COST_XP} XP)`}
                  </span>
                </button>
              </div>

              {freezeNotice && (
                <p
                  role="status"
                  className={`font-body text-body-sm px-2.5 py-1.5 rounded-lg ${
                    freezeNotice.ok
                      ? 'bg-success-container text-on-success-container'
                      : 'bg-light-error-container dark:bg-dark-error-container text-light-on-error-container dark:text-dark-on-error-container'
                  }`}
                >
                  {freezeNotice.text}
                </p>
              )}
            </article>
          </section>

          {/* Journey Summary & 1-Tap Continue Bar */}
          <section
            aria-label="Tiếp tục nhanh"
            className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-xl p-3.5 flex flex-wrap items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0">
              <ResilientImage
                src={ASSETS.mascot2d}
                alt="Mèo Kỹ Sư dẫn đường"
                className="w-11 h-11 rounded-full object-cover border-2 border-light-primary dark:border-dark-primary shrink-0"
              />
              <div className="flex flex-col min-w-0">
                <span className="font-code text-code-sm text-light-primary dark:text-dark-primary tabular-nums">
                  {completedStageCount}/{PRACTICE_STAGES.length} MÀN · {totalStarsEarned}/{PRACTICE_STAGES.length * 3} ★
                </span>
                <span className="font-title text-title-sm text-light-on-surface dark:text-dark-on-surface truncate">
                  {completedStageCount >= PRACTICE_STAGES.length
                    ? 'Đã phá đảo toàn bộ 12 màn ESP32!'
                    : `Màn tiếp theo: Màn ${nextActiveStage.stageNumber} · ${nextActiveStage.title}`}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => launchStage(nextActiveStage)}
              className="w-full sm:w-auto min-h-[42px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-b-4 border-[#003351] dark:border-[#4BA3E3] active:border-b-0 active:translate-y-0.5 transition-all shrink-0"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                play_arrow
              </span>
              <span className="font-label text-label-lg whitespace-nowrap">
                {completedStages[nextActiveStage.id]
                  ? `Ôn Màn ${nextActiveStage.stageNumber}`
                  : `Chơi Màn ${nextActiveStage.stageNumber}`}
              </span>
            </button>
          </section>

          {/* 4 Units Winding Stage Path */}
          <div className="flex flex-col gap-6">
            {groupedUnits.map((unit) => {
              const theme = UNIT_THEMES[unit.unitNumber] || UNIT_THEMES[1];
              const unitDoneCount = unit.stages.filter((s) => Boolean(completedStages[s.id])).length;
              const unitStars = unit.stages.reduce(
                (sum, s) => sum + (completedStages[s.id]?.stars ?? 0),
                0,
              );
              const unitPct = Math.round((unitDoneCount / Math.max(1, unit.stages.length)) * 100);

              return (
                <section
                  key={unit.unitNumber}
                  aria-label={`Chặng ${unit.unitNumber}: ${unit.unitTitle}`}
                  className="bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-xl overflow-hidden"
                >
                  {/* Bold Colored Unit Banner */}
                  <div className={`${theme.bannerBg} border-b p-4 text-white flex flex-col gap-2.5`}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex flex-col gap-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className={`font-code text-code-sm px-2 py-0.5 rounded-full ${theme.badgeBg}`}>
                            CHẶNG {unit.unitNumber}
                          </span>
                          <span className="font-code text-code-sm text-white/85 tabular-nums">
                            {unitDoneCount}/{unit.stages.length} màn · ★ {unitStars}/{unit.stages.length * 3}
                          </span>
                        </div>
                        <h3 className="font-display text-headline-md text-white text-pretty">
                          {unit.unitTitle}
                        </h3>
                        <p className="font-body text-body-sm text-white/80 text-pretty">
                          {theme.subtitle}
                        </p>
                      </div>
                    </div>

                    <div className="h-2 rounded-full bg-white/20 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-white transition-all duration-300"
                        style={{ width: `${unitPct}%` }}
                      />
                    </div>
                  </div>

                  {/* Winding Zigzag Stage Nodes */}
                  <div className="relative flex flex-col items-center py-6 px-3 overflow-x-clip">
                    {unit.stages.map((stage, idx) => {
                      const record = completedStages[stage.id];
                      const isCompleted = Boolean(record);
                      const unlocked = isStageUnlocked(stage.stageNumber, completedStages);
                      const isCurrent = unlocked && !isCompleted && stage.id === nextActiveStage.id;
                      const isBoss = Boolean(stage.isBoss);
                      const showLockedTip = lockedTooltipStageId === stage.id && !unlocked;

                      // Gentle horizontal zigzag that stays strictly inside 390px mobile viewport
                      const offsetClass =
                        idx === 0
                          ? '-translate-x-6 sm:-translate-x-12'
                          : idx === 1
                            ? 'translate-x-6 sm:translate-x-12'
                            : 'translate-x-0';

                      // Connector between previous stage and this stage
                      const prevStage = idx > 0 ? unit.stages[idx - 1] : null;
                      const prevDone = prevStage ? Boolean(completedStages[prevStage.id]) : false;

                      let nodeButtonClass =
                        'bg-light-surface-container-high dark:bg-dark-surface-container-high text-light-outline dark:text-dark-outline border-b-4 border-light-outline-variant dark:border-dark-outline-variant';
                      if (isCompleted) {
                        nodeButtonClass = isBoss
                          ? 'bg-amber-500 text-[#451A03] border-b-4 border-amber-700 hover:brightness-105'
                          : 'bg-success text-on-success border-b-4 border-[#0F5A2B] hover:brightness-105';
                      } else if (unlocked) {
                        nodeButtonClass = isBoss
                          ? 'bg-warning text-on-warning border-b-4 border-[#78350F] hover:brightness-105'
                          : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-b-4 border-[#003351] dark:border-[#4BA3E3] hover:brightness-105';
                      }

                      return (
                        <div key={stage.id} className="w-full flex flex-col items-center">
                          {/* Subtle curved track connector between nodes */}
                          {idx > 0 && (
                            <svg
                              viewBox="0 0 120 44"
                              className="w-28 h-10 -my-1 pointer-events-none"
                              aria-hidden="true"
                            >
                              <path
                                d={
                                  idx === 1
                                    ? 'M 32 2 C 32 24, 88 20, 88 42'
                                    : 'M 88 2 C 88 24, 60 20, 60 42'
                                }
                                fill="none"
                                stroke={prevDone ? '#15803D' : 'currentColor'}
                                strokeWidth="3.5"
                                strokeLinecap="round"
                                strokeDasharray={prevDone ? undefined : '6 6'}
                                className={
                                  prevDone
                                    ? 'opacity-85'
                                    : 'text-light-outline-variant dark:text-dark-outline-variant'
                                }
                              />
                            </svg>
                          )}

                          {/* Stage Node Wrapper */}
                          <div
                            className={`flex flex-col items-center gap-2 w-[230px] max-w-[76vw] transition-transform ${offsetClass}`}
                          >
                            {/* Floating BẮT ĐẦU badge on current active stage */}
                            {isCurrent && (
                              <span className="px-3 py-1 rounded-full bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary font-code text-code-sm tracking-wide shadow-sm">
                                BẮT ĐẦU
                              </span>
                            )}

                            {/* Boss crown label */}
                            {isBoss && !isCurrent && (
                              <span
                                className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full font-code text-[10px] ${
                                  unlocked
                                    ? 'bg-warning-container text-on-warning-container border border-warning/40'
                                    : 'bg-light-surface-container dark:bg-dark-surface-container text-light-outline dark:text-dark-outline'
                                }`}
                              >
                                <span
                                  className="material-symbols-outlined text-[13px]"
                                  style={{ fontVariationSettings: "'FILL' 1" }}
                                  aria-hidden="true"
                                >
                                  emoji_events
                                </span>
                                <span>BOSS CHẶNG {unit.unitNumber}</span>
                              </span>
                            )}

                            {/* Circular Tactile Duolingo Stage Node */}
                            <div className="relative flex items-center justify-center">
                              {isCurrent && (
                                <span
                                  className={`absolute inset-[-7px] rounded-full ring-4 ${theme.accentRing} animate-pulse motion-reduce:animate-none pointer-events-none`}
                                  aria-hidden="true"
                                />
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  if (!unlocked) {
                                    setLockedTooltipStageId((prev) =>
                                      prev === stage.id ? null : stage.id,
                                    );
                                    return;
                                  }
                                  setLockedTooltipStageId(null);
                                  setPreviewStage(stage);
                                }}
                                aria-label={`Màn ${stage.stageNumber}: ${stage.title}${
                                  !unlocked
                                    ? ` (Đã khóa - hoàn thành Màn ${stage.stageNumber - 1} để mở khóa)`
                                    : isCompleted
                                      ? ` (Đã hoàn thành ${record.stars} sao)`
                                      : ' (Sẵn sàng bắt đầu)'
                                }`}
                                className={`relative ${
                                  isBoss ? 'w-20 h-20' : 'w-[72px] h-[72px]'
                                } rounded-full flex items-center justify-center active:border-b-0 active:translate-y-1 transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-light-primary dark:focus-visible:ring-dark-primary ${nodeButtonClass}`}
                              >
                                <span
                                  className={`material-symbols-outlined ${
                                    isBoss ? 'text-[34px]' : 'text-[30px]'
                                  }`}
                                  style={{
                                    fontVariationSettings: unlocked ? "'FILL' 1" : "'FILL' 0",
                                  }}
                                  aria-hidden="true"
                                >
                                  {!unlocked
                                    ? 'lock'
                                    : isBoss
                                      ? 'emoji_events'
                                      : stage.icon}
                                </span>

                                {/* Completed check badge */}
                                {isCompleted && (
                                  <span
                                    className="absolute -top-1 -right-1 w-6 h-6 rounded-full bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest text-success border-2 border-success flex items-center justify-center"
                                    aria-hidden="true"
                                  >
                                    <span className="material-symbols-outlined text-[15px] font-bold">
                                      check
                                    </span>
                                  </span>
                                )}
                              </button>
                            </div>

                            {/* Stars row for completed stages */}
                            {isCompleted && renderStarsRow(record.stars, 'text-[17px]')}

                            {/* Stage Label */}
                            <div className="text-center flex flex-col items-center gap-0.5">
                              <span
                                className={`font-title text-title-sm text-balance leading-snug ${
                                  unlocked
                                    ? 'text-light-on-surface dark:text-dark-on-surface'
                                    : 'text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-75'
                                }`}
                              >
                                Màn {stage.stageNumber}: {stage.title}
                              </span>
                              <span className="font-code text-code-sm text-light-on-surface-variant dark:text-dark-on-surface-variant tabular-nums">
                                {stage.exercises.length} câu · +{stage.xpReward} XP
                                {record ? ` · ${record.bestAccuracy}%` : ''}
                              </span>
                            </div>

                            {/* Locked Tooltip Popover */}
                            {showLockedTip && (
                              <div
                                role="status"
                                className="mt-1 px-3 py-1.5 rounded-lg bg-light-inverse-surface dark:bg-dark-surface-container-highest text-light-inverse-on-surface dark:text-dark-on-surface font-body text-body-sm text-center shadow-md border border-light-outline-variant/20"
                              >
                                Hoàn thành Màn {stage.stageNumber - 1} để mở khóa
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              );
            })}
          </div>
        </div>
      )}

      {/* Stage Preview & Launch Modal */}
      {previewStage && (
        <StagePreviewModal
          stage={previewStage}
          record={completedStages[previewStage.id]}
          relatedLesson={getRelatedLesson(previewStage.relatedLessonId)}
          onClose={() => setPreviewStage(null)}
          onStart={() => launchStage(previewStage)}
          onOpenLesson={(lessonId) => {
            setPreviewStage(null);
            onOpenLesson(lessonId);
          }}
        />
      )}
    </div>
  );
}

// =============================================================================
// SUB-COMPONENTS FOR EACH EXERCISE TYPE & STAGE PREVIEW
// =============================================================================

function McqExerciseBody({
  exercise,
  selectedIndex,
  checked,
  onSelect,
}: {
  exercise: McqExercise;
  selectedIndex: number | null;
  checked: boolean;
  onSelect: (index: number) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      {exercise.codeSnippet && (
        <pre className="rounded-lg bg-[#0F172A] text-[#E2E8F0] border border-light-outline-variant/40 dark:border-dark-outline-variant p-3.5 font-code text-code-md overflow-x-auto leading-relaxed">
          <code>{exercise.codeSnippet}</code>
        </pre>
      )}

      <div className="flex flex-col gap-2">
        {exercise.options.map((opt, idx) => {
          const isSelected = selectedIndex === idx;
          const isCorrectOption = idx === exercise.correctIndex;

          let cardClass =
            'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary';

          if (!checked && isSelected) {
            cardClass =
              'bg-light-secondary-container dark:bg-dark-secondary-container border-2 border-light-primary dark:border-dark-primary text-light-on-secondary-container dark:text-dark-on-secondary-container';
          } else if (checked) {
            if (isCorrectOption) {
              cardClass = 'bg-success-container border-2 border-success text-on-success-container';
            } else if (isSelected) {
              cardClass =
                'bg-light-error-container dark:bg-dark-error-container border-2 border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container';
            } else {
              cardClass =
                'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-55';
            }
          }

          return (
            <button
              key={`${exercise.id}-mcq-${idx}`}
              type="button"
              disabled={checked}
              aria-pressed={isSelected}
              onClick={() => onSelect(idx)}
              className={`w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border text-left flex items-center justify-between gap-2.5 transition-colors ${cardClass}`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <span className="font-code text-code-sm px-2 py-0.5 rounded-md bg-light-surface-container-lowest/80 dark:bg-dark-surface-container/80 border border-current/20 shrink-0">
                  {OPTION_LETTERS[idx] || idx + 1}
                </span>
                <span className="font-body text-body-sm sm:text-body-md text-pretty break-words">
                  {opt}
                </span>
              </div>
              {checked && isCorrectOption && (
                <span
                  className="material-symbols-outlined text-[19px] shrink-0"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  aria-hidden="true"
                >
                  check_circle
                </span>
              )}
              {checked && isSelected && !isCorrectOption && (
                <span
                  className="material-symbols-outlined text-[19px] shrink-0"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  aria-hidden="true"
                >
                  cancel
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function CodeFillExerciseBody({
  exercise,
  shuffledWordBank,
  filledSlots,
  focusedSlot,
  checked,
  onSlotTap,
  onWordTap,
  onReset,
}: {
  exercise: CodeFillExercise;
  shuffledWordBank: string[];
  filledSlots: (number | null)[];
  focusedSlot: number | null;
  checked: boolean;
  onSlotTap: (slotIndex: number) => void;
  onWordTap: (bankIndex: number) => void;
  onReset: () => void;
}) {
  // Precompute slot indices per template line (supports multiple ___ per line!)
  const parsedLines = useMemo(() => {
    let cursor = 0;
    return exercise.templateLines.map((line) => {
      const segments = line.split('___');
      const slotIndices: number[] = [];
      for (let i = 0; i < segments.length - 1; i += 1) {
        slotIndices.push(cursor);
        cursor += 1;
      }
      return { segments, slotIndices };
    });
  }, [exercise.templateLines]);

  const hasAnyFilled = filledSlots.some((v) => v !== null);

  return (
    <div className="flex flex-col gap-3.5">
      {/* Code Editor Card */}
      <div className="rounded-xl bg-[#0F172A] text-[#E2E8F0] border border-slate-700 overflow-hidden">
        <div className="px-3 py-2 bg-[#1E293B] border-b border-slate-700 flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-rose-400/80" aria-hidden="true" />
            <span className="w-2.5 h-2.5 rounded-full bg-amber-400/80" aria-hidden="true" />
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-400/80" aria-hidden="true" />
            <span className="font-code text-code-sm text-slate-300 ml-1">sketch.ino</span>
          </div>
          <span className="font-code text-[11px] text-slate-400">
            Chạm ô trống để gắn / gỡ từ
          </span>
        </div>

        <div className="p-3 overflow-x-auto">
          <div className="flex flex-col gap-1.5 font-code text-code-md leading-relaxed min-w-max">
            {parsedLines.map((line, lineIdx) => (
              <div key={`${exercise.id}-line-${lineIdx}`} className="flex items-center gap-2.5">
                <span className="w-5 text-right text-slate-500 select-none text-[11px] tabular-nums shrink-0">
                  {lineIdx + 1}
                </span>
                <div className="whitespace-pre flex items-center flex-nowrap">
                  {line.segments.map((seg, segIdx) => {
                    const slotIdx = line.slotIndices[segIdx];
                    const bankIdx = slotIdx !== undefined ? filledSlots[slotIdx] : null;
                    const tokenValue = bankIdx !== null && bankIdx !== undefined
                      ? shuffledWordBank[bankIdx]
                      : null;
                    const isFocused = !checked && slotIdx !== undefined && focusedSlot === slotIdx;
                    const isRightSlot =
                      checked &&
                      slotIdx !== undefined &&
                      tokenValue === exercise.blanks[slotIdx];

                    let slotClass =
                      'bg-slate-800 border-slate-500 text-slate-400 hover:border-sky-400';
                    if (checked && slotIdx !== undefined) {
                      slotClass = isRightSlot
                        ? 'bg-emerald-900/80 border-emerald-400 text-emerald-200'
                        : 'bg-rose-900/80 border-rose-400 text-rose-200';
                    } else if (tokenValue !== null) {
                      slotClass =
                        'bg-sky-600/90 border-sky-300 text-white hover:bg-sky-500';
                    } else if (isFocused) {
                      slotClass =
                        'bg-sky-950 border-sky-400 text-sky-300 ring-2 ring-sky-400/40';
                    }

                    return (
                      <span key={`${lineIdx}-${segIdx}`} className="inline-flex items-center">
                        <span>{seg}</span>
                        {slotIdx !== undefined && (
                          <button
                            type="button"
                            disabled={checked}
                            onClick={() => onSlotTap(slotIdx)}
                            aria-label={
                              tokenValue
                                ? `Ô trống ${slotIdx + 1} đang chứa ${tokenValue}, chạm để gỡ`
                                : `Ô trống ${slotIdx + 1}, chạm để chọn`
                            }
                            className={`mx-1 px-2 py-0.5 min-w-[54px] rounded-md border text-center font-code text-code-md transition-all ${slotClass}`}
                          >
                            {tokenValue ?? '___'}
                          </button>
                        )}
                      </span>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Word Bank Controls */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <span className="font-label text-label-sm text-light-on-surface-variant dark:text-dark-on-surface-variant">
            Kho từ khóa (chọn {exercise.blanks.length} từ):
          </span>
          <button
            type="button"
            disabled={checked || !hasAnyFilled}
            onClick={onReset}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg font-label text-label-sm text-light-primary dark:text-dark-primary hover:bg-light-secondary-container/50 dark:hover:bg-dark-secondary-container/50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
              restart_alt
            </span>
            <span>Xóa lắp ghép</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2">
          {shuffledWordBank.map((token, bankIdx) => {
            const isUsed = filledSlots.includes(bankIdx);
            return (
              <button
                key={`${exercise.id}-wb-${bankIdx}`}
                type="button"
                disabled={checked || isUsed}
                onClick={() => onWordTap(bankIdx)}
                className={`min-h-[40px] px-3 py-1.5 rounded-xl font-code text-code-md transition-all ${
                  isUsed
                    ? 'bg-light-surface-container dark:bg-dark-surface-container border border-dashed border-light-outline-variant dark:border-dark-outline-variant text-transparent select-none cursor-default'
                    : 'bg-light-surface-container-low dark:bg-dark-surface-container-low text-light-on-surface dark:text-dark-on-surface border border-light-outline-variant dark:border-dark-outline-variant border-b-[3px] hover:border-light-primary dark:hover:border-dark-primary active:translate-y-0.5'
                }`}
              >
                {token}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function MatchPairsExerciseBody({
  exercise,
  rightItems,
  selectedLeftId,
  selectedRightId,
  matchedPairIds,
  wrongFlash,
  onTapLeft,
  onTapRight,
}: {
  exercise: MatchPairsExercise;
  rightItems: MatchPairsExercise['pairs'];
  selectedLeftId: string | null;
  selectedRightId: string | null;
  matchedPairIds: string[];
  wrongFlash: { leftId: string; rightId: string } | null;
  onTapLeft: (id: string) => void;
  onTapRight: (id: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2 text-code-sm font-code text-light-on-surface-variant dark:text-dark-on-surface-variant">
        <span>Chạm 1 thẻ trái + 1 thẻ phải để ghép cặp</span>
        <span className="tabular-nums text-success">
          {matchedPairIds.length}/{exercise.pairs.length} cặp
        </span>
      </div>

      <div className="grid grid-cols-2 gap-2.5">
        {/* Left Column: Hardware / Pin */}
        <div className="flex flex-col gap-2 min-w-0">
          {exercise.pairs.map((pair) => {
            const matched = matchedPairIds.includes(pair.id);
            const selected = selectedLeftId === pair.id;
            const isWrong = wrongFlash?.leftId === pair.id;

            let cardClass =
              'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary';
            if (matched) {
              cardClass =
                'bg-success-container border-success text-on-success-container opacity-90 cursor-default';
            } else if (isWrong) {
              cardClass =
                'bg-light-error-container dark:bg-dark-error-container border-2 border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container';
            } else if (selected) {
              cardClass =
                'bg-light-secondary-container dark:bg-dark-secondary-container border-2 border-light-primary dark:border-dark-primary text-light-on-secondary-container dark:text-dark-on-secondary-container';
            }

            return (
              <button
                key={`${exercise.id}-L-${pair.id}`}
                type="button"
                disabled={matched}
                aria-pressed={selected}
                onClick={() => onTapLeft(pair.id)}
                className={`w-full min-h-[64px] px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-1.5 transition-all ${cardClass}`}
              >
                <span className="font-code text-code-sm sm:text-code-md break-words text-pretty min-w-0">
                  {pair.left}
                </span>
                {matched && (
                  <span
                    className="material-symbols-outlined text-[16px] shrink-0"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    check_circle
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Right Column: Function / Spec (Shuffled) */}
        <div className="flex flex-col gap-2 min-w-0">
          {rightItems.map((pair) => {
            const matched = matchedPairIds.includes(pair.id);
            const selected = selectedRightId === pair.id;
            const isWrong = wrongFlash?.rightId === pair.id;

            let cardClass =
              'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary';
            if (matched) {
              cardClass =
                'bg-success-container border-success text-on-success-container opacity-90 cursor-default';
            } else if (isWrong) {
              cardClass =
                'bg-light-error-container dark:bg-dark-error-container border-2 border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container';
            } else if (selected) {
              cardClass =
                'bg-light-secondary-container dark:bg-dark-secondary-container border-2 border-light-primary dark:border-dark-primary text-light-on-secondary-container dark:text-dark-on-secondary-container';
            }

            return (
              <button
                key={`${exercise.id}-R-${pair.id}`}
                type="button"
                disabled={matched}
                aria-pressed={selected}
                onClick={() => onTapRight(pair.id)}
                className={`w-full min-h-[64px] px-2.5 py-2 rounded-xl border text-left flex items-center justify-between gap-1.5 transition-all ${cardClass}`}
              >
                <span className="font-body text-body-sm break-words text-pretty min-w-0 leading-snug">
                  {pair.right}
                </span>
                {matched && (
                  <span
                    className="material-symbols-outlined text-[16px] shrink-0"
                    style={{ fontVariationSettings: "'FILL' 1" }}
                    aria-hidden="true"
                  >
                    check_circle
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function TrueFalseExerciseBody({
  exercise,
  selectedValue,
  checked,
  onSelect,
}: {
  exercise: TrueFalseExercise;
  selectedValue: boolean | null;
  checked: boolean;
  onSelect: (val: boolean) => void;
}) {
  const choices: { value: boolean; label: string; icon: string }[] = [
    { value: true, label: 'ĐÚNG', icon: 'check_circle' },
    { value: false, label: 'SAI', icon: 'cancel' },
  ];

  return (
    <div className="flex flex-col gap-3.5">
      {/* Hardware Safety Statement Card */}
      <div className="rounded-xl bg-warning-container/45 dark:bg-dark-surface-container-low border-2 border-warning/40 p-4 flex items-start gap-3">
        <span
          className="material-symbols-outlined text-[24px] text-warning shrink-0 mt-0.5"
          style={{ fontVariationSettings: "'FILL' 1" }}
          aria-hidden="true"
        >
          verified_user
        </span>
        <p className="font-title text-title-md text-light-on-surface dark:text-dark-on-surface text-pretty leading-relaxed">
          “{exercise.statement}”
        </p>
      </div>

      {/* Two Bold Cards: ĐÚNG / SAI */}
      <div className="grid grid-cols-2 gap-3">
        {choices.map((choice) => {
          const isSelected = selectedValue === choice.value;
          const isRightAnswer = exercise.isTrue === choice.value;

          let cardClass =
            'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary';

          if (!checked && isSelected) {
            cardClass =
              'bg-light-secondary-container dark:bg-dark-secondary-container border-2 border-light-primary dark:border-dark-primary text-light-on-secondary-container dark:text-dark-on-secondary-container';
          } else if (checked) {
            if (isRightAnswer) {
              cardClass = 'bg-success-container border-2 border-success text-on-success-container';
            } else if (isSelected) {
              cardClass =
                'bg-light-error-container dark:bg-dark-error-container border-2 border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container';
            } else {
              cardClass =
                'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-55';
            }
          }

          return (
            <button
              key={choice.label}
              type="button"
              disabled={checked}
              aria-pressed={isSelected}
              onClick={() => onSelect(choice.value)}
              className={`min-h-[84px] rounded-xl border border-b-4 active:translate-y-0.5 p-3 flex flex-col items-center justify-center gap-1.5 transition-all ${cardClass}`}
            >
              <span
                className="material-symbols-outlined text-[28px]"
                style={{ fontVariationSettings: isSelected || (checked && isRightAnswer) ? "'FILL' 1" : "'FILL' 0" }}
                aria-hidden="true"
              >
                {choice.icon}
              </span>
              <span className="font-display text-title-md tracking-wide">{choice.label}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function PinPickExerciseBody({
  exercise,
  selectedPin,
  checked,
  onSelect,
}: {
  exercise: PinPickExercise;
  selectedPin: string | null;
  checked: boolean;
  onSelect: (pin: string) => void;
}) {
  return (
    <div className="flex flex-col gap-3.5">
      {/* Scenario Card */}
      <div className="rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant p-3.5 flex items-start gap-2.5">
        <span
          className="material-symbols-outlined text-[22px] text-light-primary dark:text-dark-primary shrink-0 mt-0.5"
          aria-hidden="true"
        >
          memory
        </span>
        <p className="font-body text-body-md text-light-on-surface dark:text-dark-on-surface text-pretty">
          {exercise.scenario}
        </p>
      </div>

      {/* ESP32 GPIO Chip Grid */}
      <div className="grid grid-cols-2 gap-3">
        {exercise.candidatePins.map((pin) => {
          const isSelected = selectedPin === pin;
          const isRightPin = pin === exercise.correctPin;

          let chipClass =
            'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface dark:text-dark-on-surface hover:border-light-primary dark:hover:border-dark-primary';

          if (!checked && isSelected) {
            chipClass =
              'bg-light-secondary-container dark:bg-dark-secondary-container border-2 border-light-primary dark:border-dark-primary text-light-on-secondary-container dark:text-dark-on-secondary-container';
          } else if (checked) {
            if (isRightPin) {
              chipClass = 'bg-success-container border-2 border-success text-on-success-container';
            } else if (isSelected) {
              chipClass =
                'bg-light-error-container dark:bg-dark-error-container border-2 border-light-error dark:border-dark-error text-light-on-error-container dark:text-dark-on-error-container';
            } else {
              chipClass =
                'bg-light-surface-container-low dark:bg-dark-surface-container-low border-light-outline-variant dark:border-dark-outline-variant text-light-on-surface-variant dark:text-dark-on-surface-variant opacity-55';
            }
          }

          return (
            <button
              key={`${exercise.id}-pin-${pin}`}
              type="button"
              disabled={checked}
              aria-pressed={isSelected}
              onClick={() => onSelect(pin)}
              className={`min-h-[64px] px-3 py-3 rounded-xl border border-b-4 active:translate-y-0.5 flex items-center justify-center gap-2.5 transition-all ${chipClass}`}
            >
              {/* Gold PCB pin pad visual dot */}
              <span
                className="w-3.5 h-3.5 rounded-full bg-amber-400 border-2 border-amber-700/70 shrink-0"
                aria-hidden="true"
              />
              <span className="font-code text-title-md tracking-tight">{pin}</span>
              {checked && isRightPin && (
                <span
                  className="material-symbols-outlined text-[18px] shrink-0"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  aria-hidden="true"
                >
                  check_circle
                </span>
              )}
              {checked && isSelected && !isRightPin && (
                <span
                  className="material-symbols-outlined text-[18px] shrink-0"
                  style={{ fontVariationSettings: "'FILL' 1" }}
                  aria-hidden="true"
                >
                  cancel
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function StagePreviewModal({
  stage,
  record,
  relatedLesson,
  onClose,
  onStart,
  onOpenLesson,
}: {
  stage: PracticeStage;
  record?: PersistedProgress['completedStages'][string];
  relatedLesson?: (typeof LESSONS)[number];
  onClose: () => void;
  onStart: () => void;
  onOpenLesson: (lessonId: string) => void;
}) {
  const uniqueTypes = useMemo(() => {
    const seen = new Set<PracticeExercise['type']>();
    const list: PracticeExercise['type'][] = [];
    for (const ex of stage.exercises) {
      if (!seen.has(ex.type)) {
        seen.add(ex.type);
        list.push(ex.type);
      }
    }
    return list;
  }, [stage.exercises]);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="stage-preview-title"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md bg-light-surface-container-lowest dark:bg-dark-surface-container-lowest border border-light-outline-variant dark:border-dark-outline-variant rounded-2xl p-5 flex flex-col gap-4 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className={`w-12 h-12 rounded-xl flex items-center justify-center shrink-0 ${
                stage.isBoss
                  ? 'bg-warning text-on-warning'
                  : 'bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary'
              }`}
            >
              <span
                className="material-symbols-outlined text-[26px]"
                style={{ fontVariationSettings: "'FILL' 1" }}
                aria-hidden="true"
              >
                {stage.isBoss ? 'emoji_events' : stage.icon}
              </span>
            </div>
            <div className="flex flex-col min-w-0">
              <span className="font-code text-code-sm text-light-primary dark:text-dark-primary">
                MÀN {stage.stageNumber} · CHẶNG {stage.unitNumber}
                {stage.isBoss ? ' · BOSS' : ''}
              </span>
              <h3
                id="stage-preview-title"
                className="font-display text-headline-md text-light-on-surface dark:text-dark-on-surface text-pretty"
              >
                {stage.title}
              </h3>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng xem trước màn"
            className="w-9 h-9 rounded-lg flex items-center justify-center text-light-on-surface-variant dark:text-dark-on-surface-variant hover:bg-light-surface-container-low dark:hover:bg-dark-surface-container-low shrink-0"
          >
            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
              close
            </span>
          </button>
        </div>

        <p className="font-body text-body-md text-light-on-surface-variant dark:text-dark-on-surface-variant text-pretty">
          {stage.subtitle}
        </p>

        {/* Stage Metrics Row */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant px-3 py-2 flex items-center gap-2">
            <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary" aria-hidden="true">
              checklist
            </span>
            <div className="flex flex-col">
              <span className="font-code text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Thử thách
              </span>
              <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                {stage.exercises.length} câu hỏi
              </span>
            </div>
          </div>

          <div className="rounded-lg bg-warning-container/50 dark:bg-dark-surface-container-low border border-warning/30 px-3 py-2 flex items-center gap-2">
            <span
              className="material-symbols-outlined text-[18px] text-warning"
              style={{ fontVariationSettings: "'FILL' 1" }}
              aria-hidden="true"
            >
              bolt
            </span>
            <div className="flex flex-col">
              <span className="font-code text-[10px] text-light-on-surface-variant dark:text-dark-on-surface-variant">
                Phần thưởng
              </span>
              <span className="font-label text-label-lg text-light-on-surface dark:text-dark-on-surface tabular-nums">
                +{stage.xpReward} XP (+thưởng)
              </span>
            </div>
          </div>
        </div>

        {/* Exercise types inside this stage */}
        <div className="flex flex-wrap gap-1.5">
          {uniqueTypes.map((type) => (
            <span
              key={type}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-light-surface-container-low dark:bg-dark-surface-container text-light-on-surface-variant dark:text-dark-on-surface-variant border border-light-outline-variant dark:border-dark-outline-variant font-label text-label-sm"
            >
              <span className="material-symbols-outlined text-[13px]" aria-hidden="true">
                {EXERCISE_TYPE_META[type].icon}
              </span>
              <span>{EXERCISE_TYPE_META[type].label}</span>
            </span>
          ))}
        </div>

        {/* Previous best record if already completed */}
        {record && (
          <div className="rounded-lg bg-success-container border border-success/40 px-3 py-2 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {renderStarsRow(record.stars, 'text-[16px]')}
              <span className="font-label text-label-sm text-on-success-container">
                Kỷ lục: {record.bestAccuracy}% · +{record.bestXp} XP
              </span>
            </div>
            <span className="font-code text-code-sm text-on-success-container tabular-nums">
              {record.attempts} lượt
            </span>
          </div>
        )}

        {/* Related Lesson Link */}
        {relatedLesson && (
          <button
            type="button"
            onClick={() => onOpenLesson(relatedLesson.id)}
            className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-light-surface-container-low dark:bg-dark-surface-container-low border border-light-outline-variant dark:border-dark-outline-variant hover:border-light-primary dark:hover:border-dark-primary flex items-center justify-between gap-2 text-left transition-colors"
          >
            <div className="flex items-center gap-2 min-w-0">
              <span className="material-symbols-outlined text-[18px] text-light-primary dark:text-dark-primary shrink-0" aria-hidden="true">
                menu_book
              </span>
              <span className="font-body text-body-sm text-light-on-surface dark:text-dark-on-surface truncate">
                Ôn nhanh Bài {relatedLesson.lessonNumber}: {relatedLesson.shortTitle}
              </span>
            </div>
            <span className="material-symbols-outlined text-[16px] text-light-on-surface-variant dark:text-dark-on-surface-variant shrink-0" aria-hidden="true">
              chevron_right
            </span>
          </button>
        )}

        {/* Primary Launch CTA */}
        <button
          type="button"
          onClick={onStart}
          className="w-full min-h-[50px] inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-light-primary dark:bg-dark-primary text-light-on-primary dark:text-dark-on-primary border-b-4 border-[#003351] dark:border-[#4BA3E3] active:border-b-0 active:translate-y-0.5 transition-all"
        >
          <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
            play_arrow
          </span>
          <span className="font-label text-label-lg">
            {record
              ? `Chơi lại Màn ${stage.stageNumber}`
              : `Bắt đầu Màn ${stage.stageNumber}`}
          </span>
        </button>
      </div>
    </div>
  );
}
