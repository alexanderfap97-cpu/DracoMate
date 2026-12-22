import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  BookmarkPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
  Download,
  GitBranch,
  Loader2,
  Pencil,
  RotateCcw,
  RotateCw,
  Sparkles,
  Upload,
} from 'lucide-react';
import {buildReview, moveNumber} from '../../services/reviewCoach.ts';
import {CoachExplanation, ReviewPlayer, type Playback} from './ReviewPlayer.tsx';
import {PUBLISHED_LESSONS} from '../../curriculum/lessons.ts';
import {strategicComparison} from '../../services/strategy.ts';
import {GameReviewSummary} from './GameReviewSummary.tsx';
import {criticalSkill, keyMistakes, SKILL_PROMPTS} from '../../services/learning.ts';
import {SKILL_LABELS} from '../../types/index.ts';
import {
  assessMove,
  engineValue,
  knownBookPrefix,
  REVIEW_VERSION,
  terminalEvaluation,
} from '../../services/gameReview.ts';
import {BoardEditor} from '../../components/chess/BoardEditor.tsx';
import {ChessBoard} from '../../components/chess/ChessBoard.tsx';
import {EvalBar} from '../../components/chess/EvalBar.tsx';
import {stockfishClient} from '../../engine/stockfishClient.ts';
import {formatSanEs, isValidFen, parsePgnToMoves, tryPlayMove} from '../../services/chessRules.ts';
import {CLASSIFICATION_SYMBOLS, explainPlayedMoveContext} from '../../services/pedagogy.ts';
import type {
  AnalyzedMove,
  EngineEvaluation,
  MoveClassification,
  BoardArrow,
  BoardThemeDefinition,
  SavedGameRecord,
} from '../../types/index.ts';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

interface AnalyzeViewProps {
  boardTheme: BoardThemeDefinition;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  animationsEnabled: boolean;
  games: SavedGameRecord[];
  autoReviewId?: string | null;
  onAutoReviewStarted: () => void;
  onLesson: (id: string) => void;
  selectedGameId: string | null;
  onBusyChange?: (busy: boolean) => void;
  onSelectGame: (gameId: string | null) => void;
  onSaveAnalysis: (gameId: string, analyzedMoves: AnalyzedMove[]) => void | Promise<void>;
  onImportGame: (game: SavedGameRecord) => void;
  onAddMistakeToReview?: (move: AnalyzedMove) => void | Promise<void>;
}

function evalLabel(cp: number | null, mate: number | null): string {
  if (mate !== null) return mate > 0 ? `+M${mate}` : `-M${Math.abs(mate)}`;
  if (cp === null) return '—';
  if (Math.abs(cp) >= 9900) return cp > 0 ? 'Mate blancas' : 'Mate negras';
  const pawns = (cp / 100).toFixed(2);
  return cp > 0 ? `+${pawns}` : pawns;
}

function StrategicReview({move}: {move: AnalyzedMove}) {
  const comparison = useMemo(
    () => strategicComparison(move.fenBefore, move.uci, move.bestMoveUci),
    [move.fenBefore, move.uci, move.bestMoveUci],
  );
  if (!comparison.facts.length && !comparison.alternative?.facts.length) return null;
  return (
    <details className="mt-3 rounded-xl border border-[#9771D3]/35 bg-[#1C172C] p-3">
      <summary className="cursor-pointer text-sm font-semibold text-[#D6CDF5]">
        Laboratorio estratégico · compara las jugadas
      </summary>
      <div className="mt-3 grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg bg-[#261F38] p-2">
          <h4 className="mb-1 text-xs font-semibold text-[#F6F1FF]">Jugada real · {formatSanEs(move.san)}</h4>
          <ul className="space-y-1.5 text-xs leading-relaxed text-[#C8D1E0]">
            {comparison.facts.length ? (
              comparison.facts.map((f) => <li key={f}>{f}</li>)
            ) : (
              <li>Sin cambio destacable en los criterios medidos.</li>
            )}
          </ul>
        </div>
        {comparison.alternative && (
          <div className="rounded-lg border border-[#35C98A]/25 bg-[#261F38] p-2">
            <h4 className="mb-1 text-xs font-semibold text-[#35C98A]">
              Alternativa: {comparison.alternative.san}
            </h4>
            <ul className="space-y-1.5 text-xs leading-relaxed text-[#C8D1E0]">
              {comparison.alternative.facts.length ? (
                comparison.alternative.facts.map((f) => <li key={f}>{f}</li>)
              ) : (
                <li>Sin cambio destacable en los criterios medidos.</li>
              )}
            </ul>
          </div>
        )}
      </div>
      <p className="mt-2 text-xs text-[#B8ADCA]">
        Compara centro, actividad, estructura y seguridad. Son hechos del tablero, no una explicación completa del
        cálculo de Stockfish. Reproduce la variante para comprobar las consecuencias.
      </p>
    </details>
  );
}
export const AnalyzeView: React.FC<AnalyzeViewProps> = ({
  boardTheme,
  showCoordinates,
  showLegalMoves,
  animationsEnabled,
  games,
  selectedGameId,
  autoReviewId,
  onAutoReviewStarted,
  onLesson,
  onBusyChange,
  onSelectGame,
  onSaveAnalysis,
  onImportGame,
  onAddMistakeToReview,
}) => {
  const [subMode, setSubMode] = useState<'history' | 'pgn' | 'fen' | 'editor'>('history');
  const [orientation, setOrientation] = useState<'w' | 'b'>('w');
  const [ply, setPly] = useState(0);
  const [pgnInput, setPgnInput] = useState('');
  const [pgnError, setPgnError] = useState<string | null>(null);
  const [fenInput, setFenInput] = useState(START_FEN);
  const [activeFenInput, setActiveFenInput] = useState(START_FEN);
  const [fenError, setFenError] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  useEffect(() => {
    onBusyChange?.(analyzing);
    return () => onBusyChange?.(false);
  }, [analyzing, onBusyChange]);
  const [reviewing, setReviewing] = useState(false);
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [deepReview, setDeepReview] = useState(false);
  const analysisAbort = useRef<AbortController | null>(null);
  useEffect(() => () => analysisAbort.current?.abort(), []);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [liveBestArrow, setLiveBestArrow] = useState<BoardArrow | null>(null);
  const [liveEvalCp, setLiveEvalCp] = useState<number | null>(null);
  const [liveEvalMate, setLiveEvalMate] = useState<number | null>(null);
  const [liveEvalText, setLiveEvalText] = useState<string | null>(null);

  // Interactive variation / sandbox exploration
  const [variationMode, setVariationMode] = useState(false);
  const [variationFen, setVariationFen] = useState<string | null>(null);
  const [variationMoves, setVariationMoves] = useState<string[]>([]);
  const [variationLastMove, setVariationLastMove] = useState<{from: string; to: string} | null>(null);
  const [correction, setCorrection] = useState<AnalyzedMove | null>(null);
  const [correctionFeedback, setCorrectionFeedback] = useState<string | null>(null);
  const [studyColor, setStudyColor] = useState<'w' | 'b'>('w');
  const [playback, setPlayback] = useState<Playback | null>(null);
  const selectedMoveRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = selectedMoveRef.current,
      scroller = el?.parentElement?.parentElement;
    if (!el || !scroller) return;
    const dest = el.getBoundingClientRect(),
      box = scroller.getBoundingClientRect();
    scroller.scrollLeft += dest.left - box.left - (box.width - dest.width) / 2;
    scroller.scrollTop += dest.top - box.top - (box.height - dest.height) / 2;
  }, [ply, playback, correction, variationMode]);
  const [addedReviewPlys, setAddedReviewPlys] = useState<number[]>([]);

  const activeGame = useMemo(
    () => games.find((g) => g.id === selectedGameId) ?? games[0] ?? null,
    [games, selectedGameId],
  );

  const parsedGame = useMemo(() => {
    if (!activeGame) return {fens: [START_FEN], movesSan: [], movesUci: []};
    const res = parsePgnToMoves(activeGame.pgn);
    if (res.valid && res.fens.length > 0) return res;
    return {fens: [activeGame.finalFen || START_FEN], movesSan: activeGame.movesSan, movesUci: []};
  }, [activeGame]);

  useEffect(() => {
    analysisAbort.current?.abort();
    setPly(0);
    setPlayback(null);
    setOrientation(activeGame?.playerColor ?? 'w');
    setAnalysisError(null);
    setLiveBestArrow(null);
    setLiveEvalCp(null);
    setLiveEvalMate(null);
    setLiveEvalText(null);
    setCorrection(null);
    setCorrectionFeedback(null);
    setVariationMode(false);
    setVariationFen(null);
    setVariationMoves([]);
    setVariationLastMove(null);
    setAddedReviewPlys([]);
    setStudyColor(activeGame?.playerColor ?? 'w');
  }, [activeGame?.id]);

  const baseGameFen = parsedGame.fens[Math.min(ply, parsedGame.fens.length - 1)] ?? START_FEN;

  const currentAnalyzedMove =
    ply > 0 && activeGame?.analyzedMoves
      ? (activeGame.analyzedMoves.find((m) => m.ply === ply - 1) ?? null)
      : null;

  const review = useMemo(
    () =>
      currentAnalyzedMove ? buildReview(currentAnalyzedMove, parsedGame.movesUci.slice(ply - 1, ply + 23)) : null,
    [currentAnalyzedMove, parsedGame.movesUci, ply],
  );
  const line = playback && review ? review.lines[playback.branch] : null;
  const frame = playback ? line?.[playback.index - 1] : null;
  const nextFrame = playback ? line?.[playback.index] : null;
  const currentFen =
    playback && currentAnalyzedMove
      ? (frame?.move.after ?? currentAnalyzedMove.fenBefore)
      : subMode === 'fen'
        ? activeFenInput
        : variationMode && variationFen
          ? variationFen
          : baseGameFen;

  const currentLastMove = useMemo(() => {
    if (playback) return frame ? {from: frame.move.from, to: frame.move.to} : null;
    if (variationMode && variationLastMove) return variationLastMove;
    if (subMode === 'history' && ply > 0 && parsedGame.movesUci[ply - 1]) {
      const uci = parsedGame.movesUci[ply - 1];
      return {from: uci.slice(0, 2), to: uci.slice(2, 4)};
    }
    return null;
  }, [playback, frame, variationMode, variationLastMove, subMode, ply, parsedGame.movesUci]);

  const criticalMoments = useMemo(() => {
    if (!activeGame?.analyzedMoves) return [];
    return activeGame.analyzedMoves.filter(
      (m) =>
        m.classification === 'blunder' ||
        m.classification === 'mistake' ||
        m.classification === 'inaccuracy' ||
        m.classification === 'miss',
    );
  }, [activeGame?.analyzedMoves]);

  const personalMistakes = useMemo(
    () => keyMistakes(activeGame?.analyzedMoves ?? [], studyColor),
    [activeGame?.analyzedMoves, studyColor],
  );
  const focus = personalMistakes[0];
  const focusSkill = focus ? (focus.learningSkill ?? criticalSkill(focus)) : null;
  const missed = useMemo(
    () => criticalMoments.filter((m) => m.color === studyColor),
    [criticalMoments, studyColor],
  );
  const bySkill = useMemo(() => {
    const counts = new Map<NonNullable<AnalyzedMove['learningSkill']>, number>();
    for (const m of missed) {
      const skill = m.learningSkill ?? criticalSkill(m);
      counts.set(skill, (counts.get(skill) ?? 0) + 1);
    }
    return Array.from(counts).sort((a, b) => b[1] - a[1]);
  }, [missed]);
  const lesson = focusSkill ? PUBLISHED_LESSONS.find((l) => l.skill === focusSkill) : null;
  const liveAvailable = liveEvalText !== null;
  const historical = subMode === 'history' && !variationMode && !playback;
  const evalBarCp = liveAvailable
    ? liveEvalCp
    : historical
      ? (currentAnalyzedMove?.evalAfterCp ??
        (ply === 0 ? (activeGame?.analyzedMoves?.[0]?.evalBeforeCp ?? null) : null))
      : null;
  const evalBarMate = liveAvailable
    ? liveEvalMate
    : historical
      ? (currentAnalyzedMove?.mateAfter ??
        (ply === 0 ? (activeGame?.analyzedMoves?.[0]?.mateBefore ?? null) : null))
      : null;

  const arrows = useMemo<BoardArrow[]>(() => {
    if (playback)
      return nextFrame
        ? [
            {
              from: nextFrame.move.from,
              to: nextFrame.move.to,
              color: playback.branch === 'played' && playback.index === 1 ? 'crimson' : 'gold',
            },
          ]
        : [];
    if (correction) return [];
    if (variationMode) return liveBestArrow ? [liveBestArrow] : [];
    if (liveBestArrow) return [liveBestArrow];
    const nextMove = activeGame?.analyzedMoves?.find((m) => m.ply === ply);
    if (currentAnalyzedMove) {
      const reply = review?.lines.played[1]?.move;
      return reply
        ? [
            {
              from: reply.from,
              to: reply.to,
              color: criticalMoments.includes(currentAnalyzedMove) ? 'crimson' : 'gold',
            },
          ]
        : [];
    }
    if (subMode === 'history' && nextMove?.bestMoveUci && tryPlayMove(currentFen, nextMove.bestMoveUci)) {
      return [
        {
          from: nextMove.bestMoveUci.slice(0, 2),
          to: nextMove.bestMoveUci.slice(2, 4),
          color: 'emerald',
        },
      ];
    }
    return [];
  }, [
    playback,
    nextFrame,
    correction,
    correctionFeedback,
    currentAnalyzedMove,
    review,
    criticalMoments,
    activeGame?.analyzedMoves,
    ply,
    subMode,
    currentFen,
    liveBestArrow,
    variationMode,
  ]);

  const handleAnalyzeSinglePosition = async (fenOverride?: string) => {
    const targetFen = fenOverride ?? currentFen;
    const abort = new AbortController();
    analysisAbort.current?.abort();
    analysisAbort.current = abort;
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const terminal = terminalEvaluation(targetFen);
      const evals = terminal
        ? [terminal]
        : await stockfishClient.analyze({
            fen: targetFen,
            depth: 10,
            movetimeMs: 1200,
            multiPv: 1,
            signal: abort.signal,
          });
      if (abort.signal.aborted) return;
      const top = evals[0];
      if (!top) throw new Error('Stockfish no devolvió evaluación.');
      const sideSign = targetFen.split(' ')[1] === 'b' ? -1 : 1;
      const whiteCp = top.mateIn === 0 ? -10000 * sideSign : top.scoreCp !== null ? top.scoreCp * sideSign : null;
      const whiteMate = top.mateIn === 0 ? null : top.mateIn !== null ? top.mateIn * sideSign : null;
      setLiveEvalCp(whiteCp);
      setLiveEvalMate(whiteMate);
      setLiveEvalText(evalLabel(whiteCp, whiteMate));
      if (top.bestMoveUci.length >= 4) {
        setLiveBestArrow({
          from: top.bestMoveUci.slice(0, 2),
          to: top.bestMoveUci.slice(2, 4),
          color: 'emerald',
        });
      }
    } catch (e) {
      if (!abort.signal.aborted)
        setAnalysisError(e instanceof Error ? e.message : 'Error ejecutando Stockfish 19.');
    } finally {
      if (analysisAbort.current === abort) {
        setAnalyzing(false);
        analysisAbort.current = null;
      }
    }
  };

  const handleFullGameAnalysis = async () => {
    if (!activeGame || parsedGame.movesUci.length === 0 || analyzing) return;
    const abort = new AbortController();
    analysisAbort.current?.abort();
    analysisAbort.current = abort;
    setAnalyzing(true);
    setReviewing(true);
    setAnalysisError(null);
    setAnalysisProgress(0);
    setLiveBestArrow(null);
    setLiveEvalCp(null);
    setLiveEvalMate(null);
    setLiveEvalText(null);
    exitVariation();
    const depth = deepReview ? 14 : 10,
      time = deepReview ? 800 : 320;
    const old = activeGame.analyzedMoves ?? [];
    const resumable =
      old.length > 0 &&
      old.length < parsedGame.movesUci.length &&
      old.every(
        (m, i) =>
          m.ply === i &&
          m.uci === parsedGame.movesUci[i] &&
          m.reviewVersion === REVIEW_VERSION &&
          m.analysisMode === (deepReview ? 'deep' : 'normal'),
      );
    const results: AnalyzedMove[] = resumable ? [...old] : [];
    setAnalysisProgress(Math.round((results.length / parsedGame.movesUci.length) * 100));
    const evaluate = async (fen: string): Promise<EngineEvaluation[]> => {
      const terminal = terminalEvaluation(fen);
      if (terminal) return [terminal];
      const ev = await stockfishClient.analyze({
        fen,
        depth,
        movetimeMs: time,
        multiPv: 3,
        cache: true,
        signal: abort.signal,
      });
      if (!ev[0] || (ev[0].scoreCp === null && ev[0].mateIn === null))
        throw new Error('Evaluación incompleta. Reintenta el análisis.');
      return ev;
    };
    try {
      let before = await evaluate(parsedGame.fens[results.length]);
      for (let i = results.length; i < parsedGame.movesUci.length; i++) {
        if (abort.signal.aborted) throw new Error('Análisis cancelado.');
        const fenBefore = parsedGame.fens[i],
          fenAfter = parsedGame.fens[i + 1];
        const uci = parsedGame.movesUci[i],
          color = fenBefore.split(' ')[1] as 'w' | 'b';
        const after = await evaluate(fenAfter),
          best = before[0];
        const rating = assessMove({
          fenBefore,
          fenAfter,
          uci,
          before,
          after: after[0],
          book: parsedGame.fens[0] === START_FEN && knownBookPrefix(parsedGame.movesUci.slice(0, i + 1)),
        });
        const bestSan = tryPlayMove(fenBefore, best.bestMoveUci)?.move.san ?? null;
        const bestValue = engineValue(best);
        const acceptableUcis = before
          .filter(
            (e) =>
              bestValue !== null &&
              engineValue(e) !== null &&
              bestValue - engineValue(e)! <= 35 &&
              !!tryPlayMove(fenBefore, e.bestMoveUci) &&
              (best.mateIn === null || best.mateIn <= 0 || (e.mateIn !== null && e.mateIn > 0)),
          )
          .map((e) => e.bestMoveUci);
        const entry: AnalyzedMove = {
          ply: i,
          san: parsedGame.movesSan[i],
          uci,
          fenBefore,
          fenAfter,
          color,
          evalBeforeCp: rating.whiteBeforeCp,
          evalAfterCp: rating.whiteAfterCp,
          mateBefore: rating.whiteBeforeMate,
          mateAfter: rating.whiteAfterMate,
          bestMoveUci: best.bestMoveUci,
          bestMoveSan: bestSan,
          cpLoss: rating.loss,
          classification: rating.classification,
          accuracy: rating.accuracy,
          reviewVersion: REVIEW_VERSION,
          depth: best.depth,
          bestLine: best.pv,
          replyLine: after[0].pv,
          otherLine: uci === best.bestMoveUci ? before[1]?.pv : undefined,
          acceptableUcis,
          analysisMode: deepReview ? 'deep' : 'normal',
          categoryGap:
            best.scoreCp != null && before[1]?.scoreCp != null && before[1].bestMoveUci !== best.bestMoveUci
              ? best.scoreCp - before[1].scoreCp
              : undefined,
          pedagogicalNote: explainPlayedMoveContext(
            fenBefore,
            uci,
            best.bestMoveUci,
            rating.loss,
            after[0].mateIn === null ? null : -after[0].mateIn,
          ),
        };
        entry.learningSkill = criticalSkill(entry);
        results.push(entry);
        if (results.length % 12 === 0 && results.length < parsedGame.movesUci.length)
          await onSaveAnalysis(activeGame.id, [...results]);
        before = after;
        setAnalysisProgress(Math.round(((i + 1) / parsedGame.movesUci.length) * 100));
      }
      if (!abort.signal.aborted) {
        await onSaveAnalysis(activeGame.id, results);
        if (!abort.signal.aborted) {
          const first =
            keyMistakes(results, activeGame.playerColor)[0] ??
            results.find((m) => m.color === activeGame.playerColor) ??
            results[0];
          jumpToPly(first.ply + 1);
        }
      }
    } catch (e) {
      if (results.length && results.length < parsedGame.movesUci.length)
        await onSaveAnalysis(activeGame.id, [...results]);
      if (!abort.signal.aborted) setAnalysisError(e instanceof Error ? e.message : 'Error durante el análisis.');
    } finally {
      if (analysisAbort.current === abort) {
        setReviewing(false);
        setAnalyzing(false);
        analysisAbort.current = null;
      }
    }
  };

  useEffect(() => {
    if (!autoReviewId || autoReviewId !== activeGame?.id || subMode !== 'history') return;
    const timer = window.setTimeout(() => {
      onAutoReviewStarted();
      if (!parsedGame.movesUci.length) setAnalysisError('Esta partida no tiene jugadas para analizar.');
      else if (!activeGame.analyzedMoves?.length) void handleFullGameAnalysis();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [autoReviewId, activeGame?.id, subMode]);
  const handleImportPgn = () => {
    const parsed = parsePgnToMoves(pgnInput);
    if (!parsed.valid || parsed.movesSan.length === 0) {
      setPgnError(parsed.error || 'Introduce un PGN válido con al menos un movimiento.');
      return;
    }
    setPgnError(null);
    const id = `pgn-${Date.now()}`;
    onImportGame({
      id,
      createdAt: Date.now(),
      updatedAt: Date.now(),
      opponentType: 'imported',
      opponentName: 'Partida importada',
      opponentRating: 0,
      playerColor: 'w',
      result: parsed.result ?? '*',
      termination: 'Importada desde PGN',
      pgn: pgnInput.trim(),
      movesSan: parsed.movesSan,
      finalFen: parsed.fens[parsed.fens.length - 1],
    });
    onSelectGame(id);
    setSubMode('history');
    setPgnInput('');
  };

  const handleExportPgn = () => {
    if (!activeGame) return;
    const blob = new Blob([activeGame.pgn], {type: 'text/plain;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dracomate-${activeGame.id}.pgn`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleVariationMove = (move: {from: string; to: string; promotion?: string}) => {
    const played = tryPlayMove(currentFen, move);
    if (!played) return;
    if (correction) {
      if (correctionFeedback) return;
      const ok = [correction.bestMoveUci, ...(correction.acceptableUcis ?? [])].includes(played.uci);
      setCorrectionFeedback(
        ok
          ? '¡Correcto! Encontraste una de las mejores alternativas verificadas.'
          : 'No coincide con las alternativas verificadas. Compara las líneas o vuelve a intentarlo; una jugada diferente puede requerir análisis más profundo.',
      );
    }
    if (analyzing && variationMode && !reviewing) analysisAbort.current?.abort();
    setVariationMode(true);
    setVariationFen(played.nextFen);
    setVariationMoves((prev) => [...prev, played.move.san]);
    setVariationLastMove({from: move.from, to: move.to});
    setLiveBestArrow(null);
    setLiveEvalCp(null);
    setLiveEvalMate(null);
    setLiveEvalText(null);
  };

  const exitVariation = () => {
    if (variationMode && analyzing && !reviewing) analysisAbort.current?.abort();
    setPlayback(null);
    setCorrection(null);
    setCorrectionFeedback(null);
    setVariationMode(false);
    setVariationFen(null);
    setVariationMoves([]);
    setVariationLastMove(null);
    setLiveBestArrow(null);
    setLiveEvalCp(null);
    setLiveEvalMate(null);
    setLiveEvalText(null);
  };

  const jumpToPly = (nextPly: number) => {
    exitVariation();
    setPly(nextPly);
    scrollBoard();
  };

  const scrollBoard = () => {
    requestAnimationFrame(() =>
      document.getElementById('analysis-board-panel')?.scrollIntoView({block: 'start', behavior: 'instant'}),
    );
  };
  const startCorrection = (m: AnalyzedMove) => {
    setPlayback(null);
    setPly(m.ply + 1);
    setCorrection(m);
    setCorrectionFeedback(null);
    setOrientation(m.color);
    setVariationMode(true);
    setVariationFen(m.fenBefore);
    setVariationMoves([]);
    setVariationLastMove(null);
    setLiveBestArrow(null);
    setLiveEvalCp(null);
    setLiveEvalMate(null);
    setLiveEvalText(null);
    scrollBoard();
  };
  const exploreFrame = () => {
    setPlayback(null);
    setVariationMode(true);
    setVariationFen(currentFen);
    setVariationLastMove(currentLastMove);
    scrollBoard();
    setVariationMoves(line?.slice(0, playback?.index).map((f) => f.move.san) ?? []);
  };

  // Real SVG evaluation graph from Stockfish analyzed moves only
  const evalGraphPoints = useMemo(() => {
    if (!activeGame?.analyzedMoves || activeGame.analyzedMoves.length === 0) return '';
    const arr = activeGame.analyzedMoves;
    return arr
      .map((m, idx) => {
        const x = (idx / Math.max(1, arr.length - 1)) * 100;
        const raw = m.evalAfterCp ?? (m.mateAfter ? (m.mateAfter > 0 ? 700 : -700) : 0);
        const clamped = Math.max(-700, Math.min(700, raw));
        const y = 50 - (clamped / 700) * 42;
        return `${x.toFixed(1)},${y.toFixed(1)}`;
      })
      .join(' ');
  }, [activeGame?.analyzedMoves]);

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1320px] space-y-4 overflow-x-clip px-3 py-3.5 sm:space-y-5 sm:px-6 lg:py-6">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="sr-only sm:not-sr-only min-w-0">
          <h1 className="font-display-serif text-2xl font-bold text-[#F6F1FF]">Analizar</h1>
          <p className="mt-1 text-sm text-[#B8ADCA]">
            Revisa tus partidas, explora variantes y evalúa cualquier posición.
          </p>
        </div>

        <div className="grid w-full grid-cols-4 gap-1 rounded-xl bg-[#261F38] p-1 sm:inline-flex sm:w-auto sm:items-center">
          {(
            [
              ['history', 'Partidas'],
              ['pgn', 'PGN'],
              ['fen', 'FEN'],
              ['editor', 'Editor'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                exitVariation();
                setSubMode(key);
                analysisAbort.current?.abort();
                setLiveBestArrow(null);
                setLiveEvalCp(null);
                setLiveEvalMate(null);
                setLiveEvalText(null);
              }}
              className={`inline-flex min-h-[40px] min-w-0 items-center justify-center whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold transition sm:px-3 sm:text-xs ${
                subMode === key ? 'bg-[#D4B4FF] text-[#120F1D]' : 'text-[#B8ADCA] hover:text-white'
              }`}
            >
              {key === 'editor' && <Pencil className="mr-1 hidden h-3 w-3 shrink-0 sm:inline" />}
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {subMode === 'pgn' && (
        <div className="max-w-2xl rounded-2xl border border-white/10 bg-[#261F38] p-5">
          <h2 className="text-base font-semibold text-[#F6F1FF]">Importar partida en PGN</h2>
          <textarea
            value={pgnInput}
            onChange={(e) => setPgnInput(e.target.value)}
            rows={6}
            placeholder="1. e4 e5 2. ♘ Cf3 ♘ Cc6 3. ♗ Ac4 ♗ Ac5 ..."
            className="mt-3 w-full rounded-xl border border-white/15 bg-[#1C172C] p-3 font-mono text-xs text-[#F6F1FF] placeholder:text-[#B8ADCA]/60"
          />
          {pgnError && <p className="mt-2 text-xs text-[#EF4444]">{pgnError}</p>}
          <button
            type="button"
            onClick={handleImportPgn}
            className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D4B4FF] px-5 text-sm font-semibold text-[#120F1D]"
          >
            <Upload className="h-4 w-4" />
            Validar e importar PGN
          </button>
        </div>
      )}

      {subMode === 'editor' && (
        <BoardEditor
          initialFen={activeFenInput}
          boardTheme={boardTheme}
          showCoordinates={showCoordinates}
          onApplyFen={(nextFen) => {
            setFenInput(nextFen);
            setActiveFenInput(nextFen);
            setSubMode('fen');
            setLiveBestArrow(null);
            setLiveEvalCp(null);
            setLiveEvalMate(null);
            setLiveEvalText(null);
            void handleAnalyzeSinglePosition(nextFen);
          }}
        />
      )}

      {subMode === 'fen' && (
        <div className="chess-workbench">
          <div className="chess-board-column space-y-2">
            <div className={playback ? 'hidden' : 'md:hidden'}>
              <EvalBar cp={evalBarCp} mateIn={evalBarMate} layout="horizontal" orientation={orientation} />
            </div>
            <div className="flex items-stretch gap-2">
              <div className={playback ? 'hidden' : 'hidden md:mt-[38px] md:block'}>
                <EvalBar cp={evalBarCp} mateIn={evalBarMate} layout="vertical" orientation={orientation} />
              </div>
              <div className="min-w-0 flex-1">
                <ChessBoard
                  fen={activeFenInput}
                  orientation={orientation}
                  interactive={false}
                  arrows={liveBestArrow ? [liveBestArrow] : []}
                  theme={boardTheme}
                  showCoordinates={showCoordinates}
                  showLegalMoves={showLegalMoves}
                  animationsEnabled={animationsEnabled}
                />
              </div>
            </div>
          </div>

          <div className="min-w-0 space-y-3 overflow-hidden rounded-2xl border border-white/10 bg-[#261F38] p-4 sm:p-5">
            <h2 className="text-base font-semibold text-[#F6F1FF]">Visor de posición (FEN)</h2>
            <input
              type="text"
              value={fenInput}
              onChange={(e) => setFenInput(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#1C172C] px-3 py-2 font-mono text-xs text-[#F6F1FF]"
            />
            {fenError && <p className="text-xs text-[#EF4444]">{fenError}</p>}
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => {
                  if (!isValidFen(fenInput)) {
                    setFenError('La cadena FEN no es válida según las reglas del ajedrez.');
                    return;
                  }
                  setFenError(null);
                  setActiveFenInput(fenInput.trim());
                  setLiveBestArrow(null);
                  setLiveEvalCp(null);
                  setLiveEvalMate(null);
                  setLiveEvalText(null);
                }}
                className="min-h-[42px] rounded-lg bg-[#D4B4FF] px-4 text-xs font-semibold text-[#120F1D]"
              >
                Cargar posición
              </button>
              <button
                type="button"
                onClick={() => handleAnalyzeSinglePosition()}
                disabled={analyzing}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#35C98A]/40 bg-[#35C98A]/10 px-4 text-xs font-semibold text-[#35C98A]"
              >
                {analyzing ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5" />
                )}
                Evaluar con Stockfish 19
              </button>
            </div>
            {liveEvalText && (
              <p className="font-mono text-sm text-[#D4B4FF] tabular-nums">
                Evaluación real (blancas): {liveEvalText}
              </p>
            )}
            {analysisError && <p className="text-xs text-[#EF4444]">{analysisError}</p>}
          </div>
        </div>
      )}

      {subMode === 'history' && (
        <div className="chess-workbench">
          <div
            id="analysis-board-panel"
            data-replay={Boolean(playback)}
            className="chess-board-column chess-sticky space-y-2 md:space-y-3"
          >
            <div className={playback ? 'hidden' : 'md:hidden'}>
              <EvalBar cp={evalBarCp} mateIn={evalBarMate} layout="horizontal" orientation={orientation} />
            </div>
            <div className="flex items-stretch gap-2">
              <div className={playback ? 'hidden' : 'hidden md:mt-[38px] md:block'}>
                <EvalBar cp={evalBarCp} mateIn={evalBarMate} layout="vertical" orientation={orientation} />
              </div>
              <div className="min-w-0 flex-1">
                <ChessBoard
                  fen={currentFen}
                  orientation={orientation}
                  interactive={variationMode && (!correction || !correctionFeedback) && !analyzing}
                  onMove={handleVariationMove}
                  lastMove={currentLastMove}
                  highlights={playback ? frame?.targets.map((square) => ({square, color: 'violet'})) : undefined}
                  arrows={arrows}
                  theme={boardTheme}
                  showCoordinates={showCoordinates}
                  showLegalMoves={showLegalMoves}
                  animationsEnabled={animationsEnabled}
                />
              </div>
            </div>

            {correction && (
              <div role="status" className="rounded-xl border border-[#9771D3]/40 bg-[#261F38] p-3 text-sm">
                <p className="font-semibold text-[#D6CDF5]">
                  {correctionFeedback ?? 'Corrige tu decisión: mueve una pieza sin mirar la solución.'}
                </p>
                <p className="mt-1 text-xs text-[#B8ADCA]">
                  {SKILL_PROMPTS[correction.learningSkill ?? criticalSkill(correction)]}
                </p>
                {correctionFeedback && (
                  <button
                    className="mt-2 min-h-[44px] rounded-lg bg-[#D4B4FF] px-3 font-semibold text-[#120F1D]"
                    onClick={() => startCorrection(correction)}
                  >
                    Intentar de nuevo
                  </button>
                )}
              </div>
            )}
            {playback && review ? (
              <ReviewPlayer
                playback={playback}
                data={review}
                change={setPlayback}
                close={exitVariation}
                explore={exploreFrame}
              />
            ) : (
              <>
                <div className="flex items-center justify-between gap-1">
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => jumpToPly(0)}
                      aria-label="Inicio"
                      className="inline-flex min-h-[44px] min-w-[36px] items-center justify-center rounded-lg border border-white/10 bg-[#261F38] text-[#F6F1FF] transition hover:border-white/25"
                    >
                      <ChevronsLeft className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToPly(Math.max(0, ply - 1))}
                      aria-label="Anterior"
                      className="inline-flex min-h-[44px] min-w-[36px] items-center justify-center rounded-lg border border-white/10 bg-[#261F38] text-[#F6F1FF] transition hover:border-white/25"
                    >
                      <ChevronLeft className="h-4 w-4" />
                    </button>
                    <span className="min-w-[52px] text-center font-mono text-xs tabular-nums text-[#B8ADCA]">
                      {ply}/{parsedGame.fens.length - 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => jumpToPly(Math.min(parsedGame.fens.length - 1, ply + 1))}
                      aria-label="Siguiente"
                      className="inline-flex min-h-[44px] min-w-[36px] items-center justify-center rounded-lg border border-white/10 bg-[#261F38] text-[#F6F1FF] transition hover:border-white/25"
                    >
                      <ChevronRight className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => jumpToPly(parsedGame.fens.length - 1)}
                      aria-label="Final"
                      className="inline-flex min-h-[44px] min-w-[36px] items-center justify-center rounded-lg border border-white/10 bg-[#261F38] text-[#F6F1FF] transition hover:border-white/25"
                    >
                      <ChevronsRight className="h-4 w-4" />
                    </button>
                  </div>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                      aria-label="Girar tablero"
                      className="inline-flex min-h-[44px] min-w-[40px] items-center justify-center rounded-lg border border-white/10 bg-[#261F38] text-[#F6F1FF] transition hover:border-white/25"
                    >
                      <RotateCw className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (variationMode) {
                          exitVariation();
                        } else {
                          setVariationMode(true);
                          setVariationFen(baseGameFen);
                          setVariationMoves([]);
                          setVariationLastMove(null);
                        }
                      }}
                      aria-label={variationMode ? 'Volver a la partida' : 'Explorar variante'}
                      className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition ${
                        variationMode
                          ? 'border-[#9771D3] bg-[#9771D3]/20 text-[#F6F1FF]'
                          : 'border-white/10 bg-[#261F38] text-[#B8ADCA] hover:text-white'
                      }`}
                    >
                      {variationMode ? (
                        <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                      ) : (
                        <GitBranch className="h-3.5 w-3.5 shrink-0" />
                      )}
                      <span className="hidden sm:inline">{variationMode ? 'Volver' : 'Variante'}</span>
                    </button>
                  </div>
                </div>
              </>
            )}
            {variationMode && !correction && (
              <div className="rounded-xl border border-[#9771D3]/35 bg-[#9771D3]/10 px-3 py-2 text-xs text-[#F6F1FF]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span>Variante libre · mueve cualquier pieza.</span>
                  <button
                    type="button"
                    onClick={() => handleAnalyzeSinglePosition(currentFen)}
                    disabled={analyzing}
                    className="shrink-0 font-semibold text-[#D4B4FF] hover:underline"
                  >
                    Evaluar
                  </button>
                </div>
                {variationMoves.length > 0 && (
                  <p className="mt-1 font-mono text-[11px] text-[#CCADFF]">
                    {variationMoves.map((m) => formatSanEs(m)).join(' ')}
                  </p>
                )}
                {liveEvalText && (
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-[#D4B4FF]">
                    Evaluación: {liveEvalText}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-4">
            {/* Game selector */}
            {games.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#261F38] p-5">
                <p className="text-sm text-[#F6F1FF]">
                  Todavía no hay partidas guardadas. Juega una partida, importa un PGN o arma una posición.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSubMode('pgn')}
                    className="min-h-[40px] rounded-lg bg-[#D4B4FF] px-4 text-xs font-semibold text-[#120F1D]"
                  >
                    Importar PGN
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubMode('editor')}
                    className="min-h-[40px] rounded-lg border border-white/15 px-4 text-xs font-medium text-[#F6F1FF]"
                  >
                    Abrir editor
                  </button>
                </div>
              </div>
            ) : (
              <>
                {/* Current move pedagogical detail + review/retry actions */}
                {!playback &&
                  currentAnalyzedMove &&
                  currentAnalyzedMove.classification &&
                  (!variationMode || Boolean(correctionFeedback)) && (
                    <div className="rounded-xl border border-white/10 bg-[#261F38] p-4">
                      {review && (
                        <CoachExplanation
                          data={review}
                          move={currentAnalyzedMove}
                          actualReply={parsedGame.movesUci[ply]}
                          onPlay={(branch) => {
                            exitVariation();
                            setPlayback({
                              branch,
                              index: 0,
                              running: !window.matchMedia('(prefers-reduced-motion: reduce)').matches,
                            });
                            scrollBoard();
                          }}
                        />
                      )}
                      <div className="mt-3 flex flex-wrap justify-between gap-1 text-xs text-[#BAC7DA]">
                        <span>
                          {SKILL_LABELS[currentAnalyzedMove.learningSkill ?? criticalSkill(currentAnalyzedMove)]}
                        </span>
                        <span className="font-mono text-[#F3D875]">
                          Blancas · {evalLabel(currentAnalyzedMove.evalBeforeCp, currentAnalyzedMove.mateBefore)} →{' '}
                          {evalLabel(currentAnalyzedMove.evalAfterCp, currentAnalyzedMove.mateAfter)}
                        </span>
                      </div>
                      <StrategicReview move={currentAnalyzedMove} />
                      {(currentAnalyzedMove.classification === 'mistake' ||
                        currentAnalyzedMove.classification === 'blunder' ||
                        currentAnalyzedMove.classification === 'inaccuracy' ||
                        currentAnalyzedMove.classification === 'miss') && (
                        <div className="mt-3 grid grid-cols-1 gap-2 border-t border-white/8 pt-3 sm:flex sm:flex-wrap">
                          <button
                            type="button"
                            onClick={() => {
                              startCorrection(currentAnalyzedMove);
                            }}
                            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#1C172C] px-3 text-xs font-medium text-[#F6F1FF] hover:border-[#D4B4FF]/50"
                          >
                            <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[#D4B4FF]" />
                            Reintentar jugada
                          </button>
                          {onAddMistakeToReview && (
                            <button
                              type="button"
                              disabled={addedReviewPlys.includes(currentAnalyzedMove.ply)}
                              onClick={async () => {
                                await onAddMistakeToReview(currentAnalyzedMove);
                                setAddedReviewPlys((p) => [...p, currentAnalyzedMove.ply]);
                              }}
                              className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-[#35C98A]/35 bg-[#35C98A]/10 px-3 text-xs font-medium text-[#35C98A] disabled:opacity-70"
                            >
                              {addedReviewPlys.includes(currentAnalyzedMove.ply) ? (
                                <>
                                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                                  Añadido a repaso
                                </>
                              ) : (
                                <>
                                  <BookmarkPlus className="h-3.5 w-3.5 shrink-0" />
                                  Añadir a entrenamiento
                                </>
                              )}
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                {reviewing && (
                  <div role="status" className="rounded-xl bg-[#261F38] p-3 text-sm text-[#F3D875]">
                    <div className="flex items-center justify-between gap-2">
                      Revisando la partida · {analysisProgress}%
                      <button
                        className="min-h-10 rounded-lg border border-white/15 px-3"
                        onClick={() => analysisAbort.current?.abort()}
                      >
                        Cancelar
                      </button>
                    </div>
                    <progress className="w-full accent-[#D4B4FF]" max="100" value={analysisProgress} />
                  </div>
                )}
                {parsedGame.movesSan.length > 0 && !playback && !correction && (
                  <>
                    {/* Clickable move list (horizontal tape on mobile, wrapped grid on desktop) */}
                    <div className="no-scrollbar max-h-56 overflow-x-auto rounded-xl border border-white/10 bg-[#1C172C] p-2.5 md:overflow-y-auto md:p-3">
                      <div className="flex flex-nowrap gap-1.5 font-mono text-xs tabular-nums md:flex-wrap">
                        {parsedGame.movesSan.map((san, idx) => {
                          const am = activeGame?.analyzedMoves?.find((m) => m.ply === idx);
                          const isCurrent = ply === idx + 1 && !variationMode;
                          const sym = am?.classification ? CLASSIFICATION_SYMBOLS[am.classification] : '';
                          return (
                            <button
                              key={`${idx}-${san}`}
                              type="button"
                              ref={isCurrent ? selectedMoveRef : null}
                              aria-current={isCurrent ? 'step' : undefined}
                              onClick={() => jumpToPly(idx + 1)}
                              className={`min-h-11 shrink-0 whitespace-nowrap rounded px-2 py-1.5 transition md:py-1 ${
                                isCurrent
                                  ? 'bg-[#D4B4FF] font-semibold text-[#120F1D]'
                                  : 'bg-[#261F38] text-[#F6F1FF] hover:bg-[#342A4B]'
                              }`}
                            >
                              {parsedGame.fens[idx] ? moveNumber(parsedGame.fens[idx]) + ' ' : ''}
                              {formatSanEs(san)}
                              {sym ? ` ${sym}` : ''}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </>
                )}
                <div className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#261F38] p-4">
                  <label htmlFor="game-select" className="text-xs text-[#B8ADCA]">
                    Partida seleccionada
                  </label>
                  <select
                    id="game-select"
                    value={activeGame?.id ?? ''}
                    disabled={analyzing}
                    onChange={(e) => onSelectGame(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#1C172C] px-3 py-2 text-sm text-[#F6F1FF]"
                  >
                    {games.map((g) => (
                      <option key={g.id} value={g.id}>
                        vs {g.opponentName} · {g.result} · {Math.ceil(g.movesSan.length / 2)} jug.
                      </option>
                    ))}
                  </select>

                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={analyzing || !parsedGame.movesUci.length}
                      onClick={handleFullGameAnalysis}
                      className="inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-lg bg-[#D4B4FF] px-3 text-xs font-semibold text-[#120F1D] disabled:opacity-50"
                    >
                      {reviewing ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
                          <span className="truncate">Analizando… {analysisProgress}%</span>
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5 shrink-0" />
                          <span className="truncate">Analizar con Stockfish 19</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={handleExportPgn}
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs text-[#F6F1FF]"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      PGN
                    </button>
                  </div>
                  {activeGame?.analyzedMoves?.length &&
                  activeGame.analyzedMoves.length < parsedGame.movesUci.length ? (
                    <p className="mt-2 text-xs text-[#D4B4FF]">
                      Avance guardado: {activeGame.analyzedMoves.length}/{parsedGame.movesUci.length}. Reanuda con
                      el mismo modo de análisis.
                    </p>
                  ) : null}
                  <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-[#B8ADCA]">
                    <label className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={deepReview}
                        disabled={analyzing}
                        onChange={(e) => setDeepReview(e.target.checked)}
                      />{' '}
                      Análisis profundo (más lento)
                    </label>
                  </div>
                  {analysisError && <p className="mt-2 text-xs text-[#EF4444]">{analysisError}</p>}
                </div>

                {activeGame && (
                  <GameReviewSummary
                    game={activeGame}
                    total={parsedGame.movesUci.length}
                    onCategory={(category: MoveClassification, color) => {
                      const m = activeGame.analyzedMoves?.find(
                        (m) => m.classification === category && m.color === color && m.ply >= ply,
                      );
                      const first =
                        m ??
                        activeGame.analyzedMoves?.find((m) => m.classification === category && m.color === color);
                      if (first) jumpToPly(first.ply + 1);
                    }}
                  />
                )}
                {activeGame?.analyzedMoves?.length ? (
                  <section className="rounded-xl border border-[#9771D3]/35 bg-[#261F38] p-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <h2 className="font-semibold">Lección de tu partida</h2>
                      <select
                        aria-label="Bando para entrenar"
                        value={studyColor}
                        onChange={(e) => setStudyColor(e.target.value as 'w' | 'b')}
                        className="min-h-[40px] rounded-lg border border-white/10 bg-[#1C172C] px-2 text-xs"
                      >
                        <option value="w">Blancas</option>
                        <option value="b">Negras</option>
                      </select>
                    </div>
                    {personalMistakes.length ? (
                      <>
                        <div className="mt-2 flex flex-wrap gap-1">
                          {bySkill.map(([skill, count]) => (
                            <span
                              key={skill}
                              className="rounded-lg bg-[#120F1D] px-2.5 py-2 text-xs text-[#CED8E7]"
                            >
                              {SKILL_LABELS[skill]} · {count}
                            </span>
                          ))}
                        </div>
                        {lesson && focusSkill && (
                          <div className="mt-3 rounded-lg border border-[#35C98A]/25 p-3">
                            <p className="text-sm text-[#83DFBC]">Prioridad · {SKILL_LABELS[focusSkill]}</p>
                            <p className="mt-1 text-sm">{SKILL_PROMPTS[focusSkill]}</p>
                            <button
                              className="mt-1 min-h-11 text-left text-sm font-semibold text-[#F3D875]"
                              onClick={() => onLesson(lesson.id)}
                            >
                              Practicar · {lesson.title} →
                            </button>
                          </div>
                        )}
                        <p className="mt-2 text-xs text-[#B8ADCA]">
                          Practica los {personalMistakes.length} momentos con mayor pérdida de evaluación.{' '}
                          {activeGame.opponentType !== 'imported' && studyColor === activeGame.playerColor
                            ? 'Los errores de una partida propia se envían automáticamente a Repasos al terminar el análisis.'
                            : 'Tú eliges qué posiciones incorporar a Repasos.'}
                        </p>
                        <div className="mt-2 space-y-2">
                          {personalMistakes.map((m) => (
                            <button
                              key={m.ply}
                              onClick={() => startCorrection(m)}
                              className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#1C172C] px-3 py-2 text-left text-xs"
                            >
                              <span>
                                <strong>
                                  {moveNumber(m.fenBefore)} {formatSanEs(m.san)}
                                </strong>
                                <span className="ml-2 text-[#CCADFF]">
                                  {SKILL_LABELS[m.learningSkill ?? criticalSkill(m)]}
                                </span>
                              </span>
                              <span className="shrink-0 text-[#D4B4FF]">Corregir ›</span>
                            </button>
                          ))}
                        </div>
                      </>
                    ) : (
                      <p className="mt-2 text-sm text-[#B8ADCA]">
                        No se detectaron errores críticos de este bando en las jugadas revisadas.
                      </p>
                    )}
                  </section>
                ) : null}
                {/* Real eval chart (only rendered when Stockfish actually ran!) */}
                {evalGraphPoints && (
                  <div className="rounded-xl border border-white/10 bg-[#261F38] p-3">
                    <div className="mb-1 text-xs text-[#B8ADCA]">Evaluación de la partida (blancas arriba)</div>
                    <svg
                      viewBox="0 0 100 100"
                      preserveAspectRatio="none"
                      className="h-20 w-full rounded bg-[#120F1D]"
                    >
                      <line
                        x1="0"
                        y1="50"
                        x2="100"
                        y2="50"
                        stroke="#B8ADCA"
                        strokeOpacity="0.3"
                        strokeWidth="0.6"
                      />
                      <polyline fill="none" stroke="#D4B4FF" strokeWidth="1.6" points={evalGraphPoints} />
                      {ply > 0 && ply <= (activeGame?.analyzedMoves?.length ?? 0) && (
                        <line
                          x1={((ply - 1) * 100) / Math.max(1, activeGame!.analyzedMoves!.length - 1)}
                          x2={((ply - 1) * 100) / Math.max(1, activeGame!.analyzedMoves!.length - 1)}
                          y1="0"
                          y2="100"
                          stroke="#83DFBC"
                          strokeWidth="0.8"
                        />
                      )}
                    </svg>
                    <input
                      aria-label="Recorrer evaluación por jugada"
                      type="range"
                      min={1}
                      max={activeGame?.analyzedMoves?.length}
                      value={Math.max(1, Math.min(ply, activeGame?.analyzedMoves?.length ?? 1))}
                      onChange={(e) => {
                        exitVariation();
                        setPly(Number(e.target.value));
                      }}
                      className="h-10 w-full accent-[#D4B4FF]"
                    />
                    <button
                      className="min-h-10 text-sm text-[#F3D875]"
                      onClick={() => jumpToPly(Math.max(1, Math.min(ply, activeGame?.analyzedMoves?.length ?? 1)))}
                    >
                      Ver en el tablero ·{' '}
                      {formatSanEs(
                        parsedGame.movesSan[
                          Math.max(0, Math.min(ply, activeGame?.analyzedMoves?.length ?? 1) - 1)
                        ] ?? '',
                      )}
                    </button>
                  </div>
                )}

                {/* Critical moments strip */}
                {criticalMoments.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-[#261F38] p-3.5">
                    <div className="mb-2 text-xs font-medium text-[#B8ADCA]">
                      Momentos críticos ({criticalMoments.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {criticalMoments.map((m) => (
                        <button
                          key={`crit-${m.ply}`}
                          type="button"
                          onClick={() => jumpToPly(m.ply + 1)}
                          className={`rounded-md px-2 py-1 font-mono text-[11px] tabular-nums transition ${
                            m.classification === 'blunder'
                              ? 'bg-[#EF4444]/18 text-red-200 hover:bg-[#EF4444]/30'
                              : m.classification === 'mistake'
                                ? 'bg-amber-500/18 text-amber-200 hover:bg-amber-500/30'
                                : 'bg-white/10 text-[#F6F1FF] hover:bg-white/20'
                          }`}
                        >
                          {moveNumber(m.fenBefore)} {formatSanEs(m.san)}{' '}
                          {m.classification ? CLASSIFICATION_SYMBOLS[m.classification] : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
