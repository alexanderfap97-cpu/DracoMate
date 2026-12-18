# Arquitectura Técnica — DracoMate

- `src/types/index.ts` — Tipos estrictos de dominio y máquinas de estados (`LessonMachineState`, `GameMachineState`).
- `src/services/chessRules.ts` — Única fuente de verdad para las reglas del ajedrez mediante `chess.js`.
- `src/services/pedagogy.ts` — Generador determinista en español de explicaciones contextuales y clasificación de jugadas por pérdida real de centipeones.
- `src/services/gamification.ts` — Rangos de dragón, rachas, misiones, logros y temas cosméticos de tablero.
- `src/services/spacedRepetition.ts` — Planificador de repetición espaciada (1, 3, 7, 14 y 30 días).
- `src/engine/stockfishClient.ts` — Cliente UCI para **Stockfish 19.0.2 WASM** en Web Worker (`public/stockfish/stockfish-19-lite-single.js`), con cola serializada, cancelación, timeout y reinicio ante errores.
- `src/engine/botSelector.ts` — Selección probabilística humanizada a partir de candidatos MultiPV reales de Stockfish 19.
- `src/storage/db.ts` — Base local **IndexedDB** gestionada con `Dexie.js`, exportación/importación JSON versionada y estado reanudable (`activeGame`, `activeLesson`).
- `src/curriculum/` — Unidades (12) y lecciones interactivas verificadas automáticamente por `scripts/validate-curriculum.ts`.
- `src/data/` — Bots (8), evaluación inicial (15), problemas de la academia (20) y partidas guiadas PGN (6).
- `src/components/` — Tablero reutilizable (`ChessBoard`), piezas SVG (`ChessPieces`), mentores (`MentorCard`), controles PWA y estado offline.
- `src/features/` — Vistas por dominio: `academy`, `play`, `puzzles`, `analysis`, `progression`.
