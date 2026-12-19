import {Chess} from 'chess.js';
import {ACADEMY_BOTS} from '../data/bots.ts';
import type {BotProfile} from '../types/index.ts';

/** Stockfish 19 Lite WASM advertises these exact UCI_Elo bounds. */
export const NATIVE_ELO_MIN=1320;
export const NATIVE_ELO_MAX=3190;
export const STOCKFISH_LEVELS=[250,400,600,800,1000,1200,1320,1500,1700,1900,2200,2500,2800,3190,0] as const;
export function stockfishMode(rating:number){
  return rating===0?'full':rating<NATIVE_ELO_MIN?'practice':'limited';
}
export function stockfishId(rating:number){return 'stockfish-19-'+stockfishMode(rating);}
export function stockfishLabel(rating:number){
  return rating===0?'Stockfish 19 · Fuerza máxima':`Stockfish 19 · ${rating} ${rating<NATIVE_ELO_MIN?'práctica':'Elo UCI'}`;
}
export function stockfishPracticeProfile(rating:number):BotProfile{
  const base=ACADEMY_BOTS.reduce((a,b)=>Math.abs(b.estimatedRating-rating)<Math.abs(a.estimatedRating-rating)?b:a);
  return {...base,id:'stockfish-practice',name:'Stockfish',style:'equilibrado',estimatedRating:rating};
}
/** Pause while the reply is computed (not after an arbitrary extra search).
 * More tactical / complex positions invite longer reflection. */
export function thinkTimeMs(fen:string,rating:number,random= Math.random){
  const board=new Chess(fen);
  const moves=board.moves();
  const complexity=Math.min(1,moves.length/42);
  const check=board.isCheck()?450:0;
  return Math.round(2000+complexity*650+check+Math.min(1,(rating||2000)/1800)*350+random()*1300);
}
export async function waitForThinkTime(startedAt:number,targetMs:number,signal?:AbortSignal):Promise<void>{
  if(signal?.aborted)throw new Error('Turno cancelado');
  const remaining=targetMs-(Date.now()-startedAt);
  if(remaining<=0)return;
  await new Promise<void>((resolve,reject)=>{
    const cleanup=()=>signal?.removeEventListener('abort',cancel);
    const timer=setTimeout(()=>{cleanup();resolve();},remaining);
    function cancel(){clearTimeout(timer);cleanup();reject(new Error('Turno cancelado'));}
    signal?.addEventListener('abort',cancel,{once:true});
  });
}
