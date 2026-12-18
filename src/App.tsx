import React, {Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  BarChart3,
  BookOpen,
  Flame,
  LineChart,
  Swords,
  Target,
} from 'lucide-react';
import {OfflineIndicator} from './components/ui/OfflineIndicator.tsx';
import {PWAInstallButton} from './components/ui/PWAInstallButton.tsx';
import {SWUpdateBanner} from './components/ui/SWUpdateBanner.tsx';
import {PUBLISHED_LESSONS} from './curriculum/lessons.ts';
import {AcademyView} from './features/academy/AcademyView.tsx';
import {LessonPlayer} from './features/academy/LessonPlayer.tsx';
import {OnboardingModal} from './features/academy/OnboardingModal.tsx';
import {tryPlayMove,formatSanEs, localizeNotationTextEs} from './services/chessRules.ts';
import {
  BOARD_THEMES,
  applyStudyStreak,
  getDragonRank,
  getTodayKey,
  getWeekKey,
} from './services/gamification.ts';

const PlayView = lazy(() =>
  import('./features/play/PlayView.tsx').then((m) => ({default: m.PlayView})),
);
const TrainView = lazy(() =>
  import('./features/puzzles/TrainView.tsx').then((m) => ({default: m.TrainView})),
);
const AnalyzeView = lazy(() =>
  import('./features/analysis/AnalyzeView.tsx').then((m) => ({default: m.AnalyzeView})),
);
const ProgressView = lazy(() =>
  import('./features/progression/ProgressView.tsx').then((m) => ({default: m.ProgressView})),
);

function ViewLoadingFallback() {
  return (
    <div className="mx-auto flex min-h-[45dvh] max-w-5xl items-center justify-center px-4 py-12">
      <div className="flex flex-col items-center gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#D4AF37]/25 border-t-[#D4AF37]" />
        <p className="text-xs text-[#98A4BA]">Cargando módulo…</p>
      </div>
    </div>
  );
}
import {createReviewItem, scheduleNextReview} from './services/spacedRepetition.ts';
import {
  db,
  ensureInitialData,
  exportBackupPayload,
  getSolvedPuzzleIds,
  importBackupPayload,
  markPuzzleSolved,
  resetAllProgress,
  updateSkillStat,
} from './storage/db.ts';
import type {
  AcademyPuzzle,
  ActiveGameRecord,
  ActiveLessonRecord,
  AnalyzedMove,
  LessonDefinition,
  LessonProgressRecord,
  NavTab,
  ReviewItemRecord,
  SavedGameRecord,
  SkillKey,
  SkillProgress,
  UserProfileRecord,
  UserSettings,
} from './types/index.ts';

const NAV_ITEMS: Array<{id: NavTab; label: string; icon: React.ComponentType<{className?: string}>}> = [
  {id: 'aprender', label: 'Aprender', icon: BookOpen},
  {id: 'jugar', label: 'Jugar', icon: Swords},
  {id: 'entrenar', label: 'Entrenar', icon: Target},
  {id: 'analizar', label: 'Analizar', icon: LineChart},
  {id: 'progreso', label: 'Progreso', icon: BarChart3},
];

export default function App() {
  const [ready, setReady] = useState(false);
  const [storageError,setStorageError]=useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('aprender');
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [lessonProgress, setLessonProgress] = useState<LessonProgressRecord[]>([]);
  const [skillStats, setSkillStats] = useState<SkillProgress[]>([]);
  const [games, setGames] = useState<SavedGameRecord[]>([]);
  const [reviewQueue, setReviewQueue] = useState<ReviewItemRecord[]>([]);
  const [solvedPuzzleIds, setSolvedPuzzleIds] = useState<string[]>([]);
  const [activeGame, setActiveGame] = useState<ActiveGameRecord | null>(null);
  const [activeLessonRecord, setActiveLessonRecord] = useState<ActiveLessonRecord | null>(null);

  const [currentLesson, setCurrentLesson] = useState<{
    lesson: LessonDefinition;
    resumeIndex: number;
  } | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [selectedAnalyzeGameId, setSelectedAnalyzeGameId] = useState<string | null>(null);
  const [externalPuzzles, setExternalPuzzles] = useState<AcademyPuzzle[]>([]);
  const rightPaneRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    rightPaneRef.current?.scrollTo({top: 0});
  }, [activeTab, currentLesson]);

  // Load verified, locally bundled, offline-capable CC0 Lichess packs.
  useEffect(() => {
    let cancelled = false;
    Promise.all([400,600,800,1000,1200].map(band=>fetch('/data/lichess-'+band+'.json').then(r=>r.ok?r.json():[]).catch(()=>[])))
      .then(packs=>packs.flat())
      .then((data: unknown) => {
        if (cancelled || !Array.isArray(data)) return;
        const valid = data.filter(
          (item): item is AcademyPuzzle =>
            Boolean(item) &&
            typeof item === 'object' &&
            typeof (item as AcademyPuzzle).id === 'string' &&
            typeof (item as AcademyPuzzle).fen === 'string' &&
            Array.isArray((item as AcademyPuzzle).solutionMovesUci) &&
            (item as AcademyPuzzle).solutionMovesUci.length > 0,
        );
        if (valid.length > 0) setExternalPuzzles(valid);
      })
      .catch(() => {
        // Optional dataset not installed locally
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const loadAllFromDb = useCallback(async () => {
    const prof = await ensureInitialData();
    const [lp, ss, gs, rq, sp, ag, al] = await Promise.all([
      db.lessonProgress.toArray(),
      db.skillStats.toArray(),
      db.games.orderBy('createdAt').reverse().toArray(),
      db.reviewQueue.toArray(),
      getSolvedPuzzleIds(),
      db.activeGame.get('current'),
      db.activeLesson.get('current'),
    ]);
    setProfile(prof);
    setLessonProgress(lp);
    setSkillStats(ss);
    setGames(gs);
    setReviewQueue(rq);
    setSolvedPuzzleIds(sp);
    setActiveGame(ag ?? null);
    setActiveLessonRecord(al ?? null);
    if (!prof.onboardingCompleted) setShowOnboarding(true);
    setReady(true);
  }, []);

  useEffect(() => {
    loadAllFromDb().catch(()=>setStorageError(true));
  }, [loadAllFromDb]);

  const lessonProgressMap = useMemo(() => {
    const map = new Map<string, LessonProgressRecord>();
    for (const r of lessonProgress) map.set(r.lessonId, r);
    return map;
  }, [lessonProgress]);

  const boardTheme = useMemo(() => {
    const id = profile?.settings.boardThemeId ?? 'obsidiana';
    return BOARD_THEMES.find((t) => t.id === id) ?? BOARD_THEMES[0];
  }, [profile?.settings.boardThemeId]);

  const saveProfilePatch = useCallback(
    async (updater: (prev: UserProfileRecord) => UserProfileRecord) => {
      const next=await db.transaction('rw',db.profile,async()=>{const current=await db.profile.get('local');if(!current)throw new Error('Perfil local no inicializado');const next={...updater(current),updatedAt:Date.now()};await db.profile.put(next);return next;});
      setProfile(next);return next;
    },
    [],
  );

  const addXpAndAchievement = useCallback(
    async (xpGain: number, crystalGain: number, extraAchievement?: string, lessonDoneInc = 0) => {
      const today = getTodayKey();
      const week = getWeekKey();
      await saveProfilePatch((prev) => {
        const streaked = applyStudyStreak(prev);
        const unlocked = new Set(streaked.unlockedAchievements);
        if (extraAchievement) unlocked.add(extraAchievement);
        if (streaked.streakDays >= 3) unlocked.add('racha_3');
        const dailyXp = streaked.dailyXpDate === today ? streaked.dailyXpEarned + xpGain : xpGain;
        const weeklyLessons =
          streaked.weeklyKey === week ? streaked.weeklyLessonsDone + lessonDoneInc : lessonDoneInc;
        return {
          ...streaked,
          xp: streaked.xp + xpGain,
          crystals: streaked.crystals + crystalGain,
          dailyXpEarned: dailyXp,
          dailyXpDate: today,
          weeklyLessonsDone: weeklyLessons,
          weeklyKey: week,
          unlockedAchievements: Array.from(unlocked),
        };
      });
    },
    [saveProfilePatch],
  );

  const handleSkipOnboarding = async () => {
    await saveProfilePatch((prev) => ({
      ...prev,
      onboardingCompleted: true,
    }));
    setShowOnboarding(false);
  };

  const handleCompletePlacement = async (result: {
    skillScores: Record<SkillKey, {correct: number; total: number}>;
    recommendedUnitId: string;
    estimatedEloBand: string;
  }) => {
    for (const [skill, score] of Object.entries(result.skillScores) as Array<
      [SkillKey, {correct: number; total: number}]
    >) {
      for (let i = 0; i < score.correct; i++) await updateSkillStat(skill, true);
      for (let i = 0; i < score.total - score.correct; i++) await updateSkillStat(skill, false);
    }
    await saveProfilePatch((prev) => {
      const unlocked = new Set(prev.unlockedAchievements);
      unlocked.add('evaluado');
      return {
        ...prev,
        onboardingCompleted: true,
        placementCompleted: true,
        recommendedUnitId: result.recommendedUnitId,
        estimatedEloBand: result.estimatedEloBand,
        xp: prev.xp + 50,
        crystals: prev.crystals + 20,
        unlockedAchievements: Array.from(unlocked),
      };
    });
    const ss = await db.skillStats.toArray();
    setSkillStats(ss);
    setShowOnboarding(false);
  };

  const handleProgressTick = useCallback(
    async (payload: {
      lessonId: string;
      exerciseIndex: number;
      correctCount: number;
      errorCount: number;
      hintsUsed: number;
    }) => {
      const rec: ActiveLessonRecord = {
        id: 'current',
        ...payload,
        updatedAt: Date.now(),
      };
      await db.activeLesson.put(rec);
      setActiveLessonRecord(rec);
    },
    [],
  );

  const handleRecordExerciseAttempt = useCallback(
    async (payload: {
      skill: SkillKey;
      wasCorrect: boolean;
      exerciseId: string;
      fen: string;
      solutionUci: string;
      prompt: string;
      explanation: string;
    }) => {
      const updated = await updateSkillStat(payload.skill, payload.wasCorrect);
      setSkillStats((prev) => prev.map((s) => (s.skill === updated.skill ? updated : s)));
      if (!payload.wasCorrect && payload.solutionUci) {
        const item = createReviewItem({
          id: `rev-ex-${payload.exerciseId}`,
          itemType: 'lesson_exercise',
          refId: payload.exerciseId,
          skill: payload.skill,
          fen: payload.fen,
          solutionUci: payload.solutionUci,
          prompt: payload.prompt,
          explanation: payload.explanation,
        });
        await db.reviewQueue.put(item);
        setReviewQueue(await db.reviewQueue.toArray());
      }
    },
    [],
  );

  const handleCompleteLesson = useCallback(
    async ({
      lesson,
      accuracy,
      hintsUsed,
    }: {
      lesson: LessonDefinition;
      accuracy: number;
      hintsUsed: number;
    }) => {
      const prev = await db.lessonProgress.get(lesson.id);
      const next: LessonProgressRecord = {
        lessonId: lesson.id,
        status: 'completed',
        completedCount: (prev?.completedCount ?? 0) + 1,
        bestAccuracy: Math.max(prev?.bestAccuracy ?? 0, accuracy),
        hintsUsed: (prev?.hintsUsed ?? 0) + hintsUsed,
        lastExerciseIndex: 0,
        updatedAt: Date.now(),
      };
      await db.lessonProgress.put(next);
      await db.activeLesson.delete('current');
      setActiveLessonRecord(null);
      const allProg = await db.lessonProgress.toArray();
      setLessonProgress(allProg);
      const doneTotal = allProg.filter((r) => r.status === 'completed').length;
      await addXpAndAchievement(
        lesson.xpReward,
        lesson.crystalReward,
        doneTotal >= 3 ? 'tres_lecciones' : 'primer_vuelo',
        prev?.status === 'completed' ? 0 : 1,
      );
    },
    [addXpAndAchievement],
  );

  const handleSaveActiveGame = useCallback(async (game: ActiveGameRecord | null) => {
    if (!game) {
      await db.activeGame.delete('current');
      setActiveGame(null);
    } else {
      await db.activeGame.put(game);
      setActiveGame(game);
    }
  }, []);

  const handleFinishGame = useCallback(
    async (record: SavedGameRecord, playerWon: boolean) => {
      await db.games.put(record);
      setGames(await db.games.orderBy('createdAt').reverse().toArray());
      await saveProfilePatch((prev) => {
        const streaked = applyStudyStreak(prev);
        const unlocked = new Set(streaked.unlockedAchievements);
        if (playerWon) unlocked.add('primera_victoria');
        return {
          ...streaked,
          xp: streaked.xp + (playerWon ? 45 : 20),
          crystals: streaked.crystals + (playerWon ? 15 : 5),
          totalGamesPlayed: streaked.totalGamesPlayed + 1,
          totalGamesWon: streaked.totalGamesWon + (playerWon ? 1 : 0),
          unlockedAchievements: Array.from(unlocked),
        };
      });
    },
    [saveProfilePatch],
  );

  const handleSolvePuzzle = useCallback(
    async (puzzle: AcademyPuzzle, wasCorrect: boolean) => {
      const updatedSkill = await updateSkillStat(puzzle.skill, wasCorrect);
      setSkillStats((prev) => prev.map((s) => (s.skill === updatedSkill.skill ? updatedSkill : s)));
      if (wasCorrect) {
        const previouslySolved=(await getSolvedPuzzleIds()).includes(puzzle.id);
        const ids = await markPuzzleSolved(puzzle.id);
        setSolvedPuzzleIds(ids);
        await saveProfilePatch((prev) => {
          const streaked = applyStudyStreak(prev);
          const unlocked = new Set(streaked.unlockedAchievements);
          if (ids.length >= 10) unlocked.add('diez_problemas');
          return {
            ...streaked,
            xp: streaked.xp + (previouslySolved?0:20),
            crystals: streaked.crystals + (previouslySolved?0:5),
            totalPuzzlesSolved: ids.length,
            totalPuzzlesAttempted: streaked.totalPuzzlesAttempted + 1,
            unlockedAchievements: Array.from(unlocked),
          };
        });
      } else {
        const rev = createReviewItem({
          id: `rev-puz-${puzzle.id}`,
          itemType: 'puzzle',
          refId: puzzle.id,
          skill: puzzle.skill,
          fen: puzzle.setupMoveUci?(tryPlayMove(puzzle.fen,puzzle.setupMoveUci)?.nextFen??puzzle.fen):puzzle.fen,
          solutionUci: puzzle.solutionMovesUci[0] ?? '',
          prompt: `Repaso: ${puzzle.title}`,
          explanation: puzzle.explanation,
        });
        await db.reviewQueue.put(rev);
        setReviewQueue(await db.reviewQueue.toArray());
        await saveProfilePatch((prev) => ({
          ...prev,
          totalPuzzlesAttempted: prev.totalPuzzlesAttempted + 1,
        }));
      }
    },
    [saveProfilePatch],
  );

  const handleCompleteReview = useCallback(
    async (item: ReviewItemRecord, succeeded: boolean) => {
      const next = scheduleNextReview(item, succeeded);
      await db.reviewQueue.put(next);
      setReviewQueue(await db.reviewQueue.toArray());
      await updateSkillStat(item.skill, succeeded);
      setSkillStats(await db.skillStats.toArray());
      if (succeeded) await addXpAndAchievement(15, 5);
    },
    [addXpAndAchievement],
  );

  const handleSaveAnalysis = useCallback(async (gameId: string, analyzedMoves: AnalyzedMove[]) => {
    const game = await db.games.get(gameId);
    if (!game) return;
    await db.games.put({...game, analyzedMoves, updatedAt: Date.now()});
    setGames(await db.games.orderBy('createdAt').reverse().toArray());
  }, []);

  const handleImportGame = useCallback(async (game: SavedGameRecord) => {
    await db.games.put(game);
    setGames(await db.games.orderBy('createdAt').reverse().toArray());
  }, []);

  const handleAddMistakeToReview = useCallback(async (move: AnalyzedMove) => {
    const solutionUci = move.bestMoveUci;
    if(!solutionUci||!tryPlayMove(move.fenBefore,solutionUci))return;
    const item = createReviewItem({
      id: `rev-gm-${move.fenBefore}-${move.uci}`,
      itemType: 'game_mistake',
      refId: `${move.fenBefore}-${move.uci}`,
      skill: 'safety',
      fen: move.fenBefore,
      solutionUci,
      prompt: `Corrige el error en la jugada ${formatSanEs(move.san)}. Busca la mejor alternativa.`,
      explanation: localizeNotationTextEs(
        move.pedagogicalNote ??
          'Repasa esta posición buscando mejorar la seguridad y coordinación de tus piezas.',
      ),
    });
    await db.reviewQueue.put(item);
    setReviewQueue(await db.reviewQueue.toArray());
  }, []);

  const handleUpdateSettings = useCallback(
    async (partial: Partial<UserSettings>) => {
      await saveProfilePatch((prev) => ({
        ...prev,
        settings: {...prev.settings, ...partial},
      }));
    },
    [saveProfilePatch],
  );

  const handleUnlockOrSelectTheme = useCallback(
    async (themeId: string) => {
      const theme = BOARD_THEMES.find((t) => t.id === themeId);
      if (!theme || !profile) return;
      if (profile.settings.unlockedThemeIds.includes(themeId)) {
        await handleUpdateSettings({boardThemeId: themeId});
        return;
      }
      if (profile.crystals < theme.costCrystals) return;
      await saveProfilePatch((prev) => ({
        ...prev,
        crystals: prev.crystals - theme.costCrystals,
        settings: {
          ...prev.settings,
          boardThemeId: themeId,
          unlockedThemeIds: [...prev.settings.unlockedThemeIds, themeId],
        },
      }));
    },
    [handleUpdateSettings, profile, saveProfilePatch],
  );

  const handleExportBackup = useCallback(async () => {
    const payload = await exportBackupPayload();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {type: 'application/json'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dracomate-respaldo-${getTodayKey()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleImportBackup = useCallback(
    async (rawJson: string) => {
      const res = await importBackupPayload(rawJson);
      if (res.ok) await loadAllFromDb();
      return res;
    },
    [loadAllFromDb],
  );

  const handleResetAll = useCallback(async () => {
    await resetAllProgress();
    setCurrentLesson(null);
    await loadAllFromDb();
  }, [loadAllFromDb]);

  if (!ready || !profile) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#10141D] text-[#E6EBF5]">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/art/dragon_crest_icon_1797614810917.webp"
            alt="DracoMate"
            className="h-14 w-14 rounded-xl"
          />
          {storageError?<><p className="text-sm text-[#98A4BA]">No se pudo abrir el almacenamiento local. Comprueba que el navegador permite guardar datos.</p><button className="rounded-lg bg-[#D4AF37] p-3 text-black" onClick={()=>{setStorageError(false);loadAllFromDb().catch(()=>setStorageError(true));}}>Reintentar</button></>:<p className="text-sm text-[#98A4BA]">Cargando la Academia del Dragón…</p>}
        </div>
      </div>
    );
  }

  const completedLessonsCount = PUBLISHED_LESSONS.filter(
    (l) => lessonProgressMap.get(l.id)?.status === 'completed',
  ).length;
  const sidebarRank = getDragonRank(profile.xp);
  const dueReviewsCount = reviewQueue.filter((r) => r.dueAt <= Date.now()).length;
  const sidebarResumeTarget = activeLessonRecord
    ? PUBLISHED_LESSONS.find((l) => l.id === activeLessonRecord.lessonId) ?? null
    : null;
  const streakLabel = profile.streakDays === 1 ? '1 día' : `${profile.streakDays} días`;

  return (
    <div data-active-tab={activeTab} className="min-h-[100dvh] bg-[#10141D] text-[#E6EBF5] lg:h-[100dvh] lg:overflow-hidden">
      <div className="flex min-h-[100dvh] lg:h-full lg:min-h-0">
        {/* Desktop Sidebar — completely fixed in viewport while only the right panel scrolls */}
        <aside className="hidden lg:flex lg:h-full lg:w-[216px] xl:w-60 2xl:w-64 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-white/8 lg:bg-[#151B27] lg:p-4">
          <button
            type="button"
            onClick={() => {
              setCurrentLesson(null);
              setActiveTab('aprender');
            }}
            className="flex items-center gap-3 rounded-xl px-1 py-1 text-left transition hover:opacity-95"
          >
            <img
              src="/art/dragon_crest_icon_1797614810917.webp"
              alt="Emblema DracoMate"
              referrerPolicy="no-referrer"
              className="h-10 w-10 rounded-xl border border-[#D4AF37]/30"
            />
            <div className="min-w-0">
              <div className="font-display-serif text-lg font-bold leading-none tracking-wide text-[#E6EBF5]">
                DracoMate
              </div>
              <div className="mt-1 text-[11px] text-[#98A4BA]">Academia del Dragón</div>
            </div>
          </button>

          <nav className="mt-6 space-y-1" aria-label="Navegación principal">
            {NAV_ITEMS.map(({id, label, icon: Icon}) => {
              const active = activeTab === id && !currentLesson;
              return (
                <button
                  key={id}
                  type="button"
                  aria-current={active?'page':undefined}
                  onClick={() => {
                    setCurrentLesson(null);
                    setActiveTab(id);
                  }}
                  className={`flex min-h-[42px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 text-sm font-medium transition duration-150 ${
                    active
                      ? 'border-[#D4AF37]/30 bg-[#D4AF37]/12 text-[#D4AF37]'
                      : 'border-transparent text-[#98A4BA] hover:bg-white/5 hover:text-[#E6EBF5]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Icon className="h-4.5 w-4.5 shrink-0" />
                    <span>{label}</span>
                  </span>
                  {id === 'entrenar' && dueReviewsCount > 0 && (
                    <span className="font-mono text-[11px] font-semibold tabular-nums text-[#35C98A]">
                      {dueReviewsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Always-visible Rank & Stats Card (no need to scroll to page bottom) */}
          <div className="mt-6 rounded-xl border border-white/8 bg-[#10141D]/75 p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-medium text-[#D4AF37]">
                Rango {sidebarRank.current.level} · {sidebarRank.current.name}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#98A4BA]">
                {sidebarRank.progressPct}%
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#1B2332]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#E8C95F] transition-all duration-300"
                style={{width: `${sidebarRank.progressPct}%`}}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] tabular-nums text-[#98A4BA]">
              <span>{profile.xp} XP</span>
              <span>
                {sidebarRank.next ? `Meta ${sidebarRank.next.minXp} XP` : 'Máximo'}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/8 pt-3 text-center">
              <div>
                <div className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums text-[#D4AF37]">
                  <Flame className="h-3 w-3" />
                  {profile.streakDays}
                </div>
                <div className="text-[10px] text-[#98A4BA]">
                  {profile.streakDays === 1 ? 'día' : 'días'}
                </div>
              </div>
              <div>
                <div className="font-mono text-xs font-bold tabular-nums text-[#35C98A]">
                  {completedLessonsCount}/{PUBLISHED_LESSONS.length}
                </div>
                <div className="text-[10px] text-[#98A4BA]">lecciones</div>
              </div>
              <div>
                <div className="font-mono text-xs font-bold tabular-nums text-[#B497EE]">
                  {profile.crystals}
                </div>
                <div className="text-[10px] text-[#98A4BA]">cristales</div>
              </div>
            </div>
          </div>

          {/* Contextual Quick Actions */}
          {(sidebarResumeTarget && activeLessonRecord) || dueReviewsCount > 0 ? (
            <div className="mt-3 space-y-2">
              {sidebarResumeTarget && activeLessonRecord && (
                <button
                  type="button"
                  onClick={() =>
                    setCurrentLesson({
                      lesson: sidebarResumeTarget,
                      resumeIndex: activeLessonRecord.exerciseIndex,
                    })
                  }
                  className="w-full rounded-xl border border-[#D4AF37]/30 bg-[#D4AF37]/10 px-3 py-2 text-left transition hover:border-[#D4AF37]/60"
                >
                  <div className="text-[10px] font-medium text-[#D4AF37]">Continuar lección</div>
                  <div className="mt-0.5 truncate text-xs font-semibold text-[#E6EBF5]">
                    {sidebarResumeTarget.title}
                  </div>
                </button>
              )}
              {dueReviewsCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCurrentLesson(null);
                    setActiveTab('entrenar');
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#35C98A]/25 bg-[#35C98A]/8 px-3 py-2 text-left text-xs transition hover:border-[#35C98A]/55"
                >
                  <span className="text-[#E6EBF5]">Repasos pendientes</span>
                  <span className="font-mono font-bold tabular-nums text-[#35C98A]">
                    {dueReviewsCount}
                  </span>
                </button>
              )}
            </div>
          ) : null}

          <div className="mt-auto space-y-2.5 border-t border-white/8 pt-3.5">
            <div className="flex items-center justify-between text-[11px] text-[#98A4BA]">
              <span>Racha actual</span>
              <span className="font-mono tabular-nums text-[#D4AF37]">{streakLabel}</span>
            </div>
            <PWAInstallButton compact />
          </div>
        </aside>

        {/* Main Content — independent scrollable pane on desktop */}
        <div
          ref={rightPaneRef}
          className="flex min-w-0 flex-1 flex-col lg:h-full lg:min-h-0 lg:overflow-y-auto"
        >
          {/* Compact Mobile Header (hidden during active lesson for distraction-free full viewport) */}
          {!currentLesson && (
            <header className="mobile-app-header sticky top-0 z-40 flex min-h-[3.25rem] min-w-0 items-center justify-between gap-2 border-b border-white/8 bg-[#10141D]/92 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-md sm:px-5 lg:hidden">
              <button
                type="button"
                onClick={() => {
                  setCurrentLesson(null);
                  setActiveTab('aprender');
                }}
                className="flex min-w-0 items-center gap-2 text-left"
              >
                <img
                  src="/art/dragon_crest_icon_1797614810917.webp"
                  alt="DracoMate"
                  referrerPolicy="no-referrer"
                  className="h-7 w-7 shrink-0 rounded-lg border border-[#D4AF37]/25"
                />
                <span className="font-display-serif truncate text-base font-bold text-[#E6EBF5]">
                  DracoMate
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums">
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-[#D4AF37]">
                  <Flame className="h-3.5 w-3.5 shrink-0" />
                  {profile.streakDays}
                </span>
                <span className="whitespace-nowrap text-[#98A4BA]">{profile.xp} XP</span>
              </div>
            </header>
          )}

          <main
            className={`min-w-0 flex-1 overflow-x-clip ${
              currentLesson
                ? 'pb-0 lg:pb-8'
                : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-8'
            }`}
          >
            {currentLesson ? (
              <LessonPlayer
                lesson={currentLesson.lesson}
                initialExerciseIndex={currentLesson.resumeIndex}
                initialProgress={currentLesson.resumeIndex>0&&activeLessonRecord?.lessonId===currentLesson.lesson.id?activeLessonRecord:undefined}
                boardTheme={boardTheme}
                showCoordinates={profile.settings.showCoordinates}
                showLegalMoves={profile.settings.showLegalMoves}
                animationsEnabled={profile.settings.animationsEnabled}
                soundEnabled={profile.settings.soundEnabled}
                hapticsEnabled={profile.settings.hapticsEnabled}
                onExit={() => setCurrentLesson(null)}
                onProgressTick={handleProgressTick}
                onRecordAttempt={handleRecordExerciseAttempt}
                onComplete={handleCompleteLesson}
              />
            ) : activeTab === 'aprender' ? (
              <AcademyView
                profile={profile}
                lessonProgressMap={lessonProgressMap}
                activeLesson={activeLessonRecord}
                onStartLesson={(lesson, resumeIndex = 0) =>
                  setCurrentLesson({lesson, resumeIndex})
                }
                onOpenPlacement={() => setShowOnboarding(true)}
              />
            ) : activeTab === 'jugar' ? (
              <Suspense fallback={<ViewLoadingFallback />}>
                <PlayView
                  boardTheme={boardTheme}
                  showCoordinates={profile.settings.showCoordinates}
                  showLegalMoves={profile.settings.showLegalMoves}
                  animationsEnabled={profile.settings.animationsEnabled}
                  soundEnabled={profile.settings.soundEnabled}
                  hapticsEnabled={profile.settings.hapticsEnabled}
                  activeGame={activeGame}
                  onSaveActiveGame={handleSaveActiveGame}
                  onFinishGame={handleFinishGame}
                  onOpenAnalyze={(gameId) => {
                    setSelectedAnalyzeGameId(gameId);
                    setActiveTab('analizar');
                  }}
                />
              </Suspense>
            ) : activeTab === 'entrenar' ? (
              <Suspense fallback={<ViewLoadingFallback />}>
                <TrainView
                  boardTheme={boardTheme}
                  showCoordinates={profile.settings.showCoordinates}
                  showLegalMoves={profile.settings.showLegalMoves}
                  animationsEnabled={profile.settings.animationsEnabled}
                  soundEnabled={profile.settings.soundEnabled}
                  hapticsEnabled={profile.settings.hapticsEnabled}
                  solvedPuzzleIds={solvedPuzzleIds}
                  reviewQueue={reviewQueue}
                  skillStats={skillStats}
                  externalPuzzles={externalPuzzles}
                  onSolvePuzzle={handleSolvePuzzle}
                  onCompleteReview={handleCompleteReview}
                />
              </Suspense>
            ) : activeTab === 'analizar' ? (
              <Suspense fallback={<ViewLoadingFallback />}>
                <AnalyzeView
                  boardTheme={boardTheme}
                  showCoordinates={profile.settings.showCoordinates}
                  showLegalMoves={profile.settings.showLegalMoves}
                  animationsEnabled={profile.settings.animationsEnabled}
                  games={games}
                  selectedGameId={selectedAnalyzeGameId}
                  onSelectGame={setSelectedAnalyzeGameId}
                  onSaveAnalysis={handleSaveAnalysis}
                  onImportGame={handleImportGame}
                  onAddMistakeToReview={handleAddMistakeToReview}
                />
              </Suspense>
            ) : (
              <Suspense fallback={<ViewLoadingFallback />}>
                <ProgressView
                  profile={profile}
                  skillStats={skillStats}
                  completedLessonsCount={completedLessonsCount}
                  externalPuzzleCount={externalPuzzles.length}
                  onImportExternalPuzzles={setExternalPuzzles}
                  onUpdateSettings={handleUpdateSettings}
                  onUnlockOrSelectTheme={handleUnlockOrSelectTheme}
                  onExportBackup={handleExportBackup}
                  onImportBackup={handleImportBackup}
                  onResetAll={handleResetAll}
                />
              </Suspense>
            )}
          </main>
        </div>
      </div>

      {/* Mobile Bottom Navigation (5 items, hidden during active lessons) */}
      {!currentLesson && (
      <nav
        aria-label="Navegación móvil"
        className="fixed bottom-0 left-0 right-0 z-40 grid min-h-[4rem] grid-cols-5 items-stretch border-t border-white/10 bg-[#151B27]/96 px-1 pb-[max(0.4rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-6 lg:hidden"
      >
        {NAV_ITEMS.map(({id, label, icon: Icon}) => {
          const active = activeTab === id && !currentLesson;
          const showBadge = id === 'entrenar' && dueReviewsCount > 0;
          return (
            <button
              key={id}
              type="button"
              onClick={() => {
                setCurrentLesson(null);
                setActiveTab(id);
              }}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 pt-1.5 transition duration-150 ${
                active ? 'text-[#D4AF37]' : 'text-[#98A4BA] hover:text-[#E6EBF5]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute left-1/2 top-0 h-[2px] w-7 -translate-x-1/2 rounded-b-full transition-opacity duration-150 ${
                  active ? 'bg-[#D4AF37] opacity-100' : 'opacity-0'
                }`}
              />
              <span className="relative inline-flex items-center justify-center">
                <Icon className="h-[19px] w-[19px] shrink-0" />
                {showBadge && (
                  <span className="absolute -right-2 -top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#35C98A] px-1 font-mono text-[9px] font-bold leading-none tabular-nums text-[#10141D]">
                    {dueReviewsCount > 9 ? '9+' : dueReviewsCount}
                  </span>
                )}
              </span>
              <span
                className={`whitespace-nowrap text-[10px] leading-none sm:text-[11px] ${
                  active ? 'font-semibold' : 'font-medium'
                }`}
              >
                {label}
              </span>
            </button>
          );
        })}
      </nav>
      )}

      <OfflineIndicator />
      <SWUpdateBanner busy={Boolean(currentLesson) || (activeTab === 'jugar' && Boolean(activeGame))} />

      {showOnboarding && (
        <OnboardingModal
          soundEnabled={profile.settings.soundEnabled}
          onSkipToFundamentals={handleSkipOnboarding}
          onCompletePlacement={handleCompletePlacement}
        />
      )}
    </div>
  );
}
