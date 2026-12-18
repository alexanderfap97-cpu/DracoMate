// Converts downloaded CC0 Lichess puzzle rows into validated offline packs.
// Source: https://database.lichess.org/#puzzles
import fs from 'node:fs';
import {Chess} from 'chess.js';
const dir=process.argv[2]; if(!dir) throw Error('Pass directory containing downloaded JSON rows');
const themeMap={mateIn1:'Mate en una',mateIn2:'Mate en dos',mateIn3:'Mate en tres',mateIn4:'Mate en cuatro',mateIn5:'Mate en cinco o más',fork:'Ataque doble',pin:'Clavada',skewer:'Enfilada',discoveredAttack:'Ataque descubierto',hangingPiece:'Pieza indefensa',trappedPiece:'Pieza atrapada',defensiveMove:'Defensa',promotion:'Coronación',endgame:'Final',backRankMate:'Mate de pasillo',advantage:'Ganar ventaja',crushing:'Ventaja decisiva',sacrifice:'Sacrificio',interference:'Interferencia',deflection:'Desviación',attraction:'Atracción',clearance:'Despeje',zugzwang:'Zugzwang'};
const seen=new Set();
for(const band of [400,600,800,1000,1200]){
 const rows=[0,100,200].flatMap(n=>JSON.parse(fs.readFileSync(dir+'/'+band+'-'+n+'.json','utf8')));
 const valid=[];
 for(const r of rows){
  if(seen.has(r.PuzzleId))continue;const [setup,...moves]=r.Moves.split(' ');if(!moves.length||moves.length%2===0)continue;
  try{const b=new Chess(r.FEN);for(const m of [setup,...moves]) b.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]});}catch{continue;}
  const t=r.Themes,title=t.map(x=>themeMap[x]).find(Boolean)??'Encuentra la mejor jugada';
  const skill=t.includes('mate')?'checkmate':t.includes('defensiveMove')?'safety':t.includes('endgame')?'endgames':t.includes('hangingPiece')?'vision':'tactics';
  const hint=skill==='checkmate'?'Busca jaques y comprueba las casillas de escape.':skill==='safety'?'Identifica qué amenaza la última jugada y cómo neutralizarla.':skill==='endgames'?'Calcula la actividad de los reyes, peones pasados y respuestas forzadas.':'Examina jaques, capturas y amenazas antes de decidir.';
  seen.add(r.PuzzleId);
  valid.push({id:'lichess-'+r.PuzzleId,source:'lichess',sourceUrl:'https://lichess.org/training/'+r.PuzzleId,title,fen:r.FEN,setupMoveUci:setup,solutionMovesUci:moves,acceptAnyMateInOne:t.includes('mateIn1'),rating:r.Rating,themes:t.map(x=>themeMap[x]??x),skill,hint,explanation:'Problema de Lichess: '+title+'. Has completado la variante de '+Math.ceil(moves.length/2)+' jugada(s) propia(s). Revisa la respuesta del rival antes de avanzar.'});
 }
 const other=valid.filter(p=>p.skill!=='checkmate');const mates=valid.filter(p=>p.skill==='checkmate');
 const selected=[...other.slice(0,120),...mates.slice(0,200-Math.min(120,other.length))];if(selected.length<200) selected.push(...other.slice(120,120+200-selected.length));
 selected.sort((a,b)=>a.rating-b.rating);
 fs.writeFileSync('public/data/lichess-'+band+'.json',JSON.stringify(selected)+'\n');console.log(band,selected.length,selected.filter(x=>x.skill==='checkmate').length);
}
