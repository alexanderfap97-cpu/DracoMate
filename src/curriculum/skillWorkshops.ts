import {Chess,type Square,type Move} from 'chess.js';
import type {LessonDefinition,LessonExercise,SkillKey,MentorId} from '../types/index.ts';
import {formatSanEs,PIECE_NAMES_ES} from '../services/chessRules.ts';
import {pawnStructure} from '../services/strategy.ts';
const opening=(line:string)=>{const b=new Chess();line.split(' ').filter(Boolean).forEach(m=>b.move(m));return b.fen();};
const uci=(m:Move)=>m.from+m.to+(m.promotion??'');
const base=(id:string,title:string,prompt:string,fen:string,principle:string):LessonExercise=>({
 id,type:'move',stageLabel:'Taller de comprensión',title,prompt,fen,orientation:new Chess(fen).turn(),solutions:[],
 hints:['Observa la posición completa.','Recuerda el criterio de la consigna.','Compara tus opciones.','Comprueba que la jugada cumpla el objetivo.','Revisa todas las opciones legales.'],
 successExplanation:principle,errorExplanation:'Esa decisión no cumple el objetivo de este ejercicio. Lee el criterio y vuelve a observar el tablero.',principle
});
function select(id:string,title:string,prompt:string,fen:string,targets:Square[],principle:string):LessonExercise{
 if(!targets.length)throw Error('Sin casillas objetivo '+id);
 return {...base(id,title,prompt,fen,principle),type:'select_squares',targetSquares:targets,
 hints:['Identifica el bando que indica la consigna.','Localiza las piezas relacionadas con el objetivo.','Marca solo las casillas que cumplen el criterio.','Una de las casillas es '+targets[0]+'.','Las casillas son '+targets.join(', ')+'.'],
 successExplanation:principle+' Casillas correctas: '+targets.join(', ')+'.'};
}
function move(id:string,title:string,prompt:string,fen:string,allowed:Move[],principle:string):LessonExercise{
 if(!allowed.length)throw Error('Sin movimientos objetivo '+id);
 const first=allowed[0];
 return {...base(id,title,prompt,fen,principle),solutions:allowed.map(uci),hintPieceSquare:first.from,hintArrow:{from:first.from,to:first.to,color:'gold'},
 hints:['Observa todas las opciones legales.','Piensa qué mejora exactamente el criterio indicado.','Considera mover la pieza de '+first.from+'.','Una casilla útil es '+first.to+'.','Una respuesta que cumple el objetivo es '+formatSanEs(first.san)+'.'],
 successExplanation:principle+' También se aceptan todas las jugadas que satisfacen la consigna.'};
}
function lesson(id:string,unitId:string,title:string,concept:string,skill:SkillKey,mentorId:MentorId,exercises:LessonExercise[],difficulty:1|2|3=2):LessonDefinition{
 return {id,unitId,order:100,title,subtitle:concept,nodeType:'lesson',skill,difficulty,mentorId,objectives:[concept,'Reconocer el criterio en cinco posiciones distintas.','Explicar por qué una opción cumple el objetivo antes de ejecutarla.'],prerequisites:[],conceptSummary:concept,summaryTakeaways:[concept,'La solución cumple una condición específica; no significa que sea la única mejor jugada de una partida real.'],xpReward:75+difficulty*5,crystalReward:15,published:true,exercises};
}
// Instead of listing a piece's legal destinations, make a useful move in an opening.
const initiative:[string,string,string,string,string][]=[
 ['e4 d5 exd5 Qxd5','b1c3','Gana un tiempo','Desarrolla un caballo atacando a la dama de d5.','Nc3 ataca la dama y controla d5 y e4. Si la dama se retira, has sacado una pieza mientras el rival vuelve a mover la misma.'],
 ['e4 e5 Qh5','b8c6','Defiende con desarrollo','Juegan negras. Defiende el peón de e5 con un caballo sin obstruir el peón de d7.','Nc6 protege e5 y controla d4. Si las blancas añaden Bc4, comprueba la amenaza sobre f7 antes de continuar.'],
 ['d4 Nf6 c4 e6 Nc3','f8b4','Reduce el control del centro','Juegan negras. Desarrolla un alfil clavando el caballo de c3 contra su rey.','Bb4 impide que el caballo se mueva mientras dure la clavada y dificulta el avance e4. Además deja libre f8 para el enroque.'],
 ['e4 e5 Nf3 Nc6 Bc4','g8f6','Crea una amenaza','Juegan negras. Saca la pieza que falta para poder enrocar corto y ataca e4.','Nf6 presiona el centro y despeja g8. Antes de enrocar, calcula cómo responderías a Ng5 contra f7.'],
 ['d4 d5 c4 e6 Nc3 Nf6','c1g5','Clavada relativa','Juegan blancas. Desarrolla un alfil para clavar el caballo de f6 contra la dama.','Bg5 presiona al defensor de d5. El caballo puede moverse legalmente, pero entonces el alfil apunta a la dama de d8.'],
];
const initiativeExercises=initiative.map(([line,answer,title,prompt,why],i):LessonExercise=>{
 const fen=opening(line),b=new Chess(fen);
 const ex=move('initiative-'+i,title,prompt,fen,b.moves({verbose:true}).filter(m=>uci(m)===answer),why);
 return {...ex,successExplanation:why,errorExplanation:'Comprueba si tu pieza entra en juego y cumple el segundo objetivo. '+prompt,
 hints:['Busca una pieza menor que aún esté en su casilla inicial.','Visualiza la línea de ataque o defensa que necesitas crear.',ex.hints[2],ex.hints[3],ex.hints[4]]};
});
const checks:[string,Square][]=[
 ['8/8/1p1r4/p1p3k1/P1P5/1PP4P/4KN2/8 w - - 7 51','f2'],
 ['4r3/ppp4k/8/8/4p1NP/8/P1P3PK/8 w - - 0 46','g4'],
 ['8/2p1k3/3pP1p1/2bP2K1/p7/6P1/8/2R5 b - - 2 43','c5'],
 ['6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1','e1'],
 ['8/8/8/3k4/8/8/4Q3/4K3 w - - 0 1','e2']
];
const checksExercises=checks.map(([fen,sq],i)=>{
 const b=new Chess(fen),targets=[...new Set(b.moves({square:sq,verbose:true}).filter(m=>/[+#]$/.test(m.san)).map(m=>m.to))];
 return select('work-checks-'+i,'Detecta los jaques',`Sin mover las piezas, marca todos los destinos de la pieza en ${sq} que darían jaque legal al rey rival.`,fen,targets,'Los jaques son candidatos que obligan a responder. Un jaque legal no es necesariamente una buena jugada.');
});
const development:[string,Square,Square][]=[
 [opening('e4 e5'),'g1','e5'],
 [opening('d4 d5'),'b1','d5'],
 [opening('e4 c5 Nf3 Nc6'),'f1','d5'],
 [opening('d4 Nf6 c4 e6'),'b1','d5'],
 [opening('e4 e5 Nf3 Nc6 Bc4 Bc5'),'b1','d5']
];
const developmentExercises=development.map(([fen,sq,target],i)=>{
 const b=new Chess(fen),piece=b.get(sq)!,allowed=b.moves({square:sq,verbose:true}).filter(m=>!m.captured&&new Chess(m.after).attackers(target,piece.color).includes(m.to));
 return move('work-develop-'+i,'Desarrollo con propósito',`Desarrolla la pieza de ${sq} sin capturar, de forma que desde su nueva casilla controle ${target}.`,fen,allowed,`El desarrollo cobra sentido cuando la pieza entra en juego y controla ${target}. Luego verifica su seguridad y la respuesta rival.`);
});
const escape:[string,'king'|'block'|'capture'][]=[
 ['6k1/5ppp/8/8/8/8/5PPP/r5K1 w - - 0 1','king'], // checked, no king exit if all pawns? replaced below
 ['6k1/8/8/8/8/8/4B3/r5K1 w - - 0 1','block'],
 ['4k3/8/8/8/8/8/4r3/4K3 w - - 0 1','capture'],
 ['4k3/8/8/8/8/2b5/8/4K3 w - - 0 1','king'],
 ['4k3/8/8/8/8/8/3q4/4K3 w - - 0 1','capture']
];
escape[0]=['6k1/8/8/8/8/8/5P2/r5K1 w - - 0 1','king'];
escape[3]=['4k3/8/8/8/8/2b5/8/4K3 w - - 0 1','king'];
const escapeExercises=escape.map(([fen,method],i)=>{
 const b=new Chess(fen);if(!b.isCheck())throw Error('El rey debe estar en jaque '+i);
 const allowed=b.moves({verbose:true}).filter(m=>method==='king'?m.piece==='k'&&!m.captured:method==='capture'?Boolean(m.captured):m.piece!=='k'&&!m.captured);
 const verb=method==='king'?'mueve el rey a una casilla segura sin capturar':method==='capture'?'captura la pieza que da jaque':'interpone una pieza entre el atacante y tu rey';
 return move('work-defense-'+i,'Tres respuestas al jaque',`Estás en jaque: ${verb}. Se acepta cualquier respuesta legal que cumpla ese objetivo.`,fen,allowed,'Para salir de un jaque, revisa las tres posibilidades: mover el rey, capturar al atacante o interponer una pieza cuando el jaque es de línea.');
});
const rookFens=[
 ['4k3/ppp2ppp/8/8/8/8/PPP2PPP/R3K3 w - - 0 1','a1'],
 ['k6r/pp2pppp/8/8/8/8/PP2PPPP/6K1 b - - 0 1','h8'],
 ['6k1/p1p2ppp/8/8/8/8/P1P2PPP/1R4K1 w - - 0 1','b1'],
 ['4k3/ppp1p1pp/8/8/8/8/PPP1P1PP/5R1K w - - 0 1','f1'],
 ['2kr4/1ppp2pp/8/8/8/8/1PPP2PP/2K5 b - - 0 1','d8']
] as const;
const rookExercises=rookFens.map(([fen,sq],i)=>{
 const board=new Chess(fen),c=board.turn(),opp=c==='w'?'b':'w';
 const allowed=board.moves({square:sq,verbose:true}).filter(m=>{
  if(m.from[0]===m.to[0]||m.captured)return false;
  const after=new Chess(m.after);
  return !after.board().flat().some(p=>p?.type==='p'&&p.square[0]===m.to[0])&&!after.isAttacked(m.to,opp);
 });
 return move('work-rooks-'+i,'Torres en autopistas',`Mueve la torre de ${sq} a otra columna totalmente abierta (sin peones de ningún bando) y a una casilla no atacada por el rival.`,fen,allowed,'Una columna abierta permite a la torre ejercer presión a distancia. La actividad tiene valor solo si la pieza permanece segura.');
});
const structures:[string,'passed'|'isolated'|'doubled'][]=[
 ['4k3/p1p3p1/8/2P1P2P/8/8/PP6/4K3 w - - 0 30','passed'],
 ['4k3/8/pp2pp1p/8/8/1P3P2/P1P4P/4K3 b - - 0 30','isolated'],
 ['4k3/pp3ppp/8/8/2P5/2P4P/P4PP1/4K3 w - - 0 30','doubled'],
 ['4k3/8/p3p1pp/p2p4/8/3P4/P4P2/4K3 b - - 0 30','passed'],
 ['4k3/6pp/8/8/P3P3/P3P2P/8/4K3 w - - 0 30','isolated']
];
const structureExercises=structures.map(([fen,key],i)=>{
 const c=new Chess(fen).turn();
 const labels={passed:'pasados',isolated:'aislados',doubled:'doblados'};
 const rules={passed:'Un peón pasado no tiene peones enemigos por delante en su columna ni en las dos columnas vecinas.',isolated:'Un peón aislado no tiene peones propios en ninguna columna adyacente.',doubled:'Los peones doblados comparten una misma columna con otro peón de su bando.'};
 return select('work-structure-'+i,'Detecta peones '+labels[key],`Marca TODOS los peones ${c==='w'?'blancos':'negros'} ${labels[key]}. ${rules[key]}`,fen,pawnStructure(fen,c)[key],rules[key]);
});
export const SKILL_WORKSHOPS=[
 lesson('workshop-initiative','unit-3','Desarrollo con iniciativa','Activa un caballo o alfil mientras atacas, defiendes el centro o creas una clavada.','development','aelyra',initiativeExercises,2),
 lesson('workshop-checks','unit-2','Detecta todos los jaques','Antes de elegir, inventaría los jaques legales de una pieza.','threats','varkhan',checksExercises,1),
 lesson('workshop-development','unit-3','Desarrollar con un propósito','Conecta el desarrollo de piezas con el control de casillas centrales.','development','varkhan',developmentExercises,1),
 lesson('workshop-escape','unit-4','Responder correctamente al jaque','Practica las tres familias de respuestas al jaque sin confiar en una sola.','safety','aelyra',escapeExercises,1),
 lesson('workshop-rooks','unit-5','Elegir columnas abiertas y seguras','Identifica columnas sin peones y coloca la torre sin regalarla.','strategy','varkhan',rookExercises),
 lesson('workshop-structure','unit-7','Leer la estructura de peones','Reconoce peones aislados, pasados y doblados antes de proponer un plan.','strategy','varkhan',structureExercises)
];
