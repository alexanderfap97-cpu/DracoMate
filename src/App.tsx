import {Route28} from './features/academy/Route28.tsx';
import {record,goal} from './services/route28.ts';
import type {ThemeFilter} from './services/trainingDeck.ts';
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
import type {TrainingPuzzle} from './services/trainingDeck.ts';
import {ACADEMY_PUZZLES} from './data/puzzles.ts';
import {validatePuzzlePack} from './services/puzzleFlow.ts';
const LessonPlayer=lazy(()=>import('./features/academy/LessonPlayer.tsx').then(m=>({default:m.LessonPlayer})));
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
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-[#D4B4FF]/25 border-t-[#D4B4FF]" />
        <p className="text-xs text-[#B8ADCA]">Cargando módulo…</p>
      </div>
    </div>
  );
}
import {criticalSkill,keyMistakes,learningFocus,type EvidenceQuality} from './services/learning.ts';
import {createReviewItem, scheduleNextReview} from './services/spacedRepetition.ts';
import {
  db,
  ensureInitialData,
  exportBackupPayload,
  getSolvedPuzzleIds,getSeenPositions,rememberPosition,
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
  LessonExercise,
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
  const [analysisBusy,setAnalysisBusy]=useState(false);
  const [storageError,setStorageError]=useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>('aprender');
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [lessonProgress, setLessonProgress] = useState<LessonProgressRecord[]>([]);
  const [skillStats, setSkillStats] = useState<SkillProgress[]>([]);
  const [games, setGames] = useState<SavedGameRecord[]>([]);
  const [storedReviews, setReviewQueue] = useState<ReviewItemRecord[]>([]);
  // Retire the movement drill without deleting the learner's historical records.
  const reviewQueue = useMemo(() => storedReviews.filter(
    item => !item.refId?.startsWith('work-mobility-')
  ), [storedReviews]);
  const [solvedPuzzleIds, setSolvedPuzzleIds] = useState<string[]>([]);
  const [activeGame, setActiveGame] = useState<ActiveGameRecord | null>(null);
  const [activeLessonRecord, setActiveLessonRecord] = useState<ActiveLessonRecord | null>(null);

  const [currentLesson, setCurrentLesson] = useState<{
    lesson: LessonDefinition;
    resumeIndex: number;
  } | null>(null);
  const [showOnboarding, setShowOnboarding] = useState(false);
  const [autoReviewId,setAutoReviewId]=useState<string|null>(null);
  const [selectedAnalyzeGameId, setSelectedAnalyzeGameId] = useState<string | null>(null);
  const [session,setSession]=useState<{topic:ThemeFilter;level:string;test:boolean}|null>(null);
  useEffect(()=>{if(activeTab!=='entrenar')setSession(null)},[activeTab]);
  const [trainingFocus,setTrainingFocus]=useState<'default'|'adaptive'|'reviews'>('default');

  const [customPuzzles,setCustomPuzzles]=useState<AcademyPuzzle[]>([]);
  const [buildCatalog,setBuildCatalog]=useState<((custom:AcademyPuzzle[])=>TrainingPuzzle[])|null>(null);
  const [partialPack,setPartialPack]=useState(false);
  const [reloadPack,setReloadPack]=useState(0);
  const [seenPositions,setSeenPositions]=useState<string[]>([]);
  const [packError,setPackError]=useState(false);
  const [historyWarning,setHistoryWarning]=useState(false);
  const catalog=useMemo(()=>buildCatalog?.(customPuzzles)??[],[buildCatalog,customPuzzles]);
  const recordPosition=useCallback((key:string)=>{
    setSeenPositions(old=>[...old.filter(x=>x!==key),key]);
    void rememberPosition(key).catch(()=>setHistoryWarning(true));
  },[]);
  const rightPaneRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    rightPaneRef.current?.scrollTo({top: 0});
    window.scrollTo({top:0});
  }, [activeTab, currentLesson]);

  // Workbox precaches the files. Parse them only when the bank is needed.
  const needsBank=activeTab==='entrenar'||activeTab==='progreso';
  useEffect(() => {
    if(!needsBank||buildCatalog)return;
    let cancelled = false;
    import('./services/trainingDeck.ts').then(async deck=>{
      const {base,packs,partial}=await deck.loadTrainingPacks();
      if(cancelled)return;
      setPartialPack(partial);
      setBuildCatalog(()=> (custom:AcademyPuzzle[])=>deck.trainingCatalog(base,custom,packs));
    }).catch(()=>{if(!cancelled)setPackError(true);});
    return ()=>{cancelled=true;};
  }, [needsBank,buildCatalog,reloadPack]);
  const retryBank=()=>{
    setPackError(false);
    setPartialPack(false);
    setBuildCatalog(null);
    setReloadPack(n=>n+1);
  };

  const loadAllFromDb = useCallback(async () => {
    const prof = await ensureInitialData();
    const [lp, ss, gs, rq, sp, ag, al,custom] = await Promise.all([
      db.lessonProgress.toArray(),
      db.skillStats.toArray(),
      db.games.orderBy('createdAt').reverse().toArray(),
      db.reviewQueue.toArray(),
      getSolvedPuzzleIds(),
      db.activeGame.get('current'),
      db.activeLesson.get('current'),
      db.meta.get('customPuzzles'),
    ]);
    try{setCustomPuzzles(validatePuzzlePack(custom?JSON.parse(custom.value):[]));}catch{setCustomPuzzles([]);}
    setProfile(prof);
    setLessonProgress(lp);
    setSkillStats(ss);
    setGames(gs);
    setReviewQueue(rq);
    setSolvedPuzzleIds(sp);setSeenPositions(await getSeenPositions());setHistoryWarning(false);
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
    const already=(await db.profile.get('local'))?.placementCompleted;
    const at=Date.now();
    await db.transaction('rw',db.skillStats,async()=>{
      for(const stat of await db.skillStats.toArray()){
        const score=result.skillScores[stat.skill];
        if(score?.total)await db.skillStats.update(stat.skill,{diagnostic:{...score,at}});
      }
    });
    await saveProfilePatch((prev) => {
      const unlocked = new Set(prev.unlockedAchievements);
      unlocked.add('evaluado');
      return {
        ...prev,
        onboardingCompleted: true,
        placementCompleted: true,
        recommendedUnitId: result.recommendedUnitId,
        estimatedEloBand: result.estimatedEloBand,
        xp: prev.xp + (already?0:50),
        crystals: prev.crystals + (already?0:20),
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
      independentCount?:number; currentHadError?:boolean; currentHintLevel?:number;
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

  const handleRecordExerciseAttempt = useCallback(async (payload:{
    skill:SkillKey; wasCorrect:boolean; exercise:LessonExercise; quality:EvidenceQuality;
  })=>{
    const ex=payload.exercise;
    await updateSkillStat(payload.skill,payload.wasCorrect,{id:ex.fen.split(' ').slice(0,4).join(' '),quality:payload.quality});
    setSkillStats(await db.skillStats.toArray());
    if(payload.quality<1){
      const moves=[...ex.solutions,...(ex.acceptableAlternatives??[])].map(m=>tryPlayMove(ex.fen,m)?.uci).filter((m):m is string=>!!m);
      const seq=ex.sequence?ex.sequence.playerMoves.flatMap((m,i)=>[m,...(ex.sequence!.opponentReplies[i]?[ex.sequence!.opponentReplies[i]]:[])]):undefined;
      if(moves.length||ex.targetSquares?.length||ex.choices?.length){
        const item=createReviewItem({id:`rev-ex-${ex.id}`,itemType:'lesson_exercise',refId:ex.id,skill:payload.skill,fen:ex.fen,solutionUci:moves[0]??'',alternativeUcis:moves.slice(1),targetSquares:ex.targetSquares,choices:ex.choices,continuationUci:seq,acceptAnyMateInOne:ex.type==='checkmate',prompt:ex.prompt,explanation:ex.successExplanation});
        const old=await db.reviewQueue.get(item.id);await db.reviewQueue.put({...item,lastRewardAt:old?.lastRewardAt});setReviewQueue(await db.reviewQueue.toArray());
      }
    }
  },[]);

  const handleCompleteLesson=useCallback(async({lesson,accuracy,hintsUsed,passed}:{lesson:LessonDefinition;accuracy:number;hintsUsed:number;passed:boolean})=>{
    const prev=await db.lessonProgress.get(lesson.id);
    const firstPass=passed&&prev?.status!=='completed';
    await db.lessonProgress.put({lessonId:lesson.id,status:passed||prev?.status==='completed'?'completed':'in_progress',completedCount:(prev?.completedCount??0)+Number(passed),bestAccuracy:Math.max(prev?.bestAccuracy??0,accuracy),hintsUsed:(prev?.hintsUsed??0)+hintsUsed,lastExerciseIndex:0,updatedAt:Date.now()});
    await db.activeLesson.delete('current');setActiveLessonRecord(null);
    const allProg=await db.lessonProgress.toArray();setLessonProgress(allProg);
    const doneTotal=allProg.filter(r=>r.status==='completed').length;
    if(firstPass)await addXpAndAchievement(lesson.xpReward,lesson.crystalReward,doneTotal>=3?'tres_lecciones':'primer_vuelo',1);
  },[addXpAndAchievement]);

  const handleGuidedComplete=useCallback(async(id:string)=>{await saveProfilePatch(prev=>{const ids=prev.guidedCompletedIds??[];if(ids.includes(id))return prev;const p=applyStudyStreak(prev);return {...p,guidedCompletedIds:[...ids,id],xp:p.xp+35,crystals:p.crystals+8,dailyXpDate:getTodayKey(),dailyXpEarned:(p.dailyXpDate===getTodayKey()?p.dailyXpEarned:0)+35};});},[saveProfilePatch]);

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
      if(await db.games.get(record.id))return;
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
          dailyXpDate:getTodayKey(),dailyXpEarned:(streaked.dailyXpDate===getTodayKey()?streaked.dailyXpEarned:0)+(playerWon?45:20),
          weeklyGamesKey:getWeekKey(),weeklyGames:(streaked.weeklyGamesKey===getWeekKey()?streaked.weeklyGames??0:0)+1,
          totalGamesPlayed: streaked.totalGamesPlayed + 1,
          totalGamesWon: streaked.totalGamesWon + (playerWon ? 1 : 0),
          unlockedAchievements: Array.from(unlocked),
        };
      });
    },
    [saveProfilePatch],
  );

  const handleSolvePuzzle = useCallback(
    async (puzzle: AcademyPuzzle, wasCorrect: boolean, assisted=false) => {
      const position=puzzle.setupMoveUci?(tryPlayMove(puzzle.fen,puzzle.setupMoveUci)?.nextFen??puzzle.fen):puzzle.fen;
      const quality:EvidenceQuality=wasCorrect?(assisted?.5:1):0;
      const updatedSkill = await updateSkillStat(puzzle.skill, wasCorrect,{id:position.split(" ").slice(0,4).join(" "),quality});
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
            dailyXpDate:getTodayKey(),dailyXpEarned:(streaked.dailyXpDate===getTodayKey()?streaked.dailyXpEarned:0)+(previouslySolved?0:20),
            dailyPuzzlesDate:getTodayKey(),dailyPuzzles:(streaked.dailyPuzzlesDate===getTodayKey()?streaked.dailyPuzzles??0:0)+(previouslySolved?0:1),
            totalPuzzlesSolved: ids.length,
            totalPuzzlesAttempted: streaked.totalPuzzlesAttempted + 1,
            unlockedAchievements: Array.from(unlocked),
          };
        });
      }
      if (quality<1) {
        const rev = createReviewItem({
          id: `rev-puz-${puzzle.id}`,
          itemType: 'puzzle',
          refId: puzzle.id,
          skill: puzzle.skill,
          fen: puzzle.setupMoveUci?(tryPlayMove(puzzle.fen,puzzle.setupMoveUci)?.nextFen??puzzle.fen):puzzle.fen,
          solutionUci: puzzle.solutionMovesUci[0] ?? '',
          continuationUci:puzzle.solutionMovesUci,acceptAnyMateInOne:puzzle.acceptAnyMateInOne,
          prompt: `Repaso: ${puzzle.title}`,
          explanation: puzzle.explanation,
        });
        const old=await db.reviewQueue.get(rev.id);await db.reviewQueue.put({...rev,lastRewardAt:old?.lastRewardAt});
        setReviewQueue(await db.reviewQueue.toArray());
        if(!wasCorrect)await saveProfilePatch((prev) => ({
          ...prev,
          totalPuzzlesAttempted: prev.totalPuzzlesAttempted + 1,
        }));
      }
    },
    [saveProfilePatch],
  );

  const handleCompleteReview=useCallback(async(item:ReviewItemRecord,succeeded:boolean,assisted=false)=>{
    const result=await db.transaction('rw',db.reviewQueue,async()=>{
      const current=await db.reviewQueue.get(item.id);
      if(!current||current.dueAt>Date.now())return null;
      const rewarded=succeeded&&!assisted&&(!current.lastRewardAt||getTodayKey(new Date(current.lastRewardAt))!==getTodayKey());
      await db.reviewQueue.put({...scheduleNextReview(current,succeeded,assisted),lastRewardAt:rewarded?Date.now():current.lastRewardAt});return {rewarded};
    });
    if(!result)return;
    setReviewQueue(await db.reviewQueue.toArray());
    await updateSkillStat(item.skill,succeeded,{id:item.fen.split(' ').slice(0,4).join(' '),quality:succeeded?(assisted?.5:1):0});
    setSkillStats(await db.skillStats.toArray());
    if(result.rewarded){
      await addXpAndAchievement(15,5);
      await saveProfilePatch(prev=>({...prev,dailyReviewsDate:getTodayKey(),dailyReviews:(prev.dailyReviewsDate===getTodayKey()?prev.dailyReviews??0:0)+1}));
    }
  },[addXpAndAchievement,saveProfilePatch]);

  const queueGameMistake=useCallback(async(move:AnalyzedMove)=>{
    if(!move.bestMoveUci||!tryPlayMove(move.fenBefore,move.bestMoveUci))return false;
    const id=`rev-gm-${move.fenBefore.split(' ').slice(0,4).join(' ')}-${move.uci}`;
    if(await db.reviewQueue.get(id))return false;
    const item=createReviewItem({id,itemType:'game_mistake',refId:id,skill:move.learningSkill??criticalSkill(move),fen:move.fenBefore,solutionUci:move.bestMoveUci,alternativeUcis:move.acceptableUcis,prompt:`Corrige la jugada ${formatSanEs(move.san)}. Busca una alternativa sólida.`,explanation:localizeNotationTextEs(move.pedagogicalNote??'Compara la alternativa con la respuesta del adversario.')});
    await db.reviewQueue.put(item);return true;
  },[]);
  const handleSaveAnalysis=useCallback(async(gameId:string,analyzedMoves:AnalyzedMove[])=>{
    const game=await db.games.get(gameId);if(!game)return;
    await db.games.put({...game,analyzedMoves,updatedAt:Date.now()});
    if(game.opponentType!=='imported'&&analyzedMoves.length===game.movesSan.length){
      for(const move of keyMistakes(analyzedMoves,game.playerColor)){
        if(await queueGameMistake(move))await updateSkillStat(move.learningSkill??criticalSkill(move),false,{id:move.fenBefore.split(' ').slice(0,4).join(' '),quality:0});
      }
      setReviewQueue(await db.reviewQueue.toArray());setSkillStats(await db.skillStats.toArray());
    }
    setGames(await db.games.orderBy('createdAt').reverse().toArray());
  },[queueGameMistake]);

  const handleImportGame=useCallback(async(game:SavedGameRecord)=>{
    await db.games.put(game);setGames(await db.games.orderBy('createdAt').reverse().toArray());
  },[]);
  const handleAddMistakeToReview=useCallback(async(move:AnalyzedMove)=>{
    await queueGameMistake(move);setReviewQueue(await db.reviewQueue.toArray());
  },[queueGameMistake]);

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

  const handleImportCustomPuzzles=useCallback(async(puzzles:AcademyPuzzle[])=>{const valid=validatePuzzlePack(puzzles);await db.meta.put({key:'customPuzzles',value:JSON.stringify(valid)});setCustomPuzzles(valid);},[]);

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
      <div className="flex min-h-screen items-center justify-center bg-[#120F1D] text-[#F6F1FF]">
        <div className="flex flex-col items-center gap-3">
          <img
            src="/art/dragon_crest_icon_1797614810917.webp"
            alt="DracoMate"
            className="h-14 w-14 rounded-xl"
          />
          {storageError?<><p className="text-sm text-[#B8ADCA]">No se pudo abrir el almacenamiento local. Comprueba que el navegador permite guardar datos.</p><button className="rounded-lg bg-[#D4B4FF] p-3 text-black" onClick={()=>{setStorageError(false);loadAllFromDb().catch(()=>setStorageError(true));}}>Reintentar</button></>:<p className="text-sm text-[#B8ADCA]">Cargando la Academia del Dragón…</p>}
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
    <div data-active-tab={activeTab} className="min-h-[100dvh] bg-[#120F1D] text-[#F6F1FF] lg:h-[100dvh] lg:overflow-hidden">
      <div className="flex min-h-[100dvh] lg:h-full lg:min-h-0">
        {/* Desktop Sidebar — completely fixed in viewport while only the right panel scrolls */}
        <aside className="hidden lg:flex lg:h-full lg:w-[216px] xl:w-60 2xl:w-64 lg:shrink-0 lg:flex-col lg:overflow-y-auto lg:border-r lg:border-white/8 lg:bg-[#1C172C] lg:p-4">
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
              className="h-10 w-10 rounded-xl border border-[#D4B4FF]/30"
            />
            <div className="min-w-0">
              <div className="font-display-serif text-lg font-bold leading-none tracking-wide text-[#F6F1FF]">
                DracoMate
              </div>
              <div className="mt-1 text-[11px] text-[#B8ADCA]">Academia del Dragón</div>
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
                    if(id==='entrenar')setTrainingFocus('default');
                    if(id==='aprender'){rightPaneRef.current?.scrollTo({top:0});window.scrollTo(0,0)}
                    setActiveTab(id);
                  }}
                  className={`flex min-h-[42px] w-full items-center justify-between gap-3 rounded-xl border px-3.5 text-sm font-medium transition duration-150 ${
                    active
                      ? 'border-[#D4B4FF]/30 bg-[#D4B4FF]/12 text-[#D4B4FF]'
                      : 'border-transparent text-[#B8ADCA] hover:bg-white/5 hover:text-[#F6F1FF]'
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
          <div className="mt-6 rounded-xl border border-white/8 bg-[#120F1D]/75 p-3.5">
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[11px] font-medium text-[#D4B4FF]">
                Rango {sidebarRank.current.level} · {sidebarRank.current.name}
              </span>
              <span className="font-mono text-[11px] tabular-nums text-[#B8ADCA]">
                {sidebarRank.progressPct}%
              </span>
            </div>
            <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-[#261F38]">
              <div
                className="h-full rounded-full bg-gradient-to-r from-[#D4B4FF] to-[#E7D1FF] transition-all duration-300"
                style={{width: `${sidebarRank.progressPct}%`}}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between font-mono text-[10px] tabular-nums text-[#B8ADCA]">
              <span>{profile.xp} XP</span>
              <span>
                {sidebarRank.next ? `Meta ${sidebarRank.next.minXp} XP` : 'Máximo'}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2 border-t border-white/8 pt-3 text-center">
              <div>
                <div className="inline-flex items-center gap-1 font-mono text-xs font-bold tabular-nums text-[#D4B4FF]">
                  <Flame className="h-3 w-3" />
                  {profile.streakDays}
                </div>
                <div className="text-[10px] text-[#B8ADCA]">
                  {profile.streakDays === 1 ? 'día' : 'días'}
                </div>
              </div>
              <div>
                <div className="font-mono text-xs font-bold tabular-nums text-[#35C98A]">
                  {completedLessonsCount}/{PUBLISHED_LESSONS.length}
                </div>
                <div className="text-[10px] text-[#B8ADCA]">lecciones</div>
              </div>
              <div>
                <div className="font-mono text-xs font-bold tabular-nums text-[#CCADFF]">
                  {profile.crystals}
                </div>
                <div className="text-[10px] text-[#B8ADCA]">cristales</div>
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
                  className="w-full rounded-xl border border-[#D4B4FF]/30 bg-[#D4B4FF]/10 px-3 py-2 text-left transition hover:border-[#D4B4FF]/60"
                >
                  <div className="text-[10px] font-medium text-[#D4B4FF]">Continuar lección</div>
                  <div className="mt-0.5 truncate text-xs font-semibold text-[#F6F1FF]">
                    {sidebarResumeTarget.title}
                  </div>
                </button>
              )}
              {dueReviewsCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCurrentLesson(null);
                    setTrainingFocus('reviews');setActiveTab('entrenar');
                  }}
                  className="flex w-full items-center justify-between rounded-xl border border-[#35C98A]/25 bg-[#35C98A]/8 px-3 py-2 text-left text-xs transition hover:border-[#35C98A]/55"
                >
                  <span className="text-[#F6F1FF]">Repasos pendientes</span>
                  <span className="font-mono font-bold tabular-nums text-[#35C98A]">
                    {dueReviewsCount}
                  </span>
                </button>
              )}
            </div>
          ) : null}

          <div className="mt-auto space-y-2.5 border-t border-white/8 pt-3.5">
            <div className="flex items-center justify-between text-[11px] text-[#B8ADCA]">
              <span>Racha actual</span>
              <span className="font-mono tabular-nums text-[#D4B4FF]">{streakLabel}</span>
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
            <header className="mobile-app-header sticky top-0 z-40 flex min-h-[3.25rem] min-w-0 items-center justify-between gap-2 border-b border-white/8 bg-[#120F1D]/92 px-3 pb-2 pt-[max(0.5rem,env(safe-area-inset-top))] backdrop-blur-md sm:px-5 lg:hidden">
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
                  className="h-7 w-7 shrink-0 rounded-lg border border-[#D4B4FF]/25"
                />
                <span className="font-display-serif truncate text-base font-bold text-[#F6F1FF]">
                  DracoMate
                </span>
              </button>
              <div className="flex shrink-0 items-center gap-3 font-mono text-xs tabular-nums">
                <span className="inline-flex items-center gap-1 whitespace-nowrap text-[#D4B4FF]">
                  <Flame className="h-3.5 w-3.5 shrink-0" />
                  {profile.streakDays}
                </span>
                <span className="whitespace-nowrap text-[#B8ADCA]">{profile.xp} XP</span>
              </div>
            </header>
          )}

          <SWUpdateBanner busy={Boolean(currentLesson) || (activeTab === 'jugar' && Boolean(activeGame)) || (activeTab==='analizar'&&analysisBusy) || activeTab==='entrenar'} />

          <main
            className={`min-w-0 flex-1 overflow-x-clip ${
              currentLesson
                ? 'pb-0 lg:pb-8'
                : 'pb-[calc(5.25rem+env(safe-area-inset-bottom))] lg:pb-8'
            }`}
          >
            {currentLesson ? (
              <Suspense fallback={<ViewLoadingFallback/>}><LessonPlayer
                lesson={currentLesson.lesson}
                initialExerciseIndex={currentLesson.resumeIndex}
                initialProgress={activeLessonRecord?.lessonId===currentLesson.lesson.id?activeLessonRecord:undefined}
                previouslyCompleted={lessonProgressMap.get(currentLesson.lesson.id)?.status==='completed'}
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
              /></Suspense>
            ) : activeTab === 'aprender' ? (
              <>
              <Route28 games={games} route={profile.route28} stats={skillStats} placed={profile.placementCompleted} due={dueReviewsCount}
                save={route28=>saveProfilePatch(prev=>({...prev,route28}))}
                placement={()=>setShowOnboarding(true)}
                lesson={id=>{const lesson=PUBLISHED_LESSONS.find(l=>l.id===id);if(lesson)setCurrentLesson({lesson,resumeIndex:activeLessonRecord?.lessonId===id?activeLessonRecord.exerciseIndex:0})}}
                train={(topic,level,test)=>{setSession({topic,level,test});setTrainingFocus('default');setActiveTab('entrenar')}}
                reviews={()=>{setTrainingFocus('reviews');setActiveTab('entrenar')}}
                play={()=>setActiveTab('jugar')}
                analyze={()=>{setSelectedAnalyzeGameId(games[0]?.id??null);setAutoReviewId(null);setActiveTab('analizar')}}/>
              <AcademyView
                profile={profile}
                lessonProgressMap={lessonProgressMap}
                activeLesson={activeLessonRecord}
                skillStats={skillStats} reviewQueue={reviewQueue}
                onStartTraining={(mode)=>{setTrainingFocus(mode);setActiveTab('entrenar');}}
                onStartLesson={(lesson, resumeIndex = 0) =>
                  setCurrentLesson({lesson, resumeIndex})
                }
                onOpenPlacement={() => setShowOnboarding(true)}
              />
              </>
            ) : activeTab === 'jugar' ? (
              <Suspense fallback={<ViewLoadingFallback />}>
                <PlayView
                  boardTheme={boardTheme}
                  showCoordinates={profile.settings.showCoordinates}
                  showLegalMoves={profile.settings.showLegalMoves}
                  animationsEnabled={profile.settings.animationsEnabled}
                  soundEnabled={profile.settings.soundEnabled}
                  hapticsEnabled={profile.settings.hapticsEnabled}
                  skillStats={skillStats}
                  activeGame={activeGame}
                  games={games}
                  guidedCompletedIds={profile.guidedCompletedIds??[]} onGuidedComplete={handleGuidedComplete} onGuidedAttempt={handleRecordExerciseAttempt}
                  onSaveActiveGame={handleSaveActiveGame}
                  onFinishGame={handleFinishGame}
                  onOpenAnalyze={(gameId) => {
                    setAutoReviewId(gameId);setSelectedAnalyzeGameId(gameId);
                    setActiveTab('analizar');
                  }}
                />
              </Suspense>
            ) : activeTab === 'entrenar' ? (
              <Suspense fallback={<ViewLoadingFallback />}>
                {(packError||partialPack)&&<div role="alert" className="mx-auto max-w-xl p-4 text-sm text-amber-200">
                  {packError?'No se pudo abrir el entrenamiento.':'Falta parte del banco. Puedes practicar con las posiciones disponibles.'}
                  <button onClick={retryBank} className="ml-2 min-h-11 underline">Reintentar carga</button>
                </div>}
                {packError?null:!buildCatalog?<ViewLoadingFallback/>:<TrainView
                  boardTheme={boardTheme}
                  showCoordinates={profile.settings.showCoordinates}
                  showLegalMoves={profile.settings.showLegalMoves}
                  animationsEnabled={profile.settings.animationsEnabled}
                  soundEnabled={profile.settings.soundEnabled}
                  hapticsEnabled={profile.settings.hapticsEnabled}
                  mentor={profile.route28?.mentor}
                  initialMode={trainingFocus}
                  routeSession={session&&profile.route28?{...session,count:profile.route28.attempts.length,target:goal(profile.route28.history.length),back:()=>setActiveTab('aprender'),
                  attempt:(key,ok)=>{void saveProfilePatch(prev=>prev.route28?{...prev,route28:record(prev.route28,key,ok)}:prev).catch(()=>setStorageError(true))}}:undefined}
                  solvedPuzzleIds={solvedPuzzleIds}
                  reviewQueue={reviewQueue}
                  skillStats={skillStats}
                  catalog={catalog} seenPositions={seenPositions} onSeen={recordPosition} historyWarning={historyWarning}
                  onSolvePuzzle={handleSolvePuzzle}
                  onCompleteReview={handleCompleteReview}
                />}
              </Suspense>
            ) : activeTab === 'analizar' ? (
              <Suspense fallback={<ViewLoadingFallback />}>
                <AnalyzeView
                  boardTheme={boardTheme}
                  showCoordinates={profile.settings.showCoordinates}
                  showLegalMoves={profile.settings.showLegalMoves}
                  animationsEnabled={profile.settings.animationsEnabled}
                  games={games}
                  onBusyChange={setAnalysisBusy}
                  selectedGameId={selectedAnalyzeGameId}
                  autoReviewId={autoReviewId} onAutoReviewStarted={()=>setAutoReviewId(null)}
                  onLesson={id=>{
                    const lesson=PUBLISHED_LESSONS.find(l=>l.id===id);
                    if(lesson){setActiveTab('aprender');setCurrentLesson({lesson,resumeIndex:activeLessonRecord?.lessonId===id?activeLessonRecord.exerciseIndex:0});}
                  }}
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
                  onStartAssessment={async()=>{const {startAssessment}=await import('./services/progressAssessment.ts');await saveProfilePatch(p=>startAssessment(p));}}
                  onAssessmentAnswer={async(id,uci)=>{const {recordAssessment}=await import('./services/progressAssessment.ts');await saveProfilePatch(p=>recordAssessment(p,id,uci));}}
                  skillStats={skillStats}
                  reviewQueue={reviewQueue} onStartTraining={(mode)=>{setTrainingFocus(mode);setActiveTab('entrenar');}}
                  completedLessonsCount={completedLessonsCount}
                  externalPuzzleCount={Math.max(0,catalog.length-ACADEMY_PUZZLES.length)}
                  importedPuzzleCount={customPuzzles.length}
                  onImportExternalPuzzles={handleImportCustomPuzzles}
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
        className="fixed bottom-0 left-0 right-0 z-40 grid min-h-[4rem] grid-cols-5 items-stretch border-t border-white/10 bg-[#1C172C]/96 px-1 pb-[max(0.4rem,env(safe-area-inset-bottom))] backdrop-blur-md sm:px-6 lg:hidden"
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
                if(id==='entrenar')setTrainingFocus('default');
                    if(id==='aprender'){rightPaneRef.current?.scrollTo({top:0});window.scrollTo(0,0)}
                    setActiveTab(id);
              }}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-[52px] min-w-0 flex-col items-center justify-center gap-1 px-0.5 pt-1.5 transition duration-150 ${
                active ? 'text-[#D4B4FF]' : 'text-[#B8ADCA] hover:text-[#F6F1FF]'
              }`}
            >
              <span
                aria-hidden="true"
                className={`absolute left-1/2 top-0 h-[2px] w-7 -translate-x-1/2 rounded-b-full transition-opacity duration-150 ${
                  active ? 'bg-[#D4B4FF] opacity-100' : 'opacity-0'
                }`}
              />
              <span className="relative inline-flex items-center justify-center">
                <Icon className="h-[19px] w-[19px] shrink-0" />
                {showBadge && (
                  <span className="absolute -right-2 -top-1 flex h-3.5 min-w-[14px] items-center justify-center rounded-full bg-[#35C98A] px-1 font-mono text-[9px] font-bold leading-none tabular-nums text-[#120F1D]">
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


      {showOnboarding && (
        <Suspense fallback={<ViewLoadingFallback/>}><OnboardingModal
          soundEnabled={profile.settings.soundEnabled}
          onSkipAssessment={handleSkipOnboarding}
          onCompletePlacement={handleCompletePlacement}
        /></Suspense>
      )}
    </div>
  );
}
