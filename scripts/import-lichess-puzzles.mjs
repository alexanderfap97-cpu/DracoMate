#!/usr/bin/env node
/**
 * Importador de problemas reales de Lichess (CC0) desde https://database.lichess.org/
 *
 * Uso local (fuera del navegador):
 *   1. Descarga lichess_db_puzzle.csv.zst desde https://database.lichess.org/
 *   2. Descomprímelo con: zstd -d lichess_db_puzzle.csv.zst
 *   3. Ejecuta: node scripts/import-lichess-puzzles.mjs lichess_db_puzzle.csv 1200 public/data/lichess-puzzles.json
 *
 * IMPORTANTE sobre el formato de Lichess:
 * El FEN guardado en el CSV representa la posición ANTERIOR al primer movimiento
 * de la columna `Moves`. Este script guarda ese primer movimiento en `setupMoveUci`
 * para que la aplicación lo reproduzca antes de ceder el turno al jugador.
 */
import fs from 'node:fs';
import readline from 'node:readline';
import {Chess} from 'chess.js';

const [, , inputCsv, limitArg = '1000', outputPath = 'public/data/lichess-puzzles.json'] = process.argv;

if (!inputCsv || !fs.existsSync(inputCsv)) {
  console.error('Uso: node scripts/import-lichess-puzzles.mjs <lichess_db_puzzle.csv> [cantidad=1000] [salida.json]');
  console.error('Descarga el CSV oficial CC0 en: https://database.lichess.org/');
  process.exit(1);
}

const limit = Math.max(1, Number(limitArg) || 1000);
const rl = readline.createInterface({input: fs.createReadStream(inputCsv), crlfDelay: Infinity});

const seenIds = new Set();
const puzzles = [];
let headerSkipped = false;

for await (const line of rl) {
  if (!headerSkipped) {
    headerSkipped = true;
    continue;
  }
  if (!line.trim()) continue;
  const cols = line.split(',');
  if (cols.length < 9) continue;

  const [puzzleId, fen, movesStr, ratingStr, , popularityStr, , themesStr, gameUrl] = cols;
  const rating = Number(ratingStr);
  const popularity = Number(popularityStr);

  // Filtro orientado al rango educativo de DracoMate (400..1500) y buena popularidad
  if (seenIds.has(puzzleId) || rating < 400 || rating > 1500 || popularity < 75) continue;

  const moves = movesStr.trim().split(/\s+/);
  if (moves.length < 2) continue;

  try {
    const chess = new Chess(fen);
    const setupMove = chess.move({
      from: moves[0].slice(0, 2),
      to: moves[0].slice(2, 4),
      promotion: moves[0].slice(4) || undefined,
    });
    if (!setupMove) continue;

    // Validar que el resto de movimientos de la solución son legales
    const valid = moves.slice(1).every((m) =>
      Boolean(
        chess.move({
          from: m.slice(0, 2),
          to: m.slice(2, 4),
          promotion: m.slice(4) || undefined,
        }),
      ),
    );
    if (!valid) continue;

    const themes = themesStr.trim().split(/\s+/).filter(Boolean);
    seenIds.add(puzzleId);
    puzzles.push({
      id: `lichess-${puzzleId}`,
      source: 'lichess',
      sourceUrl: gameUrl || `https://lichess.org/training/${puzzleId}`,
      title: `Problema Lichess #${puzzleId}`,
      fen,
      setupMoveUci: moves[0],
      solutionMovesUci: moves.slice(1),
      acceptAnyMateInOne: themes.includes('mateIn1'),
      rating,
      themes,
      skill: themes.includes('endgame')
        ? 'endgames'
        : themes.some((t) => t.startsWith('mate'))
          ? 'checkmate'
          : 'tactics',
      hint: `Tema principal: ${themes[0] ?? 'táctica'}`,
      explanation: `Solución oficial verificada de la base CC0 de Lichess (ID ${puzzleId}).`,
    });

    if (puzzles.length >= limit) break;
  } catch {
    continue;
  }
}

fs.mkdirSync(outputPath.split('/').slice(0, -1).join('/') || '.', {recursive: true});
fs.writeFileSync(outputPath, JSON.stringify(puzzles, null, 2));
console.log(`✅ Exportados ${puzzles.length} problemas verificados de Lichess a ${outputPath}`);
