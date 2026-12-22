import {MENTORS} from '../../components/mentors/mentorData.ts';
import {explainAttempt} from '../../services/coach.ts';
import React, {useEffect, useMemo, useRef, useState} from 'react';
import {ArrowRight, CalendarClock, CheckCircle2, Lightbulb, RotateCcw, Target} from 'lucide-react';
import {ChessBoard} from '../../components/chess/ChessBoard.tsx';
import {MentorCard} from '../../components/mentors/MentorCard.tsx';
import {
  explainTrainingMate,
  makeDeck,
  mixedDeck,
  matching,
  practiceDeck,
  skillToFilter,
  topicName,
  TOPICS,
  unseen,
  positionKey,
  type ThemeFilter,
  type TrainingPuzzle,
} from '../../services/trainingDeck.ts';
import {playSound, triggerHaptic} from '../../services/audio.ts';
import {
  PIECE_NAMES_ES,
  isMoveMateInOne,
  localizeNotationTextEs,
  tryPlayMove,
} from '../../services/chessRules.ts';
import {puzzleStart, puzzleStep} from '../../services/puzzleFlow.ts';
import {learningFocus} from '../../services/learning.ts';
import {formatSanEs} from '../../services/chessRules.ts';
import {getDueReviews} from '../../services/spacedRepetition.ts';
import {
  SKILL_LABELS,
  type AcademyPuzzle,
  type BoardThemeDefinition,
  type ReviewItemRecord,
  type SkillKey,
  type SkillProgress,
} from '../../types/index.ts';

interface TrainViewProps {
  mentor?:'aelyra'|'varkhan';
  routeSession?:{topic:ThemeFilter;level:string;test:boolean;count:number;target:number;back:()=>void;attempt:(key:string,ok:boolean)=>void};
  boardTheme: BoardThemeDefinition;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  animationsEnabled: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  initialMode?: 'default' | 'adaptive' | 'reviews';
  solvedPuzzleIds: string[];
  reviewQueue: ReviewItemRecord[];
  skillStats: SkillProgress[];
  catalog: TrainingPuzzle[];
  seenPositions: string[];
  onSeen: (key: string) => void;
  historyWarning: boolean;
  onSolvePuzzle: (puzzle: AcademyPuzzle, wasCorrect: boolean, assisted?: boolean) => void;
  onCompleteReview: (item: ReviewItemRecord, succeeded: boolean, assisted?: boolean) => void;
}

export const TrainView: React.FC<TrainViewProps> = ({
  boardTheme,
  showCoordinates,
  showLegalMoves,
  animationsEnabled,
  soundEnabled,
  hapticsEnabled,
  mentor='aelyra',routeSession,
  initialMode = 'default',
  solvedPuzzleIds,
  reviewQueue,
  skillStats,
  catalog,
  seenPositions,
  onSeen,
  historyWarning,
  onSolvePuzzle,
  onCompleteReview,
}) => {
  const routeTopic=routeSession?.topic??'todos';
  const routeLevel=routeSession&&unseen(matching(catalog,routeTopic,routeSession.level),new Set(seenPositions),solvedPuzzleIds).length>=routeSession.target?routeSession.level:'all';
  const [filter, setFilter] = useState<ThemeFilter>(routeTopic);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [difficulty, setDifficulty] = useState(routeLevel);
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const [mode, setMode] = useState<'puzzles' | 'reviews'>(initialMode === 'reviews' ? 'reviews' : 'puzzles');
  const [reviewIdx, setReviewIdx] = useState(0);
  const [reviewSnapshot, setReviewSnapshot] = useState<ReviewItemRecord | null>(null);
  const [solutionIndex, setSolutionIndex] = useState(0);
  const [replyPending, setReplyPending] = useState(false);
  const replyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (replyTimer.current) clearTimeout(replyTimer.current);
    },
    [],
  );

  const [showHint, setShowHint] = useState(false);
  const [hadError, setHadError] = useState(false);
  const [reviewSquares, setReviewSquares] = useState<string[]>([]);
  const seen = useMemo(
    () =>
      new Set([
        ...seenPositions,
        ...reviewQueue.map((r) => positionKey(r.fen)),
        ...skillStats.flatMap((stat) => Object.keys(stat.evidence ?? {})),
      ]),
    [seenPositions, reviewQueue, skillStats],
  );
  const [adaptive, setAdaptive] = useState(
    () => initialMode === 'adaptive' && unseen(catalog, seen, solvedPuzzleIds).length > 0,
  );
  const [repeat, setRepeat] = useState(false);
  const [deck, setDeck] = useState<TrainingPuzzle[]>(() => {
    if (initialMode === 'reviews') return [];
    const fresh = unseen(catalog, seen, solvedPuzzleIds);
    if(routeSession){
      const themed=matching(fresh,routeTopic,'all');
      const selected=matching(themed,routeTopic,routeLevel);
      return makeDeck(selected.length>=routeSession.target?selected:themed);
    }
    if (initialMode === 'adaptive')
      return practiceDeck(fresh, learningFocus(skillStats, reviewQueue).skill, skillStats);
    // A single introductory mate on a new profile, followed by a shuffled queue.
    if (
      !seen.size &&
      !solvedPuzzleIds.length &&
      !skillStats.some((s) => s.diagnostic || s.attempts) &&
      fresh[0]?.id === 'ac-puz-01'
    )
      return [fresh[0], ...mixedDeck(fresh.slice(1), skillStats)];
    return mixedDeck(fresh, skillStats);
  });
  const [adaptiveDone, setAdaptiveDone] = useState(false);
  const [adaptiveCorrect, setAdaptiveCorrect] = useState(0);
  const [feedback, setFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [lastMove, setLastMove] = useState<{from: string; to: string} | null>(null);
  const [displayFenOverride, setDisplayFenOverride] = useState<string | null>(null);

  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 30000);
    return () => clearInterval(timer);
  }, []);
  const dueReviews = useMemo(() => getDueReviews(reviewQueue, Math.max(now, Date.now())), [reviewQueue, now]);

  const filteredPuzzles = useMemo(() => matching(catalog, filter, difficulty), [catalog, filter, difficulty]);
  const currentPuzzle = deck[puzzleIdx];
  const lastRecorded = useRef<string | null>(null);
  useEffect(() => {
    if (mode !== 'puzzles' || adaptiveDone || !currentPuzzle || lastRecorded.current === currentPuzzle.key)
      return;
    lastRecorded.current = currentPuzzle.key;
    onSeen(currentPuzzle.key);
  }, [mode, adaptiveDone, currentPuzzle, onSeen]);
  const remainingMate =
    currentPuzzle?.mate && currentPuzzle.mate <= 3
      ? Math.max(1, currentPuzzle.mate - Math.floor(solutionIndex / 2))
      : 0;
  const prompt = feedback
    ? feedback.ok
      ? 'Ejercicio resuelto.'
      : 'Revisa la posición.'
    : remainingMate
      ? 'Da mate en ' + remainingMate + (remainingMate === 1 ? ' jugada.' : ' jugadas.')
      : currentPuzzle?.defensive
        ? 'Evita que el rival dé mate en su próximo turno.'
        : solutionIndex
          ? 'Continúa la combinación.'
          : 'Encuentra la mejor jugada.';
  const title =
    currentPuzzle?.mate && currentPuzzle.mate <= 3
      ? 'Mate en ' + currentPuzzle.mate
      : currentPuzzle?.mate
        ? 'Combinación larga'
        : (currentPuzzle?.title ?? '');
  const hintText = useMemo(() => {
    if (!showHint || !currentPuzzle || mode !== 'puzzles') return '';
    const step = tryPlayMove(
      displayFenOverride ?? puzzleStart(currentPuzzle) ?? currentPuzzle.fen,
      currentPuzzle.solutionMovesUci[solutionIndex],
    );
    if (!step) return currentPuzzle.hint;
    const {piece, from, san, captured} = step.move;
    const cue =
      solutionIndex === 0
        ? currentPuzzle.hint
        : san.endsWith('#')
          ? 'Busca el remate.'
          : san.endsWith('+')
            ? 'Busca un jaque.'
            : captured
              ? 'Revisa las capturas disponibles.'
              : 'Calcula la siguiente amenaza.';
    return cue + ' Fíjate en la pieza de ' + from + ' (' + PIECE_NAMES_ES[piece] + ').';
  }, [showHint, currentPuzzle, mode, displayFenOverride, solutionIndex]);
  const currentReview = reviewSnapshot ?? dueReviews[reviewIdx % Math.max(1, dueReviews.length)];

  const weakestSkill = useMemo(
    () =>
      [...skillStats].filter((s) => s.attempts > 0).sort((a, b) => a.masteryScore - b.masteryScore)[0] ??
      null,
    [skillStats],
  );

  const startFen = useMemo(() => {
    if (mode === 'reviews' && currentReview) return currentReview.fen;
    if (!currentPuzzle) return 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    return puzzleStart(currentPuzzle) ?? currentPuzzle.fen;
  }, [mode, currentPuzzle, currentReview]);
  const activeFen = displayFenOverride ?? startFen;
  const orientation = startFen.split(' ')[1] === 'b' ? 'b' : 'w';

  const resetPositionState = (retry = false) => {
    if (!retry) setHadError(false);
    setReviewSquares([]);
    if (replyTimer.current) {
      clearTimeout(replyTimer.current);
      replyTimer.current = null;
    }
    setReplyPending(false);
    setShowHint(false);
    setFeedback(null);
    setLastMove(null);
    setDisplayFenOverride(null);
    setSolutionIndex(0);
  };

  const handleMove = (move: {from: string; to: string; promotion?: string}) => {
    if (feedback || replyPending || replyTimer.current) return;
    const played = tryPlayMove(activeFen, move);
    if (!played) return;
    setDisplayFenOverride(played.nextFen);
    setLastMove({from: move.from, to: move.to});

    if (mode === 'reviews' && currentReview) {
      setReviewSnapshot(currentReview);
      const seq = currentReview.continuationUci;
      if (seq && seq.length > 1) {
        const pseudo: AcademyPuzzle = {
          id: currentReview.id,
          source: 'academy',
          title: currentReview.prompt,
          fen: currentReview.fen,
          solutionMovesUci: seq,
          rating: 0,
          themes: [],
          skill: currentReview.skill,
          hint: '',
          explanation: currentReview.explanation,
          acceptAnyMateInOne: currentReview.acceptAnyMateInOne,
        };
        const out = puzzleStep(pseudo, activeFen, solutionIndex, played.uci);
        if (!out) return;
        if (out.correct && !out.done) {
          setSolutionIndex(out.index);
          setReplyPending(true);
          replyTimer.current = setTimeout(
            () => {
              replyTimer.current = null;
              setDisplayFenOverride(out.fen);
              setLastMove({from: out.lastMove.from, to: out.lastMove.to});
              setReplyPending(false);
            },
            animationsEnabled ? 320 : 120,
          );
          return;
        }
        finishReview(out.correct && out.done, currentReview);
        return;
      }
      const ok =
        [currentReview.solutionUci, ...(currentReview.alternativeUcis ?? [])].includes(played.uci) ||
        ((currentReview.acceptAnyMateInOne ||
          isMoveMateInOne(currentReview.fen, currentReview.solutionUci)) &&
          isMoveMateInOne(currentReview.fen, played.uci));
      finishReview(ok, currentReview);
      return;
    }

    if (!currentPuzzle) return;
    try {
      const outcome = puzzleStep(currentPuzzle, activeFen, solutionIndex, played.uci);
      if (!outcome) return;
      if (outcome.correct && !outcome.done) {
        setSolutionIndex(outcome.index);
        setShowHint(false);
        playSound('move', soundEnabled);
        // Show the learner's move first; then animate the rival's reply.
        setReplyPending(true);
        replyTimer.current = setTimeout(
          () => {
            replyTimer.current = null;
            setDisplayFenOverride(outcome.fen);
            setLastMove({from: outcome.lastMove.from, to: outcome.lastMove.to});
            setReplyPending(false);
            playSound('move', soundEnabled);
          },
          animationsEnabled ? 320 : 120,
        );
        return;
      }
      setDisplayFenOverride(outcome.fen);
      setLastMove({from: outcome.lastMove.from, to: outcome.lastMove.to});
      const ok = outcome.correct && outcome.done;
      const success = played.move.san.endsWith('#')
        ? explainTrainingMate(played.nextFen)
        : currentPuzzle.explanation;
      setFeedback({
        ok,
        text: ok ? success : explainAttempt(played.nextFen,played.move.to,currentPuzzle.skill),
      });
      playSound(ok ? 'success' : 'error', soundEnabled);
      triggerHaptic(ok ? 20 : [30, 30], hapticsEnabled);
      if (!ok) setHadError(true);
      if (ok && adaptive && !showHint && !hadError) setAdaptiveCorrect((c) => c + 1);
      if(routeSession?.test && (routeTopic==='todos'||routeTopic===currentPuzzle.topic))
        routeSession.attempt(currentPuzzle.key,ok&&!showHint&&!hadError);
      onSolvePuzzle(currentPuzzle, ok, showHint || hadError);
    } catch {
      setFeedback({ok: false, text: 'Este problema tiene una continuación inválida. Pasa al siguiente.'});
    }
  };

  function finishReview(ok: boolean, item: ReviewItemRecord) {
    setReviewSnapshot(item);
    setFeedback({
      ok,
      text:
        (ok ? '¡Excelente repaso! ' : 'Revisa la solución y vuelve a practicar en unos minutos. ') +
        item.explanation,
    });
    playSound(ok ? 'success' : 'error', soundEnabled);
    triggerHaptic(ok ? 20 : [30, 30], hapticsEnabled);
    onCompleteReview(item, ok, showHint);
  }
  const draw = (theme: ThemeFilter, level: string, kind: 'normal' | 'adaptive' | 'repeat' = 'normal') => {
    const pool = matching(catalog, theme, level);
    const candidates = kind === 'repeat' ? pool : unseen(pool, seen, solvedPuzzleIds);
    const next =
      kind === 'adaptive'
        ? practiceDeck(candidates, learningFocus(skillStats, reviewQueue).skill, skillStats)
        : theme === 'todos' && kind === 'normal'
          ? mixedDeck(candidates, skillStats, seenPositions.at(-1))
          : makeDeck(candidates, seenPositions.at(-1));
    setFilter(theme);
    setDifficulty(level);
    setDeck(next);
    setPuzzleIdx(0);
    setAdaptive(kind === 'adaptive' && next.length > 0);
    setRepeat(kind === 'repeat');
    setAdaptiveDone(false);
    setAdaptiveCorrect(0);
    setMode('puzzles');
    setReviewSnapshot(null);
    lastRecorded.current = null;
    resetPositionState();
  };
  const beginAdaptive = () => draw('todos', 'all', 'adaptive');
  const handleNext = () => {
    if (mode === 'puzzles') {
      if (adaptive && puzzleIdx + 1 >= deck.length) setAdaptiveDone(true);
      else setPuzzleIdx((i) => i + 1);
    } else {
      setReviewSnapshot(null);
      setReviewIdx(0);
    }
    resetPositionState();
  };
  const reinforce = (skill: SkillKey) => {
    if (skill === 'checkmate') {
      const next = (['mate1', 'mate2', 'mate3'] as const).find(
        (t) => unseen(matching(catalog, t, 'all'), seen, solvedPuzzleIds).length,
      );
      draw(next ?? 'mate1', 'all');
    } else draw(skillToFilter(skill), 'all');
  };
  const turnText = orientation === 'w' ? 'Juegan blancas' : 'Juegan negras';

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1320px] space-y-2.5 overflow-x-clip px-3 py-2.5 sm:space-y-4 sm:px-6 lg:py-6">
      {routeSession&&<button onClick={routeSession.back} className="w-full rounded-xl bg-[#d5baff] p-3 text-sm font-semibold text-[#211336]">
        ← Volver a la ruta · {routeSession.test?routeSession.count>=routeSession.target?'Ver resultado':topicName(routeTopic)+' · '+routeSession.count+'/'+routeSession.target:'Calentamiento'}
      </button>}
      {!routeSession&&<>
      {/* Compact Header + Mode Switcher */}
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="sr-only sm:not-sr-only">
          <h1 className="font-display-serif text-2xl font-bold text-[#F6F1FF]">Entrenar</h1>
          <p className="mt-1 text-sm text-[#B8ADCA]">Táctica, mate y repasos espaciados.</p>
        </div>

        <div className="grid w-full grid-cols-2 gap-1 rounded-xl bg-[#261F38] p-1 sm:inline-flex sm:w-auto sm:items-center">
          <button
            type="button"
            onClick={() => {
              if (mode !== 'puzzles' || adaptive) draw(filter, difficulty);
            }}
            className={`min-h-[44px] min-w-0 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold tabular-nums transition sm:px-3.5 ${
              mode === 'puzzles' ? 'bg-[#D4B4FF] text-[#120F1D]' : 'text-[#B8ADCA] hover:text-white'
            }`}
          >
            Problemas ({solvedPuzzleIds.length}/{catalog.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('reviews');
              setAdaptive(false);
              setAdaptiveDone(false);
              setReviewSnapshot(null);
              setReviewIdx(0);
              resetPositionState();
            }}
            className={`min-h-[44px] min-w-0 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold tabular-nums transition sm:px-3.5 ${
              mode === 'reviews' ? 'bg-[#D4B4FF] text-[#120F1D]' : 'text-[#B8ADCA] hover:text-white'
            }`}
          >
            Repasos ({dueReviews.length})
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#9771D3]/30 bg-[#9771D3]/10 px-2.5 py-1 sm:py-2.5">
        <div className="min-w-0">
          <p className="text-sm font-semibold text-[#F6F1FF]">
            {adaptive
              ? `Sesión de dominio · ${Math.min(puzzleIdx + 1, deck.length)}/${deck.length}`
              : 'Práctica adaptativa'}
          </p>
          <p className="hidden text-xs text-[#B9B1D5] sm:block">
            {adaptive
              ? 'Resuelve sin pistas y revisa tus errores.'
              : 'Hasta 5 posiciones nuevas según tus habilidades.'}
          </p>
        </div>
        <button
          onClick={beginAdaptive}
          className="min-h-[44px] shrink-0 rounded-lg border border-[#CCADFF]/40 px-3 text-xs font-semibold text-[#D6CDF5]"
        >
          {adaptive ? 'Nueva sesión' : 'Empezar'}
        </button>
      </div>
      {historyWarning && (
        <p role="alert" className="text-sm text-amber-200">
          No se pudo guardar el historial. Al cerrar la app podrían repetirse posiciones.
        </p>
      )}
      {/* Single-row Filter Strip + actionable Weakness Shortcut */}
      {mode === 'puzzles' && !adaptive && (
        <>
          <button
            type="button"
            aria-expanded={mobileFiltersOpen}
            onClick={() => setMobileFiltersOpen((v) => !v)}
            className="compact-filter-toggle min-h-[36px] w-full items-center justify-between rounded-lg border border-white/10 bg-[#1C172C] px-3 text-xs font-medium text-[#D4B4FF]"
          >
            <span>Filtros de entrenamiento</span>
            <span>{mobileFiltersOpen ? 'Cerrar' : 'Abrir'}</span>
          </button>
          <div
            data-open={mobileFiltersOpen}
            className="compact-mobile-filters grid grid-cols-2 gap-2 md:hidden"
          >
            <select
              aria-label="Tema de problemas"
              value={filter}
              onChange={(e) => {
                draw(e.target.value as ThemeFilter, difficulty);
              }}
              className="min-h-[44px] min-w-0 rounded-xl border border-white/10 bg-[#261F38] px-2 text-xs text-[#F6F1FF] sm:text-sm"
            >
              {TOPICS.map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <select
              aria-label="Dificultad de problemas"
              value={difficulty}
              onChange={(e) => {
                draw(filter, e.target.value);
              }}
              className="min-h-[44px] min-w-0 rounded-xl border border-white/10 bg-[#261F38] px-2 text-xs text-[#F6F1FF] sm:text-sm"
            >
              <option value="all">Todos los niveles</option>
              <option value="easy">Menos de 800</option>
              <option value="medium">800–1199</option>
              <option value="hard">1200 o más</option>
            </select>
          </div>
          <div className="hidden flex-wrap items-center gap-2 rounded-xl border border-white/8 bg-[#1C172C] p-2 md:flex">
            {TOPICS.map(([key, label]) => (
              <button
                key={key}
                aria-pressed={filter === key}
                type="button"
                onClick={() => {
                  if (key !== filter) draw(key, difficulty);
                }}
                className={`min-h-[42px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition ${
                  filter === key
                    ? 'border-[#D4B4FF] bg-[#D4B4FF]/15 text-[#F6F1FF]'
                    : 'border-white/10 bg-[#261F38] text-[#B8ADCA] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
            <select
              aria-label="Dificultad de problemas"
              value={difficulty}
              onChange={(e) => {
                draw(filter, e.target.value);
              }}
              className="min-h-[42px] shrink-0 rounded-lg border border-white/10 bg-[#261F38] px-2 text-xs text-[#F6F1FF]"
            >
              <option value="all">Todos los niveles</option>
              <option value="easy">Menos de 800</option>
              <option value="medium">800–1199</option>
              <option value="hard">1200 o más</option>
            </select>
          </div>
          {currentPuzzle && (
            <div className="hidden items-center justify-between gap-2 px-1 text-xs text-[#BCC8DC] md:flex">
              <span>
                {topicName(filter)} · {repeat ? 'Práctica repetida' : 'Sin repetir'}
              </span>
              <span className="font-mono tabular-nums">{deck.length - puzzleIdx - 1} por ver</span>
            </div>
          )}
        </>
      )}

      </>}
      {adaptiveDone ? (
        <div className="rounded-2xl border border-[#35C98A]/30 bg-[#261F38] p-6">
          <h2 className="text-xl font-semibold">Sesión terminada</h2>
          <p className="mt-2 text-sm">
            {adaptiveCorrect}/{deck.length} resueltos sin ayuda. Los errores o pistas se convierten en
            repasos.
          </p>
          <button
            onClick={() => draw('todos', 'all')}
            className="mt-4 min-h-[44px] rounded-xl bg-[#D4B4FF] px-4 text-sm font-semibold text-[#120F1D]"
          >
            Volver a problemas
          </button>
        </div>
      ) : routeSession && !currentPuzzle ? (
        <button className="p-4" onClick={()=>draw(routeTopic,'all','repeat')}>No quedan posiciones nuevas de este tema. Repasar las anteriores</button>
      ) : mode === 'puzzles' && !currentPuzzle ? (
        <div className="rounded-2xl border border-white/10 bg-[#261F38] p-5 text-center">
          <h2 className="text-lg font-semibold">
            {filteredPuzzles.length
              ? 'Ya viste todas las posiciones de este grupo'
              : 'No hay problemas para esta combinación'}
          </h2>
          <p className="mt-2 text-sm text-[#B0BBD0]">
            {filteredPuzzles.length
              ? 'Elige otro tema o nivel para continuar con posiciones nuevas. Puedes volver a practicar las anteriores sin perder tu progreso.'
              : 'Prueba otro tema o rango de dificultad.'}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {unseen(catalog, seen, solvedPuzzleIds).length > 0 && (
              <button
                onClick={() => draw('todos', 'all')}
                className="min-h-11 rounded-xl bg-[#D4B4FF] px-5 font-semibold text-[#120F1D]"
              >
                Buscar ejercicios nuevos
              </button>
            )}
            {filteredPuzzles.length > 0 && (
              <button
                onClick={() => draw(filter, difficulty, 'repeat')}
                className="min-h-11 rounded-xl border border-white/20 px-4"
              >
                Repetir en otro orden
              </button>
            )}
          </div>
        </div>
      ) : mode === 'reviews' && dueReviews.length === 0 && !reviewSnapshot ? (
        <div className="rounded-2xl border border-[#35C98A]/30 bg-[#261F38] p-8 text-center">
          <CalendarClock className="mx-auto h-10 w-10 text-[#35C98A]" />
          <h2 className="mt-3 text-lg font-semibold text-[#F6F1FF]">Todo al día</h2>
          <p className="mt-1 text-sm text-[#B8ADCA]">
            No tienes repasos disponibles ahora. Tus errores, pistas y jugadas críticas aparecen aquí.
          </p>
        </div>
      ) : (
        <div className="chess-workbench">
          {/* Mobile 1-line turn/status bar above the board */}
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 px-0.5 text-sm md:hidden">
            <span className="min-w-0 break-words font-semibold text-[#F6F1FF]">
              {mode === 'puzzles' && currentPuzzle
                ? remainingMate
                  ? prompt
                  : localizeNotationTextEs(title)
                : currentReview
                  ? SKILL_LABELS[currentReview.skill]
                  : ''}
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs tabular-nums text-[#D4B4FF]">
              {mode === 'puzzles' && currentPuzzle && (
                <CheckCircle2
                  className={`h-3.5 w-3.5 text-[#35C98A] ${solvedPuzzleIds.includes(currentPuzzle.id) ? '' : 'invisible'}`}
                />
              )}
              {mode === 'puzzles' && currentPuzzle
                ? `${adaptive ? '' : repeat ? 'Repetición · ' : deck.length - puzzleIdx - 1 + ' por ver · '}~${currentPuzzle.rating}`
                : turnText}
            </span>
            {mode === 'puzzles' && currentPuzzle?.sourceUrl && (
              <a
                href={currentPuzzle.sourceUrl}
                target="_blank"
                rel="noreferrer"
                className="text-xs text-[#D4B4FF] underline"
              >
                Lichess
              </a>
            )}
          </div>

          {(mode === 'reviews' || !remainingMate) && (
            <p
              className={`${mode === 'puzzles' ? 'compact-puzzle-prompt' : ''} rounded-xl border border-white/10 bg-[#261F38] px-3 py-2 text-sm leading-relaxed text-[#F6F1FF] md:hidden`}
            >
              {mode === 'reviews' && currentReview ? localizeNotationTextEs(currentReview.prompt) : prompt}
            </p>
          )}
          {/* The board fills the usable width. Content scrolls rather than shrinking squares. */}
          <div className="chess-board-column">
            <ChessBoard
              fen={activeFen}
              orientation={orientation}
              allowedColor={orientation}
              interactive={
                !feedback &&
                !replyPending &&
                Boolean(mode === 'reviews' ? currentReview : currentPuzzle) &&
                !(mode === 'reviews' && currentReview?.choices?.length)
              }
              selectionMode={mode === 'reviews' && Boolean(currentReview?.targetSquares?.length)}
              selectedSquares={reviewSquares}
              onToggleSquare={(sq) =>
                setReviewSquares((s) => (s.includes(sq) ? s.filter((x) => x !== sq) : [...s, sq]))
              }
              onMove={handleMove}
              lastMove={lastMove}
              theme={boardTheme}
              showCoordinates={showCoordinates}
              showLegalMoves={showLegalMoves}
              animationsEnabled={animationsEnabled}
            />
          </div>

          <div className="flex min-w-0 flex-col gap-2.5 sm:gap-3.5">
            {/* Desktop metadata & title */}
            {mode === 'puzzles' && currentPuzzle && (
              <div className="hidden md:block">
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#B8ADCA]">
                  <span className="text-[#D4B4FF]">{SKILL_LABELS[currentPuzzle.skill]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">~{currentPuzzle.rating}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentPuzzle.source === 'lichess' ? 'Lichess CC0' : 'Academia'}</span>
                  {currentPuzzle.sourceUrl && (
                    <a
                      href={currentPuzzle.sourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="text-[#D4B4FF] underline"
                    >
                      {currentPuzzle.defensive ? 'Posición de origen' : 'Partida original'}
                    </a>
                  )}
                  <span aria-hidden="true">·</span>
                  <span>
                    {solvedPuzzleIds.includes(currentPuzzle.id) ? (
                      <span className="inline-flex items-center gap-1 text-[#35C98A]">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Resuelto
                      </span>
                    ) : (
                      'Pendiente'
                    )}
                  </span>
                </div>
                <h2 className="mt-1 text-xl font-bold text-[#F6F1FF]">{localizeNotationTextEs(title)}</h2>
              </div>
            )}

            {mode === 'reviews' && currentReview && (
              <div className="hidden md:block">
                <div className="text-xs text-[#D4B4FF]">
                  Repaso espaciado ·{' '}
                  {currentReview.intervalDays
                    ? `Intervalo: ${currentReview.intervalDays} días`
                    : 'Repaso reciente'}
                </div>
                <h2 className="mt-1 text-xl font-bold text-[#F6F1FF]">{SKILL_LABELS[currentReview.skill]}</h2>
              </div>
            )}

            <div role="status" aria-live="polite"
              className={`${!feedback && !showHint ? 'hidden' : ''} rounded-xl border px-3 py-3 text-sm leading-relaxed md:hidden ${
                feedback
                  ? feedback.ok
                    ? 'border-[#35C98A]/40 bg-[#35C98A]/10 text-[#F6F1FF]'
                    : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#F6F1FF]'
                  : 'border-white/10 bg-[#261F38] text-[#F6F1FF]/90'
              }`}
            >
              {localizeNotationTextEs(
                feedback
                  ? MENTORS[mentor].name+' · '+feedback.text
                  : showHint && mode === 'puzzles' && currentPuzzle
                    ? `Pista: ${hintText}`
                    : mode === 'reviews' && currentReview
                      ? currentReview.prompt
                      : `${turnText} · ${prompt}`,
              )}
            </div>

            {/* Rich MentorCard on tablet/desktop */}
            <div className="hidden md:block">
              <MentorCard
                mentorId={mentor}
                mood={feedback ? (feedback.ok ? 'happy' : 'warning') : 'thinking'}
                message={localizeNotationTextEs(
                  feedback
                    ? feedback.text
                    : showHint && mode === 'puzzles' && currentPuzzle
                      ? `Pista: ${hintText}`
                      : mode === 'reviews' && currentReview
                        ? currentReview.prompt
                        : `${turnText}. ${prompt}`,
                )}
              />
            </div>

            {mode === 'reviews' && currentReview && !feedback && currentReview.targetSquares?.length ? (
              <button
                onClick={() =>
                  finishReview(
                    reviewSquares.length === currentReview.targetSquares!.length &&
                      currentReview.targetSquares!.every((s) => reviewSquares.includes(s)),
                    currentReview,
                  )
                }
                disabled={!reviewSquares.length}
                className="min-h-[44px] rounded-xl bg-[#35C98A] px-4 text-sm font-semibold text-[#120F1D] disabled:opacity-45"
              >
                Comprobar selección
              </button>
            ) : null}
            {mode === 'reviews' && currentReview && !feedback && currentReview.choices?.length ? (
              <div className="space-y-2">
                {currentReview.choices.map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => finishReview(ch.isCorrect, currentReview)}
                    className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#261F38] p-3 text-left text-sm"
                  >
                    {localizeNotationTextEs(ch.label)}
                  </button>
                ))}
              </div>
            ) : null}
            {replyPending && (
              <div
                role="status"
                className="rounded-lg border border-[#D4B4FF]/20 bg-[#D4B4FF]/8 p-3 text-sm text-[#D4B4FF]"
              >
                Respuesta del rival…
              </div>
            )}
            {/* Primary Action Row */}
            <div className="flex gap-2">
              {!feedback && !replyPending && mode === 'puzzles' && (
                <button
                  type="button"
                  onClick={() => {
                    setShowHint(true);
                    setHadError(true);
                  }}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#9771D3]/50 bg-[#9771D3]/15 px-4 text-sm font-medium text-[#F6F1FF]"
                >
                  <Lightbulb className="h-4 w-4 shrink-0 text-[#D4B4FF]" />
                  <span>{showHint ? 'Pista visible' : 'Ver pista'}</span>
                </button>
              )}

              {feedback && !feedback.ok && mode === 'puzzles' && (
                <button
                  type="button"
                  onClick={() => resetPositionState(true)}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4B4FF] px-4 text-sm font-semibold text-[#120F1D]"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" />
                  Reintentar
                </button>
              )}

              {!feedback && !replyPending && mode === 'puzzles' && !adaptive && !(routeSession?.test && routeSession.target===10) && (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#261F38] px-2 text-sm font-medium text-[#F6F1FF]"
                >
                  Otro ejercicio <ArrowRight size={16} />
                </button>
              )}
              {feedback && routeSession?.test && routeSession.count>=routeSession.target ?
                <button className="min-h-11 flex-1 rounded-xl bg-[#d5baff] text-[#211336]" onClick={routeSession.back}>Ver resultado</button> : feedback && (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#35C98A] px-4 text-sm font-semibold text-[#120F1D]"
                >
                  Siguiente
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              )}
            </div>
            {!routeSession && weakestSkill && !replyPending && mode === 'puzzles' && !adaptive && (
              <button
                onClick={() => {
                  reinforce(weakestSkill.skill);
                }}
                className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#9771D3]/30 bg-[#9771D3]/10 px-3 text-left text-xs text-[#D6CDF5]"
              >
                <Target className="h-4 w-4 shrink-0" />
                Reforzar: {SKILL_LABELS[weakestSkill.skill]} ({weakestSkill.masteryScore}%)
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
