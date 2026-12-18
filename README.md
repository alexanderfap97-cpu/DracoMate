# DracoMate — Academia del Dragón

> **Domina el tablero. Despierta al dragón.**

Plataforma educativa de ajedrez **para un jugador**, gratuita, sin registro, sin anuncios, sin voz ni dependencia de IA generativa en tiempo de ejecución. Todo el análisis y los bots se ejecutan localmente en el navegador con **Stockfish 19.0.2 WebAssembly**.

## Qué incluye actualmente

- **12 unidades** con **28 lecciones interactivas publicadas (140 ejercicios verificados)** y evaluación inicial de 15 posiciones.
- **8 bots con personalidad** (6 retratos ilustrados y 2 emblemas heráldicos SVG) impulsados por candidatos MultiPV reales de Stockfish 19 y rendición inteligente.
- **12 partidas guiadas completas** verificadas con PGN y **4 niveles de asistencia (`N1–N4`)**.
- **Análisis profesional** con barra de evaluación (`EvalBar`), momentos críticos, exploración de variantes, editor visual de posiciones (`BoardEditor`) y envío de errores a entrenamiento.
- **20 problemas originales de la Academia** + cargador directo de JSON CC0 de Lichess + repetición espaciada (1, 3, 7, 14 y 30 días).
- **PWA offline-first** con IndexedDB (Dexie), respaldo JSON, panel de almacenamiento real y aviso de actualización no intrusivo.

Consulta `docs/CURRICULUM.md` y `PROJECT_STATUS.md` para más detalles.

## Comandos principales

```bash
npm install
npm run dev                  # Desarrollo local en puerto 3000
npm run lint                 # Comprobación estricta TypeScript
npm run validate:curriculum  # Valida FEN, movimientos, mates y PGN con chess.js
npm run test                 # Pruebas unitarias e integración (Vitest)
npm run build                # Build estático de producción + Service Worker PWA
npm run preview              # Vista previa del build
npm run test:e2e             # Suite Playwright (requiere instalar @playwright/test y navegadores)
```

## Importar problemas reales de Lichess (CC0)

La aplicación incluye 20 problemas originales verificados de la **Academia DracoMate** (etiquetados honestamente como `academy`). Para añadir un banco real de 1000+ problemas CC0 de Lichess:

1. Descarga `lichess_db_puzzle.csv.zst` desde [https://database.lichess.org/](https://database.lichess.org/).
2. Descomprímelo: `zstd -d lichess_db_puzzle.csv.zst`.
3. Ejecuta el importador incluido:
   ```bash
   node scripts/import-lichess-puzzles.mjs lichess_db_puzzle.csv 1200 public/data/lichess-puzzles.json
   ```
El script respeta el formato oficial de Lichess (reproduce el primer movimiento del rival `setupMoveUci` antes de presentar la posición al jugador) y valida todos los movimientos con `chess.js`.

## Instalación PWA

- **Android / Chrome / Edge**: pulsa el botón **Instalar app** dentro de la pestaña *Progreso* o en la barra lateral de escritorio.
- **iOS (Safari)**: pulsa *Compartir* → *Añadir a pantalla de inicio*.

## Copias de seguridad y recuperación

En **Progreso → Preferencias y copia de seguridad** puedes:
- **Exportar copia JSON**: descarga un archivo versionado con tu perfil, lecciones, habilidades, rachas, partidas y repasos.
- **Importar copia JSON**: restaura tus datos en otro navegador o dispositivo.

## Licencia de Stockfish

DracoMate aloja localmente `stockfish-19-lite-single.js` y `stockfish-19-lite-single.wasm` procedentes de `stockfish@19.0.2` (port WebAssembly de `nmrugg/stockfish.js` del motor Stockfish, bajo licencia GPL-3.0). Consulta `public/stockfish/Copying.txt` y `THIRD_PARTY_LICENSES.md`.
