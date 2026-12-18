import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {Chess} from 'chess.js';
import fs from 'node:fs';
import {puzzleStart} from '../src/services/puzzleFlow.ts';
import type {AcademyPuzzle} from '../src/types/index.ts';
import {ACADEMY_BOTS} from '../src/data/bots.ts';
import {selectBotMoveFromCandidates} from '../src/engine/botSelector.ts';
import type {EngineEvaluation} from '../src/types/index.ts';
const child=spawn(process.execPath,['node_modules/stockfish/bin/stockfish-19-lite-single.js']);
let listener:(line:string)=>void=()=>{};
createInterface({input:child.stdout}).on('line',line=>listener(line));
function send(command:string,until:string,receive?:(line:string)=>void):Promise<void>{return new Promise((resolve,reject)=>{const timer=setTimeout(()=>reject(new Error('UCI timeout '+command)),20000);listener=line=>{receive?.(line);if(line.startsWith(until)){clearTimeout(timer);resolve();}};child.stdin.write(command+'\n');});}
async function search(fen:string,depth:number,multipv:number,time:number,searchmove?:string){
 const out=new Map<number,EngineEvaluation>();
 child.stdin.write('setoption name Clear Hash\nsetoption name MultiPV value '+multipv+'\nposition fen '+fen+'\n');
 await send('go depth '+depth+' movetime '+time+(searchmove?' searchmoves '+searchmove:''),'bestmove',line=>{
 const m=line.match(/^info depth (\d+).*?multipv (\d+) score (cp|mate) (-?\d+)(?: (?:upperbound|lowerbound))?.*? pv (.+)$/);
 if(!m)return;const pv=m[5].trim().split(' ');out.set(+m[2],{depth:+m[1],multipv:+m[2],scoreCp:m[3]==='cp'?+m[4]:null,mateIn:m[3]==='mate'?+m[4]:null,bestMoveUci:pv[0],pv});
 });return [...out.values()];
}
const cp=(e:EngineEvaluation)=>e.mateIn!==null?(e.mateIn>0?10000-e.mateIn*100:-10000-e.mateIn*100):e.scoreCp??0;
let seed=97;const rng=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
try{
 await send('uci','uciok');await send('isready','readyok');
 const lines=['e4 e5 Nf3 Nc6 Bc4 Nf6','d4 d5 c4 e6 Nc3 Nf6','e4 c5 Nf3 d6 d4 cxd4 Nxd4 Nf6','e4 e5 Bc4 Nc6 Qh5 Nf6','e4 e5 Nf3 Nc6 Bb5 a6 Ba4 Nf6 O-O Be7','d4 Nf6 c4 g6 Nc3 Bg7 e4 d6','e4 e5 Nf3 d6 Bc4 Bg4','e4 e6 d4 d5 Nc3 Bb4','d4 d5 Nf3 Nf6 Bf4 c5','e4 c6 d4 d5 Nc3 dxe4 Nxe4','e4 e5 Nf3 f6 Nxe5 fxe5','e4 e5 f4 exf4 Nf3 g5'];
 const positions=lines.map(line=>{const b=new Chess();line.split(' ').forEach(m=>b.move(m));return b.fen();});
 positions.push('4k3/8/8/8/8/8/4K3/3R4 w - - 0 1','8/8/4k3/8/4P3/4K3/8/8 w - - 0 1','6k1/5ppp/8/8/8/8/5PPP/4R1K1 w - - 0 1','4k3/8/8/3q4/8/5N2/8/4K3 w - - 0 1');
 // Use diverse real positions from the included, validated Lichess packs.
 for(const band of [400,600,800,1000,1200]){
  const pack=JSON.parse(fs.readFileSync('public/data/lichess-'+band+'.json','utf8')) as AcademyPuzzle[];
  for(const i of [11,39,73,111,159,191]){const fen=puzzleStart(pack[i]);if(fen)positions.push(fen);}
 }
 if(process.argv.includes('--matches')){
   const results=[];
   const matchOpenings=['e4 e5','d4 d5','e4 c5','d4 Nf6'];
   for(let i=0;i<ACADEMY_BOTS.length-1;i++){
    let wins=0,losses=0,draws=0,unfinished=0;
    for(let g=0;g<matchOpenings.length;g++){
     const b=new Chess();matchOpenings[g].split(' ').forEach(m=>b.move(m));const strongColor=g%2===0?'w':'b';
     for(let ply=0;ply<100&&!b.isGameOver();ply++){
      const bot=ACADEMY_BOTS[b.turn()===strongColor?i+1:i];
      const c=await search(b.fen(),bot.searchDepth,bot.multiPvCount,bot.moveTimeMs);
      const m=selectBotMoveFromCandidates(b.fen(),bot,c,rng);if(!m)throw Error('No legal bot move');
      b.move({from:m.uci.slice(0,2),to:m.uci.slice(2,4),promotion:m.uci[4]});
     }
     const result=b.isCheckmate()?(b.turn()===strongColor?'loss':'win'):b.isDraw()?'draw':'unfinished';
     if(result==='win')wins++;if(result==='loss')losses++;if(result==='draw')draws++;if(result==='unfinished')unfinished++;
     console.log(JSON.stringify({strong:ACADEMY_BOTS[i+1].name,weak:ACADEMY_BOTS[i].name,strongColor,plies:b.history().length,result}));
    }
    results.push({strong:ACADEMY_BOTS[i+1].name,weak:ACADEMY_BOTS[i].name,wins,losses,draws,unfinished});
   }
   console.log(JSON.stringify(results,null,2));
 } else {
 const stats=ACADEMY_BOTS.map(b=>({bot:b.name,rating:b.estimatedRating,moves:0,loss:0,best:0,blunders:0}));
 for(const fen of positions){
  const ref=(await search(fen,12,1,250))[0];if(!ref)throw Error('No reference');
  for(let i=0;i<ACADEMY_BOTS.length;i++){
   const bot=ACADEMY_BOTS[i],s=stats[i],c=await search(fen,bot.searchDepth,bot.multiPvCount,bot.moveTimeMs);
   for(let j=0;j<3;j++){const chosen=selectBotMoveFromCandidates(fen,bot,c,rng);if(!chosen)throw Error('No legal bot move');
    const ev=chosen.uci===ref.bestMoveUci?ref:(await search(fen,12,1,250,chosen.uci))[0];if(!ev)throw Error('No ref score');
    const loss=Math.min(1000,Math.max(0,cp(ref)-cp(ev)));s.moves++;s.loss+=loss;s.best+=chosen.uci===ref.bestMoveUci?1:0;s.blunders+=loss>=200?1:0;
   }
  }
 }
 console.log(JSON.stringify(stats.map(s=>({bot:s.bot,rating:s.rating,moves:s.moves,meanCappedLossCp:Math.round(s.loss/s.moves),referenceBestPct:Math.round(100*s.best/s.moves),lossOver200Cp:s.blunders})),null,2));
 }
}finally{child.stdin.write('quit\n');child.kill();}
