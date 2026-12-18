import React, {useEffect, useMemo, useRef, useState} from 'react';
import type {
  BoardArrow,
  BoardThemeDefinition,
  PieceColor,
  PieceType,
  SquareHighlight,
} from '../../types/index.ts';
import {
  getBoardMatrix,
  getBoardMatrixLenient,
  getLegalMovesFrom,
  inspectGameStatus,
  isPromotionMove,
  squareToCoords,
} from '../../services/chessRules.ts';
import {BOARD_THEMES} from '../../services/gamification.ts';
import {ChessPiece} from './ChessPieces.tsx';
import {resolveBoardTransition} from '../../services/boardMotion.ts';

export interface ChessBoardProps {
  fen: string;
  orientation?: PieceColor;
  interactive?: boolean;
  allowedColor?: PieceColor | 'both';
  selectionMode?: boolean;
  selectedSquares?: string[];
  onToggleSquare?: (square: string) => void;
  onMove?: (move: {from: string; to: string; promotion?: string}) => void;
  lastMove?: {from: string; to: string} | null;
  arrows?: BoardArrow[];
  highlights?: SquareHighlight[];
  theme?: BoardThemeDefinition;
  showCoordinates?: boolean;
  showLegalMoves?: boolean;
  animationsEnabled?: boolean;
  disabled?: boolean;
  editorMode?: boolean;
  onEditorSquareClick?: (square: string) => void;
}

const DRAG_THRESHOLD_PX = 6;

const ARROW_COLORS: Record<string, string> = {
  gold: '#D4AF37',
  emerald: '#35C98A',
  crimson: '#EF4444',
  violet: '#7853BA',
};

const HIGHLIGHT_STYLES: Record<string, string> = {
  gold: 'inset 0 0 0 3px rgba(212, 175, 55, 0.9), inset 0 0 18px rgba(212, 175, 55, 0.25)',
  emerald: 'inset 0 0 0 3px rgba(53, 201, 138, 0.92), inset 0 0 16px rgba(53, 201, 138, 0.28)',
  crimson: 'inset 0 0 0 3px rgba(239, 68, 68, 0.95), inset 0 0 18px rgba(239, 68, 68, 0.32)',
  violet: 'inset 0 0 0 3px rgba(120, 83, 186, 0.95), inset 0 0 18px rgba(120, 83, 186, 0.35)',
  selected: 'inset 0 0 0 3px rgba(212, 175, 55, 1), inset 0 0 22px rgba(212, 175, 55, 0.35)',
};

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  orientation = 'w',
  interactive = true,
  allowedColor = 'both',
  selectionMode = false,
  selectedSquares = [],
  onToggleSquare,
  onMove,
  lastMove = null,
  arrows = [],
  highlights = [],
  theme = BOARD_THEMES[0],
  showCoordinates = true,
  showLegalMoves = true,
  animationsEnabled = true,
  disabled = false,
  editorMode = false,
  onEditorSquareClick,
}) => {
  const boardRef = useRef<HTMLDivElement | null>(null);
  const pointerSessionRef = useRef<{
    pointerId: number;
    from: string;
    piece: {type: PieceType; color: PieceColor} | null;
    startX: number;
    startY: number;
    isDragging: boolean;
  } | null>(null);

  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [focusSquare,setFocusSquare]=useState<string|null>(null);
  const [dropSquare,setDropSquare]=useState<string|null>(null);
  const [pendingPromotion, setPendingPromotion] = useState<{
    from: string;
    to: string;
    color: PieceColor;
  } | null>(null);
  const [dragGhost, setDragGhost] = useState<{
    from: string;
    piece: {type: PieceType; color: PieceColor};
    x: number;
    y: number;
    isTouch: boolean;
  } | null>(null);
  const lastDraggedMoveRef = useRef<{from: string; to: string} | null>(null);
  const prevBoardSnapshotRef = useRef<{
    fen: string;
    orientation: PieceColor;
    pieces: Map<string, {type: PieceType; color: PieceColor}>;
  } | null>(null);

  const matrix = useMemo(
    () => (editorMode ? getBoardMatrixLenient(fen, orientation) : getBoardMatrix(fen, orientation)),
    [editorMode, fen, orientation],
  );

  const currentPiecesMap = useMemo(() => {
    const map = new Map<string, {type: PieceType; color: PieceColor}>();
    for (const cell of matrix) {
      if (cell.piece) map.set(cell.square, cell.piece);
    }
    return map;
  }, [matrix]);

  // Compute transient capture ghost & castling rook slide from the previous FEN snapshot
  const moveFx = useMemo(() => {
    const prev = prevBoardSnapshotRef.current;
    const transition=prev&&prev.orientation===orientation&&animationsEnabled?resolveBoardTransition(prev.fen,fen,lastMove,currentPiecesMap.get(lastMove?.to??'')?.type):null;
    if (!transition || !lastMove || !prev) {
      return {
        performed: false,
        wasDraggedDrop: false,
        rookSlide: null as {from: string; to: string} | null,
        capturedGhost: null as {square: string; piece: {type: PieceType; color: PieceColor}} | null,
      };
    }

    const dragged = lastDraggedMoveRef.current;
    const wasDraggedDrop =
      dragged !== null && dragged.from === lastMove.from && dragged.to === lastMove.to;

    const movedPiecePrev = prev.pieces.get(lastMove.from) ?? null;
    const targetPrevPiece = prev.pieces.get(lastMove.to) ?? null;

    let capturedGhost: {square: string; piece: {type: PieceType; color: PieceColor}} | null = null;
    if (targetPrevPiece && (!movedPiecePrev || targetPrevPiece.color !== movedPiecePrev.color)) {
      capturedGhost = {square: lastMove.to, piece: targetPrevPiece};
    } else if (
      movedPiecePrev?.type === 'p' &&
      lastMove.from[0] !== lastMove.to[0] &&
      !targetPrevPiece
    ) {
      // En passant capture ghost on the passed pawn's square
      const epSq = `${lastMove.to[0]}${lastMove.from[1]}`;
      const epPiece = prev.pieces.get(epSq);
      if (epPiece && epPiece.type === 'p' && epPiece.color !== movedPiecePrev.color) {
        capturedGhost = {square: epSq, piece: epPiece};
      }
    }

    let rookSlide: {from: string; to: string} | null = null;
    if (movedPiecePrev?.type === 'k') {
      const fromFile = lastMove.from.charCodeAt(0);
      const toFile = lastMove.to.charCodeAt(0);
      const rank = lastMove.from[1];
      if (rank === lastMove.to[1] && Math.abs(toFile - fromFile) === 2) {
        rookSlide =
          toFile > fromFile
            ? {from: `h${rank}`, to: `f${rank}`}
            : {from: `a${rank}`, to: `d${rank}`};
      }
    }

    return {performed:true,wasDraggedDrop, rookSlide, capturedGhost};
  }, [animationsEnabled, fen, lastMove?.from,lastMove?.to,orientation,currentPiecesMap]);

  useEffect(() => {
    prevBoardSnapshotRef.current = {fen,orientation,pieces: currentPiecesMap};
    if (lastDraggedMoveRef.current) {
      const d = lastDraggedMoveRef.current;
      if (lastMove && d.from === lastMove.from && d.to === lastMove.to) {
        lastDraggedMoveRef.current = null;
      }
    }
  }, [fen, currentPiecesMap, lastMove?.from,lastMove?.to,orientation]);
  const status = useMemo(() => {
    if (editorMode) {
      return {
        turn: (fen.split(' ')[1] === 'b' ? 'b' : 'w') as PieceColor,
        inCheck: false,
        checkedKingSquare: null,
        isCheckmate: false,
        isStalemate: false,
        isDraw: false,
        isInsufficientMaterial: false,
        isThreefoldRepetition: false,
        isGameOver: false,
        result: '*' as const,
        terminationEs: '',
      };
    }
    return inspectGameStatus(fen);
  }, [editorMode, fen]);

  useEffect(() => {
    setSelectedSquare(null);
    setPendingPromotion(null);
    setDragGhost(null);
    setDropSquare(null);
    pointerSessionRef.current = null;
  }, [fen, interactive, disabled, selectionMode,orientation]);

  const legalTargets = useMemo(() => {
    if (!selectedSquare || !showLegalMoves || selectionMode) return new Map<string, boolean>();
    const moves = getLegalMovesFrom(fen, selectedSquare);
    const map = new Map<string, boolean>();
    for (const m of moves) {
      map.set(m.to, Boolean(m.captured));
    }
    return map;
  }, [fen, selectedSquare, showLegalMoves, selectionMode]);

  const highlightMap = useMemo(() => {
    const m = new Map<string, SquareHighlight['color']>();
    for (const h of highlights) m.set(h.square, h.color);
    return m;
  }, [highlights]);

  const canSelectPiece = (pieceColor: PieceColor) => {
    if (!interactive || disabled || status.isGameOver) return false;
    if (pieceColor !== status.turn) return false;
    if (allowedColor !== 'both' && pieceColor !== allowedColor) return false;
    return true;
  };

  const commitMove = (from: string, to: string, pieceColor: PieceColor) => {
    if (isPromotionMove(fen, from, to)) {
      setPendingPromotion({from, to, color: pieceColor});
      setSelectedSquare(null);
      return;
    }
    setSelectedSquare(null);
    onMove?.({from, to});
  };

  const handleTapSquare = (
    square: string,
    piece: {type: PieceType; color: PieceColor} | null,
  ) => {
    if (disabled) return;
    if (editorMode) {
      onEditorSquareClick?.(square);
      return;
    }
    if (selectionMode) {
      onToggleSquare?.(square);
      return;
    }
    if (!interactive || status.isGameOver) return;

    // If a piece is already selected, tapping a legal target moves it immediately
    if (selectedSquare) {
      if (selectedSquare === square) {
        setSelectedSquare(null);
        return;
      }
      const legalFromSelected = getLegalMovesFrom(fen, selectedSquare);
      const targetMove = legalFromSelected.find((m) => m.to === square);
      if (targetMove) {
        commitMove(selectedSquare, square, targetMove.color);
        return;
      }
    }

    // Otherwise select the tapped piece if it belongs to the active side
    if (piece && canSelectPiece(piece.color)) {
      setSelectedSquare(square);
    } else {
      setSelectedSquare(null);
    }
  };

  const getSquareFromClientPoint = (clientX: number, clientY: number): string | null => {
    const rect = boardRef.current?.firstElementChild?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;
    if (relX < 0 || relX >= 1 || relY < 0 || relY >= 1) return null;
    const col = Math.floor(relX * 8);
    const row = Math.floor(relY * 8);
    const index = row * 8 + col;
    return matrix[index]?.square ?? null;
  };

  const handleBoardPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (disabled || (!interactive&&!selectionMode&&!editorMode)) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const sq = getSquareFromClientPoint(e.clientX, e.clientY);
    if (!sq) return;
    const cell = matrix.find((m) => m.square === sq);
    const piece = cell?.piece ?? null;

    pointerSessionRef.current = {
      pointerId: e.pointerId,
      from: sq,
      piece,
      startX: e.clientX,
      startY: e.clientY,
      isDragging: false,
    };

    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Ignore browsers that deny pointer capture on synthetic events
    }
  };

  const handleBoardPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const session = pointerSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    if (selectionMode || !interactive || disabled || status.isGameOver) return;
    if (!session.piece || !canSelectPiece(session.piece.color)) return;

    const dx = e.clientX - session.startX;
    const dy = e.clientY - session.startY;
    const dist = Math.hypot(dx, dy);

    if (!session.isDragging && dist >= DRAG_THRESHOLD_PX) {
      session.isDragging = true;
      setSelectedSquare(session.from);
    }

    if (session.isDragging && boardRef.current) {
      setDropSquare(getSquareFromClientPoint(e.clientX,e.clientY));
      const rect = boardRef.current.getBoundingClientRect();
      setDragGhost({
        from: session.from,
        piece: session.piece,
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
        isTouch: e.pointerType === 'touch',
      });
    }
  };

  const finishPointerSession = (e: React.PointerEvent<HTMLDivElement>, cancelled = false) => {
    const session = pointerSessionRef.current;
    if (!session || session.pointerId !== e.pointerId) return;
    pointerSessionRef.current = null;
    setDragGhost(null);
    setDropSquare(null);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // Ignore release errors
    }

    if (cancelled) return;

    if (session.isDragging && session.piece) {
      const targetSq = getSquareFromClientPoint(e.clientX, e.clientY);
      if (targetSq && targetSq !== session.from) {
        const legal = getLegalMovesFrom(fen, session.from);
        if (legal.some((m) => m.to === targetSq)) {
          lastDraggedMoveRef.current = {from: session.from, to: targetSq};
          commitMove(session.from, targetSq, session.piece.color);
          return;
        }
      }
      // Dropped on same square or invalid target: keep selected so user can also tap destination
      return;
    }

    // Short press / tap / click -> run clean tap-to-select / tap-to-move
    handleTapSquare(session.from, session.piece);
  };

  const promotionPieces: Array<{type: PieceType; label: string}> = [
    {type: 'q', label: 'Dama'},
    {type: 'r', label: 'Torre'},
    {type: 'b', label: 'Alfil'},
    {type: 'n', label: 'Caballo'},
  ];

  return (
    <div
      className="relative w-full select-none"
      style={{
        WebkitUserSelect: 'none',
        WebkitTouchCallout: 'none',
      }}
    >
      {!editorMode && <div role="status" aria-live="polite" data-board-status className={`mb-2 flex min-h-[30px] items-center justify-between gap-2 rounded-lg border px-2.5 py-1 text-xs font-semibold ${status.inCheck?'border-red-500/45 bg-red-950/65 text-red-100':'border-white/10 bg-[#151B27] text-[#C7D1E3]'}`}>
        <span className="flex items-center gap-1.5"><span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 rounded-full border border-white/40 ${status.turn==='w'?'bg-[#F1EEE2]':'bg-[#171E2B]'}`}/>{status.isGameOver?status.terminationEs:status.inCheck?`Jaque al rey ${status.turn==='w'?'blanco':'negro'}`:`Turno de ${status.turn==='w'?'blancas':'negras'}`}</span>
        {selectedSquare&&<span className="font-mono text-[#D4AF37]">{selectedSquare.toUpperCase()}</span>}
        {status.checkedKingSquare&&!selectedSquare&&<span className="font-mono text-red-300">{status.checkedKingSquare.toUpperCase()}</span>}
      </div>}

      <div
        ref={boardRef}
        className={`isolate relative aspect-square w-full overflow-hidden rounded-xl border border-[#D4AF37]/40 shadow-[0_18px_45px_-14px_rgba(0,0,0,0.65)] ${interactive||selectionMode||editorMode?'touch-none':'touch-pan-y'}`}
        data-board-motion={moveFx.performed?'move':'idle'}
        onPointerDown={handleBoardPointerDown}
        onPointerMove={handleBoardPointerMove}
        onPointerUp={(e) => finishPointerSession(e, false)}
        onPointerCancel={(e) => finishPointerSession(e, true)}
        role="grid"
        aria-label="Tablero de ajedrez"
      >
        <div className="grid h-full w-full grid-cols-8 grid-rows-8">
          {matrix.map(({square, piece, isLight}, idx) => {
            const row = Math.floor(idx / 8);
            const col = idx % 8;
            const isSelected = selectedSquare === square;
            const isMarked = selectedSquares.includes(square);
            const isLast = lastMove && (lastMove.from === square || lastMove.to === square);
            const isCheckedKing = status.checkedKingSquare === square;
            const isTarget = legalTargets.has(square);
            const isCaptureTarget = legalTargets.get(square) === true;
            const hlColor = highlightMap.get(square);

            let boxShadow = '';
            if (isMarked) boxShadow = HIGHLIGHT_STYLES.emerald;
            else if (hlColor) boxShadow = HIGHLIGHT_STYLES[hlColor];
            else if (isSelected) boxShadow = HIGHLIGHT_STYLES.selected;

            const isDraggingSource = dragGhost?.from === square;
            const isKingArriving = Boolean(moveFx.performed && lastMove && lastMove.to === square && piece);
            const isRookArriving = Boolean(
              animationsEnabled && moveFx.rookSlide && moveFx.rookSlide.to === square && piece,
            );
            const isArrivingPiece = isKingArriving || isRookArriving;
            const shouldSlide = isArrivingPiece && !(isKingArriving && moveFx.wasDraggedDrop);
            const shouldSettle = isKingArriving && moveFx.wasDraggedDrop;
            const slideSource = isRookArriving ? moveFx.rookSlide?.from : lastMove?.from;
            let slideOffset: {x: number; y: number} | null = null;
            if (shouldSlide && slideSource) {
              const fromCoords = squareToCoords(slideSource, orientation);
              const toCoords = squareToCoords(square, orientation);
              // Exact square-unit percentage delta applied on a full-square wrapper (no 14% shrinkage drift)
              slideOffset = {
                x: ((fromCoords.x - toCoords.x) / 12.5) * 100,
                y: ((fromCoords.y - toCoords.y) / 12.5) * 100,
              };
            }
            const ghostCaptured =
              animationsEnabled && moveFx.capturedGhost?.square === square
                ? moveFx.capturedGhost.piece
                : null;
            const pieceLabel = piece
              ? `${({ p: 'Peón', n: 'Caballo', b: 'Alfil', r: 'Torre', q: 'Dama', k: 'Rey' })[piece.type]} ${piece.color === 'w' ? 'blanco' : 'negro'}`
              : 'Vacía';

            return (
              <div
                key={square}
                tabIndex={(interactive||selectionMode||editorMode)&&!disabled&&(focusSquare===square||(!focusSquare&&idx===0))?0:-1}
                data-square={square}
                aria-selected={isSelected || isMarked}
                onFocus={()=>setFocusSquare(square)}
                role="gridcell"
                aria-label={`${square} ${pieceLabel}${isCheckedKing ? ' en jaque' : ''}${isSelected ? ' seleccionada' : ''}`}
                onKeyDown={(e) => {
                  const delta:Record<string,[number,number]>={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]};
                  if(delta[e.key]){e.preventDefault();const [dy,dx]=delta[e.key];const next=matrix[Math.max(0,Math.min(7,row+dy))*8+Math.max(0,Math.min(7,col+dx))]?.square;if(next){setFocusSquare(next);boardRef.current?.querySelector<HTMLElement>(`[data-square="${next}"]`)?.focus();}return;}
                  if(e.key==='Escape'){setSelectedSquare(null);return;}
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    handleTapSquare(square, piece);
                  }
                }}
                className={`relative flex items-center justify-center focus-visible:z-20 focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#D4AF37] ${
                  isCheckedKing ? `square-in-check ${animationsEnabled?'check-animated':''} ${status.isCheckmate?'square-mated':''}` : ''
                } ${animationsEnabled ? 'transition-[filter] duration-150' : ''} ${
                  interactive && !disabled ? 'cursor-pointer hover:brightness-105' : 'cursor-default'
                }`}
                style={{
                  backgroundColor: isLight ? theme.lightSquare : theme.darkSquare,
                  boxShadow: isCheckedKing ? undefined : boxShadow || undefined,
                }}
              >
                {dropSquare===square&&dragGhost&&<span className="pointer-events-none absolute inset-[3%] z-10 rounded-sm border-[3px]" style={{borderColor:isTarget?'#35C98A':'#D4AF37'}}/>}
                {/* Last move tint */}
                {isLast && !isCheckedKing && (
                  <span
                    className="pointer-events-none absolute inset-0"
                    style={{backgroundColor: theme.lastMoveOverlay}}
                  />
                )}

                {/* Coordinates */}
                {showCoordinates && col === 0 && (
                  <span
                    className="pointer-events-none absolute left-1 top-0.5 font-mono text-[10px] font-semibold leading-none sm:text-[11px]"
                    style={{color: isLight ? theme.coordLight : theme.coordDark}}
                  >
                    {square[1]}
                  </span>
                )}
                {showCoordinates && row === 7 && (
                  <span
                    className="pointer-events-none absolute bottom-0.5 right-1 font-mono text-[10px] font-semibold leading-none sm:text-[11px]"
                    style={{color: isLight ? theme.coordLight : theme.coordDark}}
                  >
                    {square[0]}
                  </span>
                )}

                {/* Checkmate mark */}
                {status.isCheckmate && isCheckedKing && (
                  <span className="pointer-events-none absolute right-0.5 top-0.5 z-20 rounded bg-red-600 px-1 font-mono text-[9px] font-bold text-white shadow">
                    #
                  </span>
                )}

                {/* Legal move target indicator */}
                {isTarget && !isCaptureTarget && (
                  <span className="pointer-events-none z-10 h-[28%] w-[28%] rounded-full bg-[#10141D]/40" />
                )}
                {isTarget && isCaptureTarget && (
                  <span className="pointer-events-none absolute inset-[6%] z-10 rounded-full border-[3.5px] border-[#10141D]/50" />
                )}

                {/* Subtle arrival ring on last move destination */}
                {isKingArriving && (
                  <span
                    key={`ring-${fen}-${square}`}
                    className={`capture-ring-flash pointer-events-none absolute inset-[8%] z-10 rounded-full border-2 ${moveFx.capturedGhost?'border-[#F2BF79]/90':'border-[#D4AF37]/50'}`}
                  />
                )}

                {/* Captured piece smooth fade-out ghost underneath arriving piece */}
                {ghostCaptured && (
                  <div
                    key={`cap-${fen}-${square}`}
                    className="captured-piece-fade pointer-events-none absolute inset-0 z-10 flex items-center justify-center"
                  >
                    <div className="h-[86%] w-[86%]">
                      <ChessPiece type={ghostCaptured.type} color={ghostCaptured.color} />
                    </div>
                  </div>
                )}

                {/* Piece wrapped at full square size so translate3d percentages align pixel-for-pixel */}
                {piece && (
                  <div
                    key={isArrivingPiece ? `move-${fen}-${square}` : undefined}
                    className={`pointer-events-none absolute inset-0 flex items-center justify-center ${
                      shouldSlide ? 'piece-slide-in z-30' : shouldSettle ? 'piece-settle z-20' : 'z-10'
                    }`}
                    style={
                      slideOffset
                        ? ({
                            '--slide-x': `${slideOffset.x}%`,
                            '--slide-y': `${slideOffset.y}%`,
                          } as React.CSSProperties)
                        : undefined
                    }
                  >
                    <div
                      className={`h-[86%] w-[86%] ${
                        isDraggingSource ? 'opacity-20' : 'opacity-100'
                      } ${isSelected && animationsEnabled ? '-translate-y-[2px] scale-[1.04]' : ''} ${
                        animationsEnabled ? 'transition-transform duration-150 ease-out' : ''
                      }`}
                    >
                      <ChessPiece type={piece.type} color={piece.color} />
                    </div>
                  </div>
                )}

                {/* Selection mode checkmark */}
                {isMarked && (
                  <span className="pointer-events-none absolute right-0.5 top-0.5 z-20 flex h-4 w-4 items-center justify-center rounded-full bg-[#35C98A] text-[10px] font-bold text-[#10141D]">
                    ✓
                  </span>
                )}
              </div>
            );
          })}
        </div>

        {/* SVG Arrows overlay */}
        {arrows.length > 0 && (
          <svg
            viewBox="0 0 100 100"
            className="pointer-events-none absolute inset-0 z-20 h-full w-full"
            aria-hidden="true"
          >
            <defs>
              {Object.entries(ARROW_COLORS).map(([key, hex]) => (
                <marker
                  key={key}
                  id={`arrow-${key}`}
                  markerWidth="4.5"
                  markerHeight="4.5"
                  refX="2.8"
                  refY="2.25"
                  orient="auto"
                >
                  <polygon points="0 0, 4.5 2.25, 0 4.5" fill={hex} fillOpacity="0.9" />
                </marker>
              ))}
            </defs>
            {arrows.map((arrow, i) => {
              const start = squareToCoords(arrow.from, orientation);
              const end = squareToCoords(arrow.to, orientation);
              const colorKey = arrow.color ?? 'gold';
              const dx = end.x - start.x;
              const dy = end.y - start.y;
              const len = Math.hypot(dx, dy) || 1;
              const shorten = 3.2;
              const x2 = end.x - (dx / len) * shorten;
              const y2 = end.y - (dy / len) * shorten;
              return (
                <line
                  key={`${arrow.from}-${arrow.to}-${i}`}
                  x1={start.x}
                  y1={start.y}
                  x2={x2}
                  y2={y2}
                  stroke={ARROW_COLORS[colorKey]}
                  strokeOpacity="0.88"
                  strokeWidth="2.4"
                  strokeLinecap="round"
                  markerEnd={`url(#arrow-${colorKey})`}
                />
              );
            })}
          </svg>
        )}

        {/* GPU-composited dragged ghost piece */}
        {dragGhost && (
          <div
            className="pointer-events-none absolute left-0 top-0 z-30 h-[14.5%] w-[14.5%] drop-shadow-[0_14px_20px_rgba(0,0,0,0.55)] will-change-transform"
            style={{
              transform: `translate3d(${dragGhost.x}px, ${dragGhost.y}px, 0) translate(-50%, ${
                dragGhost.isTouch ? '-82%' : '-50%'
              })`,
            }}
          >
            <ChessPiece type={dragGhost.piece.type} color={dragGhost.piece.color} />
          </div>
        )}

        {/* Promotion modal */}
        {pendingPromotion && (
          <div
            className="absolute inset-0 z-40 flex items-center justify-center bg-[#10141D]/82 backdrop-blur-xs"
            onPointerDown={(e) => e.stopPropagation()}
            onPointerUp={(e) => e.stopPropagation()}
          >
            <div className="mx-2 w-full max-w-[330px] rounded-xl border border-[#D4AF37]/40 bg-[#1B2332] p-3 shadow-2xl">
              <p className="mb-3 text-center text-sm font-semibold text-[#E6EBF5]">
                Elige pieza para promocionar
              </p>
              <div className="grid grid-cols-4 gap-2">
                {promotionPieces.map(({type, label}) => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => {
                      const p = pendingPromotion;
                      setPendingPromotion(null);
                      onMove?.({from: p.from, to: p.to, promotion: type});
                    }}
                    className="flex min-h-[64px] min-w-0 flex-col items-center justify-center rounded-lg border border-white/10 bg-[#151B27] p-1.5 transition hover:border-[#D4AF37]"
                  >
                    <div className="h-9 w-9">
                      <ChessPiece type={type} color={pendingPromotion.color} />
                    </div>
                    <span className="mt-1 text-[11px] font-medium text-[#E6EBF5]">{label}</span>
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setPendingPromotion(null)}
                className="mt-2 min-h-[44px] w-full rounded-lg py-1.5 text-xs text-[#98A4BA] hover:text-white"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
