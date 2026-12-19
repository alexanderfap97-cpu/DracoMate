import {Chess,type Move} from 'chess.js';
import type {BotProfile,EngineEvaluation} from '../types/index.ts';
const PIECE_VALUE={p:100,n:320,b:330,r:500,q:900,k:0};
const CENTRAL=new Set(['d4','e4','d5','e5','c4','f4','c5','f5','c3','f3','c6','f6']);
const uci=(m:Move)=>m.from+m.to+(m.promotion??'');
/** A teaching opponent models selective attention, not a hidden random legal move.
 * On some turns it looks at immediate material, checks, development and a
 * limited safety scan, instead of seeing the deep engine's favorite move.
 * This is a heuristic, not a human-trained neural model or a certified Elo. */
export function attentionRate(rating:number){
  if(rating<=250)return .93;
  if(rating<=400)return .68;
  if(rating<=600)return .54;
  if(rating<=800)return .29;
  if(rating<=1000)return .16;
  if(rating<=1200)return .10;
  if(rating<=1400)return .075;
  return .032;
}
export function selectiveAttentionMove(fen:string,bot:BotProfile,candidates:EngineEvaluation[],random:()=>number){
  const board=new Chess(fen),moves=board.moves({verbose:true});
  if(!moves.length)return null;
  const rating=bot.estimatedRating,own=board.turn(),opp=own==='w'?'b':'w';
  const opening=Number(fen.split(' ')[5])<=10;
  const ownRank=own==='w'?'1':'8';
  const endgame=board.board().flat().filter(p=>p&&p.type!=='p'&&p.type!=='k').length<=5;
  // The safety scan is a per-turn cognitive decision, not omniscient engine information.
  const safetyScan=random()<Math.min(.97,.12+(rating-250)/1700);
  const focus=random();
  const engineSet=new Set(candidates.map(c=>c.bestMoveUci));
  const scored=moves.map(m=>{
    let score=0;
    const center=CENTRAL.has(m.to);
    const developed=opening&&['n','b'].includes(m.piece)&&m.from[1]===ownRank;
    const castle=m.flags.includes('k')||m.flags.includes('q');
    // Easy-to-see cues, common human biases and preferred strategic ideas.
    if(m.captured)score+=PIECE_VALUE[m.captured]*(focus<.45?1.15:.55);
    if(m.san.includes('+'))score+=bot.style==='tactico'||bot.style==='impulsivo'?115:45;
    if(m.san.includes('#'))score+=rating>=600?3000:focus<.55?1000:125;
    if(m.promotion)score+=PIECE_VALUE[m.promotion]*.8;
    if(developed)score+=bot.style==='posicional'?115:70;
    if(center)score+=48+(m.piece==='n'?22:0);
    if(castle)score+=bot.style==='defensivo'?170:90;
    if(opening&&m.piece==='q'&&!m.captured)score+=bot.style==='impulsivo'||bot.style==='tactico'?30:-50;
    if(opening&&m.piece==='k'&&!castle)score-=90;
    if(opening&&m.piece==='r'&&!m.captured)score-=55;
    if(endgame&&m.piece==='k'&&center)score+=bot.style==='finales'?135:70;
    if(endgame&&m.piece==='p')score+=55;
    // Even an inexperienced player sometimes notices an obvious capture.
    if(safetyScan){
      const after=new Chess(m.after);
      if(m.piece!=='k'&&after.isAttacked(m.to,opp)){
        const defended=after.isAttacked(m.to,own);
        score-=PIECE_VALUE[m.piece]*(defended?.18:.82);
      }
      // Scan for undefended friendly major/minor pieces only at higher tiers.
      if(rating>=800){
        for(const p of after.board().flat()){
          if(!p||p.color!==own||p.type==='k'||p.type==='p'||p.square===m.to)continue;
          if(after.isAttacked(p.square,opp)&&!after.isAttacked(p.square,own))score-=PIECE_VALUE[p.type]*.48;
        }
      }
    }
    if(engineSet.has(uci(m)))score+=rating>=1000?120:rating>=600?35:0;
    // Score jitter provides varied decisions across identical positions.
    return {m,score};
  }).sort((a,b)=>b.score-a.score);
  const temperature=rating<=400?155:rating<=800?105:rating<=1200?65:38;
  const top=scored.slice(0,Math.min(scored.length,rating<=400?12:rating<=800?8:5));
  const weights=top.map(x=>Math.exp((x.score-top[0].score)/temperature));
  let roll=random()*weights.reduce((s,w)=>s+w,0);
  const index=weights.findIndex(w=>(roll-=w)<=0);
  return uci(top[index<0?top.length-1:index].m);
}
