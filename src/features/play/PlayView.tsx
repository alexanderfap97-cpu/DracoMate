import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Flag,
  Handshake,
  Loader2,
  Play,
  RefreshCw,
  RotateCw,
  Swords,
} from 'lucide-react';
import {Chess} from 'chess.js';
import {positionCoach} from '../../services/positionCoach.ts';
import {explainReply} from '../../services/learning.ts';
import {BotAvatar} from '../../components/chess/BotAvatar.tsx';
import {ChessBoard} from '../../components/chess/ChessBoard.tsx';
import {MentorCard} from '../../components/mentors/MentorCard.tsx';
import {ACADEMY_BOTS} from '../../data/bots.ts';
import {GUIDED_GAMES} from '../../data/guidedGames.ts';
import {pickDialogue, selectBotMoveFromCandidates, shouldBotAcceptDraw, shouldBotResign} from '../../engine/botSelector.ts';
import {STOCKFISH_LEVELS,stockfishMode,stockfishId,stockfishLabel,stockfishPracticeProfile,thinkTimeMs,waitForThinkTime} from '../../engine/opponentDifficulty.ts';
import {stockfishClient} from '../../engine/stockfishClient.ts';
import {playSound, triggerHaptic} from '../../services/audio.ts';
import {
  buildPgnFromMoves,
  formatSanEs,
  getMaterialBalance,
  inspectGameStatus,
  localizeNotationTextEs,
  normalizeMoveToUci,
  tryPlayMove,
} from '../../services/chessRules.ts';
import type {
  ActiveGameRecord,
  BoardThemeDefinition,
  BotProfile,
  EngineStatus,
  GameMachineState,
  GuidedGame,
  LessonExercise,SkillKey,
  PieceColor,
  SavedGameRecord,
} from '../../types/index.ts';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

interface PlayViewProps {
  boardTheme: BoardThemeDefinition;
  showCoordinates: boolean;
  showLegalMoves: boolean;
  animationsEnabled: boolean;
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  activeGame: ActiveGameRecord | null;
  skillStats:import('../../types/index.ts').SkillProgress[];
  games:SavedGameRecord[];
  guidedCompletedIds:string[];
  onGuidedComplete:(id:string)=>void;
  onGuidedAttempt:(payload:{skill:SkillKey;wasCorrect:boolean;exercise:LessonExercise;quality:0|0.5|1})=>void;
  onSaveActiveGame: (game: ActiveGameRecord | null) => void;
  onFinishGame: (record: SavedGameRecord, playerWon: boolean) => void;
  onOpenAnalyze: (gameId: string) => void;
}

type PlayMode = 'bots' | 'stockfish' | 'guided';

const BOT_STYLE_LABELS: Record<string, string> = {
  impulsivo: 'Impulsivo',
  defensivo: 'Defensivo',
  tactico: 'Táctico',
  equilibrado: 'Equilibrado',
  posicional: 'Posicional',
  finales: 'Finales',
};

export const PlayView: React.FC<PlayViewProps> = ({
  boardTheme,
  showCoordinates,
  showLegalMoves,
  animationsEnabled,
  soundEnabled,
  hapticsEnabled,
  activeGame,
  skillStats,games,guidedCompletedIds,onGuidedComplete,onGuidedAttempt,
  onSaveActiveGame,
  onFinishGame,
  onOpenAnalyze,
}) => {
  const [mode, setMode] = useState<PlayMode>('bots');
  const [gameState, setGameState] = useState<GameMachineState>('SETUP');
  const [selectedBot, setSelectedBot] = useState<BotProfile>(ACADEMY_BOTS[1]);
  const [freeDepth, setFreeDepth] = useState(16);
  const [freeRating,setFreeRating]=useState(400);
  const [practiceToMate,setPracticeToMate]=useState(true);
  const [playerColor, setPlayerColor] = useState<PieceColor>('w');
  const [orientation, setOrientation] = useState<PieceColor>('w');
  const [fen, setFen] = useState(START_FEN);
  const [movesSan, setMovesSan] = useState<string[]>([]);
  const [lastMove, setLastMove] = useState<{from: string; to: string} | null>(null);
  const [opponentType, setOpponentType] = useState<'bot' | 'stockfish'>('bot');
  const [opponentName, setOpponentName] = useState('');
  const [opponentRating, setOpponentRating] = useState(400);
  const [dialogue, setDialogue] = useState('');
  const [coach,setCoach]=useState(true);
  const [coachFeedback,setCoachFeedback]=useState('');
  const suggestedBot=useMemo(()=>{
    const recent=games.filter(g=>g.opponentType==='bot'&&g.result!=='*');
    if(!recent.length)return ACADEMY_BOTS[0];
    const last=recent[0],index=ACADEMY_BOTS.findIndex(b=>b.id===last.opponentId);
    if(index<0)return ACADEMY_BOTS[0];
    const same=recent.filter(g=>g.opponentId===last.opponentId).slice(0,3);
    const wins=same.filter(g=>g.result===(g.playerColor==='w'?'1-0':'0-1')).length;
    const losses=same.filter(g=>g.result===(g.playerColor==='w'?'0-1':'1-0')).length;
    return ACADEMY_BOTS[Math.max(0,Math.min(ACADEMY_BOTS.length-1,index+(wins>=2?1:losses>=2?-1:0)))];
  },[games]);
  const [resultText, setResultText] = useState('');
  const [lastSavedGameId, setLastSavedGameId] = useState<string | null>(null);
  const [engineStatus, setEngineStatus] = useState<EngineStatus>(stockfishClient.getStatus());
  const [engineError, setEngineError] = useState<string | null>(null);

  // Guided game state
  const [activeGuided, setActiveGuided] = useState<GuidedGame | null>(null);
  const [guidedPly, setGuidedPly] = useState(0);
  const [guidedFen, setGuidedFen] = useState(START_FEN);
  const [guidedFeedback, setGuidedFeedback] = useState<{ok: boolean; text: string; principle?: string} | null>(null);
  const [guidedLastMove, setGuidedLastMove] = useState<{from: string; to: string} | null>(null);
  const [assistanceLevel, setAssistanceLevel] = useState<1 | 2 | 3 | 4>(1);
  const [showHintManual, setShowHintManual] = useState(false);
  const [guidedAlternative,setGuidedAlternative]=useState<{fen:string;move:{from:string;to:string};explanation:string}|null>(null);
  const [guidedHadError,setGuidedHadError]=useState(false);
  const [guidedIndependent,setGuidedIndependent]=useState(0);

  const thinkingRef = useRef(false);
  const turnAbort=useRef<AbortController|null>(null);
  const cancelTurn=()=>{turnAbort.current?.abort();turnAbort.current=null;thinkingRef.current=false;};
  useEffect(()=>()=>{turnAbort.current?.abort();thinkingRef.current=false;},[]);
  type GameContext={opponentType:'bot'|'stockfish';opponentId:string;opponentName:string;opponentRating:number;playerColor:PieceColor;depth:number;practiceToMate:boolean};
  const gameContext:GameContext={opponentType,opponentId:opponentType==='bot'?selectedBot.id:stockfishId(opponentRating),opponentName,opponentRating,playerColor,depth:freeDepth,practiceToMate};
  const savePosition=(ctx:GameContext,currentFen:string,currentMoves:string[])=>onSaveActiveGame({id:'current',opponentType:ctx.opponentType,opponentId:ctx.opponentId,opponentName:ctx.opponentName,opponentRating:ctx.opponentRating,stockfishDepth:ctx.depth,practiceToMate:ctx.practiceToMate,playerColor:ctx.playerColor,fen:currentFen,pgn:buildPgnFromMoves(currentMoves),movesSan:currentMoves,startedAt:activeGame?.startedAt??Date.now(),updatedAt:Date.now()});
  const botBadEvalStreakRef = useRef(0);

  useEffect(() => {
    const unsub = stockfishClient.subscribe(setEngineStatus);
    return () => {
      unsub();
    };
  }, []);

  const persistFinalGame = useCallback(
    (
      finalFen: string,
      finalMoves: string[],
      result: SavedGameRecord['result'],
      termination: string,
      ctx:GameContext=gameContext,
    ) => {
      const id = `game-${Date.now()}`;
      const record: SavedGameRecord = {
        id,
        createdAt: Date.now(),
        updatedAt: Date.now(),
        opponentType:ctx.opponentType,
        opponentId:ctx.opponentId,
        opponentName:ctx.opponentName,
        opponentRating:ctx.opponentRating,
        playerColor:ctx.playerColor,
        result,
        termination,
        pgn: buildPgnFromMoves(finalMoves, {
          White: ctx.playerColor === 'w' ? 'Jugador' : ctx.opponentName,
          Black: ctx.playerColor === 'b' ? 'Jugador' : ctx.opponentName,
          Result: result,
        }),
        movesSan: finalMoves,
        finalFen,
      };
      setLastSavedGameId(id);
      setResultText(termination);
      setGameState('GAME_OVER');
      onSaveActiveGame(null);
      const won =
        (ctx.playerColor === 'w' && result === '1-0') || (ctx.playerColor === 'b' && result === '0-1');
      if (won) playSound('victory', soundEnabled);
      onFinishGame(record, won);
    },
    [opponentName, opponentRating, opponentType, playerColor, selectedBot.id, freeDepth, practiceToMate, onSaveActiveGame, onFinishGame, soundEnabled],
  );

  const runEngineTurn = useCallback(
    async (currentFen: string, currentMoves: string[], activeBot: BotProfile | null, depth: number,ctx:GameContext=gameContext) => {
      if (thinkingRef.current) return;
      const status = inspectGameStatus(currentFen,buildPgnFromMoves(currentMoves));
      if (status.isGameOver) {
        persistFinalGame(currentFen, currentMoves, status.result, status.terminationEs,ctx);
        return;
      }

      thinkingRef.current = true;
      const abort=new AbortController();turnAbort.current=abort;
      savePosition(ctx,currentFen,currentMoves);
      setGameState('ENGINE_THINKING');
      setEngineError(null);

      try {
        const started=Date.now(),target=thinkTimeMs(currentFen,ctx.opponentRating);
        const practiceBot=activeBot??(ctx.opponentType==='stockfish'&&stockfishMode(ctx.opponentRating)==='practice'?stockfishPracticeProfile(ctx.opponentRating):null);
        const evals = await stockfishClient.analyze({
          fen: currentFen,
          depth: practiceBot ? practiceBot.searchDepth : depth,
          movetimeMs: practiceBot ? practiceBot.moveTimeMs : 1600,
          multiPv: practiceBot ? practiceBot.multiPvCount : 1,
          eloLimit:!practiceBot&&ctx.opponentType==='stockfish'&&stockfishMode(ctx.opponentRating)==='limited'?ctx.opponentRating:undefined,
          signal:abort.signal,
        });
        await waitForThinkTime(started,target,abort.signal);
        if(abort.signal.aborted||turnAbort.current!==abort)return;

        let chosenUci: string | null = null;
        let wasMistake = false;

        if (activeBot) {
          const topEval = evals[0] ?? null;
          const isBad =
            topEval !== null &&
            ((topEval.scoreCp !== null && topEval.scoreCp <= activeBot.resignThresholdCp) ||
              (topEval.mateIn !== null && topEval.mateIn < 0));
          botBadEvalStreakRef.current = isBad ? botBadEvalStreakRef.current + 1 : 0;

          if (!ctx.practiceToMate&&shouldBotResign(activeBot, topEval, botBadEvalStreakRef.current)) {
            setDialogue(pickDialogue(activeBot.dialogues.lose));
            persistFinalGame(
              currentFen,
              currentMoves,
              ctx.playerColor === 'w' ? '1-0' : '0-1',
              `${activeBot.name} abandonó la partida`,ctx,
            );
            return;
          }

        }
        if(practiceBot){
          const picked=selectBotMoveFromCandidates(currentFen,practiceBot,evals);
          chosenUci=picked?.uci??null;
          wasMistake=picked?.isIntentionalMistake??false;
        } else {
          chosenUci = evals[0]?.bestMoveUci ?? null;
        }

        if (!chosenUci) {
          throw new Error('Stockfish no devolvió un movimiento legal.');
        }

        const played = tryPlayMove(currentFen, chosenUci);
        if (!played) {
          throw new Error(`El motor devolvió un movimiento ilegal (${chosenUci}).`);
        }

        const nextMoves = [...currentMoves, played.move.san];
        setCoachFeedback('');
        setFen(played.nextFen);
        setMovesSan(nextMoves);
        setLastMove({from: played.move.from, to: played.move.to});

        if (played.move.san.includes('+')) {
          playSound('check', soundEnabled);
          if (activeBot) setDialogue(pickDialogue(activeBot.dialogues.check));
        } else if (played.move.captured) {
          playSound('capture', soundEnabled);
          if (activeBot) setDialogue(pickDialogue(activeBot.dialogues.capture));
        } else {
          playSound('move', soundEnabled);
          if (activeBot && wasMistake) setDialogue(pickDialogue(activeBot.dialogues.blunder));
        }

        const afterStatus = inspectGameStatus(played.nextFen, buildPgnFromMoves(nextMoves));
        if (afterStatus.isGameOver) {
          if (activeBot) {
            const botWon =
              (ctx.playerColor === 'w' && afterStatus.result === '0-1') ||
              (ctx.playerColor === 'b' && afterStatus.result === '1-0');
            setDialogue(pickDialogue(botWon ? activeBot.dialogues.win : activeBot.dialogues.lose));
          }
          persistFinalGame(played.nextFen, nextMoves, afterStatus.result, afterStatus.terminationEs,ctx);
        } else {
          setGameState('PLAYING');
          savePosition(ctx,played.nextFen,nextMoves);
        }
      } catch (err) {
        if(abort.signal.aborted||turnAbort.current!==abort)return;
        const msg = err instanceof Error ? err.message : 'Error al ejecutar Stockfish 19.';
        setEngineError(msg);
        setGameState('ENGINE_ERROR');
      } finally {
        if(turnAbort.current===abort){thinkingRef.current=false;turnAbort.current=null;}
      }
    },
    [onSaveActiveGame, persistFinalGame, playerColor, soundEnabled,opponentType,opponentName,opponentRating,selectedBot.id,freeDepth,practiceToMate,activeGame?.startedAt],
  );

  const startNewGame = (type: 'bot' | 'stockfish', bot?: BotProfile) => {
    cancelTurn();
    stockfishClient.newGame();
    botBadEvalStreakRef.current = 0;setCoachFeedback('');
    const chosenBot = bot ?? selectedBot;
    const selectedDepth=freeRating===0?20:16;
    const ctx:GameContext={opponentType:type,opponentId:type==='bot'?chosenBot.id:stockfishId(freeRating),opponentName:type==='bot'?chosenBot.name:stockfishLabel(freeRating),opponentRating:type==='bot'?chosenBot.estimatedRating:freeRating,playerColor,depth:selectedDepth,practiceToMate};
    setFreeDepth(selectedDepth);
    setSelectedBot(chosenBot);
    setOpponentType(type);
    setOpponentName(ctx.opponentName);
    setOpponentRating(ctx.opponentRating);
    setOrientation(playerColor);
    setFen(START_FEN);
    setMovesSan([]);
    setLastMove(null);
    setResultText('');
    setLastSavedGameId(null);
    setEngineError(null);
    setDialogue(
      type === 'bot'
        ? pickDialogue(chosenBot.dialogues.start)
        : 'Partida libre contra Stockfish 19 en este dispositivo.',
    );

    if (playerColor === 'b') {
      runEngineTurn(START_FEN, [], type === 'bot' ? chosenBot : null, selectedDepth,ctx);
    } else {
      savePosition(ctx,START_FEN,[]);setGameState('PLAYING');
    }
  };

  const resumeSavedGame = () => {
    if (!activeGame) return;
    cancelTurn();
    // Migrate legacy depth-only Stockfish games to a transparent practice level.
    const legacy=activeGame.opponentType==='stockfish'&&(!activeGame.opponentId||activeGame.opponentId==='stockfish-19');
    const rating=legacy?STOCKFISH_LEVELS[Math.min(5,Math.max(0,Math.floor((activeGame.stockfishDepth-1)/2)))]:activeGame.opponentRating;
    const ctx:GameContext={practiceToMate:activeGame.practiceToMate??true,opponentType:activeGame.opponentType,opponentId:activeGame.opponentType==='bot'?(activeGame.opponentId??ACADEMY_BOTS[0].id):stockfishId(rating),opponentName:legacy?stockfishLabel(rating):activeGame.opponentName,opponentRating:rating,playerColor:activeGame.playerColor,depth:activeGame.opponentType==='stockfish'?(rating===0?20:16):activeGame.stockfishDepth};
    const matchedBot =
      activeGame.opponentType === 'bot'
        ? ACADEMY_BOTS.find((b) => b.id === activeGame.opponentId) ?? ACADEMY_BOTS[0]
        : null;
    if (matchedBot) setSelectedBot(matchedBot);
    setOpponentType(activeGame.opponentType);
    setOpponentName(ctx.opponentName);
    setOpponentRating(ctx.opponentRating);
    setPracticeToMate(ctx.practiceToMate);
    if(ctx.opponentType==='stockfish')setFreeRating(ctx.opponentRating);
    setFreeDepth(ctx.depth);
    setPlayerColor(activeGame.playerColor);
    setOrientation(activeGame.playerColor);
    setCoachFeedback('');
    setFen(activeGame.fen);
    setMovesSan(activeGame.movesSan);
    setLastMove(null);
    setResultText('');
    setEngineError(null);
    setDialogue('Partida reanudada desde tu guardado local.');
    const st = inspectGameStatus(activeGame.fen);
    if (st.turn !== activeGame.playerColor && !st.isGameOver) {
      runEngineTurn(activeGame.fen, activeGame.movesSan, matchedBot, ctx.depth,ctx);
    } else {
      setGameState('PLAYING');
    }
  };

  const handlePlayerMove = (move: {from: string; to: string; promotion?: string}) => {
    if (gameState !== 'PLAYING'||thinkingRef.current||inspectGameStatus(fen).turn!==playerColor) return;
    const played = tryPlayMove(fen, move);
    if (!played) return;
    const nextMoves = [...movesSan, played.move.san];
    const c=new Chess(played.nextFen);
    const legal=c.moves({verbose:true});
    const threat=legal.find(m=>m.san.endsWith('#'))??legal.find(m=>m.to===played.move.to&&m.captured&&m.captured!=='p');
    setCoachFeedback(threat?(explainReply(played.nextFen,[threat.from+threat.to+(threat.promotion??'')])??'').replace('La respuesta del motor es','Una respuesta legal es').replace('La respuesta principal del motor es','Una respuesta legal es'):'');
    setFen(played.nextFen);
    setMovesSan(nextMoves);
    setLastMove({from: move.from, to: move.to});
    triggerHaptic(15, hapticsEnabled);

    if (played.move.san.includes('+')) playSound('check', soundEnabled);
    else if (played.move.captured) playSound('capture', soundEnabled);
    else playSound('move', soundEnabled);

    const status = inspectGameStatus(played.nextFen, buildPgnFromMoves(nextMoves));
    if (status.isGameOver) {
      persistFinalGame(played.nextFen, nextMoves, status.result, status.terminationEs);
      return;
    }

    runEngineTurn(
      played.nextFen,
      nextMoves,
      opponentType === 'bot' ? selectedBot : null,
      freeDepth,
    );
  };

  const handleOfferDraw = async () => {
    if(gameState!=='PLAYING'||thinkingRef.current||opponentType!=='bot')return;
    const abort=new AbortController(); turnAbort.current=abort;thinkingRef.current=true;setGameState('ENGINE_THINKING');
    try{
      const started=Date.now();
      const evals=await stockfishClient.analyze({fen,depth:7,movetimeMs:450,multiPv:1,signal:abort.signal});
      await waitForThinkTime(started,2300,abort.signal);
      if(abort.signal.aborted||turnAbort.current!==abort)return;
      const ev=evals[0];
      const botEval=ev?{...ev,scoreCp:ev.scoreCp===null?null:-ev.scoreCp,mateIn:ev.mateIn===null?null:-ev.mateIn}:null;
      if(shouldBotAcceptDraw(selectedBot,botEval)){
        setDialogue('Acepto las tablas. ¡Buen combate!');persistFinalGame(fen,movesSan,'1/2-1/2','Tablas por mutuo acuerdo');
      } else {setDialogue('Prefiero seguir luchando en esta posición.');setGameState('PLAYING');}
    }catch{if(!abort.signal.aborted){setDialogue('No se pudo consultar al motor en este instante.');setGameState('PLAYING');}}
    finally{if(turnAbort.current===abort){thinkingRef.current=false;turnAbort.current=null;}}
  };

  const handleResign = () => {
    const result = playerColor === 'w' ? '0-1' : '1-0';
    persistFinalGame(fen, movesSan, result, 'Partida abandonada');
  };

  const liveGuide=useMemo(()=>coach&&gameState==='PLAYING'?positionCoach(fen,playerColor,skillStats):'Mientras responde el rival, calcula su jaque o captura más incómodos.',[coach,gameState,fen,playerColor,skillStats]);

  // Guided game handlers
  const openGuidedGame = (g: GuidedGame) => {
    setActiveGuided(g);
    setGuidedAlternative(null);setGuidedHadError(false);setGuidedIndependent(0);
    setGuidedPly(0);
    setGuidedFen(START_FEN);
    setGuidedFeedback(null);
    setGuidedLastMove(null);
    setShowHintManual(false);
  };

  const currentCheckpoint = useMemo(() => {
    if (!activeGuided) return null;
    return activeGuided.checkpoints.find((c) => c.ply === guidedPly) ?? null;
  }, [activeGuided, guidedPly]);

  const advanceGuidedAuto = () => {
    if (!activeGuided || guidedPly >= activeGuided.movesSan.length) return;
    const san = activeGuided.movesSan[guidedPly];
    const played = tryPlayMove(guidedFen, san);
    if (!played) return;
    setGuidedFen(played.nextFen);
    setGuidedLastMove({from: played.move.from, to: played.move.to});
    setGuidedPly((p) => p + 1);
    setGuidedFeedback(null);
    setShowHintManual(false);setGuidedHadError(false);
    playSound('move', soundEnabled);
  };

  const handleGuidedMove=(input:{from:string;to:string;promotion?:string})=>{
    if(!activeGuided||!currentCheckpoint||guidedAlternative)return;
    const played=tryPlayMove(guidedFen,input);if(!played)return;
    const cp=currentCheckpoint;
    const original=tryPlayMove(guidedFen,cp.expectedMoveSan);
    if(!original)return;
    const accepted=[cp.expectedMoveSan,...cp.acceptedMovesSan??[]].map(m=>normalizeMoveToUci(guidedFen,m)).filter((m):m is string=>!!m);
    const ok=accepted.includes(played.uci);
    const assisted=guidedHadError||showHintManual||(assistanceLevel===1&&Boolean(cp.arrows?.length));
    const skill=cp.skill??(guidedPly<14?'development':played.move.san.endsWith('#')?'checkmate':'tactics');
    const exercise:LessonExercise={id:`${activeGuided.id}-${cp.ply}`,type:'move',stageLabel:'Partida guiada',title:activeGuided.title,prompt:cp.prompt,fen:guidedFen,orientation:activeGuided.playerColor,solutions:[original.uci],acceptableAlternatives:accepted,hints:[cp.hint,cp.hint,cp.hint,cp.hint,cp.hint],successExplanation:cp.explanation,errorExplanation:cp.hint,principle:cp.principle};
    onGuidedAttempt({skill,wasCorrect:ok,exercise,quality:ok?(assisted?.5:1):0});
    if(ok){
      if(!assisted)setGuidedIndependent(n=>n+1);
      setGuidedFen(played.nextFen);setGuidedLastMove({from:played.move.from,to:played.move.to});
      if(played.uci!==original.uci){
        setGuidedAlternative({fen:original.nextFen,move:{from:original.move.from,to:original.move.to},explanation:cp.explanation});
        setGuidedFeedback({ok:true,text:`Tu jugada ${formatSanEs(played.move.san)} también es válida para esta lección. La partida estudiada continuó con ${formatSanEs(original.move.san)}. Observa tu posición y vuelve a la línea cuando quieras.`,principle:cp.principle});
      }else{
        setGuidedPly(p=>p+1);setGuidedHadError(false);setShowHintManual(false);setGuidedFeedback({ok:true,text:cp.explanation,principle:cp.principle});
      }
      playSound('success',soundEnabled);
    }else{
      setGuidedHadError(true);
      setGuidedFeedback({ok:false,text:assistanceLevel<=2?`Buen intento. ${cp.hint}`:'No es la jugada de esta línea de estudio. Calcula otra opción o solicita una pista en el nivel 3.'});
      playSound('error',soundEnabled);
    }
  };

  const material = useMemo(() => getMaterialBalance(fen), [fen]);

  // Active Game UI
  if (gameState !== 'SETUP') {
    const materialLabel =
      material.diff === 0
        ? 'Igualado'
        : material.diff > 0
          ? `Blancas +${material.diff}`
          : `Negras +${Math.abs(material.diff)}`;

    return (
      <div className="mx-auto w-full min-w-0 max-w-[1320px] overflow-x-clip px-3 py-2.5 sm:px-6 sm:py-4">
        <div className="mb-2 flex min-w-0 items-center justify-between gap-2 sm:mb-3">
          <button
            type="button"
            onClick={() => {
              cancelTurn();
              setGameState('SETUP');
            }}
            className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-[#261F38] px-3 text-xs font-medium text-[#F6F1FF]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Rivales</span>
          </button>
          <div className="min-w-0 flex-1 text-center">
            <div className="truncate text-xs font-semibold text-[#F6F1FF]">{opponentName}</div>
            <div className="truncate font-mono text-[11px] tabular-nums text-[#B8ADCA]">
              {gameState === 'ENGINE_THINKING' ? (
                <span role="status" aria-live="polite" className="inline-flex items-center gap-1 text-[#D4B4FF]">
                  <Loader2 className="h-3 w-3 animate-spin" /> Pensando…
                </span>
              ) : (
                materialLabel
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={() => setOrientation((o) => (o === 'w' ? 'b' : 'w'))}
            aria-label="Girar tablero"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-white/10 bg-[#261F38] text-[#F6F1FF]"
          >
            <RotateCw className="h-4 w-4" />
          </button>
        </div>

        <div className="chess-workbench">
          {/* Mobile compact opponent status strip above the board */}
          <div className="flex min-w-0 items-center gap-2.5 rounded-xl border border-white/8 bg-[#1C172C] px-3 py-1.5 md:hidden">
            {opponentType === 'bot' && <BotAvatar bot={selectedBot} size="sm" />}
            <p className="min-w-0 flex-1 text-[13px] leading-relaxed text-[#F6F1FF]/90">
              {dialogue ? `“${dialogue}”` : opponentType === 'bot' ? selectedBot.title : stockfishLabel(opponentRating)}
            </p>
          </div>

          <div className="chess-board-column">
            <ChessBoard
              fen={fen}
              orientation={orientation}
              allowedColor={playerColor}
              interactive={gameState === 'PLAYING'}
              onMove={handlePlayerMove}
              lastMove={lastMove}
              theme={boardTheme}
              showCoordinates={showCoordinates}
              showLegalMoves={showLegalMoves}
              animationsEnabled={animationsEnabled}
            />
          </div>

          <div className="flex min-w-0 flex-col gap-2.5 sm:gap-3.5">
            {/* Desktop full opponent card */}
            <div className="hidden rounded-xl border border-white/10 bg-[#261F38] p-4 md:block">
              <div className="flex items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  {opponentType === 'bot' && <BotAvatar bot={selectedBot} size="sm" />}
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-[#F6F1FF]">{opponentName}</div>
                    <div className="font-mono text-xs tabular-nums text-[#B8ADCA]">
                      Material: {materialLabel}
                    </div>
                  </div>
                </div>
                {gameState === 'ENGINE_THINKING' && (
                  <span className="inline-flex items-center gap-1.5 text-xs text-[#D4B4FF]">
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Pensando…
                  </span>
                )}
              </div>
              {dialogue && (
                <p className="mt-3 border-t border-white/8 pt-2.5 text-sm text-[#F6F1FF]/90">
                  “{dialogue}”
                </p>
              )}
            </div>

            {gameState === 'ENGINE_ERROR' && engineError && (
              <div className="rounded-xl border border-red-500/40 bg-red-950/50 p-3.5 sm:p-4">
                <div className="flex items-center gap-2 text-sm font-semibold text-red-200">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  El motor no respondió
                </div>
                <p className="mt-1 text-xs text-red-100/90">{engineError}</p>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await stockfishClient.restart();
                      setEngineError(null);
                      const st = inspectGameStatus(fen);
                      if (st.turn !== playerColor) {
                        runEngineTurn(
                          fen,
                          movesSan,
                          opponentType === 'bot' ? selectedBot : null,
                          freeDepth,
                        );
                      } else {
                        setGameState('PLAYING');
                      }
                    } catch (e) {
                      setEngineError(e instanceof Error ? e.message : 'Fallo al reiniciar el motor.');
                    }
                  }}
                  className="mt-3 inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-[#D4B4FF] px-3.5 text-xs font-semibold text-[#120F1D]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Reintentar
                </button>
              </div>
            )}

            {gameState === 'GAME_OVER' && (
              <div className="rounded-xl border border-[#D4B4FF]/40 bg-[#261F38] p-3.5 sm:p-4">
                <div className="text-xs text-[#D4B4FF]">Fin de la partida</div>
                <div className="mt-0.5 text-base font-bold text-[#F6F1FF] sm:mt-1 sm:text-lg">
                  {resultText}
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2 sm:mt-3">
                  {lastSavedGameId && (
                    <button
                      type="button"
                      onClick={() => onOpenAnalyze(lastSavedGameId)}
                      className="min-h-[42px] flex-1 rounded-lg bg-[#D4B4FF] px-4 text-sm font-semibold text-[#120F1D]"
                    >
                      Analizar partida
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => startNewGame(opponentType, selectedBot)}
                    className="min-h-[42px] rounded-lg border border-white/15 px-4 text-sm text-[#F6F1FF]"
                  >
                    Revancha
                  </button>
                </div>
              </div>
            )}

            {gameState!=='GAME_OVER'&&<div className="rounded-xl border border-[#9771D3]/35 bg-[#261F38] p-3"><div className="flex items-center justify-between gap-2"><span className="text-sm font-semibold text-[#D6CDF5]">Varkhan · guía de pensamiento</span><button role="switch" aria-checked={coach} onClick={()=>setCoach(v=>!v)} className="min-h-[44px] rounded-lg border border-white/15 px-3 text-xs">{coach?'Activado':'Desactivado'}</button></div>{coach&&<p aria-live="polite" className="text-sm text-[#F6F1FF]/90">{coachFeedback||liveGuide}</p>}</div>}
            {/* Mobile 1-line horizontal move tape */}
            <div className="no-scrollbar flex items-center gap-2 overflow-x-auto rounded-xl border border-white/8 bg-[#1C172C] px-3 py-2 font-mono text-xs tabular-nums md:hidden">
              {movesSan.length === 0 ? (
                <span className="text-[#B8ADCA]/80">Tu turno: mueve una pieza</span>
              ) : (
                Array.from({length: Math.ceil(movesSan.length / 2)}).map((_, row) => (
                  <span key={row} className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap">
                    <span className="text-[#B8ADCA]">{row + 1}.</span>
                    <span className="text-[#F6F1FF]">{formatSanEs(movesSan[row * 2])}</span>
                    {movesSan[row * 2 + 1] && (
                      <span className="text-[#F6F1FF]/80">{formatSanEs(movesSan[row * 2 + 1])}</span>
                    )}
                  </span>
                ))
              )}
            </div>

            {/* Desktop vertical move list */}
            <div className="hidden max-h-56 overflow-y-auto rounded-xl border border-white/10 bg-[#1C172C] p-3 md:block">
              <div className="mb-1.5 text-xs font-medium text-[#B8ADCA]">Jugadas</div>
              {movesSan.length === 0 ? (
                <p className="text-xs text-[#B8ADCA]/70">Realiza tu primera jugada en el tablero.</p>
              ) : (
                <div className="grid grid-cols-[auto_1fr_1fr] gap-x-4 gap-y-1 font-mono text-xs tabular-nums">
                  {Array.from({length: Math.ceil(movesSan.length / 2)}).map((_, row) => (
                    <React.Fragment key={row}>
                      <span className="text-[#B8ADCA]">{row + 1}.</span>
                      <span className="text-[#F6F1FF]">{formatSanEs(movesSan[row * 2])}</span>
                      <span className="text-[#F6F1FF]/85">
                        {movesSan[row * 2 + 1] ? formatSanEs(movesSan[row * 2 + 1]) : ''}
                      </span>
                    </React.Fragment>
                  ))}
                </div>
              )}
            </div>

            {gameState === 'PLAYING' && (
              <div className="flex gap-2">
                {opponentType === 'bot' && (
                  <button
                    type="button"
                    onClick={handleOfferDraw}
                    className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg border border-white/15 bg-[#261F38] px-3 text-xs font-medium text-[#F6F1FF] transition hover:border-[#D4B4FF]/45"
                  >
                    <Handshake className="h-4 w-4 text-[#D4B4FF]" />
                    Tablas
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleResign}
                  className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-lg border border-red-500/30 bg-red-950/30 px-3 text-xs font-medium text-red-200 transition hover:bg-red-950/45"
                >
                  <Flag className="h-4 w-4" />
                  Rendirse
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Active Guided Game View
  if (activeGuided) {
    const done = guidedPly >= activeGuided.movesSan.length;
    return (
      <div className="mx-auto w-full min-w-0 max-w-[1320px] overflow-x-clip px-3 py-3.5 sm:px-6 sm:py-4">
        <div className="mb-3 flex min-w-0 items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setActiveGuided(null)}
            className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 rounded-lg border border-white/10 bg-[#261F38] px-3 text-xs font-medium text-[#F6F1FF]"
          >
            <ArrowLeft className="h-4 w-4 shrink-0" />
            <span>Partidas</span>
          </button>
          <span className="truncate font-mono text-xs tabular-nums text-[#B8ADCA]">
            Jugada {Math.floor(guidedPly / 2) + 1} · {guidedPly}/{activeGuided.movesSan.length}
          </span>
        </div>

        <div className="chess-workbench">
          <div className="chess-board-column">
            <ChessBoard
              fen={guidedFen}
              orientation={activeGuided.playerColor}
              allowedColor={activeGuided.playerColor}
              interactive={Boolean(currentCheckpoint) && !done&&!guidedAlternative}
              onMove={handleGuidedMove}
              lastMove={guidedLastMove}
              arrows={assistanceLevel===1||showHintManual?currentCheckpoint?.arrows:undefined}
              theme={boardTheme}
              showCoordinates={showCoordinates}
              showLegalMoves={showLegalMoves}
              animationsEnabled={animationsEnabled}
            />
          </div>

          <div className="flex min-w-0 flex-col gap-3.5">
            <div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0 text-xs text-[#D4B4FF]">{activeGuided.theme}</div>
                <div className="flex shrink-0 items-center gap-1 rounded-lg bg-[#261F38] p-0.5 text-[11px]">
                  {([1, 2, 3, 4] as const).map((lvl) => (
                    <button
                      key={lvl}
                      type="button"
                      onClick={() => {
                        setAssistanceLevel(lvl);
                        setShowHintManual(false);
                      }}
                      className={`min-h-[34px] min-w-[34px] shrink-0 whitespace-nowrap rounded px-2 font-medium transition ${
                        assistanceLevel === lvl
                          ? 'bg-[#D4B4FF] text-[#120F1D]'
                          : 'text-[#B8ADCA] hover:text-white'
                      }`}
                    >
                      N{lvl}
                    </button>
                  ))}
                </div>
              </div>
              <h2 className="mt-1 text-xl font-bold text-[#F6F1FF]">{activeGuided.title}</h2>
              <p className="mt-0.5 text-[11px] text-[#B8ADCA]">
                {assistanceLevel === 1
                  ? 'Nivel 1: Guía completa del maestro en cada parada.'
                  : assistanceLevel === 2
                    ? 'Nivel 2: Interviene al cometer errores o en momentos clave.'
                    : assistanceLevel === 3
                      ? 'Nivel 3: Solo muestra pista si la solicitas.'
                      : 'Nivel 4: Modo independiente sin asistencia.'}
              </p>
            </div>

            {assistanceLevel <= 2 || showHintManual || done || guidedFeedback ? (
              <MentorCard
                mentorId={currentCheckpoint?.mentorId ?? activeGuided.mentorId}
                mood={guidedFeedback ? (guidedFeedback.ok ? 'happy' : 'warning') : 'neutral'}
                message={
                  done
                    ? localizeNotationTextEs(activeGuided.summary)
                    : guidedFeedback
                      ? localizeNotationTextEs(guidedFeedback.text)
                      : currentCheckpoint
                        ? assistanceLevel === 1 || showHintManual
                          ? localizeNotationTextEs(
                              `${currentCheckpoint.prompt}${showHintManual ? ` Pista: ${currentCheckpoint.hint}` : ''}`,
                            )
                          : 'Encuentra la mejor jugada para continuar esta partida.'
                        : `Observa la jugada ${formatSanEs(activeGuided.movesSan[guidedPly])} y avanza cuando estés listo.`
                }
                principle={
                  assistanceLevel <= 2 || guidedFeedback?.ok
                    ? guidedFeedback?.principle
                      ? localizeNotationTextEs(guidedFeedback.principle)
                      : undefined
                    : undefined
                }
              />
            ) : (
              <div className="rounded-xl border border-white/10 bg-[#261F38] p-4 text-sm text-[#F6F1FF]">
                {currentCheckpoint
                  ? 'Tu turno: decide la mejor jugada por ti mismo.'
                  : `Pulsa para reproducir ${formatSanEs(activeGuided.movesSan[guidedPly])}.`}
                {assistanceLevel === 3 && currentCheckpoint && (
                  <button
                    type="button"
                    onClick={() => setShowHintManual(true)}
                    className="mt-3 block text-xs font-semibold text-[#D4B4FF] hover:underline"
                  >
                    Pedir pista al maestro
                  </button>
                )}
              </div>
            )}

            {!done&&currentCheckpoint&&!guidedAlternative&&assistanceLevel<4&&!showHintManual&&<button onClick={()=>{setShowHintManual(true);setGuidedFeedback(null);}} className="min-h-[44px] rounded-xl border border-[#9771D3]/45 bg-[#9771D3]/12 text-sm text-[#D6CDF5]">Pedir pista</button>}
            {guidedAlternative&&<button onClick={()=>{setGuidedFen(guidedAlternative.fen);setGuidedLastMove(guidedAlternative.move);setGuidedPly(p=>p+1);setGuidedFeedback({ok:true,text:guidedAlternative.explanation});setGuidedAlternative(null);setGuidedHadError(false);setShowHintManual(false);}} className="min-h-[44px] w-full rounded-xl bg-[#D4B4FF] px-4 font-semibold text-[#120F1D]">Volver a la línea estudiada</button>}
            {!done && !currentCheckpoint && (
              <button
                type="button"
                onClick={advanceGuidedAuto}
                className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4B4FF] px-4 text-sm font-semibold text-[#120F1D]"
              >
                Reproducir siguiente jugada ({formatSanEs(activeGuided.movesSan[guidedPly])})
                <ArrowRight className="h-4 w-4" />
              </button>
            )}

            {done&&<p className="text-sm text-[#B8ADCA]">{guidedIndependent}/{activeGuided.checkpoints.length} decisiones sin ayuda · {activeGuided.result==='*'?'Fin del fragmento de estudio':'Partida completa'}.{guidedCompletedIds.includes(activeGuided.id)?' Ya completada anteriormente.':' Completa el estudio para ganar 35 XP.'}</p>}
            {done && (
              <button
                type="button"
                onClick={() => {onGuidedComplete(activeGuided.id);setActiveGuided(null);}}
                className="min-h-[46px] w-full rounded-xl bg-[#35C98A] px-4 text-sm font-semibold text-[#120F1D]"
              >
                Finalizar partida guiada
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // Lobby Setup
  return (
    <div className="mx-auto w-full min-w-0 max-w-[1320px] space-y-4 overflow-x-clip px-3 py-3.5 sm:space-y-5 sm:px-6 lg:py-6">
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display-serif text-2xl font-bold text-[#F6F1FF]">Jugar</h1>
          <p className="mt-1 text-sm text-[#B8ADCA]">
            Desafía a los guardianes, al motor o juega partidas guiadas.
          </p>
        </div>

        <div className="grid w-full grid-cols-3 gap-1 rounded-xl bg-[#261F38] p-1 sm:inline-flex sm:w-auto sm:items-center">
          {([
            ['bots', 'Bots', 'Bots'],
            ['stockfish', 'Stockfish', 'Stockfish 19'],
            ['guided', 'Guiadas', 'Partidas guiadas'],
          ] as const).map(([key, mobileLabel, fullLabel]) => (
            <button
              key={key}
              type="button"
              onClick={() => setMode(key)}
              className={`min-h-[40px] min-w-0 whitespace-nowrap rounded-lg px-2 text-center text-[11px] font-semibold transition sm:px-3 sm:text-xs ${
                mode === key ? 'bg-[#D4B4FF] text-[#120F1D]' : 'text-[#B8ADCA] hover:text-white'
              }`}
            >
              <span className="sm:hidden">{mobileLabel}</span>
              <span className="hidden sm:inline">{fullLabel}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Resume active game */}
      {activeGame && (
        <div className="flex min-w-0 flex-col gap-3 rounded-xl border border-[#D4B4FF]/40 bg-[#261F38] p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="text-xs text-[#D4B4FF]">Partida guardada en curso</div>
            <div className="truncate text-sm font-semibold text-[#F6F1FF]">
              Contra {activeGame.opponentName} · {Math.ceil(activeGame.movesSan.length / 2)} jugadas
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
            <button
              type="button"
              onClick={resumeSavedGame}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#D4B4FF] px-4 text-xs font-semibold text-[#120F1D]"
            >
              <Play className="h-3.5 w-3.5 shrink-0" />
              Reanudar
            </button>
            <button
              type="button"
              onClick={() => onSaveActiveGame(null)}
              className="min-h-[42px] rounded-lg border border-white/15 px-3 text-xs text-[#B8ADCA] hover:text-white"
            >
              Descartar
            </button>
          </div>
        </div>
      )}

      {/* Color selector */}
      {mode !== 'guided' && (
        <div className="flex items-center gap-2 text-xs text-[#B8ADCA] sm:gap-3">
          <span className="shrink-0">Jugar con:</span>
          <div className="grid flex-1 grid-cols-2 gap-2 sm:flex sm:flex-none">
            {([
              ['w', 'Blancas'],
              ['b', 'Negras'],
            ] as const).map(([c, label]) => (
              <button
                key={c}
                type="button"
                onClick={() => setPlayerColor(c)}
                className={`min-h-[40px] rounded-lg border px-4 font-medium transition ${
                  playerColor === c
                    ? 'border-[#D4B4FF] bg-[#D4B4FF]/15 text-[#F6F1FF]'
                    : 'border-white/10 bg-[#261F38] text-[#B8ADCA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      )}

      {mode === 'bots' && <label className="flex min-h-[44px] items-center gap-3 rounded-xl border border-white/10 bg-[#261F38] px-3 py-2 text-sm text-[#F6F1FF]"><input type="checkbox" checked={practiceToMate} onChange={e=>setPracticeToMate(e.target.checked)} className="size-5 accent-[#D4B4FF]"/><span><strong>Practicar hasta el mate</strong><span className="block text-xs text-[#B8ADCA]">Los bots no abandonan por evaluación desfavorable. Desactívalo para permitir sus rendiciones.</span></span></label>}
      {mode === 'bots' && <p className="text-xs text-[#B8ADCA]">Fuerza objetivo orientativa; no equivale a Elo oficial de Chess.com. Los rivales alternan cálculo y atención selectiva, con personalidades y pausas de unos 2–5 segundos. Recomendación: <strong className="text-[#D4B4FF]">{suggestedBot.name}</strong> según tu historial de partidas.</p>}
      {mode === 'bots' && (
        <div className="grid min-w-0 grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4">
          {ACADEMY_BOTS.map((bot) => (
            <button
              key={bot.id}
              type="button"
              onClick={() => startNewGame('bot', bot)}
              className="group flex min-w-0 items-center justify-between gap-3 overflow-hidden rounded-2xl border border-white/10 bg-[#261F38] p-4 text-left transition duration-150 hover:border-[#D4B4FF]/60 hover:bg-[#20293B] sm:flex-col sm:items-stretch sm:justify-between sm:p-4 sm:hover:-translate-y-0.5"
            >
              <div className="flex min-w-0 flex-1 items-center gap-3 sm:block">
                <div className="shrink-0 sm:flex sm:items-start sm:justify-between sm:gap-2">
                  <BotAvatar bot={bot} size="md" />
                  <span className="hidden font-mono text-xs tabular-nums text-[#D4B4FF] sm:inline">
                    ≈{bot.estimatedRating}
                  </span>
                </div>
                <div className="min-w-0 flex-1 sm:mt-3">
                  <div className="flex items-baseline justify-between gap-2 sm:block">
                    <h3 className="truncate text-sm font-semibold text-[#F6F1FF] sm:text-base">
                      {bot.name}{bot.id===suggestedBot.id&&<span className="ml-2 text-[10px] text-[#D4B4FF]">Sugerido</span>}
                    </h3>
                    <span className="shrink-0 font-mono text-xs tabular-nums text-[#D4B4FF] sm:hidden">
                      ≈{bot.estimatedRating}
                    </span>
                  </div>
                  <div className="truncate text-xs text-[#B8ADCA]">
                    {bot.title} · {BOT_STYLE_LABELS[bot.style] ?? bot.style}
                  </div>
                  <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-[#F6F1FF]/85 sm:mt-2 sm:line-clamp-none sm:leading-relaxed">
                    {bot.personality}
                  </p>
                </div>
              </div>
              <div className="flex shrink-0 items-center justify-center rounded-lg bg-[#D4B4FF]/12 p-2.5 text-[#D4B4FF] transition group-hover:bg-[#D4B4FF] group-hover:text-[#120F1D] sm:mt-4 sm:justify-between sm:rounded-none sm:border-t sm:border-white/6 sm:bg-transparent sm:p-0 sm:pt-2.5 sm:text-xs sm:font-semibold sm:group-hover:bg-transparent sm:group-hover:text-[#D4B4FF]">
                <span className="inline-flex items-center gap-1.5">
                  <Swords className="h-4 w-4 sm:h-3.5 sm:w-3.5" />
                  <span className="hidden sm:inline">Desafiar</span>
                </span>
              </div>
            </button>
          ))}
        </div>
      )}

      {mode === 'stockfish' && (
        <div className="max-w-xl rounded-2xl border border-white/10 bg-[#261F38] p-5">
          <h2 className="text-lg font-semibold text-[#F6F1FF]">Stockfish 19</h2>
          <p className="mt-1 text-sm text-[#B8ADCA]">Entrena sin conexión a la dificultad que necesitas. El cálculo ocurre mientras el rival reflexiona.</p>
          <div className="mt-5">
            <label htmlFor="stockfish-rating" className="text-sm font-semibold text-[#F6F1FF]">Fuerza objetivo</label>
            <select id="stockfish-rating" value={freeRating} onChange={e=>setFreeRating(Number(e.target.value))} className="mt-2 min-h-[48px] w-full rounded-xl border border-white/15 bg-[#1C172C] px-3 text-sm text-[#F6F1FF]">
              <optgroup label="Entrenamiento principiante (orientativo)">{STOCKFISH_LEVELS.filter(r=>r>0&&r<1320).map(r=><option key={r} value={r}>≈ {r} Elo · práctica</option>)}</optgroup>
              <optgroup label="Límite nativo Stockfish UCI">{STOCKFISH_LEVELS.filter(r=>r>=1320).map(r=><option key={r} value={r}>{r} Elo UCI</option>)}</optgroup>
              <optgroup label="Sin límite artificial"><option value={0}>Fuerza máxima</option></optgroup>
            </select>
            <div className="mt-3 rounded-xl border border-white/10 bg-[#1C172C] p-3 text-sm text-[#F6F1FF]/90">
              {freeRating===0?'Motor sin límite artificial; la fuerza efectiva depende del dispositivo y del tiempo de búsqueda.':freeRating<1320?'Stockfish evalúa posiciones y el entrenador simula errores humanos para principiantes. El Elo indicado es una referencia, no un rating certificado.':'El motor recibe UCI_LimitStrength y UCI_Elo reales. Su escala interna no equivale directamente al Elo de Chess.com o Lichess.'}
            </div>
            <p className="mt-2 text-xs text-[#B8ADCA]">Stockfish 19 admite Elo UCI de 1320 a 3190. Por debajo se usa el modo de práctica, no un límite nativo ficticio.</p>
          </div>

          <button
            type="button"
            onClick={() => startNewGame('stockfish')}
            className="mt-5 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#D4B4FF] px-5 text-sm font-semibold text-[#120F1D] hover:bg-[#E7D1FF]"
          >
            <Swords className="h-4 w-4" />
            Iniciar partida
          </button>
        </div>
      )}

      {mode === 'guided' && (
        <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
          {GUIDED_GAMES.map((g) => (
            <button
              key={g.id}
              type="button"
              onClick={() => openGuidedGame(g)}
              className="flex min-w-0 flex-col justify-between overflow-hidden rounded-xl border border-white/10 bg-[#261F38] p-4 text-left transition hover:border-[#D4B4FF]/50"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs text-[#B8ADCA]">
                  <span className="min-w-0 truncate">{g.theme}</span>
                  <span className="shrink-0 font-mono text-[#D4B4FF] tabular-nums">
                    {g.playerColor === 'w' ? 'Blancas' : 'Negras'} · {g.result==='*'?'Fragmento':g.result}
                  </span>
                </div>
                <h3 className="mt-1.5 break-words text-base font-semibold leading-snug text-[#F6F1FF]">
                  {g.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#B8ADCA]">{g.subtitle}</p>
              </div>
              <div className="mt-3 text-xs font-semibold text-[#35C98A]">
                {g.checkpoints.length} paradas interactivas · {guidedCompletedIds.includes(g.id)?'Completada':'Abrir'}
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
