import React, {useEffect,useMemo,useRef,useState} from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
  Target,
} from 'lucide-react';
import {ChessBoard} from '../../components/chess/ChessBoard.tsx';
import {MentorCard} from '../../components/mentors/MentorCard.tsx';
import {ACADEMY_PUZZLES} from '../../data/puzzles.ts';
import {playSound, triggerHaptic} from '../../services/audio.ts';
import {
  isMoveMateInOne,
  localizeNotationTextEs,
  tryPlayMove,
} from '../../services/chessRules.ts';
import {puzzleStart,puzzleStep} from '../../services/puzzleFlow.ts';
import {choosePracticePuzzles,learningFocus,SKILL_PROMPTS,explainReply} from '../../services/learning.ts';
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
  boardTheme: BoardThemeDefinition;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  animationsEnabled: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  initialMode?:'default'|'adaptive'|'reviews';
  solvedPuzzleIds: string[];
  reviewQueue: ReviewItemRecord[];
  skillStats: SkillProgress[];
  externalPuzzles: AcademyPuzzle[];
  onSolvePuzzle: (puzzle: AcademyPuzzle, wasCorrect: boolean,assisted?:boolean) => void;
  onCompleteReview: (item: ReviewItemRecord, succeeded: boolean,assisted?:boolean) => void;
}

type ThemeFilter = 'todos' | 'mate' | 'tactica' | 'defensa' | 'final';

function skillToFilter(skill: SkillKey): ThemeFilter {
  if (skill === 'checkmate') return 'mate';
  if (skill === 'tactics' || skill === 'vision') return 'tactica';
  if (skill === 'threats' || skill === 'development' || skill === 'safety') return 'defensa';
  if (skill === 'endgames') return 'final';
  return 'todos';
}

export const TrainView: React.FC<TrainViewProps> = ({
  boardTheme,
  showCoordinates,
  showLegalMoves,
  animationsEnabled,
  soundEnabled,
  hapticsEnabled,
  initialMode='default',
  solvedPuzzleIds,
  reviewQueue,
  skillStats,
  externalPuzzles,
  onSolvePuzzle,
  onCompleteReview,
}) => {
  const [filter, setFilter] = useState<ThemeFilter>('todos');
  const [mobileFiltersOpen,setMobileFiltersOpen]=useState(false);
  const [difficulty,setDifficulty]=useState('all');
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const [mode, setMode] = useState<'puzzles' | 'reviews'>(initialMode==='reviews'?'reviews':'puzzles');
  const [reviewIdx, setReviewIdx] = useState(0);
  const [reviewSnapshot,setReviewSnapshot]=useState<ReviewItemRecord|null>(null);
  const [solutionIndex,setSolutionIndex]=useState(0);
  const [replyPending,setReplyPending]=useState(false);
  const replyTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  useEffect(()=>()=>{if(replyTimer.current)clearTimeout(replyTimer.current);},[]);
  const [visited,setVisited]=useState<string[]>([]);
  const [showHint, setShowHint] = useState(false);
  const [hadError,setHadError]=useState(false);
  const [reviewSquares,setReviewSquares]=useState<string[]>([]);
  const [adaptiveIds,setAdaptiveIds]=useState<string[]>(()=>initialMode==='adaptive'?choosePracticePuzzles([...ACADEMY_PUZZLES,...externalPuzzles],learningFocus(skillStats,reviewQueue).skill,skillStats,solvedPuzzleIds).map(p=>p.id):[]);
  const [adaptiveDone,setAdaptiveDone]=useState(false);
  const [adaptiveCorrect,setAdaptiveCorrect]=useState(0);
  const [feedback, setFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [lastMove, setLastMove] = useState<{from: string; to: string} | null>(null);
  const [displayFenOverride, setDisplayFenOverride] = useState<string | null>(null);

  const allPuzzles = useMemo(() => {
    if (externalPuzzles.length === 0) return ACADEMY_PUZZLES;
    const seen = new Set(ACADEMY_PUZZLES.map((p) => p.id));
    return [...ACADEMY_PUZZLES, ...externalPuzzles.filter((p) => !seen.has(p.id))];
  }, [externalPuzzles]);

  const [now,setNow]=useState(Date.now());
  useEffect(()=>{const timer=setInterval(()=>setNow(Date.now()),30000);return()=>clearInterval(timer);},[]);
  const dueReviews = useMemo(() => getDueReviews(reviewQueue,Math.max(now,Date.now())), [reviewQueue,now]);

  const filteredPuzzles = useMemo(() => {
    if(adaptiveIds.length)return adaptiveIds.map(id=>allPuzzles.find(p=>p.id===id)).filter((p):p is AcademyPuzzle=>Boolean(p));
    const pool=allPuzzles.filter(p=>difficulty==='all'||(difficulty==='easy'?p.rating<800:difficulty==='medium'?p.rating>=800&&p.rating<1200:p.rating>=1200));
    if (filter === 'todos') return pool;
    if (filter === 'mate') return pool.filter((p) => p.skill === 'checkmate');
    if (filter === 'tactica')
      return pool.filter((p) => p.skill === 'tactics' || p.skill === 'vision');
    if (filter === 'defensa')
      return pool.filter(
        (p) => p.skill === 'threats' || p.skill === 'development' || p.skill === 'safety',
      );
    return pool.filter((p) => p.skill === 'endgames');
  }, [allPuzzles, filter,difficulty,adaptiveIds]);

  const currentPuzzle = filteredPuzzles[puzzleIdx % Math.max(1, filteredPuzzles.length)];
  const currentReview = reviewSnapshot??dueReviews[reviewIdx % Math.max(1, dueReviews.length)];

  const weakestSkill = useMemo(
    () =>
      [...skillStats]
        .filter((s) => s.attempts > 0)
        .sort((a, b) => a.masteryScore - b.masteryScore)[0] ?? null,
    [skillStats],
  );

  const startFen = useMemo(() => {
    if (mode === 'reviews' && currentReview) return currentReview.fen;
    if (!currentPuzzle) return 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
    return puzzleStart(currentPuzzle)??currentPuzzle.fen;
  }, [mode, currentPuzzle, currentReview]);
  const activeFen=displayFenOverride??startFen;
  const orientation = startFen.split(' ')[1] === 'b' ? 'b' : 'w';

  const resetPositionState = (retry=false) => {
    if(!retry)setHadError(false);
    setReviewSquares([]);
    if(replyTimer.current){clearTimeout(replyTimer.current);replyTimer.current=null;}
    setReplyPending(false);
    setShowHint(false);
    setFeedback(null);
    setLastMove(null);
    setDisplayFenOverride(null);setSolutionIndex(0);
  };

  const handleMove = (move: {from: string; to: string; promotion?: string}) => {
    if (feedback||replyPending||replyTimer.current) return;
    const played = tryPlayMove(activeFen, move);
    if (!played) return;
    setDisplayFenOverride(played.nextFen);
    setLastMove({from: move.from, to: move.to});

    if(mode==='reviews'&&currentReview){
      setReviewSnapshot(currentReview);
      const seq=currentReview.continuationUci;
      if(seq&&seq.length>1){
        const pseudo:AcademyPuzzle={id:currentReview.id,source:'academy',title:currentReview.prompt,fen:currentReview.fen,solutionMovesUci:seq,rating:0,themes:[],skill:currentReview.skill,hint:'',explanation:currentReview.explanation,acceptAnyMateInOne:currentReview.acceptAnyMateInOne};
        const out=puzzleStep(pseudo,activeFen,solutionIndex,played.uci);
        if(!out)return;
        if(out.correct&&!out.done){
          setSolutionIndex(out.index);setReplyPending(true);replyTimer.current=setTimeout(()=>{replyTimer.current=null;setDisplayFenOverride(out.fen);setLastMove({from:out.lastMove.from,to:out.lastMove.to});setReplyPending(false);},animationsEnabled?320:120);return;
        }
        finishReview(out.correct&&out.done,currentReview);return;
      }
      const ok=[currentReview.solutionUci,...(currentReview.alternativeUcis??[])].includes(played.uci)||(currentReview.acceptAnyMateInOne||isMoveMateInOne(currentReview.fen,currentReview.solutionUci))&&isMoveMateInOne(currentReview.fen,played.uci);
      finishReview(ok,currentReview);return;
    }

    if (!currentPuzzle) return;
    try{
      const outcome=puzzleStep(currentPuzzle,activeFen,solutionIndex,played.uci);
      if(!outcome)return;
      if(outcome.correct&&!outcome.done){
        setSolutionIndex(outcome.index);setShowHint(false);playSound('move',soundEnabled);
        // Show the learner's move first; then animate the rival's reply.
        setReplyPending(true);
        replyTimer.current=setTimeout(()=>{
          replyTimer.current=null;
          setDisplayFenOverride(outcome.fen);setLastMove({from:outcome.lastMove.from,to:outcome.lastMove.to});
          setReplyPending(false);playSound('move',soundEnabled);
        },animationsEnabled?320:120);
        return;
      }
      setDisplayFenOverride(outcome.fen);setLastMove({from:outcome.lastMove.from,to:outcome.lastMove.to});
      const ok=outcome.correct&&outcome.done;
      setFeedback({ok,text:ok?currentPuzzle.explanation:'No es la continuación exacta. Revisa la amenaza y vuelve a intentarlo.'});
      playSound(ok?'success':'error',soundEnabled);triggerHaptic(ok?20:[30,30],hapticsEnabled);
      if(!ok)setHadError(true);
      if(ok&&adaptiveIds.length&&!showHint&&!hadError)setAdaptiveCorrect(c=>c+1);
      onSolvePuzzle(currentPuzzle,ok,showHint||hadError);
    }catch{setFeedback({ok:false,text:'Este problema tiene una continuación inválida. Pasa al siguiente.'});}
  };

  function finishReview(ok:boolean,item:ReviewItemRecord){
    setReviewSnapshot(item);
    setFeedback({ok,text:(ok?'¡Excelente repaso! ':'Revisa la solución y vuelve a practicar en unos minutos. ')+item.explanation});
    playSound(ok?'success':'error',soundEnabled);triggerHaptic(ok?20:[30,30],hapticsEnabled);
    onCompleteReview(item,ok,showHint);
  }
  const beginAdaptive=()=>{
    setAdaptiveIds(choosePracticePuzzles(allPuzzles,learningFocus(skillStats,[]).skill,skillStats,solvedPuzzleIds).map(p=>p.id));setAdaptiveDone(false);setAdaptiveCorrect(0);setPuzzleIdx(0);setMode('puzzles');resetPositionState();
  };
  const handleNext = () => {
    if(mode==='puzzles'){
      if(adaptiveIds.length){if(puzzleIdx+1>=adaptiveIds.length)setAdaptiveDone(true);else setPuzzleIdx(i=>i+1);resetPositionState();return;}
      const seen=new Set([...visited,currentPuzzle?.id]);
      setVisited([...seen].filter((x):x is string=>Boolean(x)));
      const offset=Array.from({length:filteredPuzzles.length},(_,i)=>(puzzleIdx+i+1)%filteredPuzzles.length).find(i=>!seen.has(filteredPuzzles[i]?.id)&&!solvedPuzzleIds.includes(filteredPuzzles[i]?.id));
      if(offset!==undefined)setPuzzleIdx(offset);else setPuzzleIdx(i=>i+1);
    }else{setReviewSnapshot(null);setReviewIdx(0);}
    resetPositionState();
  };

  const turnText = orientation === 'w' ? 'Juegan blancas' : 'Juegan negras';

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1320px] space-y-2.5 overflow-x-clip px-3 py-2.5 sm:space-y-4 sm:px-6 lg:py-6">
      {/* Compact Header + Mode Switcher */}
      <div className="flex min-w-0 flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div className="sr-only sm:not-sr-only">
          <h1 className="font-display-serif text-2xl font-bold text-[#E6EBF5]">Entrenar</h1>
          <p className="mt-1 text-sm text-[#98A4BA]">
            Táctica, mate y repasos espaciados.
          </p>
        </div>

        <div className="grid w-full grid-cols-2 gap-1 rounded-xl bg-[#1B2332] p-1 sm:inline-flex sm:w-auto sm:items-center">
          <button
            type="button"
            onClick={() => {
              setMode('puzzles');setAdaptiveIds([]);setAdaptiveDone(false);setPuzzleIdx(0);setReviewSnapshot(null);
              resetPositionState();
            }}
            className={`min-h-[44px] min-w-0 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold tabular-nums transition sm:px-3.5 ${
              mode === 'puzzles' ? 'bg-[#D4AF37] text-[#10141D]' : 'text-[#98A4BA] hover:text-white'
            }`}
          >
            Problemas ({solvedPuzzleIds.length}/{allPuzzles.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('reviews');setAdaptiveIds([]);setAdaptiveDone(false);setReviewSnapshot(null);setReviewIdx(0);
              resetPositionState();
            }}
            className={`min-h-[44px] min-w-0 whitespace-nowrap rounded-lg px-2.5 text-xs font-semibold tabular-nums transition sm:px-3.5 ${
              mode === 'reviews' ? 'bg-[#D4AF37] text-[#10141D]' : 'text-[#98A4BA] hover:text-white'
            }`}
          >
            Repasos ({dueReviews.length})
          </button>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2 rounded-xl border border-[#7853BA]/30 bg-[#7853BA]/10 p-2.5"><div className="min-w-0"><p className="text-sm font-semibold text-[#E6EBF5]">{adaptiveIds.length?`Sesión de dominio · ${Math.min(puzzleIdx+1,adaptiveIds.length)}/${adaptiveIds.length}`:'Práctica adaptativa'}</p><p className="text-xs text-[#B9B1D5]">{adaptiveIds.length?'Resuelve sin pistas y revisa tus errores.':'5 posiciones seleccionadas según tus habilidades.'}</p></div><button onClick={beginAdaptive} className="min-h-[44px] shrink-0 rounded-lg border border-[#B497EE]/40 px-3 text-xs font-semibold text-[#D6CDF5]">{adaptiveIds.length?'Nueva sesión':'Empezar'}</button></div>
      {/* Single-row Filter Strip + actionable Weakness Shortcut */}
      {mode === 'puzzles' && !adaptiveIds.length && <>
        <button type="button" aria-expanded={mobileFiltersOpen} onClick={()=>setMobileFiltersOpen(v=>!v)} className="compact-filter-toggle min-h-[36px] w-full items-center justify-between rounded-lg border border-white/10 bg-[#151B27] px-3 text-xs font-medium text-[#D4AF37]"><span>Filtros de entrenamiento</span><span>{mobileFiltersOpen?'Cerrar':'Abrir'}</span></button>
        <div data-open={mobileFiltersOpen} className="compact-mobile-filters grid grid-cols-2 gap-2 md:hidden">
          <select aria-label="Tema de problemas" value={filter} onChange={e=>{setFilter(e.target.value as ThemeFilter);setPuzzleIdx(0);resetPositionState();}} className="min-h-[44px] min-w-0 rounded-xl border border-white/10 bg-[#1B2332] px-2 text-xs text-[#E6EBF5] sm:text-sm">
            <option value="todos">Todos los temas</option><option value="mate">Mate</option><option value="tactica">Táctica</option><option value="defensa">Defensa</option><option value="final">Finales</option>
          </select>
          <select aria-label="Dificultad de problemas" value={difficulty} onChange={e=>{setDifficulty(e.target.value);setPuzzleIdx(0);resetPositionState();}} className="min-h-[44px] min-w-0 rounded-xl border border-white/10 bg-[#1B2332] px-2 text-xs text-[#E6EBF5] sm:text-sm">
            <option value="all">Todos los niveles</option><option value="easy">Menos de 800</option><option value="medium">800–1199</option><option value="hard">1200 o más</option>
          </select>
        </div>
        <div className="hidden flex-wrap items-center gap-2 rounded-xl border border-white/8 bg-[#151B27] p-2 md:flex">
          {([
            ['todos', 'Todos'],
            ['mate', 'Mate'],
            ['tactica', 'Táctica'],
            ['defensa', 'Defensa'],
            ['final', 'Finales'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setFilter(key);
                setPuzzleIdx(0);
                resetPositionState();
              }}
              className={`min-h-[42px] shrink-0 whitespace-nowrap rounded-lg border px-3 text-xs font-medium transition ${
                filter === key
                  ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#E6EBF5]'
                  : 'border-white/10 bg-[#1B2332] text-[#98A4BA] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
          <select aria-label="Dificultad de problemas" value={difficulty} onChange={e=>{setDifficulty(e.target.value);setPuzzleIdx(0);resetPositionState();}} className="min-h-[42px] shrink-0 rounded-lg border border-white/10 bg-[#1B2332] px-2 text-xs text-[#E6EBF5]"><option value="all">Todos los niveles</option><option value="easy">Menos de 800</option><option value="medium">800–1199</option><option value="hard">1200 o más</option></select>
          <span className="shrink-0 text-xs text-[#98A4BA]">{externalPuzzles.length} Lichess · {filteredPuzzles.length} disponibles</span>
        </div>
      </>}

      {adaptiveDone?<div className="rounded-2xl border border-[#35C98A]/30 bg-[#1B2332] p-6"><h2 className="text-xl font-semibold">Sesión terminada</h2><p className="mt-2 text-sm">{adaptiveCorrect}/{adaptiveIds.length} resueltos sin ayuda. Los errores o pistas se convierten en repasos.</p><button onClick={beginAdaptive} className="mt-4 min-h-[44px] rounded-xl bg-[#D4AF37] px-4 text-sm font-semibold text-[#10141D]">Nueva sesión</button></div>:mode==='puzzles'&&!currentPuzzle?<div className="rounded-2xl border border-white/10 bg-[#1B2332] p-5 text-center"><h2 className="text-lg font-semibold">No hay problemas para esta combinación</h2><p className="mt-2 text-sm text-[#B0BBD0]">Prueba otro tema o rango de dificultad.</p><button onClick={()=>{setDifficulty('all');setFilter('todos');setPuzzleIdx(0);resetPositionState();}} className="mt-4 min-h-[44px] rounded-xl bg-[#D4AF37] px-5 font-semibold text-[#10141D]">Ver todos los problemas</button></div>:mode === 'reviews' && dueReviews.length === 0 && !reviewSnapshot ? (
        <div className="rounded-2xl border border-[#35C98A]/30 bg-[#1B2332] p-8 text-center">
          <CalendarClock className="mx-auto h-10 w-10 text-[#35C98A]" />
          <h2 className="mt-3 text-lg font-semibold text-[#E6EBF5]">Todo al día</h2>
          <p className="mt-1 text-sm text-[#98A4BA]">
            No tienes repasos disponibles ahora. Tus errores, pistas y jugadas críticas aparecen aquí.
          </p>
        </div>
      ) : (
        <div className="chess-workbench">
          {/* Mobile 1-line turn/status bar above the board */}
          <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-2 gap-y-1 px-0.5 text-sm md:hidden">
            <span className="min-w-0 break-words font-semibold text-[#E6EBF5]">
              {mode === 'puzzles' && currentPuzzle
                ? localizeNotationTextEs(currentPuzzle.title)
                : currentReview
                  ? SKILL_LABELS[currentReview.skill]
                  : ''}
            </span>
            <span className="flex min-w-0 flex-wrap items-center gap-1.5 text-xs tabular-nums text-[#D4AF37]">
              {mode === 'puzzles' && currentPuzzle && (
                <CheckCircle2 className={`h-3.5 w-3.5 text-[#35C98A] ${solvedPuzzleIds.includes(currentPuzzle.id)?'':'invisible'}`} />
              )}
              {mode === 'puzzles' && currentPuzzle
                ? `${SKILL_LABELS[currentPuzzle.skill]} · ~${currentPuzzle.rating}`
                : turnText}
            </span>
            {mode==='puzzles'&&currentPuzzle?.sourceUrl&&<a href={currentPuzzle.sourceUrl} target="_blank" rel="noreferrer" className="text-xs text-[#D4AF37] underline">Lichess</a>}
          </div>

          <p className={`${mode==='puzzles'?'compact-puzzle-prompt':''} rounded-xl border border-white/10 bg-[#1B2332] px-3 py-2 text-sm leading-relaxed text-[#E6EBF5] md:hidden`}>{mode==='reviews'&&currentReview?localizeNotationTextEs(currentReview.prompt):'Encuentra la mejor jugada.'}</p>
          {/* The board fills the usable width. Content scrolls rather than shrinking squares. */}
          <div className="chess-board-column">
            <ChessBoard
              fen={activeFen}
              orientation={orientation}
              allowedColor={orientation}
              interactive={!feedback&&!replyPending&&Boolean(mode==='reviews'?currentReview:currentPuzzle)&&!(mode==='reviews'&&currentReview?.choices?.length)}
              selectionMode={mode==='reviews'&&Boolean(currentReview?.targetSquares?.length)}
              selectedSquares={reviewSquares}
              onToggleSquare={sq=>setReviewSquares(s=>s.includes(sq)?s.filter(x=>x!==sq):[...s,sq])}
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
                <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#98A4BA]">
                  <span className="text-[#D4AF37]">{SKILL_LABELS[currentPuzzle.skill]}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono tabular-nums">~{currentPuzzle.rating}</span>
                  <span aria-hidden="true">·</span>
                  <span>{currentPuzzle.source === 'lichess' ? 'Lichess CC0' : 'Academia'}</span>
                  {currentPuzzle.sourceUrl&&<a href={currentPuzzle.sourceUrl} target="_blank" rel="noreferrer" className="text-[#D4AF37] underline">Partida original</a>}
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
                <h2 className="mt-1 text-xl font-bold text-[#E6EBF5]">
                  {localizeNotationTextEs(currentPuzzle.title)}
                </h2>
              </div>
            )}

            {mode === 'reviews' && currentReview && (
              <div className="hidden md:block">
                <div className="text-xs text-[#D4AF37]">
                  Repaso espaciado · {currentReview.intervalDays?`Intervalo: ${currentReview.intervalDays} días`:'Repaso reciente'}
                </div>
                <h2 className="mt-1 text-xl font-bold text-[#E6EBF5]">
                  {SKILL_LABELS[currentReview.skill]}
                </h2>
              </div>
            )}

            {/* Mobile compact prompt / feedback strip (zero scroll) */}
            <div
              className={`${!feedback&&!showHint?'hidden':''} rounded-xl border px-3 py-3 text-sm leading-relaxed md:hidden ${
                feedback
                  ? feedback.ok
                    ? 'border-[#35C98A]/40 bg-[#35C98A]/10 text-[#E6EBF5]'
                    : 'border-[#EF4444]/40 bg-[#EF4444]/10 text-[#E6EBF5]'
                  : 'border-white/10 bg-[#1B2332] text-[#E6EBF5]/90'
              }`}
            >
              {localizeNotationTextEs(
                feedback
                  ? feedback.text
                  : showHint && mode === 'puzzles' && currentPuzzle
                    ? `Pista: ${currentPuzzle.hint}`
                    : mode === 'reviews' && currentReview
                      ? currentReview.prompt
                      : `${turnText} · ${solutionIndex>0?'Continúa la combinación.':'Encuentra la mejor jugada.'}`,
              )}
            </div>

            {/* Rich MentorCard on tablet/desktop */}
            <div className="hidden md:block">
              <MentorCard
                mentorId="aelyra"
                mood={feedback ? (feedback.ok ? 'happy' : 'warning') : 'thinking'}
                message={localizeNotationTextEs(
                  feedback
                    ? feedback.text
                    : showHint && mode === 'puzzles' && currentPuzzle
                      ? `Pista: ${currentPuzzle.hint}`
                      : mode === 'reviews' && currentReview
                        ? currentReview.prompt
                        : `${turnText}. ${solutionIndex>0?'Continúa la combinación.':'Encuentra la mejor jugada táctica en el tablero.'}`,
                )}
              />
            </div>

            {mode==='reviews'&&currentReview&&!feedback&&currentReview.targetSquares?.length?<button onClick={()=>finishReview(reviewSquares.length===currentReview.targetSquares!.length&&currentReview.targetSquares!.every(s=>reviewSquares.includes(s)),currentReview)} disabled={!reviewSquares.length} className="min-h-[44px] rounded-xl bg-[#35C98A] px-4 text-sm font-semibold text-[#10141D] disabled:opacity-45">Comprobar selección</button>:null}
            {mode==='reviews'&&currentReview&&!feedback&&currentReview.choices?.length?<div className="space-y-2">{currentReview.choices.map(ch=><button key={ch.id} onClick={()=>finishReview(ch.isCorrect,currentReview)} className="min-h-[44px] w-full rounded-xl border border-white/15 bg-[#1B2332] p-3 text-left text-sm">{localizeNotationTextEs(ch.label)}</button>)}</div>:null}
            {replyPending&&<div role="status" className="rounded-lg border border-[#D4AF37]/20 bg-[#D4AF37]/8 p-3 text-sm text-[#D4AF37]">Respuesta del rival…</div>}
            {/* Primary Action Row */}
            <div className="flex gap-2">
              {!feedback && !replyPending && mode === 'puzzles' && (
                <button
                  type="button"
                  onClick={() => {setShowHint(true);setHadError(true);}}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#7853BA]/50 bg-[#7853BA]/15 px-4 text-sm font-medium text-[#E6EBF5]"
                >
                  <Lightbulb className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                  <span>{showHint ? 'Pista visible' : 'Ver pista'}</span>
                </button>
              )}

              {feedback && !feedback.ok && mode==='puzzles' && (
                <button
                  type="button"
                  onClick={()=>resetPositionState(true)}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 text-sm font-semibold text-[#10141D]"
                >
                  <RotateCcw className="h-4 w-4 shrink-0" />
                  Reintentar
                </button>
              )}

              {feedback && (
                <button
                  type="button"
                  onClick={handleNext}
                  className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#35C98A] px-4 text-sm font-semibold text-[#10141D]"
                >
                  Siguiente
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
              )}
            </div>
            {weakestSkill&&!replyPending&&mode==='puzzles'&&!adaptiveIds.length&&<button onClick={()=>{setFilter(skillToFilter(weakestSkill.skill));setPuzzleIdx(0);resetPositionState();}} className="flex min-h-[44px] items-center gap-2 rounded-xl border border-[#7853BA]/30 bg-[#7853BA]/10 px-3 text-left text-xs text-[#D6CDF5]"><Target className="h-4 w-4 shrink-0"/>Reforzar: {SKILL_LABELS[weakestSkill.skill]} ({weakestSkill.masteryScore}%)</button>}
          </div>
        </div>
      )}
    </div>
  );
};
