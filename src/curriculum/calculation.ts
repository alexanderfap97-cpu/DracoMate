import type {LessonDefinition,LessonExercise} from '../types/index.ts';
// CC0 Lichess position data, with original Spanish explanations.
// Each first move leaves exactly one legal reply; the last move is checkmate.
const examples=[
 ['01fBk','7k/8/8/2prp3/1p2Nnp1/1P4P1/P4R1P/7K b - - 0 40','d5d1','f2f1','d1f1','Torre por la primera fila','La torre negra entra en d1 con jaque. La única defensa es Tf1; la torre captura y da mate.'],
 ['03BFA','8/R7/3r4/4p1p1/4Pp1k/5P2/5K2/8 w - - 0 47','a7h7','d6h6','h7h6','Rey encerrado en el final','El jaque en h7 obliga a la torre rival a cubrir h6. Tu rey y los peones restringen las salidas; Txh6 es mate.'],
 ['00nS6','r3r1k1/5ppp/p1p2b2/3q1b2/8/5N1P/PP2QPP1/R1B1R1K1 w - - 2 20','e2e8','a8e8','e1e8','Sacrificio de dama','La dama captura en e8 con jaque y fuerza Txe8. La torre de e1 recaptura con mate en la octava fila.'],
 ['038Ql','r5k1/q4p1p/r2p4/3QpPb1/4P3/1N3P2/1PP4P/1K1RR3 b - - 2 26','a6a1','b3a1','a7a1','Desviar al defensor','La torre baja a a1 con jaque y obliga al caballo a capturarla. La dama en a7 toma en a1 y da mate.'],
 ['01xow','7k/ppq3pp/2pNQpn1/2Pp4/8/6P1/PP4PP/3rN1K1 w - - 1 25','e6e8','g6f8','e8f8','Eliminar la última defensa','La dama da jaque en e8; el caballo solo puede cubrir f8. La dama lo captura y termina la partida.'],
] as const;
export const CALCULATION_LESSON:LessonDefinition={
 id:'u9-calculation-mate2',unitId:'unit-9',order:99,title:'Calcula el mate en dos',subtitle:'Predice la defensa y completa la combinación en el tablero',nodeType:'lesson',skill:'checkmate',difficulty:2,mentorId:'varkhan',
 objectives:['Reconocer jaques que fuerzan una única respuesta.','Calcular la respuesta rival antes de mover.','Completar cinco redes de mate con dos jugadas propias.'],
 prerequisites:[],conceptSummary:'Un jaque no es necesariamente la mejor jugada. Calcula primero cómo puede responder el rey, si puede interponer una pieza o capturar al atacante. Aquí comprobarás cinco posiciones con una defensa forzada.',
 summaryTakeaways:['Un sacrificio puede ser correcto si la respuesta es forzada y termina en mate.','Piensa en dos jugadas propias, no solo en el primer jaque.','Comprueba siempre las casillas de escape y las defensas.'],xpReward:80,crystalReward:20,published:true,
 references:examples.map(x=>'https://lichess.org/training/'+x[0]),
 exercises:examples.map(([id,fen,a,b,c,title,explanation],i):LessonExercise=>({
 id:'u9-mate2-'+id,type:'sequence',stageLabel:i===0?'Demostración guiada':i===4?'Resolución independiente':'Calcula y ejecuta',title,prompt:'Encuentra el primer jaque que obliga a una única defensa. Después da mate.',fen,orientation:fen.split(' ')[1] as 'w'|'b',solutions:[a],sequence:{playerMoves:[a,c],opponentReplies:[b],goal:'checkmate'},hintPieceSquare:a.slice(0,2),hintArrow:{from:a.slice(0,2),to:a.slice(2,4),color:'gold'},
 hints:['Primero busca los jaques posibles.','Observa las casillas de escape y las piezas que pueden interponerse.','Busca una pieza que pueda entrar en la línea del rey.','Prueba el jaque hacia '+a.slice(2,4)+'.','La primera jugada es '+a.slice(0,2)+'–'+a.slice(2,4)+'. Calcula la respuesta.'],
 successExplanation:explanation,errorExplanation:'La combinación de esta posición necesita un jaque inicial que obligue a una única respuesta. Vuelve a calcular la defensa.',principle:'Antes de ejecutar el primer jaque, comprueba la mejor respuesta del rival y el mate final.'}))
};
