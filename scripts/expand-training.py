"""python scripts/expand-training.py lichess_db_puzzle.csv (requires pip install chess).
First 480k rows of December 2026 Lichess CC0 puzzles, https://database.lichess.org/#puzzles
The stored position is ready to play. Rescue rows instead precede the actual mistake.
"""
import csv
import json
import re
import runpy
import sys
from collections import defaultdict, Counter
from itertools import islice
from multiprocessing import Pool
from pathlib import Path
import chess

checks = runpy.run_path(str(Path(__file__).with_name('verify-training.py')))
# Under 800, 800-1199 and 1200-1599, in addition to the 1037 existing puzzles.
targets = dict(mate3=(220,600,346), defensa=(300,631,440), mate1=(750,400,131),
               mate2=(600,650,346), apertura=(60,189,150), tactica=(400,780,422), final=(500,650,398))
motifs = {
    'mate': 'smotheredMate backRankMate doubleCheck discoveredCheck kingsideAttack queensideAttack sacrifice exposedKing',
    'tactica': 'intermezzo trappedPiece skewer deflection discoveredAttack pin hangingPiece attraction capturingDefender sacrifice fork',
    'final': 'promotion advancedPawn pawnEndgame rookEndgame queenEndgame bishopEndgame knightEndgame skewer fork',
    'defensa': 'intermezzo quietMove trappedPiece pin hangingPiece deflection defensiveMove',
}
home = 'b1 c1 f1 g1 b8 c8 f8 g8'.split()


def candidates(path, excluded):
    groups = defaultdict(list)
    with open(path, encoding='utf8') as f:
        for p in islice(csv.DictReader(f), 480000):
            pid, rating = p['PuzzleId'], int(p['Rating'])
            if pid in excluded or not 400 <= rating < 1600:
                continue
            if int(p['Popularity']) < 85 or int(p['NbPlays']) < 100 or int(p['RatingDeviation']) > 100:
                continue
            tags = set(p['Themes'].split())
            moves = p['Moves'].split()
            if len(moves) not in (2,4,6,8) or any(len(m)==5 and m[-1]!='q' for m in moves):
                continue
            band = rating // 400 - 1
            if 'mate' in tags:
                topic = 'mate' + str(len(moves)//2)
                if topic not in targets or 'mateIn' + topic[-1] not in tags:
                    continue
            elif 'defensiveMove' in tags:
                topic = 'defensa'
            elif 'endgame' in tags:
                topic = 'final'
            elif 'opening' in tags:
                topic = 'apertura'
            else:
                topic = 'tactica'
            category = 'mate' if topic.startswith('mate') else topic
            tag = next((t for t in motifs.get(category,'').split() if t in tags), category)
            if tag == 'tactica':
                continue
            row = (topic,pid,p['FEN'],moves,rating,tag)
            groups[topic,band].append(row)
            if topic=='mate1' and band==0:
                groups['rescue',0].append(('defensa',pid,p['FEN'],moves,rating,'rescue'))
    return groups


def prepare(row):
    topic,pid,fen,moves,rating,tag = row
    b = chess.Board(fen)
    if not b.is_valid():
        return
    if tag=='rescue':
        if checks['mate_in_one'](b):
            return
        move = checks['defense'](b)
        if not move or move==moves[0]:
            return
        return [pid,b.fen(),move,rating,tag]
    b.push_uci(moves[0])
    if not b.is_valid() or b.legal_moves.count()<2:
        return
    start=b.copy()
    if topic=='apertura':
        m=chess.Move.from_uci(moves[1])
        own='1' if b.turn else '8'
        sq=moves[1][:2]
        if sq[1]==own and ((sq[0] in 'bg' and b.piece_type_at(m.from_square)==chess.KNIGHT)
                          or (sq[0] in 'cf' and b.piece_type_at(m.from_square)==chess.BISHOP)):
            tag='activate'
    for move in moves[1:]:
        b.push_uci(move)
    if topic.startswith('mate'):
        if not b.is_checkmate() or not checks['verify'](start.copy(),moves[1:],int(topic[-1])):
            return
    elif b.is_checkmate() or checks['mate_in_one'](start):
        return
    return [pid,start.fen(),' '.join(moves[1:]),rating,tag]


def build(path):
    base=json.loads(Path('src/data/trainingIndex.json').read_text())
    ids={pid.split('-')[1] for pid in base}
    boards={v[0].split()[0] for v in base.values()}
    boards.update(re.findall(r"fen: '([^ ]+) ",Path('src/data/puzzles.ts').read_text()))
    for file in Path('public/data').glob('lichess-*.json'):
        for p in json.loads(file.read_text()):
            if base[p['id']][2]:
                boards.add(p['fen'].split()[0])
    assert len(boards)==1037
    groups=candidates(path,ids)
    output={}
    with Pool(6) as pool:
        for topic,counts in targets.items():
            rows=[]
            for band,required in enumerate(counts):
                options=groups[topic,band]
                if topic=='defensa' and band==0:
                    options+=groups['rescue',0]
                if topic=='apertura':
                    options.sort(key=lambda r:r[3][1][:2] not in home)
                sides=Counter()
                for i in range(0,len(options),256):
                    for row in pool.map(prepare,options[i:i+256],chunksize=4):
                        if not row:
                            continue
                        pid,fen,*_=row
                        board,turn=fen.split()[:2]
                        if board in boards or pid in ids or sides[turn]>=(required+1)//2:
                            continue
                        rows.append(row)
                        ids.add(pid)
                        boards.add(board)
                        sides[turn]+=1
                        if sum(sides.values())==required:
                            break
                    if sum(sides.values())==required:
                        break
                print(topic,band,sides,required,flush=True)
                assert sum(sides.values())==required
            output[topic]=rows
    assert len(boards)==10000
    for topic,rows in output.items():
        print(topic,len(rows),Counter(row[-1] for row in rows))
        for part in range(2):
            Path(f'public/data/v2-{topic}-{part}.json').write_text(
                '[\n'+',\n'.join(json.dumps(r,separators=(',',':')) for r in rows[part::2])+'\n]\n')


if __name__=='__main__':
    build(sys.argv[1])
