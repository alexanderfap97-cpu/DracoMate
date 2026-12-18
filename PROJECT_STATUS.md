# PROJECT_STATUS — DracoMate: Academia del Dragón

## Fase actual
**Experiencia principal completa y pulida (PC, tableta y móvil)** con validación automática del currículo, motor real Stockfish 19.0.2 WASM local, editor visual de posiciones, barra de evaluación y 12 partidas guiadas.

## Funcionalidades terminadas
- Arquitectura modular por dominios (`components/`, `features/`, `engine/`, `curriculum/`, `data/`, `storage/`, `services/`, `hooks/`, `types/`, `tests/`) con **carga diferida (`React.lazy` + `Suspense`)** para las vistas secundarias.
- Identidad visual oscura obsidiana (`#10141D`, `#1B2332`, `#D4AF37`, `#7853BA`, `#35C98A`, `#EF4444`) con tipografías `Cinzel`, `Plus Jakarta Sans` e `IBM Plex Mono`, línea de progreso vertical entre unidades y barra de rango en escritorio.
- Navegación móvil inferior de 5 pestañas (`Aprender`, `Jugar`, `Entrenar`, `Analizar`, `Progreso`) y **barra lateral fija (`sticky h-[100dvh]`)** en escritorio con tarjeta siempre visible de rango, progreso, XP, racha, lecciones, cristales y accesos rápidos a reanudar lección o repasos pendientes.
- Tablero reutilizable profesional con piezas SVG tipo Staunton, **animaciones suaves por compositor (`transform`/`opacity`)**, anillo sutil de llegada, arrastrar y soltar + toque sin conflictos, jugadas legales, promoción, resaltado de jaque/jaque mate, flechas SVG, rotación, modo de selección de casillas, sonidos sintetizados básicos (sin voz), vibración opcional y respeto a `prefers-reduced-motion`.
- Reglas reales centralizadas en `chess.js` (`src/services/chessRules.ts`), incluyendo parseo tolerante de FEN para el editor visual.
- Mentores originales **Varkhan** y **Aelyra** con retratos ilustrados y explicaciones escritas basadas en reglas verificables.
- Evaluación inicial de 15 posiciones por 7 habilidades separadas con recomendación de unidad de inicio.
- Motor de lecciones interactivas con máquina de estados explícita, 5 niveles de pistas, múltiples tipos de actividad (`move`, `select_squares`, `compare_moves`, `defend`, `checkmate`) y guardado de lección en curso.
- **28 lecciones publicadas completas (140 ejercicios distintos y verificados con `chess.js`)** cubriendo las **12 unidades** de la Academia (72 lecciones planificadas en total).
- **Stockfish 19.0.2 real** (`public/stockfish/stockfish-19-lite-single.js` + `.wasm` + licencia `Copying.txt`) vía Web Worker UCI con cancelación, verificación de versión y manejo explícito de errores/reintento.
- **8 bots con personalidad** (250 a 1600 orientativos) con **6 retratos ilustrados originales** y 2 emblemas heráldicos SVG (`tizne` y `orion`), candidatos MultiPV reales de Stockfish 19 y **rendición inteligente tras 3 posiciones consecutivas perdidas**.
- **12 partidas guiadas completas** verificadas mediante PGN con paradas interactivas y **4 niveles progresivos de asistencia (`N1–N4`)**.
- Banco inicial de **20 problemas originales de la Academia** (etiquetados honestamente como `academy`, nunca como Lichess) + **cargador directo de JSON CC0 de Lichess** en `Entrenar` (detección automática en `/data/lichess-puzzles.json` o botón de importación) + script `scripts/import-lichess-puzzles.mjs`.
- Repetición espaciada (1, 3, 7, 14 y 30 días), seguimiento de habilidades débiles y envío directo de errores de análisis a la cola de entrenamiento.
- **Análisis post-partida profesional** con Stockfish 19, **barra vertical/horizontal de evaluación (`EvalBar`)**, gráfico SVG, **Momentos críticos**, modo **Explorar variante**, **Reintentar jugada**, clasificación transparente (`Mejor / Buena / Imprecisión / Error / Error grave`), **Editor visual de posiciones (`BoardEditor`)**, historial e importación/exportación PGN y visor FEN.
- Persistencia local completa con **IndexedDB (Dexie.js)**, reanudación de partida/lección, exportación/importación JSON versionada, restablecimiento con confirmación explícita y **panel de almacenamiento real (`navigator.storage.estimate()`)**.
- Gamificación sin monetización: XP, 7 rangos de dragón, rachas, misiones diarias/semanales, logros, cristales cosméticos y 4 temas de tablero.
- **PWA** con `vite-plugin-pwa`, Workbox (incluido cacheo de WASM de Stockfish), **aviso de actualización no intrusivo (`SWUpdateBanner`)** que evita interrumpir partidas/lecciones, manifest válido, iconos PNG `192`, `512`, `maskable 512` y `apple-touch-icon 180`, botón de instalación en app con guía iOS Safari e indicador offline.
- Documentación pedagógica en `docs/CURRICULUM.md` y configuración/specs E2E de Playwright en `playwright.config.ts` y `tests/e2e/app.spec.ts`.

## Elementos pendientes que requieren descargas o entorno externo
- Ampliar el contenido desde las **28 lecciones publicadas (140 ejercicios)** actuales hasta las **72 lecciones (360+ ejercicios)** planificadas en `src/curriculum/units.ts`.
- Ejecutar `scripts/import-lichess-puzzles.mjs` en un entorno con acceso a `database.lichess.org` para generar `public/data/lichess-puzzles.json` con 1000+ problemas reales CC0 de Lichess (la app ya los detecta o permite cargarlos desde *Entrenar*).
- Instalar `@playwright/test` y binarios de navegadores (`npx playwright install`) en un entorno con red para ejecutar la suite `tests/e2e/app.spec.ts` en dispositivos/emuladores reales (320, 360, 390, 430, 768 y 1440 px) y verificar modo avión en dispositivo físico.
- Autoalojar fuentes localmente (actualmente cargadas vía `<link>` de Google Fonts en `index.html`).
- Calibración estadística automatizada de los 8 bots mediante torneos reproducibles.

## Pruebas ejecutadas
- `npm run validate:curriculum` — Script de validación real con `chess.js` (28 lecciones, 140 ejercicios, 12 partidas guiadas, 20 problemas y 15 preguntas de nivel).
- `npm run test` — Pruebas unitarias e integración con Vitest (reglas, currículo, pedagogía, barra de evaluación y selector de bots).
- `npm run lint` — Verificación TypeScript estricta (`tsc --noEmit`).
- `npm run build` — Compilación de producción con Vite + VitePWA.
