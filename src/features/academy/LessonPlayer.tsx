import React, {useEffect, useMemo, useRef, useState} from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Award,
  CheckCircle2,
  Lightbulb,
  RotateCcw,
} from 'lucide-react';
import {ChessBoard} from '../../components/chess/ChessBoard.tsx';
import {MentorCard} from '../../components/mentors/MentorCard.tsx';
import {pickMentorLine} from '../../components/mentors/mentorData.ts';
import {Chess} from 'chess.js';
import {strategicFacts} from '../../services/strategy.ts';
import {legalLine,explainReply, type EvidenceQuality} from '../../services/learning.ts';
import {playSound, triggerHaptic} from '../../services/audio.ts';
import {
  localizeNotationTextEs,
  normalizeMoveToUci,
  isMoveMateInOne,
  tryPlayMove,
} from '../../services/chessRules.ts';
import type {
  BoardArrow,
  BoardThemeDefinition,
  LessonDefinition,
  LessonExercise,
  LessonMachineState,
  MentorMood,
  SquareHighlight,
} from '../../types/index.ts';

interface LessonPlayerProps {
  lesson: LessonDefinition;
  initialExerciseIndex?: number;
  initialProgress?: {correctCount:number;errorCount:number;hintsUsed:number;independentCount?:number;currentHadError?:boolean;currentHintLevel?:number};
  previouslyCompleted?:boolean;
  boardTheme: BoardThemeDefinition;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  animationsEnabled: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  onExit: () => void;
  onProgressTick: (payload: {
    lessonId: string;
    exerciseIndex: number;
    correctCount: number;
    errorCount: number;
    hintsUsed: number; independentCount?:number; currentHadError?:boolean; currentHintLevel?:number;
  }) => void;
  onRecordAttempt:(payload:{skill:LessonDefinition['skill'];wasCorrect:boolean;exercise:LessonExercise;quality:EvidenceQuality})=>void;
  onComplete: (result: {
    lesson: LessonDefinition;
    accuracy: number;
    hintsUsed: number;
    passed:boolean;
  }) => void;
}

export const LessonPlayer: React.FC<LessonPlayerProps> = ({
  lesson,
  initialExerciseIndex = 0,
  initialProgress,
  previouslyCompleted=false,
  boardTheme,
  showCoordinates,
  showLegalMoves,
  animationsEnabled,
  soundEnabled,
  hapticsEnabled,
  onExit,
  onProgressTick,
  onRecordAttempt,
  onComplete,
}) => {
  const [machineState, setMachineState] = useState<LessonMachineState>(
    initialProgress || initialExerciseIndex > 0 ? 'AWAITING_INPUT' : 'INTRO',
  );
  const [exerciseIndex, setExerciseIndex] = useState(
    Math.min(initialExerciseIndex, lesson.exercises.length - 1),
  );
  const [hintLevel, setHintLevel] = useState(initialProgress?.currentHintLevel??0);
  const [currentHadError,setCurrentHadError]=useState(initialProgress?.currentHadError??false);
  const [independentCount,setIndependentCount]=useState(initialProgress?.independentCount??0);
  const [sequenceIndex,setSequenceIndex]=useState(0);
  const [sequenceHint,setSequenceHint]=useState(0);
  const [demoStep,setDemoStep]=useState(0);
  const [playedContext,setPlayedContext]=useState<{fen:string;uci:string}|null>(null);
  const [showReason,setShowReason]=useState(false);
  const replyTimer=useRef<ReturnType<typeof setTimeout>|null>(null);
  const [demo,setDemo]=useState(false);
  const firstRender=useRef(true);
  useEffect(()=>()=>{if(replyTimer.current)clearTimeout(replyTimer.current);},[]);
  const [displayFen, setDisplayFen] = useState(lesson.exercises[Math.min(initialExerciseIndex, lesson.exercises.length - 1)].fen);
  const [lastMove, setLastMove] = useState<{from: string; to: string} | null>(null);
  const [selectedSquares, setSelectedSquares] = useState<string[]>([]);
  const [correctCount, setCorrectCount] = useState(initialProgress?.correctCount??0);
  const [errorCount, setErrorCount] = useState(initialProgress?.errorCount??0);
  const [totalHintsUsed, setTotalHintsUsed] = useState(initialProgress?.hintsUsed??0);
  const [answeredCurrentCorrectly, setAnsweredCurrentCorrectly] = useState(false);
  const [currentMessage, setCurrentMessage] = useState('');
  const [mentorMood, setMentorMood] = useState<MentorMood>('neutral');

  const exercise = lesson.exercises[exerciseIndex];
  const currentHint=sequenceIndex>0?sequenceHint:hintLevel;
  const mateGoal=exercise.sequence?.goal==='checkmate';
  const revealed=Boolean(exercise.arrows?.some(a=>exercise.solutions.some(u=>normalizeMoveToUci(exercise.fen,u)?.startsWith(a.from+a.to)))||exercise.targetSquares?.length&&exercise.targetSquares.every(s=>exercise.highlights?.some(h=>h.square===s)));
  const demoMoves=exercise.sequence?exercise.sequence.playerMoves.flatMap((move,i)=>[move,...(exercise.sequence!.opponentReplies[i]?[exercise.sequence!.opponentReplies[i]]:[])]):exercise.solutions.slice(0,1);
  const demoLine=legalLine(exercise.fen,demoMoves,20);
  const demoPosition=demoStep?demoLine[demoStep-1]:undefined;
  const facts=playedContext?strategicFacts(playedContext.fen,playedContext.uci):[];


  useEffect(() => {
    setDisplayFen(exercise.fen);
    setLastMove(null);
    setSelectedSquares([]);
    if(!firstRender.current){setHintLevel(0);setCurrentHadError(false);}
    firstRender.current=false;setSequenceIndex(0);setSequenceHint(0);setDemoStep(0);setPlayedContext(null);setShowReason(false);
    setAnsweredCurrentCorrectly(false);
    setCurrentMessage(exercise.prompt);
    setMentorMood('thinking');
  }, [exercise]);

  useEffect(() => {
    if (machineState === 'AWAITING_INPUT' || machineState === 'FEEDBACK_ERROR') {
      onProgressTick({
        lessonId: lesson.id,
        exerciseIndex,
        correctCount,
        errorCount,
        hintsUsed: totalHintsUsed, independentCount, currentHadError,currentHintLevel:hintLevel,
      });
    }
  }, [exerciseIndex, correctCount, errorCount, totalHintsUsed, machineState, lesson.id, onProgressTick,independentCount,currentHadError,hintLevel]);

  const activeHighlights = useMemo<SquareHighlight[]>(() => {
    const list: SquareHighlight[] = [...(exercise.highlights ?? [])];
    if (sequenceIndex===0 && hintLevel >= 3 && exercise.hintPieceSquare) {
      list.push({square: exercise.hintPieceSquare, color: 'violet'});
    }else if(sequenceIndex>0&&sequenceHint>=3&&exercise.sequence){
      list.push({square:exercise.sequence.playerMoves[sequenceIndex].slice(0,2),color:'violet'});
    }
    return list;
  }, [exercise, hintLevel,sequenceIndex,sequenceHint]);

  const activeArrows = useMemo<BoardArrow[]>(() => {
    const list: BoardArrow[] = [...(exercise.arrows ?? [])];
    if (sequenceIndex===0 && hintLevel >= 4 && exercise.hintArrow) {
      list.push(exercise.hintArrow);
    }else if(sequenceIndex>0&&sequenceHint>=4&&exercise.sequence){
      const uci=exercise.sequence.playerMoves[sequenceIndex];
      list.push({from:uci.slice(0,2),to:uci.slice(2,4),color:'gold'});
    }
    return list;
  }, [exercise, hintLevel,sequenceIndex,sequenceHint]);

  const handleSuccess = (customMessage?: string) => {
    setMachineState('FEEDBACK_CORRECT');
    setMentorMood('happy');
    setCurrentMessage(
      customMessage ??
        `${pickMentorLine(lesson.mentorId, 'praiseLines', exerciseIndex)} ${exercise.successExplanation}`,
    );
    if (!answeredCurrentCorrectly) {
      setCorrectCount((c) => c + 1);
      if(!currentHadError&&hintLevel===0&&!revealed)setIndependentCount(c=>c+1);
      setAnsweredCurrentCorrectly(true);
    }
    playSound('success', soundEnabled);
    triggerHaptic(20, hapticsEnabled);
    onRecordAttempt({skill:lesson.skill,wasCorrect:true,exercise,quality:currentHadError||hintLevel>0||revealed?0.5:1});
  };

  const handleWrong = (customMessage?: string) => {
    setMachineState('FEEDBACK_ERROR');
    setMentorMood('warning');
    setCurrentMessage(
      customMessage ??
        `${pickMentorLine(lesson.mentorId, 'mistakeLines', errorCount)} ${exercise.errorExplanation}`,
    );
    setErrorCount((e) => e + 1);
    setCurrentHadError(true);
    playSound('error', soundEnabled);
    triggerHaptic([30, 40, 30], hapticsEnabled);
    onRecordAttempt({skill:lesson.skill,wasCorrect:false,exercise,quality:0});
  };

  const handleBoardMove = (move: {from: string; to: string; promotion?: string}) => {
    if (machineState !== 'AWAITING_INPUT') return;
    const played = tryPlayMove(displayFen, move);
    if (!played) return;
    setPlayedContext({fen:displayFen,uci:played.uci});setShowReason(false);

    if(exercise.sequence){
      const expected=normalizeMoveToUci(displayFen,exercise.sequence.playerMoves[sequenceIndex]??'');
      setDisplayFen(played.nextFen);setLastMove({from:played.move.from,to:played.move.to});
      if(played.uci!==expected&&!(mateGoal&&sequenceIndex===exercise.sequence.playerMoves.length-1&&isMoveMateInOne(displayFen,played.uci))){
        handleWrong(sequenceIndex>0?'La respuesta del rival ya está en el tablero. Revisa la continuación de esta variante y vuelve a intentarlo.':undefined);return;
      }
      if(sequenceIndex===exercise.sequence.playerMoves.length-1){handleSuccess();return;}
      const reply=tryPlayMove(played.nextFen,exercise.sequence.opponentReplies[sequenceIndex]);
      if(!reply){handleWrong('No se pudo verificar esta variante.');return;}
      setMachineState('OPPONENT_REPLY');setCurrentMessage('Observa la respuesta del adversario en esta variante.');
      replyTimer.current=setTimeout(()=>{replyTimer.current=null;setDisplayFen(reply.nextFen);setLastMove({from:reply.move.from,to:reply.move.to});setSequenceIndex(i=>i+1);setSequenceHint(0);setMachineState('AWAITING_INPUT');setCurrentMessage(mateGoal?'Completa el jaque mate en esta variante.':'El rival ha respondido. Encuentra la siguiente jugada de la variante.');},animationsEnabled?400:100);
      return;
    }
    const acceptedSet = new Set(
      [...exercise.solutions, ...(exercise.acceptableAlternatives ?? [])]
        .map((m) => normalizeMoveToUci(exercise.fen, m))
        .filter((x): x is string => Boolean(x)),
    );

    setDisplayFen(played.nextFen);
    setLastMove({from: move.from, to: move.to});

    if (acceptedSet.has(played.uci) || (exercise.type==='checkmate'&&isMoveMateInOne(exercise.fen,played.uci))) {
      handleSuccess();
    } else {
      const c=new Chess(played.nextFen);
      const punishment=c.moves({verbose:true}).find(m=>m.san.endsWith('#'))??c.moves({verbose:true}).find(m=>m.to===played.move.to&&m.captured&&m.captured!=='p');
      const concrete=punishment?explainReply(played.nextFen,[punishment.from+punishment.to+(punishment.promotion??'')])?.replace('La respuesta del motor es','Una respuesta legal es')?.replace('La respuesta principal del motor es','Una respuesta legal es'):null;
      handleWrong([exercise.commonMistakeMove&&normalizeMoveToUci(exercise.fen,exercise.commonMistakeMove)===played.uci?exercise.commonMistakeFeedback:exercise.errorExplanation,concrete].filter(Boolean).join(' '));
    }
  };

  const handleToggleSquare = (square: string) => {
    if (machineState !== 'AWAITING_INPUT') return;
    setSelectedSquares((prev) =>
      prev.includes(square) ? prev.filter((s) => s !== square) : [...prev, square],
    );
  };

  const handleVerifySelection = () => {
    const targets = new Set(exercise.targetSquares ?? []);
    const chosen = new Set(selectedSquares);
    const exactMatch =
      targets.size === chosen.size && [...targets].every((sq) => chosen.has(sq));
    if (exactMatch) {
      handleSuccess();
    } else {
      handleWrong();
    }
  };

  const handleChoice = (choiceId: string) => {
    if (machineState !== 'AWAITING_INPUT' || !exercise.choices) return;
    const picked = exercise.choices.find((c) => c.id === choiceId);
    if (!picked) return;
    if (picked.moveUci) {
      const played = tryPlayMove(exercise.fen, picked.moveUci);
      if (played) {
        setPlayedContext({fen:exercise.fen,uci:played.uci});setShowReason(false);
        setDisplayFen(played.nextFen);
        setLastMove({from: played.move.from, to: played.move.to});
      }
    }
    if (picked.isCorrect) handleSuccess(picked.feedback);
    else handleWrong(picked.feedback);
  };

  const handleRetryPosition = () => {
    setDisplayFen(exercise.fen);
    setLastMove(null);
    setSelectedSquares([]);setSequenceIndex(0);setSequenceHint(0);setPlayedContext(null);setShowReason(false);
    setMachineState('AWAITING_INPUT');
    setMentorMood('thinking');
    setCurrentMessage(exercise.prompt);
  };

  const handleNextHint = () => {
    if(currentHint>=5)return;
    const next=currentHint+1;
    setHintLevel(h=>Math.max(h,next));
    if(sequenceIndex>0)setSequenceHint(next);
    setTotalHintsUsed(h=>h+1);setMentorMood('neutral');
    if(sequenceIndex>0&&exercise.sequence){
      const expected=exercise.sequence.playerMoves[sequenceIndex],played=tryPlayMove(displayFen,expected);
      const hints=['Revisa la nueva posición y las amenazas del rival.','Busca cómo continuar el motivo que acabas de iniciar.','La pieza está en '+expected.slice(0,2)+'.','Busca la casilla '+expected.slice(2,4)+'.','Una continuación es '+(played?played.move.san:expected)+'.'];
      setCurrentMessage('Pista '+next+'/5: '+hints[next-1]);
    }else setCurrentMessage(`Pista ${next}/5: ${exercise.hints[next-1]}`);
  };

  const handleAdvance = () => {
    if (exerciseIndex + 1 >= lesson.exercises.length) {
      const accuracy = Math.round(independentCount/lesson.exercises.length*100);
      setMachineState('SUMMARY');
      playSound('victory', soundEnabled);
      onComplete({lesson, accuracy: Math.min(100, accuracy), hintsUsed: totalHintsUsed,passed:correctCount>=Math.ceil(lesson.exercises.length*.8)});
    } else {
      setExerciseIndex((i) => i + 1);
      setMachineState('AWAITING_INPUT');
    }
  };

  const accuracyDisplay = Math.min(
    100,
    Math.round((independentCount / Math.max(1, lesson.exercises.length)) * 100),
  );

  const passed=correctCount>=Math.ceil(lesson.exercises.length*.8);
  const isPracticeActive = machineState !== 'INTRO' && machineState !== 'SUMMARY';

  return (
    <div
      className={`mx-auto w-full min-w-0 max-w-[1320px] overflow-x-clip px-3 sm:px-6 ${
        isPracticeActive
          ? 'flex min-h-[100dvh] flex-col pt-[max(0.5rem,env(safe-area-inset-top))] pb-[max(0.9rem,env(safe-area-inset-bottom))] md:block md:min-h-0 md:py-5'
          : 'py-3 sm:py-4'
      }`}
    >
      {/* Top progress header */}
      <div className="mb-2 flex shrink-0 items-center justify-between gap-2.5 sm:mb-4 sm:gap-3">
        <button
          type="button"
          onClick={onExit}
          className="inline-flex min-h-[38px] items-center gap-1.5 whitespace-nowrap rounded-lg border border-white/10 bg-[#1B2332] px-2.5 text-xs font-medium text-[#E6EBF5] hover:border-[#D4AF37]/40 sm:min-h-[40px] sm:px-3"
        >
          <ArrowLeft className="h-4 w-4 shrink-0" />
          <span>Salir</span>
        </button>

        <div className="min-w-0 flex-1 text-center">
          <div className="truncate text-xs text-[#D4AF37]">
            {localizeNotationTextEs(lesson.title)}
          </div>
          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#1B2332] sm:mt-1.5">
            <div
              className="h-full rounded-full bg-[#35C98A] transition-all duration-300"
              style={{
                width:
                  machineState === 'SUMMARY'
                    ? '100%'
                    : `${((exerciseIndex + (machineState === 'FEEDBACK_CORRECT' ? 1 : 0)) / lesson.exercises.length) * 100}%`,
              }}
            />
          </div>
        </div>

        <span className="shrink-0 font-mono text-xs tabular-nums text-[#98A4BA]">
          {machineState === 'SUMMARY'
            ? `${lesson.exercises.length}/${lesson.exercises.length}`
            : `${exerciseIndex + 1}/${lesson.exercises.length}`}
        </span>
      </div>

      {/* INTRO */}
      {machineState === 'INTRO' && (
        <div className="mx-auto max-w-2xl rounded-2xl border border-[#D4AF37]/25 bg-[#1B2332] p-5 sm:p-7">
          <p className="text-xs font-medium text-[#D4AF37]">
            Lección interactiva · {lesson.exercises.length} posiciones verificadas
          </p>
          <h2 className="mt-1 text-2xl font-bold text-[#E6EBF5]">
            {localizeNotationTextEs(lesson.title)}
          </h2>
          <p className="mt-2 text-sm text-[#98A4BA]">
            {localizeNotationTextEs(lesson.subtitle)}
          </p>

          <div className="mt-4">
            <MentorCard
              mentorId={lesson.mentorId}
              mood="neutral"
              message={localizeNotationTextEs(lesson.conceptSummary)}
            />
          </div>

          <div className="mt-5">
            <h3 className="text-xs font-semibold text-[#98A4BA]">Objetivos de esta etapa</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-[#E6EBF5]/90">
              {lesson.objectives.map((obj) => (
                <li key={obj} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#35C98A]" />
                  <span>{obj}</span>
                </li>
              ))}
            </ul>
          </div>

          <button type="button" onClick={()=>{setDemo(v=>!v);setDemoStep(0);setCurrentHadError(true);}} className="mt-4 min-h-[44px] w-full rounded-xl border border-[#D4AF37]/30 text-sm text-[#D4AF37]">{demo?'Ocultar ejemplo':'Ver un ejemplo resuelto (opcional)'}</button>
          {demo&&<div className="mt-3 space-y-2"><ChessBoard fen={demoPosition?.fen??exercise.fen} orientation={exercise.orientation} allowedColor={exercise.orientation} interactive={false} lastMove={demoPosition?{from:demoPosition.from,to:demoPosition.to}:null} arrows={!demoStep&&exercise.hintArrow?[exercise.hintArrow]:[]} highlights={!demoStep?exercise.targetSquares?.map(square=>({square,color:'emerald' as const}))??(exercise.hintPieceSquare?[{square:exercise.hintPieceSquare,color:'emerald'}]:[]):[]} theme={boardTheme} showCoordinates={showCoordinates} showLegalMoves={false} animationsEnabled={animationsEnabled}/>{demoLine.length>0&&<div className="flex items-center justify-between gap-2"><button type="button" disabled={demoStep===0} onClick={()=>setDemoStep(i=>i-1)} className="min-h-[44px] rounded-lg border border-white/15 px-3 text-sm disabled:opacity-40">Anterior</button><span className="text-xs text-[#D4AF37]">{demoStep}/{demoLine.length} {demoPosition?.san}</span><button type="button" disabled={demoStep===demoLine.length} onClick={()=>setDemoStep(i=>i+1)} className="min-h-[44px] rounded-lg bg-[#D4AF37] px-3 text-sm text-[#10141D] disabled:opacity-40">Siguiente jugada</button></div>}<p className="text-sm text-[#E6EBF5]">{localizeNotationTextEs(exercise.successExplanation)}</p><p className="text-xs text-[#98A4BA]">Este ejemplo guiado no contará como un acierto independiente.</p></div>}
          <button
            type="button"
            onClick={() => setMachineState('AWAITING_INPUT')}
            className="mt-6 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 text-sm font-semibold text-[#10141D] hover:bg-[#E8C95F]"
          >
            Comenzar práctica en el tablero
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* ACTIVE PRACTICE — anchored board + self-scrolling guidance pane + pinned thumb actions on mobile */}
      {isPracticeActive && (
        <div className="chess-workbench flex-1">
          {/* The learner reads the challenge before touching the board on small screens. */}
          {<div className="rounded-xl border border-[#D4AF37]/20 bg-[#1B2332] p-3 text-sm leading-relaxed text-[#E6EBF5] md:hidden">
            <div className="mb-1 text-xs font-semibold text-[#D4AF37]">{localizeNotationTextEs(exercise.title)}</div>
            {sequenceIndex>0?'Completa el jaque mate.':localizeNotationTextEs(exercise.prompt)}
          </div>}
          {/* Always-visible board */}
          <div className="chess-board-column">
            <ChessBoard
              fen={displayFen}
              orientation={exercise.orientation}
              allowedColor={exercise.orientation}
              interactive={
                machineState === 'AWAITING_INPUT' &&
                exercise.type !== 'compare_moves' &&
                exercise.type !== 'choose_plan'
              }
              selectionMode={exercise.type === 'select_squares'}
              selectedSquares={selectedSquares}
              onToggleSquare={handleToggleSquare}
              onMove={handleBoardMove}
              lastMove={lastMove}
              arrows={activeArrows}
              highlights={activeHighlights}
              theme={boardTheme}
              showCoordinates={showCoordinates}
              showLegalMoves={showLegalMoves}
              animationsEnabled={animationsEnabled}
            />
          </div>

          {/* Right column on desktop / middle guidance + bottom action bar on mobile */}
          <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-2 md:gap-3.5">
            {/* Scrollable guidance area only if content exceeds remaining viewport height */}
            <div className="min-w-0 flex-1 space-y-3 md:space-y-3.5">
              <div className={machineState === 'AWAITING_INPUT' ? 'hidden md:block' : 'flex items-baseline justify-between gap-2 md:block'}>
                <div className="hidden text-xs text-[#D4AF37] md:block">
                  {localizeNotationTextEs(exercise.stageLabel)} · Posición {exerciseIndex + 1} de{' '}
                  {lesson.exercises.length}
                </div>
                <h3 className="break-words text-sm font-semibold text-[#E6EBF5] md:mt-0.5 md:text-lg">
                  {localizeNotationTextEs(exercise.title)}
                </h3>
                <span className="shrink-0 text-[11px] text-[#D4AF37] md:hidden">
                  {localizeNotationTextEs(exercise.stageLabel)}
                </span>
              </div>

              {revealed&&machineState==='AWAITING_INPUT'&&<p className="text-xs text-[#98A4BA]">Ejemplo señalizado: cuenta como práctica asistida.</p>}
              {/* Compact MentorCard on phones, full card on tablet/desktop */}
              <div className={machineState === 'AWAITING_INPUT' && hintLevel===0 && sequenceIndex===0 ? 'hidden' : 'md:hidden'}>
                <MentorCard
                  compact
                  mentorId={lesson.mentorId}
                  mood={mentorMood}
                  message={localizeNotationTextEs(currentMessage)}
                  principle={
                    machineState === 'FEEDBACK_CORRECT' || machineState === 'FEEDBACK_ERROR'
                      ? localizeNotationTextEs(exercise.principle)
                      : undefined
                  }
                />
              </div>
              <div className="hidden md:block">
                <MentorCard
                  mentorId={lesson.mentorId}
                  mood={mentorMood}
                  message={localizeNotationTextEs(currentMessage)}
                  principle={
                    machineState === 'FEEDBACK_CORRECT' || machineState === 'FEEDBACK_ERROR'
                      ? localizeNotationTextEs(exercise.principle)
                      : undefined
                  }
                />
              </div>

              {(machineState==='FEEDBACK_CORRECT'||machineState==='FEEDBACK_ERROR')&&playedContext&&facts.length>0&&<div className="rounded-xl border border-[#7853BA]/40 bg-[#151B27] p-3"><button type="button" aria-expanded={showReason} onClick={()=>setShowReason(v=>!v)} className="flex min-h-[40px] w-full items-center justify-between gap-2 text-left text-sm font-semibold text-[#D6CDF5]">¿Qué cambió con tu jugada?<span>{showReason?'−':'+'}</span></button>{showReason&&<><ul className="space-y-1.5 text-sm text-[#E6EBF5]/90">{facts.map(f=><li key={f}>{f}</li>)}</ul><p className="mt-2 text-xs text-[#98A4BA]">Estas observaciones son comprobables; la valoración completa también requiere calcular las respuestas.</p></>}</div>}
              {/* Choice buttons */}
              {(exercise.type === 'compare_moves' || exercise.type === 'choose_plan') &&
                exercise.choices &&
                machineState === 'AWAITING_INPUT' && (
                  <div className="space-y-1.5 md:space-y-2.5">
                    {exercise.choices.map((ch) => (
                      <button
                        key={ch.id}
                        type="button"
                        onClick={() => handleChoice(ch.id)}
                        className="min-h-[48px] w-full rounded-xl border border-white/15 bg-[#1B2332] px-3 py-3 text-left transition hover:border-[#D4AF37] md:p-3.5"
                      >
                        <div className="text-xs font-semibold text-[#E6EBF5] md:text-sm">
                          {localizeNotationTextEs(ch.label)}
                        </div>
                        <div className="mt-0.5 text-[11px] leading-snug text-[#98A4BA] md:text-xs">
                          {localizeNotationTextEs(ch.description)}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
            </div>

            {/* Pinned thumb-zone controls (always visible without scrolling!) */}
            <div className="lesson-actions shrink-0 space-y-2 rounded-xl border border-white/8 bg-[#151B27] p-2 md:p-3">
              {exercise.type === 'select_squares' && machineState === 'AWAITING_INPUT' && (
                <button
                  type="button"
                  disabled={selectedSquares.length === 0}
                  onClick={handleVerifySelection}
                  className="min-h-[44px] w-full break-words rounded-xl bg-[#35C98A] px-4 py-2 text-xs font-semibold leading-snug text-[#10141D] transition hover:brightness-105 disabled:opacity-40 sm:text-sm"
                >
                  Comprobar ({selectedSquares.map((s) => s.toUpperCase()).join(', ') || 'ninguna'})
                </button>
              )}

              <div className="flex gap-2">
                {machineState === 'AWAITING_INPUT' && (
                  <button
                    type="button"
                    onClick={handleNextHint}
                    disabled={currentHint >= 5}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl border border-[#7853BA]/50 bg-[#7853BA]/15 px-4 text-sm font-medium text-[#E6EBF5] transition hover:bg-[#7853BA]/25 disabled:opacity-40"
                  >
                    <Lightbulb className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                    <span>
                      {currentHint === 0
                        ? 'Pedir pista (1/5)'
                        : currentHint < 5
                          ? `Siguiente pista (${currentHint}/5)`
                          : 'Solución mostrada'}
                    </span>
                  </button>
                )}

                {machineState === 'FEEDBACK_ERROR' && (
                  <div className="grid w-full grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={handleRetryPosition}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-[#D4AF37] px-3 text-sm font-semibold text-[#10141D] hover:bg-[#E8C95F]"
                    >
                      <RotateCcw className="h-4 w-4 shrink-0" />
                      <span>Reintentar</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleAdvance}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-white/15 bg-[#1B2332] px-3 text-sm font-medium text-[#E6EBF5] hover:border-white/30"
                    >
                      <span>Continuar</span>
                      <ArrowRight className="h-4 w-4 shrink-0" />
                    </button>
                  </div>
                )}

                {machineState === 'FEEDBACK_CORRECT' && (
                  <button
                    type="button"
                    onClick={handleAdvance}
                    className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#35C98A] px-5 text-sm font-semibold text-[#10141D] hover:brightness-105"
                  >
                    <span>
                      {exerciseIndex + 1 >= lesson.exercises.length
                        ? 'Ver resumen'
                        : 'Siguiente posición'}
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* SUMMARY */}
      {machineState === 'SUMMARY' && (
        <div className="mx-auto max-w-xl rounded-2xl border border-[#35C98A]/35 bg-[#1B2332] p-6">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#35C98A]/15 text-[#35C98A]">
              <Award className="h-6 w-6" />
            </div>
            <div>
              <div className="text-xs text-[#35C98A]">{passed?'Lección completada':'Práctica realizada · sigue reforzando'}</div>
              <h2 className="text-xl font-bold text-[#E6EBF5]">
                {localizeNotationTextEs(lesson.title)}
              </h2>
            </div>
          </div>

          <div className="mt-5 grid min-w-0 grid-cols-3 gap-2 text-center sm:gap-3">
            <div className="min-w-0 overflow-hidden rounded-xl bg-[#151B27] p-2.5 sm:p-3">
              <div className="font-mono text-base font-bold tabular-nums text-[#D4AF37] sm:text-lg">
                +{passed&&!previouslyCompleted?lesson.xpReward:0}
              </div>
              <div className="text-[11px] text-[#98A4BA] sm:text-xs">XP</div>
            </div>
            <div className="min-w-0 overflow-hidden rounded-xl bg-[#151B27] p-2.5 sm:p-3">
              <div className="font-mono text-base font-bold tabular-nums text-[#35C98A] sm:text-lg">
                {accuracyDisplay}%
              </div>
              <div className="text-[11px] text-[#98A4BA] sm:text-xs">Sin ayuda</div>
            </div>
            <div className="min-w-0 overflow-hidden rounded-xl bg-[#151B27] p-2.5 sm:p-3">
              <div className="font-mono text-base font-bold tabular-nums text-[#B497EE] sm:text-lg">
                +{passed&&!previouslyCompleted?lesson.crystalReward:0}
              </div>
              <div className="text-[11px] text-[#98A4BA] sm:text-xs">Cristales</div>
            </div>
          </div>

          <p className="mt-4 text-sm text-[#98A4BA]">{correctCount}/{lesson.exercises.length} resueltos · {independentCount} sin ayuda. Los errores y aciertos con pistas quedan en Repasos.</p>
          <div className="mt-5">
            <h3 className="text-xs font-semibold text-[#D4AF37]">Lo que debes recordar</h3>
            <ul className="mt-2 space-y-1.5 text-sm text-[#E6EBF5]/90">
              {lesson.summaryTakeaways.map((t) => (
                <li key={t} className="flex items-start gap-2">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#35C98A]" />
                  <span>{localizeNotationTextEs(t)}</span>
                </li>
              ))}
            </ul>
          </div>

          <button
            type="button"
            onClick={onExit}
            className="mt-6 min-h-[48px] w-full rounded-xl bg-[#D4AF37] px-5 text-sm font-semibold text-[#10141D] hover:bg-[#E8C95F]"
          >
            Volver al camino de aprendizaje
          </button>
        </div>
      )}
    </div>
  );
};
