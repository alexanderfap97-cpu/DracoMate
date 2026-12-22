import React, {useMemo, useState} from 'react';
import {Eraser, RotateCcw, Trash2} from 'lucide-react';
import {Chess} from 'chess.js';
import type {BoardThemeDefinition, PieceColor, PieceType} from '../../types/index.ts';
import {isValidFen} from '../../services/chessRules.ts';
import {ChessBoard} from './ChessBoard.tsx';
import {ChessPiece} from './ChessPieces.tsx';

const START_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
const EMPTY_FEN = '4k3/8/8/8/8/8/8/4K3 w - - 0 1';

type ToolSelection =
  | {kind: 'piece'; color: PieceColor; type: PieceType}
  | {kind: 'erase'};

interface BoardEditorProps {
  initialFen: string;
  boardTheme: BoardThemeDefinition;
  showCoordinates: boolean;
  onApplyFen: (fen: string) => void;
}

const PIECE_TYPES: PieceType[] = ['k', 'q', 'r', 'b', 'n', 'p'];

function fenToEditableGrid(fen: string): Map<string, {color: PieceColor; type: PieceType}> {
  const map = new Map<string, {color: PieceColor; type: PieceType}>();
  const boardPart = fen.split(' ')[0] ?? '';
  const ranks = boardPart.split('/');
  for (let r = 0; r < 8; r++) {
    const rankStr = ranks[r] ?? '';
    let file = 0;
    for (const ch of rankStr) {
      if (ch >= '1' && ch <= '8') {
        file += Number(ch);
      } else {
        const lower = ch.toLowerCase() as PieceType;
        const color: PieceColor = ch === ch.toUpperCase() ? 'w' : 'b';
        const sq = `${'abcdefgh'[file]}${8 - r}`;
        map.set(sq, {color, type: lower});
        file += 1;
      }
    }
  }
  return map;
}

function gridToFen(
  grid: Map<string, {color: PieceColor; type: PieceType}>,
  turn: PieceColor,
): string {
  const rows: string[] = [];
  for (let r = 0; r < 8; r++) {
    let empty = 0;
    let rowStr = '';
    for (let f = 0; f < 8; f++) {
      const sq = `${'abcdefgh'[f]}${8 - r}`;
      const p = grid.get(sq);
      if (!p) {
        empty += 1;
      } else {
        if (empty > 0) {
          rowStr += String(empty);
          empty = 0;
        }
        rowStr += p.color === 'w' ? p.type.toUpperCase() : p.type;
      }
    }
    if (empty > 0) rowStr += String(empty);
    rows.push(rowStr);
  }
  return `${rows.join('/')} ${turn} - - 0 1`;
}

export const BoardEditor: React.FC<BoardEditorProps> = ({
  initialFen,
  boardTheme,
  showCoordinates,
  onApplyFen,
}) => {
  const [grid, setGrid] = useState<Map<string, {color: PieceColor; type: PieceType}>>(() =>
    fenToEditableGrid(isValidFen(initialFen) ? initialFen : START_FEN),
  );
  const [turn, setTurn] = useState<PieceColor>(() =>
    initialFen.split(' ')[1] === 'b' ? 'b' : 'w',
  );
  const [tool, setTool] = useState<ToolSelection>({kind: 'piece', color: 'w', type: 'n'});

  const [editorHint, setEditorHint] = useState<string | null>(null);

  const previewFen = useMemo(() => gridToFen(grid, turn), [grid, turn]);
  const validInfo = useMemo(() => {
    try {
      const c = new Chess(previewFen);
      return {ok: true as const, turn: c.turn()};
    } catch {
      return {
        ok: false as const,
        reason: 'Asegúrate de colocar exactamente un rey blanco y un rey negro sin jaque ilegal.',
      };
    }
  }, [previewFen]);

  const handleSquareClick = (sq: string) => {
    setEditorHint(null);
    if (tool.kind === 'erase') {
      const existing = grid.get(sq);
      if (existing?.type === 'k') {
        setEditorHint('Los reyes no se borran; selecciona el rey para moverlo de casilla.');
        return;
      }
    }
    setGrid((prev) => {
      const next = new Map(prev);
      if (tool.kind === 'erase') {
        next.delete(sq);
      } else {
        // Ensure at most one king per color
        if (tool.type === 'k') {
          for (const [k, v] of next.entries()) {
            if (v.color === tool.color && v.type === 'k') next.delete(k);
          }
        }
        next.set(sq, {color: tool.color, type: tool.type});
      }
      return next;
    });
  };

  return (
    <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 md:grid-cols-[minmax(0,420px)_1fr] md:items-start lg:grid-cols-[minmax(0,460px)_1fr]">
      <div className="mx-auto w-full min-w-0 max-w-[min(100%,calc(100dvh-230px),460px)] space-y-2">
        <ChessBoard
          fen={previewFen}
          interactive={false}
          editorMode
          onEditorSquareClick={handleSquareClick}
          theme={boardTheme}
          showCoordinates={showCoordinates}
          showLegalMoves={false}
          animationsEnabled={false}
        />
        {editorHint && (
          <p className="text-center text-xs text-[#D4B4FF]" role="status">
            {editorHint}
          </p>
        )}
      </div>

      <div className="min-w-0 space-y-4 overflow-hidden rounded-2xl border border-white/10 bg-[#261F38] p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-semibold text-[#F6F1FF]">Editor visual de posiciones</h3>
          <button
            type="button"
            onClick={() => setTurn((t) => (t === 'w' ? 'b' : 'w'))}
            className="min-h-[36px] shrink-0 whitespace-nowrap rounded-lg border border-white/15 bg-[#1C172C] px-3 text-xs font-medium text-[#F6F1FF] hover:border-[#D4B4FF]/50"
          >
            Turno: {turn === 'w' ? 'Blancas' : 'Negras'}
          </button>
        </div>

        <p className="text-xs text-[#B8ADCA]">
          Selecciona una pieza o la goma y toca cualquier casilla del tablero para editar la posición.
        </p>

        {/* Piece palettes */}
        {(['w', 'b'] as PieceColor[]).map((color) => (
          <div key={color} className="space-y-1.5">
            <div className="text-[11px] font-medium text-[#B8ADCA]">
              {color === 'w' ? 'Piezas blancas' : 'Piezas negras'}
            </div>
            <div className="grid grid-cols-6 gap-1.5">
              {PIECE_TYPES.map((type) => {
                const selected = tool.kind === 'piece' && tool.color === color && tool.type === type;
                return (
                  <button
                    key={`${color}-${type}`}
                    type="button"
                    aria-label={`${color === 'w' ? 'Blanca' : 'Negra'} ${type}`}
                    onClick={() => setTool({kind: 'piece', color, type})}
                    className={`flex aspect-square min-h-[44px] items-center justify-center rounded-lg border p-1.5 transition ${
                      selected
                        ? 'border-[#D4B4FF] bg-[#D4B4FF]/20'
                        : 'border-white/10 bg-[#1C172C] hover:border-white/25'
                    }`}
                  >
                    <ChessPiece type={type} color={color} />
                  </button>
                );
              })}
            </div>
          </div>
        ))}

        {/* Utility row */}
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTool({kind: 'erase'})}
            className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition ${
              tool.kind === 'erase'
                ? 'border-[#EF4444] bg-[#EF4444]/15 text-red-200'
                : 'border-white/10 bg-[#1C172C] text-[#F6F1FF]'
            }`}
          >
            <Eraser className="h-3.5 w-3.5" />
            Borrar casilla
          </button>
          <button
            type="button"
            onClick={() => {
              setGrid(fenToEditableGrid(START_FEN));
              setTurn('w');
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#1C172C] px-3 text-xs text-[#F6F1FF]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            Inicial
          </button>
          <button
            type="button"
            onClick={() => {
              setGrid(fenToEditableGrid(EMPTY_FEN));
              setTurn('w');
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-white/10 bg-[#1C172C] px-3 text-xs text-[#F6F1FF]"
          >
            <Trash2 className="h-3.5 w-3.5" />
            Solo reyes
          </button>
        </div>

        <div className="rounded-lg border border-white/8 bg-[#120F1D] px-3 py-2 font-mono text-[11px] break-all text-[#B8ADCA]">
          {previewFen}
        </div>

        {!validInfo.ok && (
          <p className="text-xs text-[#EF4444]">{validInfo.reason}</p>
        )}

        <button
          type="button"
          disabled={!validInfo.ok}
          onClick={() => onApplyFen(previewFen)}
          className="min-h-[46px] w-full rounded-xl bg-[#D4B4FF] px-4 py-2.5 text-sm font-semibold leading-snug text-[#120F1D] transition hover:bg-[#E7D1FF] disabled:opacity-40"
        >
          Evaluar esta posición con Stockfish 19
        </button>
      </div>
    </div>
  );
};
