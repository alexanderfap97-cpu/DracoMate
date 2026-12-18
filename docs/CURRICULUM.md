# CURRÍCULUM — DracoMate: Academia del Dragón

DracoMate estructura el aprendizaje del ajedrez en **12 unidades progresivas** diseñadas para jugadores de nivel inicial a intermedio (250–1200 orientativo). Actualmente hay **28 lecciones interactivas publicadas (140 ejercicios únicos verificados con `chess.js`)** cubriendo todas las unidades (al menos 2–3 lecciones por unidad), además de **12 partidas guiadas**, **15 posiciones de evaluación inicial** y **20 problemas tácticos originales** de la Academia.

## Estructura de las 12 unidades

| Unidad | Título | Rango orientativo | Mentor | Habilidades clave | Estado actual |
|---:|---|---|---|---|---|
| 01 | Visión del tablero | 250–350 | Aelyra | Visión, seguridad | Lección publicada + plan extendido (6 lecciones planificadas) |
| 02 | Aprender a pensar | 300–450 | Varkhan | Amenazas, seguridad | Lección publicada + plan extendido |
| 03 | Principios de apertura | 400–550 | Varkhan | Desarrollo, estrategia | Lección publicada + plan extendido |
| 04 | Errores frecuentes | 450–600 | Aelyra | Seguridad, amenazas | Lección publicada + plan extendido |
| 05 | Actividad de las piezas | 550–700 | Varkhan | Estrategia, desarrollo | Lección publicada (`u5-l1`) + plan extendido |
| 06 | Tácticas fundamentales | 600–850 | Aelyra | Táctica, amenazas | Dos lecciones publicadas (incluye `u6-l2`) + plan extendido |
| 07 | Medio juego | 750–950 | Varkhan | Estrategia | Lección publicada (`u7-l1`) + plan extendido |
| 08 | Ataque y defensa | 800–1000 | Varkhan | Táctica, seguridad | Lección publicada (`u8-l1`) + plan extendido |
| 09 | Jaque mate | 650–1000 | Aelyra | Jaque mate, táctica | Dos lecciones publicadas (incluye `u9-l2`) + plan extendido |
| 10 | Finales | 800–1100 | Aelyra | Finales, estrategia | Lección publicada + plan extendido |
| 11 | Partidas guiadas | 900–1150 | Varkhan | Desarrollo, estrategia, finales | Lección publicada (`u11-l1`) + 12 partidas guiadas interactivas |
| 12 | Juego independiente | 1000–1200 | Varkhan | Visión, amenazas, táctica, estrategia | Lección publicada (`u12-l1`) + 4 niveles de asistencia (`N1–N4`) |

## Diseño pedagógico de cada ejercicio

Cada ejercicio publicado en `src/curriculum/lessons.ts` cumple las siguientes invariantes verificadas automáticamente por `npm run validate:curriculum`:

1. **Validez legal (`chess.js`)**: todos los FEN iniciales, soluciones UCI y alternativas aceptables se ejecutan y comprueban contra reglas reales.
2. **Diversidad de actividades**: combinación de `move`, `select_squares`, `compare_moves`, `defend` y `checkmate`.
3. **5 niveles progresivos de pistas**: desde una orientación conceptual hasta señalar la casilla o idea exacta sin regalar el razonamiento desde el primer toque.
4. **Explicaciones verificables**: las explicaciones de Varkhan y Aelyra describen relaciones reales en el tablero (ataques, defensas, clavadas, mates, planes). No se usa voz/TTS ni LLM en tiempo de ejecución.
5. **Repetición espaciada**: todo ejercicio fallado se añade automáticamente a la cola local de repaso (intervalos 1, 3, 7, 14 y 30 días).

## Partidas guiadas (12) y niveles de asistencia

En **Jugar → Partidas guiadas**, el estudiante recorre **12 partidas completas verificadas por PGN** con paradas interactivas y **4 niveles progresivos de asistencia**:

- **N1 (Guía completa)**: pistas disponibles bajo demanda y explicación inmediata.
- **N2 (Orientación ligera)**: sugerencia enfocada en el motivo principal.
- **N3 (Desafío)**: menor ayuda visual antes de intentar la jugada.
- **N4 (Independiente)**: resolución autónoma, con botón manual de pista solo si decides solicitarla.

## Transparencia de datos y licencias

- Los **20 problemas tácticos** incluidos por defecto pertenecen al conjunto original de la Academia (`source: 'academy'`). Nunca se etiquetan falsamente como problemas de Lichess.
- Para importar 1000+ problemas reales CC0 de Lichess, utiliza `scripts/import-lichess-puzzles.mjs` junto con el archivo oficial `lichess_db_puzzle.csv.zst` de `https://database.lichess.org/`.
- Las posiciones clásicas reproducidas (por ejemplo, Opera Game de Morphy, Mate de Légal, Gambito de Dama rechazado, Defensa Siciliana) son partidas históricas de dominio público.
- El motor **Stockfish 19.0.2 WebAssembly** se distribuye localmente bajo licencia **GPL-3.0** (`public/stockfish/Copying.txt`).
