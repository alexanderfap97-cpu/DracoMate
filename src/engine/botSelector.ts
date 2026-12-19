import type {BotProfile, EngineEvaluation} from '../types/index.ts';
import {Chess} from 'chess.js';
import {attentionRate,selectiveAttentionMove} from './humanAttention.ts';
import {tryPlayMove} from '../services/chessRules.ts';

function evalToCp(ev: EngineEvaluation): number {
  if (ev.mateIn !== null) {
    return ev.mateIn > 0 ? 10000 - ev.mateIn * 100 : -10000 - ev.mateIn * 100;
  }
  return ev.scoreCp ?? 0;
}

/**
 * Picks a bot move from real Stockfish MultiPV evaluations using controlled
 * human-plausible error shaping and style preferences.
 */
export function selectBotMoveFromCandidates(
  fen: string,
  bot: BotProfile,
  candidates: EngineEvaluation[],
  random:()=>number=Math.random,
): {uci: string; isIntentionalMistake: boolean} | null {
  const valid = candidates.filter((c) => c.bestMoveUci && (c.scoreCp!==null||c.mateIn!==null) && tryPlayMove(fen, c.bestMoveUci)).sort((a,b)=>evalToCp(b)-evalToCp(a));
  if (valid.length === 0) return null;
  if (random()<attentionRate(bot.estimatedRating)){
    const uci=selectiveAttentionMove(fen,bot,valid,random);
    if(uci){const known=valid.find(c=>c.bestMoveUci===uci);return {uci,isIntentionalMistake:Boolean(known&&evalToCp(valid[0])-evalToCp(known)>=80)};}
  }
  if (valid.length === 1) return {uci: valid[0].bestMoveUci, isIntentionalMistake: false};

  const bestScore = evalToCp(valid[0]);

  // Style bias: aggressive bots slightly favor captures/checks within tolerance
  const weighted = valid.map((c, idx) => {
    const score = evalToCp(c);
    const loss = bestScore - score;
    const played = tryPlayMove(fen, c.bestMoveUci);
    let styleBonus = 0;
    if (played) {
      const m=played.move, c0=new Chess(fen), c1=new Chess(played.nextFen);
      const castle=m.flags.includes('k')||m.flags.includes('q');
      const center=['d4','e4','d5','e5','c3','f3','c6','f6'];
      const opening=Number(fen.split(' ')[5])<=12;
      const ownRank=m.color==='w'?'1':'8';
      const endgame=c0.board().flat().filter(p=>p&&p.type!=='p'&&p.type!=='k').length<=5;
      const develop=opening&&['n','b'].includes(m.piece)&&m.from[1]===ownRank;
      if (bot.style==='tactico'||bot.style==='impulsivo') {
        if(m.captured)styleBonus+=35;
        if(m.san.includes('+')||m.san.includes('#'))styleBonus+=30;
        if(bot.style==='impulsivo'&&m.piece==='q'&&opening)styleBonus+=12;
      } else if(bot.style==='defensivo'){
        if(castle)styleBonus+=55;
        if(!m.captured&&m.piece!=='q')styleBonus+=12;
        if(develop)styleBonus+=16;
      } else if(bot.style==='posicional'){
        if(develop)styleBonus+=28;
        if(m.piece==='n'&&center.includes(m.to))styleBonus+=25;
        if(m.piece==='r'&&!c1.board().some(row=>row.some(p=>p?.type==='p'&&p.square[0]===m.to[0])))styleBonus+=32;
        if(castle)styleBonus+=25;
      } else if(bot.style==='finales'){
        if(endgame&&m.piece==='k'&&center.includes(m.to))styleBonus+=35;
        if(endgame&&m.piece==='p'&&((m.color==='w'&&Number(m.to[1])>=5)||(m.color==='b'&&Number(m.to[1])<=4)))styleBonus+=30;
        if(m.promotion)styleBonus+=45;
        if(develop||castle)styleBonus+=18;
      } else {
        if(develop||castle)styleBonus+=25;
        if(center.includes(m.to))styleBonus+=12;
        if(opening&&m.piece==='q'&&!m.captured)styleBonus-=12;
      }
    }
    return {c, idx, loss, score, styleBonus};
  });

  // Chance to choose a human-plausible suboptimal candidate within blunder cap
  const roll = random();
  if (roll < bot.errorProbability) {
    const plausible = weighted.filter(w=>w.idx>0&&w.loss>=15&&w.loss<=bot.maxBlunderCp&&(w.score>-9000||bot.estimatedRating<=600));
    if (plausible.length > 0) {
      const weights=plausible.map(w=>Math.max(.15, 1+w.styleBonus/32+(bot.estimatedRating<=600?w.loss/100:Math.min(2,w.loss/Math.max(45,bot.maxBlunderCp/3)))));
      let roll=random()*weights.reduce((a,b)=>a+b,0);
      const picked=plausible[weights.findIndex(v=>(roll-=v)<=0)]??plausible[plausible.length-1];
      return {uci: picked.c.bestMoveUci, isIntentionalMistake: true};
    }
  }

  // Otherwise pick the best move factoring tiny style preference inside top window
  const topWindow = weighted.filter((w) => w.loss <= (bot.estimatedRating>=1400?22:bot.estimatedRating>=800?35:60));
  topWindow.sort((a, b) => b.score + b.styleBonus - (a.score + a.styleBonus));
  return {
    uci: (topWindow[0] ?? weighted[0]).c.bestMoveUci,
    isIntentionalMistake: false,
  };
}

export function shouldBotResign(
  bot: BotProfile,
  evalFromBotPerspective: EngineEvaluation | null,
  consecutiveBadMoves: number,
): boolean {
  if (!evalFromBotPerspective||(evalFromBotPerspective.scoreCp===null&&evalFromBotPerspective.mateIn===null)) return false;
  // Never resign arbitrarily on a single bad position
  if (consecutiveBadMoves < 3) return false;
  const cp = evalToCp(evalFromBotPerspective);
  return cp <= bot.resignThresholdCp;
}

export function shouldBotAcceptDraw(
  bot: BotProfile,
  evalFromBotPerspective: EngineEvaluation | null,
): boolean {
  if (!evalFromBotPerspective||(evalFromBotPerspective.scoreCp===null&&evalFromBotPerspective.mateIn===null)) return false;
  const cp = evalToCp(evalFromBotPerspective);
  return cp <= bot.drawAcceptRangeCp;
}

export function pickDialogue(lines: string[]): string {
  if (lines.length === 0) return '';
  return lines[Math.floor(Math.random() * lines.length)];
}
