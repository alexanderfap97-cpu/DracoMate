import {Chess, type Color, type Square} from 'chess.js';
import type {SkillProgress} from '../types/index.ts';
import {PIECE_NAMES_ES, PIECE_VALUES} from './chessRules.ts';
import {learningFocus} from './learning.ts';

// Ask about observable facts only. The player still decides and calculates the move.
export function positionCoach(fen: string, player: Color, stats: SkillProgress[]) {
  const board = new Chess(fen);
  if (board.turn() !== player) return 'Mientras responde el rival, calcula su jaque o captura más incómodos.';
  const moves = board.moves({verbose: true});
  if (!moves.length) return '';
  if (board.isCheck())
    return 'Tu rey está en jaque. Compara las respuestas legales y comprueba qué pieza quedaría expuesta.';
  if (moves.some((m) => m.san.endsWith('#')))
    return 'Tienes un mate en una. ¿Qué jaque deja al rey sin captura, bloqueo ni escape?';
  const opp = player === 'w' ? 'b' : 'w';
  const loose = board
    .board()
    .flat()
    .filter(
      (p) =>
        p &&
        p.color === player &&
        p.type !== 'p' &&
        p.type !== 'k' &&
        board.isAttacked(p.square, opp) &&
        !board.isAttacked(p.square, player),
    )
    .sort((a, b) => PIECE_VALUES[b!.type] - PIECE_VALUES[a!.type])[0];
  if (loose)
    return (
      'Tu ' +
      PIECE_NAMES_ES[loose.type] +
      ' en ' +
      loose.square +
      ' está bajo ataque y sin apoyo. ¿Conviene retirarlo, defenderlo o crear una amenaza mayor?'
    );
  const focus = learningFocus(stats, []).skill;
  const opening = Number(fen.split(' ')[5]) <= 12;
  const rank = player === 'w' ? '1' : '8';
  const ready = ['b', 'g', 'c', 'f']
    .map((file) => (file + rank) as Square)
    .filter((sq) => {
      const p = board.get(sq);
      return (
        p?.color === player &&
        p.type === ('bg'.includes(sq[0]) ? 'n' : 'b') &&
        moves.some((m) => m.from === sq)
      );
    });
  const forcing = moves.some((m) => m.san.endsWith('+') || m.captured);
  if (opening && ready.length && (focus === 'development' || !forcing)) {
    const square = ready[0];
    const center = (['d4', 'e4', 'd5', 'e5'] as Square[]).find((target) =>
      moves.some((m) => m.from === square && new Chess(m.after).attackers(target, player).includes(m.to)),
    );
    const goal = center ? 'que controle ' + center : 'que apoye a otra pieza';
    return (
      'Tu ' +
      PIECE_NAMES_ES[board.get(square)!.type] +
      ' sigue en ' +
      square +
      '. Busca una salida ' +
      goal +
      '. ¿Puede el rival castigarla?'
    );
  }
  if (forcing)
    return 'Hay un jaque o una captura disponible. Calcula la mejor respuesta rival y compara el resultado con una jugada tranquila.';
  if (opening && moves.some((m) => m.isKingsideCastle() || m.isQueensideCastle()))
    return 'Ya puedes enrocar. Compara la seguridad del rey ahora y después del enroque.';
  if (
    board
      .board()
      .flat()
      .filter((p) => p && p.type !== 'k' && p.type !== 'p').length <= 4
  )
    return '¿Qué rey llega antes a los peones? Cuenta los tiempos y comprueba si hay una amenaza de coronación.';
  return 'Localiza tu pieza menos activa. ¿Puedes mejorarla y atacar dos objetivos sin dejar material indefenso?';
}
