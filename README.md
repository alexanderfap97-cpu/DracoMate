# DracoMate — Academia del Dragón

> **Domina el tablero. Despierta al dragón.**

Plataforma educativa de ajedrez **para un jugador**, gratuita, sin registro, sin anuncios, sin voz ni dependencia de IA generativa en tiempo de ejecución. Todo el análisis y los bots se ejecutan localmente en el navegador con **Stockfish 19.0.2 WebAssembly**.

## Qué incluye actualmente

- **12 unidades** con **44 lecciones interactivas publicadas (220 ejercicios verificados)** y evaluación inicial de 15 posiciones.
- **8 bots con personalidad** (6 retratos ilustrados y 2 emblemas heráldicos SVG) impulsados por candidatos MultiPV reales de Stockfish 19 y rendición inteligente.
- **15 partidas guiadas completas** verificadas con PGN y **4 niveles de asistencia (`N1–N4`)**.
- **Análisis profesional** con barra de evaluación (`EvalBar`), momentos críticos, exploración de variantes, editor visual de posiciones (`BoardEditor`) y envío de errores a entrenamiento.
- **10.000 posiciones únicas** disponibles sin conexión tras instalar la actualización + repetición espaciada (1, 3, 7, 14 y 30 días).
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

## Entrenamiento y nivel inicial

La ruta presupone que el alumno ya sabe mover las piezas. El diagnóstico opcional mide 15 decisiones. Las sesiones mixtas combinan desarrollo y táctica antes de ampliar los temas. Los ejercicios saltados cuentan como vistos en el dispositivo. Los repasos son intencionales.

El banco incluye 400 posiciones de apertura, 1.800 de táctica, 1.400 de defensa, 1.800 de finales y 1.600, 1.800 y 1.200 mates en una, dos y tres jugadas, respectivamente. Los niveles de los ejercicios son orientativos. Las 269 defensas derivadas heredan la dificultad del problema de origen.

La PWA ya incluye los archivos. Para regenerar los 14 paquetes adicionales, usa Python con el paquete `chess` y el CSV descomprimido de [Lichess CC0](https://database.lichess.org/#puzzles) de diciembre de 2026. El generador usa las primeras 480.000 filas y conserva el banco anterior. Otros cortes del archivo pueden cambiar las posiciones.

```bash
python scripts/verify-training.py
python scripts/expand-training.py lichess_db_puzzle.csv
npm run validate:curriculum
npm test
```

Los archivos originales requieren ejecutar la jugada de preparación. Las filas compactas de `v2-*.json` guardan directamente la posición del alumno, la solución en UCI y el tema. Las filas `rescue` comienzan antes del error y exigen la única defensa que evita el mate inmediato.

## Instalación PWA

- **Android / Chrome / Edge**: pulsa el botón **Instalar app** dentro de la pestaña *Progreso* o en la barra lateral de escritorio.
- **iOS (Safari)**: pulsa *Compartir* → *Añadir a pantalla de inicio*.

## Copias de seguridad y recuperación

En **Progreso → Preferencias y copia de seguridad** puedes:
- **Exportar copia JSON**: descarga un archivo versionado con tu perfil, lecciones, habilidades, rachas, partidas y repasos.
- **Importar copia JSON**: restaura tus datos en otro navegador o dispositivo.

## Licencia de Stockfish

DracoMate aloja localmente `stockfish-19-lite-single.js` y `stockfish-19-lite-single.wasm` procedentes de `stockfish@19.0.2` (port WebAssembly de `nmrugg/stockfish.js` del motor Stockfish, bajo licencia GPL-3.0). Consulta `public/stockfish/Copying.txt` y `THIRD_PARTY_LICENSES.md`.
