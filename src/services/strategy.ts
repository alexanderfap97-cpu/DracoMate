import {Chess,type Square,type Color} from 'chess.js';
import {tryPlayMove,formatSanEs,PIECE_NAMES_ES} from './chessRules.ts';

const FILES='abcdefgh';
const CENTER=['d4','e4','d5','e5'] as Square[];
const allSquares=[...FILES].flatMap(f=>Array.from({length:8},(_,r)=>f+(r+1))) as Square[];
export function pawnStructure(fen:string,color:Color){
  const pawns=new Chess(fen).board().flat().filter(p=>p?.type==='p');
  const own=pawns.filter(p=>p!.color===color),enemy=pawns.filter(p=>p!.color!==color);
  const file=(square:string)=>FILES.indexOf(square[0]),rank=(square:string)=>Number(square[1]);
  return {
    isolated:own.filter(p=>!own.some(q=>Math.abs(file(q!.square)-file(p!.square))===1)).map(p=>p!.square),
    doubled:own.filter(p=>own.some(q=>q!.square!==p!.square&&file(q!.square)===file(p!.square))).map(p=>p!.square),
    passed:own.filter(p=>!enemy.some(q=>Math.abs(file(q!.square)-file(p!.square))<=1&&(color==='w'?rank(q!.square)>rank(p!.square):rank(q!.square)<rank(p!.square)))).map(p=>p!.square)
  };
}
const centerControl=(b:Chess,c:Color)=>CENTER.filter(s=>b.isAttacked(s,c)).length;
const mobility=(b:Chess,square:Square,color:Color)=>allSquares.filter(s=>b.attackers(s,color).includes(square)&&b.get(s)?.color!==color).length;
/** Observable chess concepts, not a numerical evaluation or an invented coach story. */
export function strategicFacts(fen:string,uci:string):string[]{
  const played=tryPlayMove(fen,uci);if(!played)return [];
  const {move:m,nextFen}=played;const before=new Chess(fen),after=new Chess(nextFen),c=m.color;
  const ownRank=c==='w'?'1':'8',opp=c==='w'?'b':'w';
  const result:string[]=[];
  if(m.flags.includes('k')||m.flags.includes('q'))result.push('Enroque: el rey abandona su casilla central y la torre entra en juego.');
  if(Number(fen.split(' ')[5])<=12&&['n','b'].includes(m.piece)&&m.from[1]===ownRank)result.push(`Desarrollo: el ${PIECE_NAMES_ES[m.piece]} abandona la fila inicial y entra en juego.`);
  if(Number(fen.split(' ')[5])<=10&&m.piece==='q'&&!m.captured)result.push('Dama temprana: comprueba si el rival puede ganarte tiempos atacándola mientras desarrolla sus piezas.');
  const cb=centerControl(before,c),ca=centerControl(after,c);
  if(cb!==ca)result.push(`Centro: tu bando pasa de controlar ${cb} a ${ca} de las cuatro casillas centrales (d4, e4, d5, e5).`);
  if(['n','b','r','q'].includes(m.piece)){
    const a=mobility(before,m.from,c),b=mobility(after,m.to,c);
    if(a!==b)result.push(`Actividad del ${PIECE_NAMES_ES[m.piece]}: ${a} → ${b} casillas geométricas disponibles. La seguridad sigue siendo necesaria.`);
  }
  if(m.piece==='r'){
    const pawns=after.board().flat().filter(p=>p?.type==='p'&&p.square[0]===m.to[0]);
    if(!pawns.length)result.push(`Columna abierta: la torre ocupa la columna ${m.to[0]}, sin peones de ningún bando.`);
    else if(!pawns.some(p=>p!.color===c))result.push(`Columna semiabierta: no tienes peones en la columna ${m.to[0]}.`);
  }
  if(m.piece==='p'||m.captured==='p'){
    const p0=pawnStructure(fen,c),p1=pawnStructure(nextFen,c);
    if(p1.passed.length>p0.passed.length)result.push(`Peón pasado: ahora tienes ${p1.passed.length} (antes ${p0.passed.length}).`);
    if(p1.isolated.length!==p0.isolated.length)result.push(`Estructura: peones aislados ${p0.isolated.length} → ${p1.isolated.length}.`);
    if(p1.doubled.length!==p0.doubled.length)result.push(`Estructura: peones doblados ${p0.doubled.length} → ${p1.doubled.length}.`);
  }
  if(m.piece!=='k'&&after.isAttacked(m.to,opp)&&!after.isAttacked(m.to,c))result.push(`Seguridad: la pieza en ${m.to} está atacada y no tiene defensa geométrica; calcula si puede ser capturada.`);
  if(after.isCheckmate())result.unshift('Jaque mate: el rey no tiene ninguna respuesta legal.');
  if(m.promotion)result.unshift(`Coronación: el peón se convierte en ${PIECE_NAMES_ES[m.promotion]}.`);
  if(m.captured)result.push(`Material: captura de ${PIECE_NAMES_ES[m.captured]} en ${m.to}. Verifica posibles recapturas.`);
  return result.slice(0,4);
}
export function strategicComparison(fen:string,played:string,best?:string|null){
  const facts=strategicFacts(fen,played);
  const alternative=best&&best!==played?tryPlayMove(fen,best):null;
  return {facts,alternative:alternative?{san:formatSanEs(alternative.move.san),facts:strategicFacts(fen,best!)}:null};
}
