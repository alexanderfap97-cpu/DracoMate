import type {BotProfile, EngineEvaluation} from '../types/index.ts';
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
  if (valid.length === 1) return {uci: valid[0].bestMoveUci, isIntentionalMistake: false};

  const bestScore = evalToCp(valid[0]);

  // Style bias: aggressive bots slightly favor captures/checks within tolerance
  const weighted = valid.map((c, idx) => {
    const score = evalToCp(c);
    const loss = bestScore - score;
    const played = tryPlayMove(fen, c.bestMoveUci);
    let styleBonus = 0;
    if (played) {
      if (bot.style === 'tactico' || bot.style === 'impulsivo') {
        if (played.move.captured) styleBonus += 25;
        if (played.move.san.includes('+')) styleBonus += 20;
      } else if (bot.style === 'defensivo') {
        if (played.move.flags.includes('k') || played.move.flags.includes('q')) styleBonus += 35;
        if (!played.move.captured && played.move.piece !== 'q') styleBonus += 10;
      }
    }
    return {c, idx, loss, score, styleBonus};
  });

  // Chance to choose a human-plausible suboptimal candidate within blunder cap
  const roll = random();
  if (roll < bot.errorProbability) {
    const plausible = weighted.filter(w=>w.idx>0&&w.loss>=15&&w.loss<=bot.maxBlunderCp&&(w.score>-9000||bot.estimatedRating<=600));
    if (plausible.length > 0) {
      const weights=plausible.map(w=>Math.max(1, 1+w.styleBonus/25+(bot.estimatedRating<=600?w.loss/100:1-w.loss/Math.max(1,bot.maxBlunderCp))));
      let roll=random()*weights.reduce((a,b)=>a+b,0);
      const picked=plausible[weights.findIndex(v=>(roll-=v)<=0)]??plausible[plausible.length-1];
      return {uci: picked.c.bestMoveUci, isIntentionalMistake: true};
    }
  }

  // Otherwise pick the best move factoring tiny style preference inside top window
  const topWindow = weighted.filter((w) => w.loss <= (bot.estimatedRating>=1000?10:35));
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
