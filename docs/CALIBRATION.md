# Fuerza de juego y evidencia de aprendizaje

## Motor y bandas de práctica

Stockfish 19 Lite anuncia `UCI_Elo` 1320–3190. El nivel nativo configura `UCI_LimitStrength=true`, `UCI_Elo` y `Skill Level=20` antes de buscar; el análisis restablece la fuerza completa. Los niveles 250–1200 son perfiles de práctica con atención selectiva, no valores nativos de Stockfish. Las etiquetas de los ocho guardianes son orientativas, no equivalencias certificadas con Chess.com o FIDE. Las pausas de reflexión (2–4,8 s, o más si el cálculo tarda) son independientes de la fuerza.

## Pruebas reproducibles

- `npm run benchmark:bots`: 46 posiciones, cinco decisiones por perfil/posición, 1840 decisiones en total, referencia local de Stockfish.
- `npm run benchmark:bots -- --strength`: 1380 decisiones de los seis niveles de práctica y 64 de cuatro configuraciones nativas (16 posiciones cada una).
- `npm run benchmark:bots -- --quick-matches`: ocho partidas de comparación, colores alternados, cálculo abreviado.

Pérdida media de centipeones frente a la referencia, acotada según el script (menor es mejor):

| Guardián | Nivel orientativo | Pérdida |
|---|---:|---:|
| Brasa | 250 | 427 |
| Tizne | 400 | 390 |
| Sable | 600 | 208 |
| Mira | 800 | 152 |
| Corvo | 1000 | 87 |
| Nylor | 1200 | 62 |
| Orin | 1400 | 47 |
| Kael | 1600 | 11 |

Muestra de niveles de práctica 250/400/600/800/1000/1200: 426/392/218/154/89/72. Muestra nativa 1320/1700/2200/3190: 190/74/3/1. Los valores pueden variar por tiempo e implementación del motor. Las ocho partidas abreviadas: Mira–Brasa 2–0; Corvo–Tizne 2–0; Orin–Mira 1–1; Kael–Nylor 2–0. Estos resultados indican diferenciación, no una calibración Elo externa ni equivalencia con jugadores humanos; las muestras nativas son pequeñas. La personalidad se aproxima mediante sesgos y errores selectivos, no mediante un modelo aprendido de partidas humanas.

## Aprendizaje

Dos formularios de 12 posiciones originales, no reutilizadas por las lecciones, con objetivos equivalentes y seguimiento a partir de siete días. No hay pistas ni aciertos mostrados durante la medición. Se registra una decisión por posición; omitir cuenta como incorrecto. La segunda medición se compara con la inicial por habilidad y resultado global. Los logros distinguen práctica independiente, retención y cobertura. Se trata de una evaluación formativa de fundamentos; las formas no han sido psicométricamente equiparadas. Para demostrar transferencia y eficacia real, hacen falta participantes, medidas antes/después con condiciones comparables, partidas externas y un grupo de comparación; no inferir Elo ni causalidad de una puntuación individual.

`npm run validate:curriculum` comprueba la legalidad de las secuencias y soluciones; `npm test` verifica protocolos y funciones; `npm run test:e2e` comprueba la interacción de navegador, incluidos tamaños móviles. No sustituye una prueba física de iOS/Android.
