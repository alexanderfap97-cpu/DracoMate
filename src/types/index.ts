export type PieceColor = 'w' | 'b';
export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';
export type NavTab = 'aprender' | 'jugar' | 'entrenar' | 'analizar' | 'progreso';

export type SkillKey =
  | 'vision'
  | 'safety'
  | 'threats'
  | 'development'
  | 'tactics'
  | 'checkmate'
  | 'endgames'
  | 'strategy';

export const SKILL_LABELS: Record<SkillKey, string> = {
  vision: 'Visión del tablero',
  safety: 'Seguridad de piezas',
  threats: 'Detección de amenazas',
  development: 'Desarrollo y apertura',
  tactics: 'Táctica fundamental',
  checkmate: 'Patrones de mate',
  endgames: 'Finales elementales',
  strategy: 'Estrategia y planes',
};

export type MentorId = 'varkhan' | 'aelyra';
export type MentorMood = 'neutral' | 'happy' | 'thinking' | 'warning' | 'proud';

export interface MentorProfile {
  id: MentorId;
  name: string;
  title: string;
  personality: string;
  specialties: string[];
  accentColor: string;
  portraitUrl: string;
  greetings: string[];
  praiseLines: string[];
  mistakeLines: string[];
  hintLeadIns: string[];
}

export interface BoardArrow {
  from: string;
  to: string;
  color?: 'gold' | 'emerald' | 'crimson' | 'violet';
}

export interface SquareHighlight {
  square: string;
  color: 'gold' | 'emerald' | 'crimson' | 'violet' | 'selected';
}

export type ExerciseActivityType =
  | 'move'
  | 'select_squares'
  | 'compare_moves'
  | 'choose_plan'
  | 'sequence'
  | 'checkmate'
  | 'defend';

export interface LessonExercise {
  id: string;
  type: ExerciseActivityType;
  stageLabel: string;
  title: string;
  prompt: string;
  fen: string;
  orientation: PieceColor;
  requiredPieceHint?: string;
  /** Valid UCI or SAN solutions (optimal) */
  solutions: string[];
  /** Alternative moves accepted as valid */
  acceptableAlternatives?: string[];
  /** Multi-move sequence: player moves and forced opponent replies */
  sequence?: {
    playerMoves: string[];
    opponentReplies: string[];
    goal?:'line'|'checkmate';
  };
  /** For 'select_squares' activities (all target squares to mark) */
  targetSquares?: string[];
  /** For 'choose_plan' or 'compare_moves' activities */
  choices?: {
    id: string;
    label: string;
    description: string;
    moveUci?: string;
    isCorrect: boolean;
    feedback: string;
  }[];
  /** Initial arrows or highlights shown to teach the concept */
  arrows?: BoardArrow[];
  highlights?: SquareHighlight[];
  /** Tiered hints 1..5 */
  hints: [string, string, string, string, string];
  hintPieceSquare?: string;
  hintArrow?: BoardArrow;
  /** Rich pedagogical feedback */
  successExplanation: string;
  errorExplanation: string;
  commonMistakeMove?: string;
  commonMistakeFeedback?: string;
  principle: string;
}

export type LessonNodeType =
  | 'lesson'
  | 'practice'
  | 'review'
  | 'assessment'
  | 'guided_game'
  | 'mastery';

export interface LessonDefinition {
  id: string;
  unitId: string;
  order: number;
  title: string;
  subtitle: string;
  nodeType: LessonNodeType;
  skill: SkillKey;
  difficulty: 1 | 2 | 3 | 4 | 5;
  mentorId: MentorId;
  objectives: string[];
  prerequisites: string[];
  conceptSummary: string;
  summaryTakeaways: string[];
  xpReward: number;
  crystalReward: number;
  /** At least 5 independent, verified exercises per published lesson */
  exercises: LessonExercise[];
  references?: string[];
  published: boolean;
}

export interface UnitDefinition {
  id: string;
  order: number;
  title: string;
  description: string;
  targetEloBand: string;
  mentorId: MentorId;
  accentColor: string;
  skillFocus: SkillKey[];
  plannedLessonTitles: string[];
}

export type LessonMachineState =
  | 'INTRO'
  | 'AWAITING_INPUT'
  | 'OPPONENT_REPLY'
  | 'FEEDBACK_CORRECT'
  | 'FEEDBACK_ERROR'
  | 'SUMMARY';

export type GameMachineState =
  | 'SETUP'
  | 'PLAYING'
  | 'ENGINE_THINKING'
  | 'GAME_OVER'
  | 'ENGINE_ERROR';

export interface EngineEvaluation {
  depth: number;
  scoreCp: number | null;
  mateIn: number | null;
  bestMoveUci: string;
  pv: string[];
  multipv?: number;
}

export interface EngineStatus {
  state: 'idle' | 'loading' | 'ready' | 'thinking' | 'error';
  engineName: string | null;
  engineVersion: string | null;
  errorMessage: string | null;
}

export type BotStyle =
  | 'impulsivo'
  | 'defensivo'
  | 'tactico'
  | 'posicional'
  | 'finales'
  | 'equilibrado';

export interface BotProfile {
  id: string;
  name: string;
  title: string;
  ratingLabel: string;
  estimatedRating: number;
  style: BotStyle;
  personality: string;
  strengths: string[];
  weaknesses: string[];
  accentColor: string;
  initials: string;
  portraitUrl?: string;
  searchDepth: number;
  moveTimeMs: number;
  multiPvCount: number;
  /** Probability of selecting a plausible suboptimal move (0..1) */
  errorProbability: number;
  maxBlunderCp: number;
  resignThresholdCp: number;
  drawAcceptRangeCp: number;
  dialogues: {
    start: string[];
    capture: string[];
    blunder: string[];
    check: string[];
    win: string[];
    lose: string[];
    drawOffer: string[];
  };
}

export interface GuidedGameCheckpoint {
  ply: number;
  skill?:SkillKey;
  mentorId: MentorId;
  prompt: string;
  expectedMoveSan: string;
  acceptedMovesSan?: string[];
  hint: string;
  explanation: string;
  principle: string;
  arrows?: BoardArrow[];
}

export interface GuidedGame {
  id: string;
  title: string;
  subtitle: string;
  theme: string;
  playerColor: PieceColor;
  result: '1-0' | '0-1' | '1/2-1/2'|'*';
  difficulty: 1 | 2 | 3 | 4;
  mentorId: MentorId;
  pgn: string;
  movesSan: string[];
  intro: string;
  summary: string;
  checkpoints: GuidedGameCheckpoint[];
}

export interface AcademyPuzzle {
  id: string;
  source: 'academy' | 'lichess';
  sourceUrl?: string;
  title: string;
  /** FEN BEFORE opponent's setup move (if setupMoveUci present), or directly ready FEN */
  fen: string;
  /** Optional opponent first move applied before player acts (Lichess format) */
  setupMoveUci?: string;
  solutionMovesUci: string[];
  acceptAnyMateInOne?: boolean;
  rating: number;
  themes: string[];
  skill: SkillKey;
  hint: string;
  explanation: string;
}

export interface PlacementQuestion {
  id: string;
  skill: SkillKey;
  prompt: string;
  fen: string;
  orientation: PieceColor;
  solutions: string[];
  acceptableAlternatives?: string[];
  difficulty: 1 | 2 | 3;
  explanation: string;
}

export interface SkillProgress {
  diagnostic?: {correct:number;total:number;at:number};
  skill: SkillKey;
  attempts: number;
  correct: number;
  lastPracticedAt: number | null;
  masteryScore: number; // 0..100
  evidence?: Record<string, import("../services/learning.ts").LearningEvidence>;
}

export interface LessonProgressRecord {
  lessonId: string;
  status: 'not_started' | 'in_progress' | 'completed';
  completedCount: number;
  bestAccuracy: number;
  hintsUsed: number;
  lastExerciseIndex: number;
  updatedAt: number;
}

export interface ReviewItemRecord {
  id: string;
  itemType: 'lesson_exercise' | 'puzzle' | 'game_mistake';
  refId: string;
  skill: SkillKey;
  fen: string;
  solutionUci: string;
  alternativeUcis?: string[];
  targetSquares?: string[];
  continuationUci?: string[];
  choices?: LessonExercise["choices"];
  acceptAnyMateInOne?: boolean;
  prompt: string;
  explanation: string;
  intervalDays: number; // 1, 3, 7, 14, 30
  repetitions: number;
  easeFactor: number;
  dueAt: number;
  lastResult: 'correct' | 'wrong' | null;
  lastRewardAt?:number;
  updatedAt: number;
}

export type MoveClassification =
  | 'brilliant'
  | 'great'
  | 'best'
  | 'excellent'
  | 'good'
  | 'book'
  | 'inaccuracy'
  | 'mistake'
  | 'miss'
  | 'blunder';

export interface AnalyzedMove {
  ply: number;
  san: string;
  uci: string;
  fenBefore: string;
  fenAfter: string;
  color: PieceColor;
  evalBeforeCp: number | null;
  evalAfterCp: number | null;
  mateBefore: number | null;
  mateAfter: number | null;
  bestMoveUci: string | null;
  bestMoveSan: string | null;
  cpLoss: number | null;
  classification: MoveClassification | null;
  pedagogicalNote: string | null;
  accuracy?: number;
  reviewVersion?: number;
  analysisMode?:'normal'|'deep';
  depth?: number;
  bestLine?: string[];
  replyLine?: string[];
  otherLine?: string[];
  categoryGap?: number;
  acceptableUcis?: string[];
  learningSkill?: SkillKey;
}

export interface SavedGameRecord {
  id: string;
  createdAt: number;
  updatedAt: number;
  opponentType: 'bot' | 'stockfish' | 'imported' | 'guided';
  opponentId?: string;
  opponentName: string;
  opponentRating: number;
  playerColor: PieceColor;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  termination: string;
  pgn: string;
  movesSan: string[];
  finalFen: string;
  analyzedMoves?: AnalyzedMove[];
}

export interface ActiveGameRecord {
  id: 'current';
  opponentType: 'bot' | 'stockfish';
  opponentId?: string;
  opponentName: string;
  opponentRating: number;
  stockfishDepth: number;
  practiceToMate?:boolean;
  playerColor: PieceColor;
  fen: string;
  pgn: string;
  movesSan: string[];
  startedAt: number;
  updatedAt: number;
}

export interface ActiveLessonRecord {
  id: 'current';
  lessonId: string;
  exerciseIndex: number;
  correctCount: number;
  errorCount: number;
  hintsUsed: number;
  independentCount?: number;
  currentHadError?: boolean;
  currentHintLevel?: number;
  updatedAt: number;
}

export interface BoardThemeDefinition {
  id: string;
  name: string;
  description: string;
  costCrystals: number;
  lightSquare: string;
  darkSquare: string;
  coordLight: string;
  coordDark: string;
  lastMoveOverlay: string;
}

export interface AchievementDefinition {
  id: string;
  title: string;
  description: string;
  xpReward: number;
  crystalReward: number;
}

export interface UserSettings {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  animationsEnabled: boolean;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  boardThemeId: string;
  unlockedThemeIds: string[];
  preferredMentorId: MentorId;
  assistanceLevel: 1 | 2 | 3 | 4;
}

export interface UserProfileRecord {
  route28?:import("../services/route28.ts").Route;
  id: 'local';
  onboardingCompleted: boolean;
  placementCompleted: boolean;
  recommendedUnitId: string;
  estimatedEloBand: string;
  xp: number;
  crystals: number;
  streakDays: number;
  longestStreakDays: number;
  lastStudyDate: string | null; // YYYY-MM-DD
  unlockedAchievements: string[];
  guidedCompletedIds?:string[];
  progressAssessments?:import('../services/progressAssessment.ts').ProgressAssessmentRecord[];
  progressAssessmentDraft?:import('../services/progressAssessment.ts').ProgressAssessmentDraft;
  totalGamesPlayed: number;
  totalGamesWon: number;
  totalPuzzlesSolved: number;
  totalPuzzlesAttempted: number;
  dailyXpEarned: number;
  dailyXpDate: string | null;
  dailyPuzzles?: number;
  dailyPuzzlesDate?: string;
  weeklyGames?: number;
  weeklyGamesKey?: string;
  dailyReviews?: number;
  dailyReviewsDate?: string;
  weeklyLessonsDone: number;
  weeklyKey: string | null;
  settings: UserSettings;
  createdAt: number;
  updatedAt: number;
}

export interface BackupPayload {
  schemaVersion: number;
  app: 'dracomate';
  exportedAt: string;
  profile: UserProfileRecord;
  lessonProgress: LessonProgressRecord[];
  skillStats: SkillProgress[];
  games: SavedGameRecord[];
  reviewQueue: ReviewItemRecord[];
  solvedPuzzleIds: string[];
  customPuzzles?:AcademyPuzzle[];
  seenPositions?:string[];
  activeGame?: ActiveGameRecord;
  activeLesson?: ActiveLessonRecord;
}
