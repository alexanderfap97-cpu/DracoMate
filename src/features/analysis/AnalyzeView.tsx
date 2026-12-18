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
import {GameReviewSummary} from './GameReviewSummary.tsx';
import {assessMove, knownBookPrefix, REVIEW_VERSION, terminalEvaluation} from '../../services/gameReview.ts';
import {BoardEditor} from '../../components/chess/BoardEditor.tsx';
import {ChessBoard} from '../../components/chess/ChessBoard.tsx';
import {EvalBar} from '../../components/chess/EvalBar.tsx';
import {stockfishClient} from '../../engine/stockfishClient.ts';
import {
  formatSanEs,
  isValidFen,
  localizeNotationTextEs,
  parsePgnToMoves,
  tryPlayMove,
} from '../../services/chessRules.ts';
import {
  CLASSIFICATION_LABELS_ES,
  CLASSIFICATION_SYMBOLS,
  explainPlayedMoveContext,
} from '../../services/pedagogy.ts';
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
  selectedGameId: string | null;
  onSelectGame: (gameId: string | null) => void;
  onSaveAnalysis: (gameId: string, analyzedMoves: AnalyzedMove[]) => void;
  onImportGame: (game: SavedGameRecord) => void;
  onAddMistakeToReview?: (move: AnalyzedMove) => void;
}

function evalLabel(cp: number | null, mate: number | null): string {
  if (mate !== null) return mate > 0 ? `+M${mate}` : `-M${Math.abs(mate)}`;
  if (cp === null) return '—';
  if (Math.abs(cp)>=9900) return cp>0?'Mate blancas':'Mate negras';
  const pawns = (cp / 100).toFixed(2);
  return cp > 0 ? `+${pawns}` : pawns;
}

export const AnalyzeView: React.FC<AnalyzeViewProps> = ({
  boardTheme,
  showCoordinates,
  showLegalMoves,
  animationsEnabled,
  games,
  selectedGameId,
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
  const [analysisProgress, setAnalysisProgress] = useState(0);
  const [deepReview,setDeepReview]=useState(false);
  const analysisAbort=useRef<AbortController|null>(null);
  useEffect(()=>()=>analysisAbort.current?.abort(),[]);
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
    setLiveBestArrow(null);
    setLiveEvalCp(null);
    setLiveEvalMate(null);
    setLiveEvalText(null);
    setVariationMode(false);
    setVariationFen(null);
    setVariationMoves([]);
    setVariationLastMove(null);
    setAddedReviewPlys([]);
  }, [activeGame?.id]);

  const baseGameFen =
    parsedGame.fens[Math.min(ply, parsedGame.fens.length - 1)] ?? START_FEN;

  const currentFen =
    subMode === 'fen'
      ? activeFenInput
      : variationMode && variationFen
        ? variationFen
        : baseGameFen;

  const currentLastMove = useMemo(() => {
    if (variationMode && variationLastMove) return variationLastMove;
    if (subMode === 'history' && ply > 0 && parsedGame.movesUci[ply - 1]) {
      const uci = parsedGame.movesUci[ply - 1];
      return {from: uci.slice(0, 2), to: uci.slice(2, 4)};
    }
    return null;
  }, [variationMode, variationLastMove, subMode, ply, parsedGame.movesUci]);

  const currentAnalyzedMove =
    ply > 0 && activeGame?.analyzedMoves
      ? activeGame.analyzedMoves.find((m) => m.ply === ply - 1) ?? null
      : null;

  const criticalMoments = useMemo(() => {
    if (!activeGame?.analyzedMoves) return [];
    return activeGame.analyzedMoves.filter(
      (m) => m.classification === 'blunder' || m.classification === 'mistake' || m.classification === 'inaccuracy' || m.classification === 'miss',
    );
  }, [activeGame?.analyzedMoves]);

  const liveAvailable=liveEvalText!==null;
  const historical=subMode==='history'&&!variationMode;
  const evalBarCp=liveAvailable?liveEvalCp:historical?(currentAnalyzedMove?.evalAfterCp??(ply===0?activeGame?.analyzedMoves?.[0]?.evalBeforeCp??null:null)):null;
  const evalBarMate=liveAvailable?liveEvalMate:historical?(currentAnalyzedMove?.mateAfter??(ply===0?activeGame?.analyzedMoves?.[0]?.mateBefore??null:null)):null;

  const arrows = useMemo<BoardArrow[]>(() => {
    if (variationMode) return liveBestArrow ? [liveBestArrow] : [];
    if (liveBestArrow) return [liveBestArrow];
    const nextMove=activeGame?.analyzedMoves?.find(m=>m.ply===ply);
    if (subMode==='history' && nextMove?.bestMoveUci && tryPlayMove(currentFen,nextMove.bestMoveUci)) {
      return [
        {
          from: nextMove.bestMoveUci.slice(0, 2),
          to: nextMove.bestMoveUci.slice(2, 4),
          color: 'emerald',
        },
      ];
    }
    return [];
  }, [activeGame?.analyzedMoves, ply, subMode, currentFen, liveBestArrow, variationMode]);

  const handleAnalyzeSinglePosition = async (fenOverride?: string) => {
    const targetFen = fenOverride ?? currentFen;
    const abort=new AbortController(); analysisAbort.current?.abort(); analysisAbort.current=abort;
    setAnalyzing(true);
    setAnalysisError(null);
    try {
      const terminal=terminalEvaluation(targetFen);
      const evals = terminal?[terminal]:await stockfishClient.analyze({
        fen: targetFen,
        depth: 10,
        movetimeMs: 1200,
        multiPv: 1, signal:abort.signal,
      });
      if(abort.signal.aborted)return;
      const top = evals[0];
      if (!top) throw new Error('Stockfish no devolvió evaluación.');
      const sideSign = targetFen.split(' ')[1] === 'b' ? -1 : 1;
      const whiteCp = top.mateIn===0?-10000*sideSign:top.scoreCp !== null ? top.scoreCp * sideSign : null;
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
      if(!abort.signal.aborted)setAnalysisError(e instanceof Error ? e.message : 'Error ejecutando Stockfish 19.');
    } finally {
      if(analysisAbort.current===abort){setAnalyzing(false);analysisAbort.current=null;}
    }
  };

  const handleFullGameAnalysis = async () => {
    if (!activeGame || parsedGame.movesUci.length === 0 || analyzing) return;
    const abort=new AbortController(); analysisAbort.current?.abort(); analysisAbort.current=abort;
    setAnalyzing(true); setAnalysisError(null); setAnalysisProgress(0);
    setLiveBestArrow(null); setLiveEvalCp(null); setLiveEvalMate(null); setLiveEvalText(null);
    const results:AnalyzedMove[]=[];
    const depth=deepReview?14:10, time=deepReview?800:320;
    const evaluate=async(fen:string):Promise<EngineEvaluation[]>=>{
      const terminal=terminalEvaluation(fen);
      if(terminal)return [terminal];
      const ev=await stockfishClient.analyze({fen,depth,movetimeMs:time,multiPv:2,signal:abort.signal});
      if(!ev[0]||(ev[0].scoreCp===null&&ev[0].mateIn===null))throw new Error('Evaluación incompleta. Reintenta el análisis.');
      return ev;
    };
    try{
      let before=await evaluate(parsedGame.fens[0]);
      for(let i=0;i<parsedGame.movesUci.length;i++){
        if(abort.signal.aborted)throw new Error('Análisis cancelado.');
        const fenBefore=parsedGame.fens[i],fenAfter=parsedGame.fens[i+1];
        const uci=parsedGame.movesUci[i], color=fenBefore.split(' ')[1] as 'w'|'b';
        const after=await evaluate(fenAfter), best=before[0];
        const rating=assessMove({fenBefore,fenAfter,uci,before,after:after[0],book:knownBookPrefix(parsedGame.movesUci.slice(0,i+1))});
        const bestSan=tryPlayMove(fenBefore,best.bestMoveUci)?.move.san??null;
        results.push({ply:i,san:parsedGame.movesSan[i],uci,fenBefore,fenAfter,color,
          evalBeforeCp:rating.whiteBeforeCp,evalAfterCp:rating.whiteAfterCp,mateBefore:rating.whiteBeforeMate,mateAfter:rating.whiteAfterMate,
          bestMoveUci:best.bestMoveUci,bestMoveSan:bestSan,cpLoss:rating.loss,classification:rating.classification,
          accuracy:rating.accuracy,reviewVersion:REVIEW_VERSION,depth:best.depth,bestLine:best.pv,
          pedagogicalNote:explainPlayedMoveContext(fenBefore,uci,best.bestMoveUci,rating.loss,after[0].mateIn===null?null:-after[0].mateIn)});
        before=after;
        setAnalysisProgress(Math.round((i+1)/parsedGame.movesUci.length*100));
      }
      if(!abort.signal.aborted)onSaveAnalysis(activeGame.id,results);
    }catch(e){if(!abort.signal.aborted)setAnalysisError(e instanceof Error?e.message:'Error durante el análisis.');}
    finally{if(analysisAbort.current===abort){setAnalyzing(false); analysisAbort.current=null;}}
  };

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
    <div className="mx-auto w-full min-w-0 max-w-5xl space-y-4 overflow-x-clip px-3 py-3.5 sm:space-y-5 sm:px-6 lg:py-6">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="hidden min-w-0 sm:block">
          <h1 className="font-display-serif text-2xl font-bold text-[#E6EBF5]">Analizar</h1>
          <p className="mt-1 text-sm text-[#98A4BA]">
            Revisa tus partidas, explora variantes y evalúa cualquier posición.
          </p>
        </div>

        <div className="grid w-full grid-cols-4 gap-1 rounded-xl bg-[#1B2332] p-1 sm:inline-flex sm:w-auto sm:items-center">
          {([
            ['history', 'Partidas'],
            ['pgn', 'PGN'],
            ['fen', 'FEN'],
            ['editor', 'Editor'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setSubMode(key);
                analysisAbort.current?.abort(); setLiveBestArrow(null); setLiveEvalCp(null);setLiveEvalMate(null);setLiveEvalText(null);
              }}
              className={`inline-flex min-h-[40px] min-w-0 items-center justify-center whitespace-nowrap rounded-lg px-1.5 text-[11px] font-semibold transition sm:px-3 sm:text-xs ${
                subMode === key ? 'bg-[#D4AF37] text-[#10141D]' : 'text-[#98A4BA] hover:text-white'
              }`}
            >
              {key === 'editor' && <Pencil className="mr-1 hidden h-3 w-3 shrink-0 sm:inline" />}
              <span className="truncate">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {subMode === 'pgn' && (
        <div className="max-w-2xl rounded-2xl border border-white/10 bg-[#1B2332] p-5">
          <h2 className="text-base font-semibold text-[#E6EBF5]">Importar partida en PGN</h2>
          <textarea
            value={pgnInput}
            onChange={(e) => setPgnInput(e.target.value)}
            rows={6}
            placeholder="1. e4 e5 2. ♘ Cf3 ♘ Cc6 3. ♗ Ac4 ♗ Ac5 ..."
            className="mt-3 w-full rounded-xl border border-white/15 bg-[#151B27] p-3 font-mono text-xs text-[#E6EBF5] placeholder:text-[#98A4BA]/60"
          />
          {pgnError && <p className="mt-2 text-xs text-[#EF4444]">{pgnError}</p>}
          <button
            type="button"
            onClick={handleImportPgn}
            className="mt-3 inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#D4AF37] px-5 text-sm font-semibold text-[#10141D]"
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
        <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 md:grid-cols-[minmax(0,420px)_1fr] md:items-start lg:grid-cols-[minmax(0,488px)_1fr]">
          <div className="mx-auto w-full min-w-0 max-w-[min(100%,calc(100dvh-230px),488px)] space-y-2">
            <div className="md:hidden">
              <EvalBar cp={evalBarCp} mateIn={evalBarMate} layout="horizontal" orientation={orientation} />
            </div>
            <div className="flex items-stretch gap-2">
              <div className="hidden md:block">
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

          <div className="min-w-0 space-y-3 overflow-hidden rounded-2xl border border-white/10 bg-[#1B2332] p-4 sm:p-5">
            <h2 className="text-base font-semibold text-[#E6EBF5]">Visor de posición (FEN)</h2>
            <input
              type="text"
              value={fenInput}
              onChange={(e) => setFenInput(e.target.value)}
              className="w-full rounded-lg border border-white/15 bg-[#151B27] px-3 py-2 font-mono text-xs text-[#E6EBF5]"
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
                className="min-h-[42px] rounded-lg bg-[#D4AF37] px-4 text-xs font-semibold text-[#10141D]"
              >
                Cargar posición
              </button>
              <button
                type="button"
                onClick={() => handleAnalyzeSinglePosition()}
                disabled={analyzing}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-lg border border-[#35C98A]/40 bg-[#35C98A]/10 px-4 text-xs font-semibold text-[#35C98A]"
              >
                {analyzing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Sparkles className="h-3.5 w-3.5" />}
                Evaluar con Stockfish 19
              </button>
            </div>
            {liveEvalText && (
              <p className="font-mono text-sm text-[#D4AF37] tabular-nums">
                Evaluación real (blancas): {liveEvalText}
              </p>
            )}
            {analysisError && <p className="text-xs text-[#EF4444]">{analysisError}</p>}
          </div>
        </div>
      )}

      {subMode === 'history' && (
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:gap-5 md:grid-cols-[minmax(0,420px)_1fr] md:items-start lg:grid-cols-[minmax(0,488px)_1fr]">
          <div className="mx-auto w-full min-w-0 max-w-[min(100%,calc(100dvh-285px),488px)] space-y-2 md:max-w-[min(100%,calc(100dvh-220px),488px)] md:space-y-3">
            <div className="md:hidden">
              <EvalBar cp={evalBarCp} mateIn={evalBarMate} layout="horizontal" orientation={orientation} />
            </div>
            <div className="flex items-stretch gap-2">
              <div className="hidden md:block">
                <EvalBar cp={evalBarCp} mateIn={evalBarMate} layout="vertical" orientation={orientation} />
              </div>
              <div className="min-w-0 flex-1">
                <ChessBoard
                  fen={currentFen}
                  orientation={orientation}
                  interactive={variationMode}
                  onMove={handleVariationMove}
                  lastMove={currentLastMove}
                  arrows={arrows}
                  theme={boardTheme}
                  showCoordinates={showCoordinates}
                  showLegalMoves={showLegalMoves}
                  animationsEnabled={animationsEnabled}
                />
              </div>
            </div>

            {/* Single compact replay + flip + variant row */}
            <div className="flex items-center justify-between gap-1">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => jumpToPly(0)}
                  aria-label="Inicio"
                  className="inline-flex min-h-[40px] min-w-[38px] items-center justify-center rounded-lg border border-white/10 bg-[#1B2332] text-[#E6EBF5] transition hover:border-white/25"
                >
                  <ChevronsLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToPly(Math.max(0, ply - 1))}
                  aria-label="Anterior"
                  className="inline-flex min-h-[40px] min-w-[38px] items-center justify-center rounded-lg border border-white/10 bg-[#1B2332] text-[#E6EBF5] transition hover:border-white/25"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <span className="min-w-[52px] text-center font-mono text-xs tabular-nums text-[#98A4BA]">
                  {ply}/{parsedGame.fens.length - 1}
                </span>
                <button
                  type="button"
                  onClick={() => jumpToPly(Math.min(parsedGame.fens.length - 1, ply + 1))}
                  aria-label="Siguiente"
                  className="inline-flex min-h-[40px] min-w-[38px] items-center justify-center rounded-lg border border-white/10 bg-[#1B2332] text-[#E6EBF5] transition hover:border-white/25"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => jumpToPly(parsedGame.fens.length - 1)}
                  aria-label="Final"
                  className="inline-flex min-h-[40px] min-w-[38px] items-center justify-center rounded-lg border border-white/10 bg-[#1B2332] text-[#E6EBF5] transition hover:border-white/25"
                >
                  <ChevronsRight className="h-4 w-4" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
                  aria-label="Girar tablero"
                  className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-white/10 bg-[#1B2332] text-[#E6EBF5] transition hover:border-white/25"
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
                      ? 'border-[#7853BA] bg-[#7853BA]/20 text-[#E6EBF5]'
                      : 'border-white/10 bg-[#1B2332] text-[#98A4BA] hover:text-white'
                  }`}
                >
                  {variationMode ? <RotateCcw className="h-3.5 w-3.5 shrink-0" /> : <GitBranch className="h-3.5 w-3.5 shrink-0" />}
                  <span className="hidden sm:inline">{variationMode ? 'Volver' : 'Variante'}</span>
                </button>
              </div>
            </div>

            {/* Mobile 1-line instant evaluation summary */}
            {!variationMode && currentAnalyzedMove && currentAnalyzedMove.classification && (
              <div className="flex items-center justify-between gap-2 rounded-lg border border-white/8 bg-[#151B27] px-3 py-1.5 text-xs md:hidden">
                <span className="truncate font-mono text-[#E6EBF5]">
                  {formatSanEs(currentAnalyzedMove.san)}{' '}
                  {CLASSIFICATION_SYMBOLS[currentAnalyzedMove.classification]}{' '}
                  <span className="font-sans text-[#98A4BA]">
                    {CLASSIFICATION_LABELS_ES[currentAnalyzedMove.classification]}
                  </span>
                </span>
                <span className="shrink-0 font-mono tabular-nums text-[#D4AF37]">
                  {evalLabel(currentAnalyzedMove.evalAfterCp, currentAnalyzedMove.mateAfter)}
                </span>
              </div>
            )}

            {variationMode && (
              <div className="rounded-xl border border-[#7853BA]/35 bg-[#7853BA]/10 px-3 py-2 text-xs text-[#E6EBF5]">
                <div className="flex items-center justify-between gap-2">
                  <span>Variante libre · mueve cualquier pieza.</span>
                  <button
                    type="button"
                    onClick={() => handleAnalyzeSinglePosition(currentFen)}
                    disabled={analyzing}
                    className="shrink-0 font-semibold text-[#D4AF37] hover:underline"
                  >
                    Evaluar
                  </button>
                </div>
                {variationMoves.length > 0 && (
                  <p className="mt-1 font-mono text-[11px] text-[#B497EE]">
                    {variationMoves.map((m) => formatSanEs(m)).join(' ')}
                  </p>
                )}
                {liveEvalText && (
                  <p className="mt-1 font-mono text-[11px] tabular-nums text-[#D4AF37]">
                    Evaluación: {liveEvalText}
                  </p>
                )}
              </div>
            )}
          </div>

          <div className="min-w-0 space-y-4">
            {/* Game selector */}
            {games.length === 0 ? (
              <div className="rounded-xl border border-white/10 bg-[#1B2332] p-5">
                <p className="text-sm text-[#E6EBF5]">
                  Todavía no hay partidas guardadas. Juega una partida, importa un PGN o arma una posición.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setSubMode('pgn')}
                    className="min-h-[40px] rounded-lg bg-[#D4AF37] px-4 text-xs font-semibold text-[#10141D]"
                  >
                    Importar PGN
                  </button>
                  <button
                    type="button"
                    onClick={() => setSubMode('editor')}
                    className="min-h-[40px] rounded-lg border border-white/15 px-4 text-xs font-medium text-[#E6EBF5]"
                  >
                    Abrir editor
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="min-w-0 overflow-hidden rounded-xl border border-white/10 bg-[#1B2332] p-4">
                  <label htmlFor="game-select" className="text-xs text-[#98A4BA]">
                    Partida seleccionada
                  </label>
                  <select
                    id="game-select"
                    value={activeGame?.id ?? ''}
                    disabled={analyzing}
                    onChange={(e) => onSelectGame(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#151B27] px-3 py-2 text-sm text-[#E6EBF5]"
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
                      disabled={analyzing}
                      onClick={handleFullGameAnalysis}
                      className="inline-flex min-h-[44px] min-w-0 flex-1 items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-3 text-xs font-semibold text-[#10141D] disabled:opacity-50"
                    >
                      {analyzing ? (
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
                      className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg border border-white/15 px-3 text-xs text-[#E6EBF5]"
                    >
                      <Download className="h-3.5 w-3.5 shrink-0" />
                      PGN
                    </button>
                  </div>
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs text-[#98A4BA]">
                    <label className="flex items-center gap-2"><input type="checkbox" checked={deepReview} disabled={analyzing} onChange={e=>setDeepReview(e.target.checked)}/> Análisis profundo (más lento)</label>
                    {analyzing&&<button type="button" onClick={()=>analysisAbort.current?.abort()} className="rounded-lg border border-white/15 px-2 py-1.5">Cancelar</button>}
                  </div>
                  {analysisError && <p className="mt-2 text-xs text-[#EF4444]">{analysisError}</p>}
                </div>

                {activeGame && <GameReviewSummary game={activeGame} total={parsedGame.movesUci.length} onCategory={(category:MoveClassification,color)=>{const m=activeGame.analyzedMoves?.find(m=>m.classification===category&&m.color===color&&m.ply>=ply);const first=m??activeGame.analyzedMoves?.find(m=>m.classification===category&&m.color===color);if(first)jumpToPly(first.ply+1);}}/>}
                {/* Real eval chart (only rendered when Stockfish actually ran!) */}
                {evalGraphPoints && (
                  <div className="rounded-xl border border-white/10 bg-[#1B2332] p-3">
                    <div className="mb-1 text-xs text-[#98A4BA]">
                      Evaluación de la partida (blancas arriba)
                    </div>
                    <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="h-20 w-full rounded bg-[#10141D]">
                      <line x1="0" y1="50" x2="100" y2="50" stroke="#98A4BA" strokeOpacity="0.3" strokeWidth="0.6" />
                      <polyline
                        fill="none"
                        stroke="#D4AF37"
                        strokeWidth="1.6"
                        points={evalGraphPoints}
                      />
                    </svg>
                  </div>
                )}

                {/* Critical moments strip */}
                {criticalMoments.length > 0 && (
                  <div className="rounded-xl border border-white/10 bg-[#1B2332] p-3.5">
                    <div className="mb-2 text-xs font-medium text-[#98A4BA]">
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
                                : 'bg-white/10 text-[#E6EBF5] hover:bg-white/20'
                          }`}
                        >
                          {Math.floor(m.ply / 2) + 1}.{m.ply % 2 === 1 ? '..' : ''}{' '}
                          {formatSanEs(m.san)}{' '}
                          {m.classification ? CLASSIFICATION_SYMBOLS[m.classification] : ''}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Current move pedagogical detail + review/retry actions */}
                {currentAnalyzedMove && currentAnalyzedMove.classification && (
                  <div className="rounded-xl border border-white/10 bg-[#1B2332] p-4">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-mono font-semibold text-[#E6EBF5]">
                        {formatSanEs(currentAnalyzedMove.san)}{' '}
                        {CLASSIFICATION_SYMBOLS[currentAnalyzedMove.classification]}{' '}
                        {CLASSIFICATION_LABELS_ES[currentAnalyzedMove.classification]}
                      </span>
                      <span className="font-mono text-[#D4AF37] tabular-nums">
                        {evalLabel(currentAnalyzedMove.evalAfterCp, currentAnalyzedMove.mateAfter)}
                      </span>
                    </div>
                    {currentAnalyzedMove.pedagogicalNote && (
                      <p className="mt-1.5 text-sm text-[#E6EBF5]/90">
                        {localizeNotationTextEs(currentAnalyzedMove.pedagogicalNote)}
                      </p>
                    )}
                    {currentAnalyzedMove.bestLine && currentAnalyzedMove.bestLine.length>0 && <button type="button" className="mt-2 rounded-lg border border-white/15 p-2 text-xs text-[#D4AF37]" onClick={()=>{setVariationMode(true);setVariationFen(currentAnalyzedMove.fenBefore);setVariationMoves([]);setVariationLastMove(null); const best=currentAnalyzedMove.bestMoveUci;setLiveBestArrow(best?{from:best.slice(0,2),to:best.slice(2,4),color:'emerald'}:null);setLiveEvalCp(null);setLiveEvalMate(null);setLiveEvalText(null);}}>Explorar mejor continuación · profundidad {currentAnalyzedMove.depth}</button>}
                    {currentAnalyzedMove.bestMoveSan && currentAnalyzedMove.bestMoveSan !== currentAnalyzedMove.san && (
                      <p className="mt-1 text-xs text-[#35C98A]">
                        Alternativa del motor: {formatSanEs(currentAnalyzedMove.bestMoveSan)}
                      </p>
                    )}

                    {(currentAnalyzedMove.classification === 'mistake' ||
                      currentAnalyzedMove.classification === 'blunder' ||
                      currentAnalyzedMove.classification === 'inaccuracy' || currentAnalyzedMove.classification === 'miss') && (
                      <div className="mt-3 grid grid-cols-1 gap-2 border-t border-white/8 pt-3 sm:flex sm:flex-wrap">
                        <button
                          type="button"
                          onClick={() => {
                            setVariationMode(true);
                            setVariationFen(currentAnalyzedMove.fenBefore);
                            setVariationMoves([]);
                            setVariationLastMove(null);
                            setLiveBestArrow(null);
                          }}
                          className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-lg border border-white/15 bg-[#151B27] px-3 text-xs font-medium text-[#E6EBF5] hover:border-[#D4AF37]/50"
                        >
                          <RotateCcw className="h-3.5 w-3.5 shrink-0 text-[#D4AF37]" />
                          Reintentar jugada
                        </button>
                        {onAddMistakeToReview && (
                          <button
                            type="button"
                            disabled={addedReviewPlys.includes(currentAnalyzedMove.ply)}
                            onClick={() => {
                              onAddMistakeToReview(currentAnalyzedMove);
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

                {/* Clickable move list (horizontal tape on mobile, wrapped grid on desktop) */}
                <div className="no-scrollbar max-h-56 overflow-x-auto rounded-xl border border-white/10 bg-[#151B27] p-2.5 md:overflow-y-auto md:p-3">
                  <div className="flex flex-nowrap gap-1.5 font-mono text-xs tabular-nums md:flex-wrap">
                    {parsedGame.movesSan.map((san, idx) => {
                      const am = activeGame?.analyzedMoves?.find((m) => m.ply === idx);
                      const isCurrent = ply === idx + 1 && !variationMode;
                      const sym = am?.classification ? CLASSIFICATION_SYMBOLS[am.classification] : '';
                      return (
                        <button
                          key={`${idx}-${san}`}
                          type="button"
                          onClick={() => jumpToPly(idx + 1)}
                          className={`shrink-0 whitespace-nowrap rounded px-2 py-1.5 transition md:py-1 ${
                            isCurrent
                              ? 'bg-[#D4AF37] font-semibold text-[#10141D]'
                              : 'bg-[#1B2332] text-[#E6EBF5] hover:bg-[#222C3E]'
                          }`}
                        >
                          {idx % 2 === 0 ? `${Math.floor(idx / 2) + 1}. ` : ''}
                          {formatSanEs(san)}
                          {sym ? ` ${sym}` : ''}
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
