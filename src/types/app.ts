export type AppRoute = 'roadmap' | 'pinout' | 'lab' | 'quiz' | 'lesson' | 'profile';

export type LearningGoal = 'basics' | 'sensors' | 'iot';

export type SimulatorType =
  | 'blink'
  | 'button'
  | 'pwm'
  | 'adc'
  | 'dht22'
  | 'i2c'
  | 'spi'
  | 'uart'
  | 'wifi'
  | 'webserver'
  | 'servo'
  | 'mqtt';

export interface WiringRow {
  pin: string;
  target: string;
  wireColor?: string;
  isPrimary?: boolean;
}

export interface CheckpointQuestion {
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface Lesson {
  id: string;
  chapterNumber: number;
  lessonNumber: number;
  shortTitle: string;
  title: string;
  duration: string;
  specs: string[];
  catTip: string;
  theoryHeading: string;
  theoryBody: string;
  statBoxes: { label: string; value: string }[];
  simulatorType: SimulatorType;
  simulatorTitle: string;
  hasPwmSimulator?: boolean;
  codeFile: string;
  code: string;
  wiringRows: WiringRow[];
  wiringNote: string;
  checkpoint: CheckpointQuestion;
}

export interface Chapter {
  id: string;
  number: number;
  label: string;
  title: string;
  summary: string;
  lessonIds: string[];
}

export type PinTag =
  | 'power'
  | 'adc'
  | 'dac'
  | 'pwm'
  | 'bus'
  | 'touch'
  | 'uart'
  | 'strapping'
  | 'flash';

export type PinSafety = 'safe' | 'caution' | 'avoid' | 'power';

export interface PinInfo {
  pinNumber: number;
  name: string;
  alias?: string;
  side: 'left' | 'right';
  tags: PinTag[];
  safety: PinSafety;
  dotTone: 'success' | 'outline' | 'secondary' | 'warning' | 'error' | 'on-surface';
  role: string;
  volt: string;
  desc: string;
  warn: string;
  code: string;
  relatedLessonId?: string;
}

export interface LabProject {
  id: string;
  cat: 'sensor' | 'display' | 'iot' | 'motor';
  badge: string;
  duration: string;
  title: string;
  description: string;
  code: string;
  lessonId: string;
  featured?: boolean;
  defaultPin: string;
  baudRate: number;
  wiringPins: string[];
  simSampleLogs: string[];
}

export type QuizTopic =
  | 'GPIO & Điện áp'
  | 'ADC & DAC'
  | 'PWM & Servo'
  | 'I2C / SPI / UART'
  | 'Wi-Fi & MQTT'
  | 'Strapping & Flash';

export interface QuizQuestion {
  id: string;
  topic: QuizTopic;
  question: string;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface QuizAttempt {
  id: string;
  mode: 'daily' | 'topic' | 'timed';
  topic: string;
  score: number;
  total: number;
  durationSeconds: number;
  createdAt: string;
}

export interface LabRunRecord {
  id: string;
  projectId: string;
  projectTitle: string;
  pin: string;
  createdAt: string;
}

export interface AchievementDef {
  id: string;
  title: string;
  description: string;
  icon: string;
  requirementLabel: string;
}

export interface UserSettings {
  displayName: string;
  learningGoal: LearningGoal;
  onboardingCompleted: boolean;
  serverBaseUrl: string;
  customGeminiKey: string;
  geminiModel: string;
  syncEnabled: boolean;
}

export type PracticeExerciseType =
  | 'mcq'
  | 'code-fill'
  | 'match-pairs'
  | 'true-false'
  | 'pin-pick';

export interface McqExercise {
  id: string;
  type: 'mcq';
  prompt: string;
  codeSnippet?: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  xp?: number;
}

export interface CodeFillExercise {
  id: string;
  type: 'code-fill';
  prompt: string;
  templateLines: string[];
  blanks: string[];
  wordBank: string[];
  explanation: string;
  xp?: number;
}

export interface MatchPairItem {
  id: string;
  left: string;
  right: string;
}

export interface MatchPairsExercise {
  id: string;
  type: 'match-pairs';
  prompt: string;
  pairs: MatchPairItem[];
  explanation: string;
  xp?: number;
}

export interface TrueFalseExercise {
  id: string;
  type: 'true-false';
  prompt: string;
  statement: string;
  isTrue: boolean;
  explanation: string;
  xp?: number;
}

export interface PinPickExercise {
  id: string;
  type: 'pin-pick';
  prompt: string;
  scenario: string;
  candidatePins: string[];
  correctPin: string;
  explanation: string;
  xp?: number;
}

export type PracticeExercise =
  | McqExercise
  | CodeFillExercise
  | MatchPairsExercise
  | TrueFalseExercise
  | PinPickExercise;

export interface PracticeStage {
  id: string;
  stageNumber: number;
  unitNumber: number;
  unitTitle: string;
  title: string;
  subtitle: string;
  icon: string;
  isBoss?: boolean;
  xpReward: number;
  relatedLessonId?: string;
  exercises: PracticeExercise[];
}

export interface StageProgressRecord {
  stageId: string;
  stars: 1 | 2 | 3;
  bestAccuracy: number;
  attempts: number;
  bestXp: number;
  completedAt: string;
}

export type DailyXpGoalOption = 50 | 100 | 150;

export interface PersistedProgress {
  completedLessonIds: string[];
  bookmarkedLessonIds: string[];
  checkedWiresByLesson: Record<string, string[]>;
  passedCheckpointIds: string[];
  streakDays: number;
  longestStreak: number;
  lastActiveDate: string;
  activityDates: string[];
  streakFreezes: number;
  xp: number;
  dailyXp: number;
  dailyXpGoal: number;
  dailyXpDate: string;
  completedStages: Record<string, StageProgressRecord>;
  quizzesCompleted: number;
  quizHistory: QuizAttempt[];
  labRuns: LabRunRecord[];
  unlockedAchievementIds: string[];
  settings: UserSettings;
  updatedAt: string;
}

export interface ChatMessage {
  id: string;
  text: string;
  isUser: boolean;
  mode?: 'gemini' | 'offline';
  createdAt?: string;
}

export interface ServerHealth {
  ok: boolean;
  dbType: 'mongodb' | 'memory' | 'offline';
  dbConnected: boolean;
  aiConfigured: boolean;
  aiModel: string;
  aiLabel?: string;
  aiMode?: 'gemini' | 'local-ai';
  version: string;
}

