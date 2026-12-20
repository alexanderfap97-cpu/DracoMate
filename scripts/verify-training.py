"""Rebuild the offline training index. Run from the project root with python-chess (pip install chess).
Input: bundled Lichess CC0 packs. No online service or engine required.
"""
import json
from pathlib import Path
import chess


def mate_in_one(board):
    for move in board.legal_moves:
        if board.gives_check(move):
            board.push(move)
            mate = board.is_checkmate()
            board.pop()
            if mate:
                return True
    return False


def forced(board, turns):
    if turns == 1:
        return mate_in_one(board)
    for move in board.legal_moves:
        board.push(move)
        wins = all_defenses(board, turns - 1)
        board.pop()
        if wins:
            return True
    return False


def all_defenses(board, turns):
    if board.is_checkmate():
        return True
    if not turns or board.is_stalemate():
        return False
    for reply in board.legal_moves:
        board.push(reply)
        wins = forced(board, turns)
        board.pop()
        if not wins:
            return False
    return True


def verify(board, line, n):
    # Reject shorter forced mates. At each attacker move the recorded choice
    # must still work against every legal defense, not just the recorded one.
    if n > 1 and forced(board, n - 1):
        return False
    board.push_uci(line[0])
    if not all_defenses(board, n - 1):
        return False
    if n == 1:
        return board.is_checkmate()
    board.push_uci(line[1])
    return verify(board, line[2:], n - 1)


def defense(board):
    # New defensive decision BEFORE the original puzzle's setup move.
    if board.legal_moves.count() < 2:
        return
    if not board.is_check():
        board.push(chess.Move.null())
        threat = mate_in_one(board)
        board.pop()
        if not threat:
            return
    safe = []
    for move in board.legal_moves:
        board.push(move)
        if not mate_in_one(board) and not board.is_checkmate():
            safe.append(move.uci())
        board.pop()
        if len(safe) > 1:
            return
    return safe[0] if safe else None


if __name__ == "__main__":
    index = {}
    for band in (400, 600, 800, 1000, 1200):
        for p in json.loads(Path(f'public/data/lichess-{band}.json').read_text()):
            b = chess.Board(p['fen'])
            save = defense(b)
            if save == p['setupMoveUci']:
                save = None  # avoid leading directly to the original puzzle
            b.push_uci(p['setupMoveUci'])
            start = b.copy()
            line = p['solutionMovesUci']
            for move in line:
                b.push_uci(move)
            n = (len(line) + 1) // 2 if b.is_checkmate() and len(line) % 2 else 0
            if 0 < n <= 3 and not verify(start.copy(), line, n):
                raise ValueError(p['id'])
            index[p['id']] = [start.fen(), n, save or '']
    Path('src/data/trainingIndex.json').write_text(json.dumps(index, separators=(',', ':')) + '\n')
    print('Verified', len(index), 'positions.', sum(bool(v[2]) for v in index.values()), 'additional defenses.')
