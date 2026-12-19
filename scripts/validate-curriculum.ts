import {Chess} from 'chess.js';
import {PUBLISHED_LESSONS} from '../src/curriculum/lessons.ts';
import {CURRICULUM_UNITS} from '../src/curriculum/units.ts';
import {GUIDED_GAMES} from '../src/data/guidedGames.ts';
import {ASSESSMENT_FORMS} from '../src/services/progressAssessment.ts';
import {PLACEMENT_QUESTIONS} from '../src/data/placement.ts';
import {ACADEMY_PUZZLES} from '../src/data/puzzles.ts';
import {normalizeMoveToUci, tryPlayMove} from '../src/services/chessRules.ts';

let errors = 0;
const warnings: string[] = [];

function fail(msg: string) {
  console.error(`❌ ${msg}`);
  errors++;
}

function warn(msg: string) {
  console.warn(`⚠️  ${msg}`);
  warnings.push(msg);
}

console.log('=== VALIDACIÓN AUTOMÁTICA DE CURRÍCULO — DRACOMATE ===\n');

// 1. Validate units
const unitIds = new Set<string>();
for (const u of CURRICULUM_UNITS) {
  if (unitIds.has(u.id)) fail(`ID de unidad duplicado: ${u.id}`);
  unitIds.add(u.id);
}
console.log(`Unidades declaradas: ${CURRICULUM_UNITS.length}`);

// 2. Validate published lessons
const lessonIds = new Set<string>();
const exerciseIds = new Set<string>();
let totalExercises = 0;

for (const lesson of PUBLISHED_LESSONS) {
  if (lessonIds.has(lesson.id)) fail(`ID de lección duplicado: ${lesson.id}`);
  lessonIds.add(lesson.id);

  if (!unitIds.has(lesson.unitId)) {
    fail(`Lección ${lesson.id} referencia unidad inexistente: ${lesson.unitId}`);
  }
  if (lesson.exercises.length < 5) {
    fail(`Lección ${lesson.id} tiene menos de 5 ejercicios (${lesson.exercises.length})`);
  }

  const fensSeen = new Set<string>();
  for (const ex of lesson.exercises) {
    totalExercises++;
    if (exerciseIds.has(ex.id)) fail(`ID de ejercicio duplicado: ${ex.id}`);
    exerciseIds.add(ex.id);

    try {
      new Chess(ex.fen);
    } catch (e) {
      fail(`FEN inválido en ${ex.id}: ${ex.fen} (${String(e)})`);
      continue;
    }

    if (fensSeen.has(ex.fen)) {
      warn(`FEN repetido dentro de la lección ${lesson.id} (${ex.id})`);
    }
    fensSeen.add(ex.fen);

    if (ex.type === 'select_squares') {
      if (!ex.targetSquares || ex.targetSquares.length === 0) {
        fail(`Ejercicio select_squares ${ex.id} sin targetSquares`);
      }
    } else if (ex.type === 'compare_moves' || ex.type === 'choose_plan') {
      if (!ex.choices || ex.choices.length < 2 || !ex.choices.some((c) => c.isCorrect)) {
        fail(`Ejercicio ${ex.id} sin opciones válidas o sin opción correcta`);
      }
    } else {
      if (!ex.solutions || ex.solutions.length === 0) {
        fail(`Ejercicio ${ex.id} sin soluciones`);
      }
      for (const sol of ex.solutions) {
        const played = tryPlayMove(ex.fen, sol);
        if (!played) {
          fail(`Solución ilegal en ${ex.id}: "${sol}" para FEN ${ex.fen}`);
        } else if (ex.type === 'checkmate') {
          const after = new Chess(played.nextFen);
          if (!after.isCheckmate()) {
            fail(`Ejercicio de mate ${ex.id}: "${sol}" NO es jaque mate`);
          }
        }
      }
      for (const alt of ex.acceptableAlternatives ?? []) {
        if (!tryPlayMove(ex.fen, alt)) {
          fail(`Alternativa ilegal en ${ex.id}: "${alt}" para FEN ${ex.fen}`);
        }
      }
    }

    if(ex.sequence){
      const sequence=ex.sequence;let fen=ex.fen;
      if(sequence.opponentReplies.length!==sequence.playerMoves.length-1)fail(`Secuencia incompleta: ${ex.id}`);
      for(let i=0;i<sequence.playerMoves.length;i++){
        const move=tryPlayMove(fen,sequence.playerMoves[i]);if(!move){fail(`Secuencia ilegal: ${ex.id}, paso ${i+1}`);break;}fen=move.nextFen;
        if(sequence.opponentReplies[i]){
          const reply=tryPlayMove(fen,sequence.opponentReplies[i]);if(!reply){fail(`Defensa ilegal: ${ex.id}`);break;}fen=reply.nextFen;
        }
      }
      if(ex.sequence.goal==='checkmate'&&!new Chess(fen).isCheckmate())fail(`La secuencia no acaba en mate: ${ex.id}`);
    }
    if (ex.hints.length !== 5) {
      fail(`Ejercicio ${ex.id} no tiene exactamente 5 niveles de pista (${ex.hints.length})`);
    }
  }
}
console.log(`Lecciones publicadas: ${PUBLISHED_LESSONS.length} · Ejercicios verificados: ${totalExercises}`);

// 3. Validate placement test
const plIds = new Set<string>();
for (const q of PLACEMENT_QUESTIONS) {
  if (plIds.has(q.id)) fail(`ID de evaluación duplicado: ${q.id}`);
  plIds.add(q.id);
  try {
    new Chess(q.fen);
  } catch {
    fail(`FEN inválido en evaluación ${q.id}: ${q.fen}`);
    continue;
  }
  if (q.solutions.length === 0) fail(`Evaluación ${q.id} sin soluciones`);
  for (const sol of q.solutions) {
    if (!tryPlayMove(q.fen, sol)) {
      fail(`Solución ilegal en evaluación ${q.id}: "${sol}" para FEN ${q.fen}`);
    }
  }
}
console.log(`Preguntas de evaluación inicial: ${PLACEMENT_QUESTIONS.length}`);
const comparisonFens=new Set<string>();
const taught=new Set(PUBLISHED_LESSONS.flatMap(l=>l.exercises.map(e=>e.fen.split(' ').slice(0,4).join(' '))));
for(const q of [...ASSESSMENT_FORMS.A,...ASSESSMENT_FORMS.B]){
 const fen=q.fen.split(' ').slice(0,4).join(' ');
 if(comparisonFens.has(fen)||taught.has(fen))fail('Evaluación de transferencia reutiliza una posición '+q.id);
 comparisonFens.add(fen);
 if(!q.solutions.length||q.solutions.some(m=>!tryPlayMove(q.fen,m)))fail('Respuesta ilegal en evaluación de transferencia '+q.id);
}
if(ASSESSMENT_FORMS.A.length!==12||ASSESSMENT_FORMS.B.length!==12||ASSESSMENT_FORMS.A.some((q,i)=>q.skill!==ASSESSMENT_FORMS.B[i].skill))fail('Formas de transferencia no equivalentes');
console.log('Evaluación de transferencia: 24 posiciones independientes, dos formas de 12.');


// 4. Validate academy puzzles
const puzIds = new Set<string>();
for (const p of ACADEMY_PUZZLES) {
  if (puzIds.has(p.id)) fail(`ID de problema duplicado: ${p.id}`);
  puzIds.add(p.id);
  let fen = p.fen;
  try {
    new Chess(fen);
  } catch {
    fail(`FEN inválido en problema ${p.id}: ${fen}`);
    continue;
  }
  if (p.setupMoveUci) {
    const setup = tryPlayMove(fen, p.setupMoveUci);
    if (!setup) {
      fail(`setupMoveUci ilegal en problema ${p.id}: ${p.setupMoveUci}`);
      continue;
    }
    fen = setup.nextFen;
  }
  for (const uci of p.solutionMovesUci) {
    const played = tryPlayMove(fen, uci);
    if (!played) {
      fail(`Movimiento solución ilegal en problema ${p.id}: "${uci}" en FEN ${fen}`);
      break;
    }
    fen = played.nextFen;
    if (p.acceptAnyMateInOne) {
      const after = new Chess(fen);
      if (!after.isCheckmate()) {
        fail(`Problema mateEnUno ${p.id}: "${uci}" NO produce jaque mate`);
      }
    }
  }
}
console.log(`Problemas de la Academia: ${ACADEMY_PUZZLES.length}`);

// 5. Validate guided games PGN & checkpoints
for (const gg of GUIDED_GAMES) {
  const chess = new Chess();
  try {
    chess.loadPgn(gg.pgn);
  } catch (e) {
    fail(`PGN inválido en partida guiada ${gg.id}: ${String(e)}`);
    continue;
  }
  const hist = chess.history({verbose: true});
  const actual=chess.isCheckmate()?(chess.turn()==='b'?'1-0':'0-1'):chess.isDraw()?'1/2-1/2':'*';
  if(actual!==gg.result)fail(`Resultado no coincide en ${gg.id}: ${gg.result} vs ${actual}`);
  if (hist.length !== gg.movesSan.length) {
    fail(`Partida guiada ${gg.id}: PGN tiene ${hist.length} plies, movesSan tiene ${gg.movesSan.length}`);
  }
  const replay = new Chess();
  for (let ply = 0; ply < hist.length; ply++) {
    const cp = gg.checkpoints.find((c) => c.ply === ply);
    if (cp) {
      if(replay.turn()!==gg.playerColor)fail(`Checkpoint del bando incorrecto ${gg.id} ply ${ply}`);
      const norm = normalizeMoveToUci(replay.fen(), cp.expectedMoveSan);
      if(norm!==hist[ply].from+hist[ply].to+(hist[ply].promotion??''))fail(`Checkpoint no coincide con el PGN ${gg.id} ply ${ply}`);
      if (!norm) {
        fail(`Checkpoint ilegal en ${gg.id} ply ${ply}: ${cp.expectedMoveSan}`);
      }
      for (const alt of cp.acceptedMovesSan ?? []) {
        if (!normalizeMoveToUci(replay.fen(), alt)) {
          fail(`Checkpoint alt ilegal en ${gg.id} ply ${ply}: ${alt}`);
        }
      }
    }
    replay.move(hist[ply]);
  }
}
console.log(`Partidas guiadas PGN: ${GUIDED_GAMES.length}`);

console.log(`\nResumen: ${errors} errores · ${warnings.length} advertencias.`);
if (errors > 0) process.exit(1);
console.log('✅ Currículo 100% válido con chess.js.');
