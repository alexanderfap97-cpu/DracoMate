import type {ReviewItemRecord} from '../types/index.ts';
const INTERVAL_LADDER=[1,3,7,14,30];
const DAY=86400000;
export function createReviewItem(params: Pick<ReviewItemRecord,'id'|'itemType'|'refId'|'skill'|'fen'|'solutionUci'|'prompt'|'explanation'|'alternativeUcis'|'targetSquares'|'choices'|'continuationUci'|'acceptAnyMateInOne'>,now=Date.now()):ReviewItemRecord {
  return {...params,intervalDays:0,repetitions:0,easeFactor:2.5,dueAt:now,lastResult:'wrong',updatedAt:now};
}
export function scheduleNextReview(item:ReviewItemRecord,succeeded:boolean,assisted=false,now=Date.now()):ReviewItemRecord {
  if(!succeeded||assisted)return {...item,repetitions:0,intervalDays:succeeded?1:0,easeFactor:Math.max(1.3,item.easeFactor-.2),dueAt:now+(succeeded?DAY:10*60000),lastResult:succeeded?'correct':'wrong',updatedAt:now};
  const repetitions=item.repetitions+1,intervalDays=INTERVAL_LADDER[Math.min(INTERVAL_LADDER.length-1,repetitions-1)];
  return {...item,repetitions,intervalDays,easeFactor:Math.min(3,item.easeFactor+.08),dueAt:now+intervalDays*DAY,lastResult:'correct',updatedAt:now};
}
export function getDueReviews(items:ReviewItemRecord[],now=Date.now()){return items.filter(i=>i.dueAt<=now).sort((a,b)=>a.dueAt-b.dueAt);}
