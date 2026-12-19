import {Chess, SQUARES, type Move, type Square, type Color, type PieceSymbol} from 'chess.js';
import {formatSanEs, PIECE_NAMES_ES as names, PIECE_VALUES as values, tryPlayMove} from './chessRules.ts';
import type {AnalyzedMove, MoveClassification} from '../types/index.ts';
import {isCritical} from './learning.ts';

export type ReviewBranch = 'played' | 'best' | 'other' | 'game' | 'defense';
export interface ReviewFrame {
  move: Move;
  label: string;
  note: string;
  balance: number;
  targets: Square[];
}
const side = (color: Color) => (color === 'w' ? 'Las blancas' : 'Las negras');
const san = (m: Move) => formatSanEs(m.san, false);
const piece = (p: PieceSymbol) => (p === 'r' || p === 'q' ? 'la ' : 'el ') + names[p];
const center: Square[] = ['d4', 'e4', 'd5', 'e5'];
const opposite = (c: Color) => (c === 'w' ? 'b' : 'w');
const introduces = (m: Move) => m.piece === 'p' && center.includes(m.to);
export function moveNumber(fen: string) {
  const fields = fen.split(' ');
  return fields[5] + (fields[1] === 'w' ? '.' : '…');
}
function attacks(board: Chess, m: Move) {
  return board
    .board()
    .flat()
    .filter((p) => p && p.color !== m.color && p.type !== 'p' && board.attackers(p.square, m.color).includes(m.to))
    .map((p) => p!)
    .sort((a, b) => (b.type === 'k' ? 100 : values[b.type]) - (a.type === 'k' ? 100 : values[a.type]));
}
function describe(m: Move, prev?: Move) {
  const after = new Chess(m.after),
    before = new Chess(m.before);
  const enemy = opposite(m.color);
  const targets = attacks(after, m);
  const king = after.findPiece({type: 'k', color: enemy})[0];
  const checking = after.isCheck();
  const checkers = checking ? after.attackers(king, m.color) : [];
  const squares = targets.map((t) => t.square);
  const focus = checking ? [king, ...squares.filter((s) => s !== king)] : squares;
  const capture = m.captured
    ? m.isEnPassant()
      ? 'capturan al paso el peón de ' + m.to[0] + m.from[1]
      : (prev?.captured && prev.to === m.to ? 'recapturan ' : 'capturan ') + piece(m.captured) + ' en ' + m.to
    : '';
  const who = side(m.color);
  let note = '';
  if (after.isCheckmate()) {
    const attacker = checkers[0],
      attackingPiece = after.get(attacker);
    note =
      who +
      ' dan mate. ' +
      (attackingPiece
        ? 'Desde ' + attacker + ', ' + piece(attackingPiece.type) + ' ataca al rey en ' + king + '. '
        : '') +
      'No hay escape, captura ni bloqueo legal.';
  } else if (after.isStalemate())
    note = 'Ahogado. El rey en ' + king + ' no está en jaque y su bando no tiene jugadas legales. Son tablas.';
  else if (after.isInsufficientMaterial())
    note = 'Queda material insuficiente para dar mate. La partida termina en tablas.';
  else if (after.isDrawByFiftyMoves())
    note = 'Se alcanzó el límite de cincuenta jugadas sin capturas ni avances de peón.';
  else if (m.promotion)
    note =
      who +
      ' ' +
      (capture ? capture + ' y ' : '') +
      'coronan en ' +
      m.to +
      '. El peón se convierte en ' +
      names[m.promotion] +
      (checking ? ' con jaque.' : '.');
  else if (checking) {
    const replies = after.moves();
    const other = targets.find((t) => t.type !== 'k');
    const check =
      checkers.length > 1
        ? 'dan jaque doble'
        : checkers[0] !== m.to
          ? 'descubren un jaque desde ' + checkers[0]
          : 'dan jaque al rey en ' + king;
    note = who + ' ' + (capture ? capture + ' y ' : '') + check + '.';
    if (other) note += ' Desde ' + m.to + ' también atacan ' + piece(other.type) + ' en ' + other.square + '.';
    if (replies.length === 1) note += ' La única respuesta legal es ' + formatSanEs(replies[0], false) + '.';
    else note += ' Hay ' + replies.length + ' respuestas legales.';
  } else if (m.isKingsideCastle() || m.isQueensideCastle())
    note =
      who +
      ' enrocan. El rey llega a ' +
      m.to +
      ' y la torre se activa en ' +
      (m.isKingsideCastle() ? 'f' : 'd') +
      m.to[1] +
      '.';
  else if (capture) {
    note = who + ' ' + capture + '.';
    const recapture =
      after.isAttacked(m.to, enemy) && after.moves({verbose: true}).find((n) => n.to === m.to && n.captured);
    if (recapture) note += ' Es posible recapturar con ' + san(recapture) + '.';
    else note += ' No hay recaptura inmediata en ' + m.to + '.';
  } else if (before.inCheck())
    note =
      who + (m.piece === 'k' ? ' apartan al rey del jaque llevándolo a ' : ' bloquean el jaque en ') + m.to + '.';
  else if (targets.length) {
    const victims = targets
      .slice(0, 2)
      .map((t) => piece(t.type) + ' en ' + t.square)
      .join(' y ');
    note = who + ' atacan ' + victims + ' desde ' + m.to + '.';
  } else {
    const controls = center.filter((s) => after.attackers(s, m.color).includes(m.to));
    const develops =
      ['b', 'n'].includes(m.piece) &&
      m.from[1] === (m.color === 'w' ? '1' : '8') &&
      Number(m.before.split(' ')[5]) <= 12;
    const exposed =
      after.isAttacked(m.to, enemy) && after.moves({verbose: true}).find((n) => n.to === m.to && n.captured);
    const saved = before.isAttacked(m.from, enemy) && !after.isAttacked(m.to, enemy);
    if (exposed)
      note =
        who + ' colocan ' + piece(m.piece) + ' en ' + m.to + '. El rival puede capturar con ' + san(exposed) + '.';
    else if (saved)
      note =
        who +
        ' apartan ' +
        piece(m.piece) +
        ' del ataque en ' +
        m.from +
        '. En ' +
        m.to +
        ' queda fuera de ataque.';
    else if (develops) note = who + ' desarrollan ' + piece(m.piece) + ' de ' + m.from + ' a ' + m.to + '.';
    else if (introduces(m)) note = who + ' ocupan el centro con el peón de ' + m.to + '.';
    else if (
      m.piece === 'r' &&
      !after
        .board()
        .flat()
        .some((p) => p?.type === 'p' && p.square[0] === m.to[0])
    )
      note =
        who + ' sitúan la torre en la columna abierta ' + m.to[0] + '. No hay peones que corten su recorrido.';
    else {
      const defended = after
        .board()
        .flat()
        .find(
          (p) =>
            p &&
            p.color === m.color &&
            p.type !== 'k' &&
            after.isAttacked(p.square, enemy) &&
            after.attackers(p.square, m.color).includes(m.to) &&
            !before.attackers(p.square, m.color).includes(m.from),
        );
      note = defended
        ? who +
          ' refuerzan la defensa de ' +
          piece(defended.type) +
          ' en ' +
          defended.square +
          ' desde ' +
          m.to +
          '.'
        : who + ' mueven ' + piece(m.piece) + ' de ' + m.from + ' a ' + m.to + '.';
    }
    if (controls.length) note += ' Desde ahí controla ' + controls.join(' y ') + '.';
    else if (!exposed && !saved && !develops && m.piece === 'p') {
      const open = after
        .board()
        .flat()
        .find(
          (p) =>
            p &&
            p.color === m.color &&
            ['b', 'q', 'r'].includes(p.type) &&
            after.attackers(m.from, m.color).includes(p.square),
        );
      if (open)
        note += ' Al despejar ' + m.from + ', ' + piece(open.type) + ' de ' + open.square + ' gana espacio.';
      else {
        const front = Number(m.to[1]) + (m.color === 'w' ? 1 : -1);
        const pressure = [-1, 1]
          .map((d) => 'abcdefgh'['abcdefgh'.indexOf(m.to[0]) + d])
          .filter(Boolean)
          .map((f) => f + front);
        note += ' El peón controla ' + pressure.join(' y ') + '.';
      }
    } else if (!exposed && !saved && !develops && m.piece !== 'p' && m.piece !== 'k') {
      const count = (board: Chess, square: Square) =>
        SQUARES.filter((t) => board.get(t)?.color !== m.color && board.attackers(t, m.color).includes(square))
          .length;
      const n = count(before, m.from),
        now = count(after, m.to);
      if (now !== n) note += ' Su alcance pasa de ' + n + ' a ' + now + ' casillas sin piezas propias.';
    }
    if (!focus.length) focus.push(...controls);
  }
  return {note, targets: focus.slice(0, 2)};
}

/** Replay only the legal prefix. A stored PV can end in a quiet position or mid-exchange. */
export function reviewFrames(fen: string, line: string[]): ReviewFrame[] {
  const result: ReviewFrame[] = [];
  let balance = 0;
  for (const uci of line.slice(0, 24)) {
    const play = tryPlayMove(fen, uci);
    if (!play || new Chess(fen).isGameOver()) break;
    const m = play.move;
    balance +=
      (m.color === 'w' ? 1 : -1) *
      ((m.captured ? values[m.captured] : 0) + (m.promotion ? values[m.promotion] - 1 : 0));
    result.push({move: m, label: moveNumber(fen) + ' ' + san(m), balance, ...describe(m, result.at(-1)?.move)});
    fen = play.nextFen;
  }
  return result;
}
const categories: Record<MoveClassification, string> = {
  brilliant: 'El motor valora el sacrificio por encima de las demás opciones analizadas, incluso tras la captura.',
  great: 'Destaca por la diferencia de evaluación con la segunda opción del motor.',
  best: 'Es una de las opciones mejor valoradas en este análisis.',
  excellent: 'Conserva casi toda la evaluación de la mejor opción.',
  good: 'Mantiene buena parte de las posibilidades de este bando.',
  book: 'Sigue una línea del repertorio de aperturas de DracoMate.',
  inaccuracy: 'Cede parte de la ventaja o facilita el juego del rival.',
  mistake: 'La posición empeora frente a la alternativa del motor.',
  miss: 'Se deja escapar una continuación ganadora o una ventaja importante.',
  blunder: 'El rival dispone de una continuación que cambia mucho la valoración.',
};
function lineEnding(frames: ReviewFrame[]) {
  const end = frames.at(-1);
  if (!end) return '';
  const board = new Chess(end.move.after);
  if (board.isCheckmate()) return side(end.move.color) + ' dan mate con ' + san(end.move) + '.';
  if (board.isDraw()) return 'La posición termina en tablas.';
  const b = end.balance;
  return b
    ? 'En este tramo, ' +
        (b > 0 ? 'blancas' : 'negras') +
        ' ganan ' +
        Math.abs(b) +
        ' punto' +
        (Math.abs(b) === 1 ? '' : 's') +
        ' de material neto.'
    : 'El balance de material no cambia en este tramo.';
}
export function buildReview(m: AnalyzedMove, gameUcis: string[] = []) {
  const played = reviewFrames(m.fenBefore, [m.uci, ...(m.replyLine ?? [])]);
  const best =
    m.bestMoveUci && m.bestMoveUci !== m.uci
      ? reviewFrames(m.fenBefore, m.bestLine?.[0] === m.bestMoveUci ? m.bestLine : [m.bestMoveUci])
      : [];
  const other = !best.length && m.otherLine?.[0] !== m.uci ? reviewFrames(m.fenBefore, m.otherLine ?? []) : [];
  const first = played[0]?.move,
    reply = played[1]?.move,
    alt = best[0]?.move;
  const sign = m.color === 'w' ? 1 : -1;
  const divergence = played.findIndex((f, i) => gameUcis[i] && gameUcis[i] !== f.move.lan);
  const game = divergence > 0 ? reviewFrames(m.fenBefore, gameUcis.slice(0, Math.max(8, divergence + 2))) : [];
  let reason = m.classification ? categories[m.classification] : '';
  const lines = {played, best, other, game, defense: [] as ReviewFrame[]};
  let why = played[0]?.note ?? 'Vuelve a analizar la partida para reconstruir la jugada.';
  let comparison = '';
  if (first && isCritical(m) && alt) {
    const mateAgainst = (m.mateAfter ?? 0) * sign < 0;
    const mateMissed = (m.mateBefore ?? 0) * sign > 0 && (m.mateAfter ?? 0) * sign <= 0;
    const same = reply ? tryPlayMove(alt.after, played[1].move.lan)?.move : null;
    if (reply?.san.endsWith('#')) {
      why = san(first) + ' permite ' + san(reply) + '. ' + played[1].note;
      if (!same)
        comparison = 'Con ' + san(alt) + ', ' + san(reply).replace('#', '') + ' ya no es una respuesta legal.';
      else if (!same.san.endsWith('#')) {
        comparison = 'Con ' + san(alt) + ', ' + san(same) + ' ya no da mate.';
        if (same.san.endsWith('+')) {
          const replies = new Chess(same.after).moves({verbose: true});
          const defense = replies.find((r) => r.from === first.from) ?? replies[0];
          if (defense) {
            lines.defense = reviewFrames(m.fenBefore, [alt.lan, same.lan, defense.lan]);
            comparison +=
              ' ' +
              side(m.color) +
              ' pueden ' +
              (defense.piece === 'k'
                ? 'mover el rey'
                : defense.captured
                  ? 'capturar la pieza que da jaque'
                  : 'bloquear el jaque') +
              ' con ' +
              san(defense) +
              '.';
            if (defense.from === first.from && first.piece === 'p' && alt.from !== first.from)
              why += ' El peón de ' + first.from + ' ya avanzó y no puede jugar ' + san(defense) + '.';
          }
        }
      }
    } else if (mateMissed) {
      why =
        'El motor encontraba mate en ' +
        Math.abs(m.mateBefore!) +
        ' con ' +
        san(alt) +
        '. Tras ' +
        san(first) +
        ' ya no detecta ese mate.' +
        (reply ? ' El rival puede responder ' + san(reply) + '.' : '');
    } else if (mateAgainst && reply) {
      why =
        'Tras ' +
        san(first) +
        ', el motor anuncia mate en ' +
        Math.abs(m.mateAfter!) +
        ' para ' +
        (m.color === 'w' ? 'negras' : 'blancas') +
        '. La secuencia empieza con ' +
        san(reply) +
        '. ' +
        played[1].note;
    } else if (reply?.captured) {
      why = 'Tras ' + san(first) + ', el rival puede jugar ' + san(reply) + '. ' + played[1].note;
      if (same?.captured !== reply.captured)
        comparison =
          'Con ' + san(alt) + ' el rival no dispone de esa misma captura de ' + names[reply.captured] + '.';
      else {
        const counter = new Chess(same.after).moves({verbose: true}).find((r) => r.to === same.to && r.captured);
        const realCounter = new Chess(reply.after)
          .moves({verbose: true})
          .some((r) => r.to === reply.to && r.captured);
        if (counter && !realCounter) {
          comparison =
            'Con ' +
            san(alt) +
            ', si el rival insiste en ' +
            san(same) +
            ', se puede recapturar con ' +
            san(counter) +
            '.';
          lines.defense = reviewFrames(m.fenBefore, [alt.lan, same.lan, counter.lan]);
        }
      }
    } else if (reply) {
      why += ' El rival puede responder ' + san(reply) + '. ' + played[1].note;
    }
    if (!comparison) comparison = 'En cambio, ' + san(alt) + ' es la preferencia del motor. ' + best[0].note;
  } else if (alt) comparison = 'Otra posibilidad es ' + san(alt) + '. ' + best[0].note;
  else if (other.length) comparison = 'Compara con ' + san(other[0].move) + '. ' + other[0].note;
  if (first && reply && m.classification === 'brilliant') why += ' Tras ' + san(reply) + ', ' + played[1].note;
  if (isCritical(m)) {
    const end = played.at(-1);
    if (end && end.balance * sign < 0 && !new Chess(end.move.after).isGameOver()) {
      reason = lineEnding(played) + ' Comprueba si todavía hay recapturas.';
    } else if (m.mateAfter !== null || m.mateBefore !== null) reason = '';
    else if (m.cpLoss !== null && m.cpLoss > 0 && m.cpLoss < 9000)
      reason =
        'El motor estima una pérdida de ' +
        (m.cpLoss / 100).toFixed(2) +
        ' en la evaluación de ' +
        (m.color === 'w' ? 'blancas' : 'negras') +
        '.';
  }
  if (first?.san.endsWith('#')) reason = 'La partida termina aquí.';
  else if (!isCritical(m) && first) {
    const event = played
      .slice(1)
      .find(
        (f) =>
          f.move.color === first.color &&
          (f.move.san.endsWith('#') ||
            f.move.promotion ||
            (f.move.captured && values[f.move.captured] >= 3 && f.balance * sign > 0)),
      );
    if (event)
      reason +=
        ' En esta línea aparece ' +
        event.label +
        ', ' +
        (event.move.san.endsWith('#')
          ? 'que da mate.'
          : event.move.promotion
            ? 'que corona el peón.'
            : 'que captura ' + piece(event.move.captured!) + ' en ' + event.move.to + '.');
    else if (m.categoryGap !== undefined && m.categoryGap > 0 && other.length)
      reason +=
        ' A esta profundidad, ' +
        san(first) +
        ' supera a ' +
        san(other[0].move) +
        ' por ' +
        (m.categoryGap / 100).toFixed(2) +
        ' en la evaluación.';
    else if (
      alt &&
      m.cpLoss !== null &&
      m.cpLoss > 0 &&
      m.cpLoss < 9000 &&
      m.mateBefore === null &&
      m.mateAfter === null
    )
      reason += ' La diferencia estimada es de ' + (m.cpLoss / 100).toFixed(2) + '.';
  }
  const outcomes = {
    played: lineEnding(played),
    best: lineEnding(best),
    other: lineEnding(other),
    defense: lineEnding(lines.defense),
    game: lineEnding(game),
  };
  return {lines, why, reason, comparison, outcomes};
}
