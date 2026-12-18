import {Chess, type Move, type PieceSymbol, type Square} from 'chess.js';
import type {PieceColor, PieceType} from '../types/index.ts';

export const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const PIECE_NAMES_ES: Record<PieceType, string> = {
  p: 'peón',
  n: 'caballo',
  b: 'alfil',
  r: 'torre',
  q: 'dama',
  k: 'rey',
};

export const ALL_FILES = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'] as const;
export const ALL_RANKS = ['8', '7', '6', '5', '4', '3', '2', '1'] as const;

const EN_TO_ES_PIECE: Record<string, {letter: string; symbol: string}> = {
  K: {letter: 'R', symbol: '♔'},
  Q: {letter: 'D', symbol: '♕'},
  R: {letter: 'T', symbol: '♖'},
  B: {letter: 'A', symbol: '♗'},
  N: {letter: 'C', symbol: '♘'},
};

const ES_TO_EN_PIECE: Record<string, string> = {
  R: 'K',
  D: 'Q',
  T: 'R',
  A: 'B',
  C: 'N',
};

/**
 * Converts a standard algebraic move (e.g. "Nf3", "Qxh7#", "e8=Q") into
 * Spanish algebraic notation with chess symbols ("♘ Cf3", "♕ Dxh7#", "e8=♕D").
 */
export function formatSanEs(san: string, withSymbol = true): string {
  const trimmed = san.trim();
  if (!trimmed) return san;
  if (/^[O0]-[O0](-[O0])?[+#!?]*$/.test(trimmed)) {
    return trimmed.replace(/0/g, 'O');
  }

  let out = trimmed.replace(
    /=([QRBN])([+#]{1,2})?([!?]{1,2})?$/,
    (_, p: string, chk = '', ann = '') => {
      const mapped = EN_TO_ES_PIECE[p];
      if (!mapped) return `=${p}${chk}${ann}`;
      return `=${withSymbol ? mapped.symbol : ''}${mapped.letter}${chk}${ann}`;
    },
  );

  const mappedLead = EN_TO_ES_PIECE[out[0]];
  if (mappedLead && /^[KQRBN][a-h]?[1-8]?x?[a-h][1-8]/.test(out)) {
    out = `${withSymbol ? `${mappedLead.symbol} ` : ''}${mappedLead.letter}${out.slice(1)}`;
  }

  return out;
}

/**
 * Converts universal/English algebraic move tokens inside Spanish prose sentences
 * into Spanish algebraic notation with chess symbols without altering regular words.
 */
export function localizeNotationTextEs(text: string, withSymbol = true): string {
  if (!text) return text;
  let out = text.replace(
    /(?<![A-Za-zÀ-ÿ0-9])([a-h](?:x[a-h])?[18])=([QRBN])([+#]{1,2})?([!?]{1,2})?(?![A-Za-zÀ-ÿ0-9])/g,
    (_, base: string, p: string, chk = '', ann = '') => {
      const mapped = EN_TO_ES_PIECE[p];
      if (!mapped) return `${base}=${p}${chk}${ann}`;
      return `${base}=${withSymbol ? mapped.symbol : ''}${mapped.letter}${chk}${ann}`;
    },
  );
  out = out.replace(
    /(?<![A-Za-zÀ-ÿ0-9])([KQRBN])([a-h]?[1-8]?x?[a-h][1-8])([+#]{1,2})?([!?]{1,2})?(?![A-Za-zÀ-ÿ0-9])/g,
    (_, p: string, rest: string, chk = '', ann = '') => {
      const mapped = EN_TO_ES_PIECE[p];
      if (!mapped) return `${p}${rest}${chk}${ann}`;
      return `${withSymbol ? `${mapped.symbol} ` : ''}${mapped.letter}${rest}${chk}${ann}`;
    },
  );
  return out;
}

/**
 * Converts Spanish PGN movetext (R, D, T, A, C and/or Unicode piece symbols)
 * into standard SAN so chess.js can validate and replay it accurately.
 */
export function spanishPgnToEnglishPgn(pgn: string): string {
  return pgn
    .split(/\r?\n/)
    .map((line) => {
      if (/^\s*\[/.test(line)) return line;
      let out = line.replace(/[♔♕♖♗♘♙♚♛♜♝♞♟]/g, ' ');
      out = out.replace(/\b0-0-0\b/g, 'O-O-O').replace(/\b0-0\b/g, 'O-O');
      out = out.replace(
        /(?<![A-Za-zÀ-ÿ0-9])([a-h](?:x[a-h])?[18])=([DTAC])([+#]{1,2})?([!?]{1,2})?(?![A-Za-zÀ-ÿ0-9])/g,
        (_, base: string, p: string, chk = '', ann = '') =>
          `${base}=${ES_TO_EN_PIECE[p] ?? p}${chk}${ann}`,
      );
      out = out.replace(
        /(?<![A-Za-zÀ-ÿ0-9])([RDTAC])([a-h]?[1-8]?x?[a-h][1-8])([+#]{1,2})?([!?]{1,2})?(?![A-Za-zÀ-ÿ0-9])/g,
        (_, p: string, rest: string, chk = '', ann = '') =>
          `${ES_TO_EN_PIECE[p] ?? p}${rest}${chk}${ann}`,
      );
      return out.replace(/[ \t]+/g, ' ').trim();
    })
    .join('\n');
}

export function createChess(fen?: string): Chess {
  return fen ? new Chess(fen) : new Chess();
}

export function isValidFen(fen: string): boolean {
  try {
    const chess = new Chess(fen);
    return Boolean(chess.fen());
  } catch {
    return false;
  }
}

export function moveToUci(move: {from: string; to: string; promotion?: string}): string {
  return `${move.from}${move.to}${move.promotion ? move.promotion.toLowerCase() : ''}`;
}

export function parseUci(uci: string): {from: Square; to: Square; promotion?: PieceSymbol} | null {
  const clean = uci.trim().toLowerCase();
  if (!/^[a-h][1-8][a-h][1-8][qrbn]?$/.test(clean)) return null;
  return {
    from: clean.slice(0, 2) as Square,
    to: clean.slice(2, 4) as Square,
    promotion: clean.length === 5 ? (clean[4] as PieceSymbol) : undefined,
  };
}

export function getLegalMovesFrom(fen: string, square: string): Move[] {
  try {
    const chess = new Chess(fen);
    return chess.moves({square: square as Square, verbose: true});
  } catch {
    return [];
  }
}

export function isPromotionMove(fen: string, from: string, to: string): boolean {
  const moves = getLegalMovesFrom(fen, from);
  return moves.some((m) => m.to === to && Boolean(m.promotion));
}

export function tryPlayMove(
  fen: string,
  moveInput: string | {from: string; to: string; promotion?: string},
): {move: Move; nextFen: string; uci: string} | null {
  try {
    const chess = new Chess(fen);
    let move: Move | null = null;
    if (typeof moveInput === 'string') {
      const uci = parseUci(moveInput);
      if (uci) {
        move = chess.move(uci);
      } else {
        move = chess.move(moveInput);
      }
    } else {
      move = chess.move({
        from: moveInput.from as Square,
        to: moveInput.to as Square,
        promotion: moveInput.promotion as PieceSymbol | undefined,
      });
    }
    if (!move) return null;
    return {move, nextFen: chess.fen(), uci: moveToUci(move)};
  } catch {
    return null;
  }
}

export function normalizeMoveToUci(fen: string, moveStr: string): string | null {
  const result = tryPlayMove(fen, moveStr);
  return result ? result.uci : null;
}

export function normalizeMoveToSan(fen: string, moveStr: string): string | null {
  const result = tryPlayMove(fen, moveStr);
  return result ? result.move.san : null;
}

export function getKingSquare(fen: string, color: PieceColor): string | null {
  try {
    const chess = new Chess(fen);
    const board = chess.board();
    for (let r = 0; r < 8; r++) {
      for (let f = 0; f < 8; f++) {
        const piece = board[r][f];
        if (piece && piece.type === 'k' && piece.color === color) {
          return piece.square;
        }
      }
    }
    return null;
  } catch {
    return null;
  }
}

export interface GameStatusInfo {
  turn: PieceColor;
  inCheck: boolean;
  checkedKingSquare: string | null;
  isCheckmate: boolean;
  isStalemate: boolean;
  isDraw: boolean;
  isInsufficientMaterial: boolean;
  isThreefoldRepetition: boolean;
  isGameOver: boolean;
  result: '1-0' | '0-1' | '1/2-1/2' | '*';
  terminationEs: string;
}

export function inspectGameStatus(fen: string, historyPgn?: string): GameStatusInfo {
  const chess = new Chess();
  if (historyPgn) {
    try {
      chess.loadPgn(historyPgn);
    } catch {
      chess.load(fen);
    }
  } else {
    chess.load(fen);
  }
  const turn = chess.turn();
  const inCheck = chess.isCheck();
  const checkedKingSquare = inCheck ? getKingSquare(chess.fen(), turn) : null;
  const isCheckmate = chess.isCheckmate();
  const isStalemate = chess.isStalemate();
  const isInsufficientMaterial = chess.isInsufficientMaterial();
  const isThreefoldRepetition = chess.isThreefoldRepetition();
  const isDraw = chess.isDraw();
  const isGameOver = chess.isGameOver();

  let result: '1-0' | '0-1' | '1/2-1/2' | '*' = '*';
  let terminationEs = '';
  if (isCheckmate) {
    result = turn === 'w' ? '0-1' : '1-0';
    terminationEs = turn === 'w' ? 'Jaque mate · Ganan negras' : 'Jaque mate · Ganan blancas';
  } else if (isStalemate) {
    result = '1/2-1/2';
    terminationEs = 'Tablas por ahogado';
  } else if (isInsufficientMaterial) {
    result = '1/2-1/2';
    terminationEs = 'Tablas por material insuficiente';
  } else if (isThreefoldRepetition) {
    result = '1/2-1/2';
    terminationEs = 'Tablas por triple repetición';
  } else if (isDraw) {
    result = '1/2-1/2';
    terminationEs = 'Tablas por regla de 50 jugadas';
  }

  return {
    turn,
    inCheck,
    checkedKingSquare,
    isCheckmate,
    isStalemate,
    isDraw,
    isInsufficientMaterial,
    isThreefoldRepetition,
    isGameOver,
    result,
    terminationEs,
  };
}

export function getMaterialBalance(fen: string): {
  white: number;
  black: number;
  diff: number;
  capturedByWhite: PieceType[];
  capturedByBlack: PieceType[];
} {
  const chess = new Chess(fen);
  const startCounts: Record<PieceType, number> = {p: 8, n: 2, b: 2, r: 2, q: 1, k: 1};
  const counts: Record<PieceColor, Record<PieceType, number>> = {
    w: {p: 0, n: 0, b: 0, r: 0, q: 0, k: 0},
    b: {p: 0, n: 0, b: 0, r: 0, q: 0, k: 0},
  };
  let white = 0;
  let black = 0;
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq) continue;
      counts[sq.color][sq.type]++;
      if (sq.color === 'w') white += PIECE_VALUES[sq.type];
      else black += PIECE_VALUES[sq.type];
    }
  }
  const order: PieceType[] = ['q', 'r', 'b', 'n', 'p'];
  const capturedByWhite: PieceType[] = [];
  const capturedByBlack: PieceType[] = [];
  for (const pt of order) {
    for (let i = 0; i < Math.max(0, startCounts[pt] - counts.b[pt]); i++) capturedByWhite.push(pt);
    for (let i = 0; i < Math.max(0, startCounts[pt] - counts.w[pt]); i++) capturedByBlack.push(pt);
  }
  return {white, black, diff: white - black, capturedByWhite, capturedByBlack};
}

/**
 * Returns undefended friendly pieces currently attacked by the opponent.
 */
export function findHangingPieces(fen: string, color: PieceColor): Array<{
  square: Square;
  type: PieceType;
  attackers: number;
  defenders: number;
}> {
  const chess = new Chess(fen);
  const opp: PieceColor = color === 'w' ? 'b' : 'w';
  const result: Array<{square: Square; type: PieceType; attackers: number; defenders: number}> = [];
  for (const row of chess.board()) {
    for (const sq of row) {
      if (!sq || sq.color !== color || sq.type === 'k') continue;
      const attackers = chess.attackers(sq.square, opp).length;
      const defenders = chess.attackers(sq.square, color).length;
      if (attackers > 0 && defenders === 0) {
        result.push({square: sq.square, type: sq.type, attackers, defenders});
      }
    }
  }
  return result;
}

export function isMoveMateInOne(fen: string, moveUci: string): boolean {
  const played = tryPlayMove(fen, moveUci);
  if (!played) return false;
  const chess = new Chess(played.nextFen);
  return chess.isCheckmate();
}

export function parsePgnToMoves(pgn: string): {
  valid: boolean;
  movesSan: string[];
  movesUci: string[];
  fens: string[];
  result?: '1-0'|'0-1'|'1/2-1/2'|'*';
  error?: string;
} {
  const hasSpanishMarkers =
    /[♔♕♖♗♘♙♚♛♜♝♞♟]/.test(pgn) ||
    /(?<![A-Za-zÀ-ÿ0-9])[DTAC][a-h]?[1-8]?x?[a-h][1-8]/.test(pgn) ||
    /=[DTAC]/.test(pgn);
  const candidates = hasSpanishMarkers
    ? [spanishPgnToEnglishPgn(pgn), pgn]
    : [pgn, spanishPgnToEnglishPgn(pgn)];

  let lastErr: unknown = null;
  for (const candidate of candidates) {
    try {
      const chess = new Chess();
      chess.loadPgn(candidate);
      const history = chess.history({verbose: true});
      const headers=chess.getHeaders();
      const replay = new Chess(history[0]?.before ?? headers.FEN ?? undefined);
      const fens: string[] = [replay.fen()];
      const movesSan: string[] = [];
      const movesUci: string[] = [];
      for (const m of history) {
        replay.move(m);
        fens.push(replay.fen());
        movesSan.push(m.san);
        movesUci.push(moveToUci(m));
      }
      const rawResult=headers.Result;
      const result=rawResult==='1-0'||rawResult==='0-1'||rawResult==='1/2-1/2'?rawResult:inspectGameStatus(chess.fen()).result;
      return {valid: true, movesSan, movesUci, fens,result};
    } catch (err) {
      lastErr = err;
    }
  }
  return {
    valid: false,
    movesSan: [],
    movesUci: [],
    fens: [],
    error: lastErr instanceof Error ? lastErr.message : 'PGN inválido',
  };
}

export function buildPgnFromMoves(
  movesSan: string[],
  headers?: Record<string, string>,
): string {
  const chess = new Chess();
  if (headers) {
    for (const [k, v] of Object.entries(headers)) {
      chess.setHeader(k, v);
    }
  }
  for (const san of movesSan) {
    try {
      chess.move(san);
    } catch {
      break;
    }
  }
  return chess.pgn();
}

export function getBoardMatrix(
  fen: string,
  orientation: PieceColor = 'w',
): Array<{square: Square; piece: {type: PieceType; color: PieceColor} | null; isLight: boolean}> {
  const chess = new Chess(fen);
  const board = chess.board();
  const squares: Array<{square: Square; piece: {type: PieceType; color: PieceColor} | null; isLight: boolean}> = [];
  const rowIndices = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const colIndices = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  for (const r of rowIndices) {
    for (const c of colIndices) {
      const sqName = `${ALL_FILES[c]}${ALL_RANKS[r]}` as Square;
      const piece = board[r][c];
      const isLight = (r + c) % 2 === 0;
      squares.push({
        square: sqName,
        piece: piece ? {type: piece.type, color: piece.color} : null,
        isLight,
      });
    }
  }
  return squares;
}

/**
 * Lenient FEN placement parser used by the visual board editor so incomplete
 * or temporarily illegal positions render cleanly without throwing.
 */
export function getBoardMatrixLenient(
  fen: string,
  orientation: PieceColor = 'w',
): Array<{square: Square; piece: {type: PieceType; color: PieceColor} | null; isLight: boolean}> {
  const board: Array<Array<{type: PieceType; color: PieceColor} | null>> = Array.from(
    {length: 8},
    () => Array.from({length: 8}, () => null),
  );
  const placement = fen.split(' ')[0] ?? '';
  const ranks = placement.split('/');
  for (let r = 0; r < 8; r++) {
    const rankStr = ranks[r] ?? '';
    let c = 0;
    for (const ch of rankStr) {
      if (c >= 8) break;
      if (ch >= '1' && ch <= '8') {
        c += Number(ch);
      } else {
        const lower = ch.toLowerCase();
        if (lower === 'p' || lower === 'n' || lower === 'b' || lower === 'r' || lower === 'q' || lower === 'k') {
          board[r][c] = {
            type: lower as PieceType,
            color: ch === ch.toUpperCase() ? 'w' : 'b',
          };
        }
        c += 1;
      }
    }
  }
  const squares: Array<{square: Square; piece: {type: PieceType; color: PieceColor} | null; isLight: boolean}> = [];
  const rowIndices = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  const colIndices = orientation === 'w' ? [0, 1, 2, 3, 4, 5, 6, 7] : [7, 6, 5, 4, 3, 2, 1, 0];
  for (const r of rowIndices) {
    for (const c of colIndices) {
      const sqName = `${ALL_FILES[c]}${ALL_RANKS[r]}` as Square;
      squares.push({square: sqName, piece: board[r][c], isLight: (r + c) % 2 === 0});
    }
  }
  return squares;
}

export function squareToCoords(
  square: string,
  orientation: PieceColor = 'w',
): {x: number; y: number} {
  const fileIdx = ALL_FILES.indexOf(square[0] as (typeof ALL_FILES)[number]);
  const rankIdx = ALL_RANKS.indexOf(square[1] as (typeof ALL_RANKS)[number]);
  if (fileIdx === -1 || rankIdx === -1) return {x: 0, y: 0};
  const col = orientation === 'w' ? fileIdx : 7 - fileIdx;
  const row = orientation === 'w' ? rankIdx : 7 - rankIdx;
  return {x: col * 12.5 + 6.25, y: row * 12.5 + 6.25};
}
