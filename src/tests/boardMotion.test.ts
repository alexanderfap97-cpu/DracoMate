import {describe,it,expect} from 'vitest';
import {Chess} from 'chess.js';
import {resolveBoardTransition} from '../services/boardMotion.ts';
import {tryPlayMove} from '../services/chessRules.ts';

describe('board animations only follow genuine adjacent moves',()=>{
 const start=new Chess().fen();
 it('does not animate a load, changed orientation or unrelated state',()=>{
  expect(resolveBoardTransition(null,start,{from:'e2',to:'e4'},'p')).toBeNull();
  expect(resolveBoardTransition(start,start,{from:'e2',to:'e4'},'p')).toBeNull();
  const next=tryPlayMove(start,'e2e4')!.nextFen;
  const two=tryPlayMove(next,'e7e5')!.nextFen;
  expect(resolveBoardTransition(start,two,{from:'e7',to:'e5'},'p')).toBeNull();
 });
 it('handles an ordinary move, castling, en passant and promotion',()=>{
  const cases=[{fen:start,uci:'e2e4',type:'p'},{fen:'r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 1',uci:'e1g1',type:'k'},{fen:'4k3/8/8/3pP3/8/8/8/4K3 w - d6 0 1',uci:'e5d6',type:'p'},{fen:'4k3/P7/8/8/8/8/8/4K3 w - - 0 1',uci:'a7a8q',type:'q'}] as const;
  for(const c of cases){const next=tryPlayMove(c.fen,c.uci)!;expect(resolveBoardTransition(c.fen,next.nextFen,{from:c.uci.slice(0,2),to:c.uci.slice(2,4)},c.type)).toBeTruthy();}
 });
});
