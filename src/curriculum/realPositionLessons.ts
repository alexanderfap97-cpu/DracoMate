import type {LessonDefinition,LessonExercise,SkillKey,MentorId} from '../types/index.ts';
import {Chess} from 'chess.js';
import {tryPlayMove,formatSanEs} from '../services/chessRules.ts';
// Curated CC0 Lichess positions; explanations written for DracoMate. Frozen data, no API.
type Spec={tag:string;unit:string;skill:SkillKey;difficulty:2|3;mentor:MentorId;title:string;concept:string;prompt:string;items:{id:string;fen:string;setup:string;moves:string[];title:string;explanation:string}[]};
const specs:Spec[]=[
  {
    "tag": "fork",
    "unit": "unit-6",
    "skill": "tactics",
    "difficulty": 2,
    "mentor": "aelyra",
    "title": "El ataque doble en partidas reales",
    "concept": "Un jaque puede atacar simultáneamente otra pieza. Calcula la defensa y comprueba la segunda captura.",
    "prompt": "Busca una jugada que ataque dos objetivos; aprovecha que el rey debe responder.",
    "items": [
      {
        "id": "02u0t",
        "fen": "8/8/1p1r4/p1p2k2/P1P5/1PP4P/4KN2/8 b - - 6 50",
        "setup": "f5g5",
        "moves": [
          "f2e4",
          "g5f4",
          "e4d6"
        ],
        "title": "Caballo contra torre",
        "explanation": "Ce4+ amenaza al rey y a la torre d6. Después de Rf4, Cxd6 gana la torre."
      },
      {
        "id": "030iQ",
        "fen": "4r3/ppp4k/8/4p3/6NP/8/P1P3PK/8 b - - 1 45",
        "setup": "e5e4",
        "moves": [
          "g4f6",
          "h7g6",
          "f6e8"
        ],
        "title": "Caballo en f6",
        "explanation": "Cf6+ ataca al rey h7 y a la torre e8. Tras Rg6, Cxe8 gana la torre."
      },
      {
        "id": "04ikT",
        "fen": "8/2p1k3/3pP1p1/2bP4/p5K1/6P1/8/2R5 w - - 1 43",
        "setup": "g4g5",
        "moves": [
          "c5e3",
          "g5g6",
          "e3c1"
        ],
        "title": "Alfil de largo alcance",
        "explanation": "Ae3+ obliga al rey a moverse. El alfil también apunta a la torre c1."
      },
      {
        "id": "01o70",
        "fen": "8/8/q7/P7/1K6/1N6/4k3/8 b - - 0 58",
        "setup": "e2d3",
        "moves": [
          "b3c5",
          "d3d4",
          "c5a6"
        ],
        "title": "Dama vulnerable",
        "explanation": "Cc5+ ataca simultáneamente al rey d3 y a la dama a6. Completa Cxa6."
      },
      {
        "id": "00OPi",
        "fen": "5k2/5p1p/1p1P2p1/1B6/5P2/1P3KP1/n6P/8 w - - 0 38",
        "setup": "f3e4",
        "moves": [
          "a2c3",
          "e4d4",
          "c3b5"
        ],
        "title": "Ataque doble con negras",
        "explanation": "Cc3+ ataca al rey e4 y al alfil b5. Tras Rd4, Cxb5+ gana el alfil."
      }
    ]
  },
  {
    "tag": "pin",
    "unit": "unit-6",
    "skill": "tactics",
    "difficulty": 3,
    "mentor": "varkhan",
    "title": "Aprovechar una clavada",
    "concept": "Una clavada restringe una pieza que protege otra más valiosa. No memorices el motivo: comprueba qué pieza no puede responder.",
    "prompt": "Busca una amenaza forzada que aproveche la posición de las piezas alineadas.",
    "items": [
      {
        "id": "00XL2",
        "fen": "2kr3r/ppp3pp/6q1/3Pnp2/1PP1p3/7P/P2QNPP1/R4RK1 w - - 1 17",
        "setup": "d2d4",
        "moves": [
          "e5f3",
          "g1h1",
          "f3d4"
        ],
        "title": "Caballo y dama",
        "explanation": "Cf3+ da jaque y amenaza la dama d4. Tras Rh1 la captura Cxd4 es posible."
      },
      {
        "id": "00xmm",
        "fen": "r6r/ppk3pp/2pN4/4P3/1b6/6PQ/PP3PKP/R1Bq4 b - - 2 24",
        "setup": "b4d6",
        "moves": [
          "e5d6",
          "d1d6",
          "c1f4",
          "d6f4",
          "g3f4"
        ],
        "title": "Interponer el alfil",
        "explanation": "exd6+ obliga a responder. Tras Dxd6, Af4 ataca la dama alineada con el rey; Dxf4 permite gxf4."
      },
      {
        "id": "00Tdk",
        "fen": "r6r/4kppp/2pNpnq1/p1P1n3/8/B3P3/PP2QPPP/3R1RK1 w - - 7 20",
        "setup": "e2d2",
        "moves": [
          "e5f3",
          "g1h1",
          "f3d2"
        ],
        "title": "Castigar la dama expuesta",
        "explanation": "Cf3+ fuerza al rey a h1; Cxd2 captura la dama. Comprueba por qué el peón g2 no puede capturar el caballo."
      },
      {
        "id": "00WG3",
        "fen": "8/pk1r1Rp1/1p2p2p/4P1bP/3rN3/8/PP6/1K3R2 b - - 4 33",
        "setup": "d4d1",
        "moves": [
          "f1d1",
          "d7f7",
          "e4d6",
          "b7c7",
          "d6f7"
        ],
        "title": "Torre y salto de caballo",
        "explanation": "Txd1 elimina una torre. Después de Txf7, Cd6+ gana tiempo para recuperar la torre en f7."
      },
      {
        "id": "00n3G",
        "fen": "1k4r1/7p/1p4r1/pPp1qp2/P1Pp1R2/3Q2NP/2P4K/5R2 w - - 4 32",
        "setup": "f1f3",
        "moves": [
          "g6g3",
          "f3g3",
          "e5f4"
        ],
        "title": "Desviar la torre defensora",
        "explanation": "Txg3 captura el caballo y, tras Txg3, Dxf4 captura la torre que queda expuesta."
      }
    ]
  },
  {
    "tag": "skewer",
    "unit": "unit-6",
    "skill": "tactics",
    "difficulty": 2,
    "mentor": "aelyra",
    "title": "Enfiladas que ganan material",
    "concept": "En una enfilada la pieza más valiosa está delante. Cuando se aparta, aparece la segunda captura.",
    "prompt": "Da jaque por la línea donde se esconde una segunda pieza rival.",
    "items": [
      {
        "id": "03Cnf",
        "fen": "8/pp5R/3k4/3Nn3/4P3/1KP5/8/4r3 w - - 12 46",
        "setup": "h7b7",
        "moves": [
          "e1b1",
          "b3c2",
          "b1b7"
        ],
        "title": "Una torre detrás del rey",
        "explanation": "Tb1+ fuerza al rey b3 a abandonar la columna; Txb7 gana la torre."
      },
      {
        "id": "01xzs",
        "fen": "r5k1/2R3pp/p7/4Pp2/1P3P2/4P3/1P3P1r/R4K2 w - - 1 28",
        "setup": "c7c6",
        "moves": [
          "h2h1",
          "f1g2",
          "h1a1"
        ],
        "title": "La primera fila",
        "explanation": "Th1+ desplaza al rey f1. La torre negra recorre la primera fila hasta a1."
      },
      {
        "id": "0135c",
        "fen": "8/3n1k2/p3p1p1/3p2P1/2pP2N1/PrP1KP2/1P4R1/8 w - - 4 41",
        "setup": "e3d2",
        "moves": [
          "b3b2",
          "d2e1",
          "b2g2"
        ],
        "title": "La segunda fila",
        "explanation": "Txb2+ desplaza al rey d2; después Txg2 captura la segunda torre."
      },
      {
        "id": "01Nco",
        "fen": "8/3R2p1/2p2pkp/1bB5/pP1K2P1/P4P2/4r2P/8 w - - 7 39",
        "setup": "h2h4",
        "moves": [
          "e2d2",
          "d4c3",
          "d2d7"
        ],
        "title": "Columna d",
        "explanation": "Td2+ enfrenta al rey d4 y a la torre d7. Al retirarse el rey, Txd7 gana la torre."
      },
      {
        "id": "02a0j",
        "fen": "3rk1nr/p1p2ppp/2p5/4p3/4P1b1/2P2N2/PPP3PP/R1B1K2R w KQk - 0 10",
        "setup": "f3e5",
        "moves": [
          "d8d1",
          "e1f2",
          "d1h1"
        ],
        "title": "Enfilada en apertura",
        "explanation": "Td1+ obliga a mover el rey e1. La línea queda despejada para Txh1."
      }
    ]
  },
  {
    "tag": "discovered",
    "unit": "unit-8",
    "skill": "tactics",
    "difficulty": 3,
    "mentor": "varkhan",
    "title": "Abrir líneas con ataque descubierto",
    "concept": "Desplazar una pieza puede liberar una línea para otra. Calcula ambas amenazas antes de mover.",
    "prompt": "Identifica qué línea se abre al mover la pieza que la bloquea.",
    "items": [
      {
        "id": "03BlZ",
        "fen": "3r1r2/2p2pk1/p1p4p/8/3b4/2N4P/PP3PP1/R2R2K1 w - - 0 20",
        "setup": "d1d3",
        "moves": [
          "d4f2",
          "g1f2",
          "d8d3"
        ],
        "title": "Liberar la columna d",
        "explanation": "Axf2+ fuerza Kxf2 y despeja la columna d: Txd3 gana la torre."
      },
      {
        "id": "00mvr",
        "fen": "7r/ppp1Nk1p/2n5/8/8/2P2pP1/P6P/R1Br1BK1 b - - 0 20",
        "setup": "f7e7",
        "moves": [
          "c1g5",
          "e7e6",
          "a1d1"
        ],
        "title": "El alfil sale con jaque",
        "explanation": "Ag5+ obliga al rey a responder. La torre a1 puede recorrer la primera fila hasta d1."
      },
      {
        "id": "00R2A",
        "fen": "2kr1b1R/p5p1/8/3P1p2/8/4B3/PPPK1P2/8 w - - 1 25",
        "setup": "c2c4",
        "moves": [
          "f8b4",
          "d2d3",
          "d8h8"
        ],
        "title": "Despejar la octava fila",
        "explanation": "Ab4+ da jaque y libera f8. Después de Rd3, Txh8 gana la torre."
      },
      {
        "id": "00GBX",
        "fen": "r6k/pp2n1pp/2nN4/4p1Br/1PB5/2P4b/P3Nb1P/R2R3K b - - 1 22",
        "setup": "h5g5",
        "moves": [
          "d6f7",
          "h8g8",
          "f7g5"
        ],
        "title": "Caballo y alfil coordinados",
        "explanation": "Cf7+ abre el ataque descubierto sobre el rey y, tras Rg8, Cxg5+ captura la torre."
      },
      {
        "id": "00sO1",
        "fen": "1k1r4/pp3pp1/2p1p3/4b3/P3n1P1/8/KPP2PN1/3rBR1R b - - 2 31",
        "setup": "b8c7",
        "moves": [
          "e1a5",
          "b7b6",
          "f1d1"
        ],
        "title": "La torre espera en f1",
        "explanation": "Aa5+ despeja e1 y da jaque. Tras b6, Txd1 captura la torre rival."
      }
    ]
  },
  {
    "tag": "defense",
    "unit": "unit-8",
    "skill": "threats",
    "difficulty": 3,
    "mentor": "aelyra",
    "title": "Defender bajo presión",
    "concept": "La defensa activa busca recursos legales y amenazas concretas; comprueba las respuestas rivales, incluso en finales.",
    "prompt": "Encuentra el recurso defensivo de esta variante y sigue jugando.",
    "items": [
      {
        "id": "00ZSZ",
        "fen": "3r4/6pp/pNnNpk2/1p6/3pR3/8/PPP2PPK/8 w - - 4 32",
        "setup": "e4f4",
        "moves": [
          "f6e5",
          "d6f7",
          "e5f4",
          "f7d8",
          "c6d8"
        ],
        "title": "Rey activo con negras",
        "explanation": "Re5 activa al rey. Ante Cf7+ captura la torre f4, y tras Cxd8 recaptura Cxd8."
      },
      {
        "id": "0039T",
        "fen": "1r5r/p3kp2/4p2p/4P3/3R1Pp1/6P1/P1P4P/4K2R w K - 1 25",
        "setup": "d4a4",
        "moves": [
          "b8b1",
          "e1f2",
          "b1h1",
          "a4a7",
          "e7f8"
        ],
        "title": "La torre contraataca",
        "explanation": "Tb1+ fuerza Rf2 y permite Txh1. Cuando Txa7+ da jaque, Rf8 mantiene al rey seguro."
      },
      {
        "id": "0071K",
        "fen": "3N1r2/6R1/kp6/p2pPp1Q/2pP2P1/2q5/2P5/2K5 w - - 0 38",
        "setup": "g7a7",
        "moves": [
          "a6a7",
          "h5h7",
          "a7a6"
        ],
        "title": "Captura y retirada",
        "explanation": "Rxa7 captura la torre. Después de Dh7+ la retirada Ra6 responde al jaque."
      },
      {
        "id": "00O3h",
        "fen": "5k2/R3Rp2/6p1/1p5p/1P5K/2nr4/7P/8 b - - 7 43",
        "setup": "d3d4",
        "moves": [
          "h4g5",
          "c3e4",
          "g5h6"
        ],
        "title": "Evitar la amenaza",
        "explanation": "Rg5 acerca el rey al flanco; ante Ce4+ Rh6 sale del jaque sin regalar las torres."
      },
      {
        "id": "00IF1",
        "fen": "1k6/p1p5/P2p4/3P4/1PK2N1p/4P3/5r2/4B3 b - - 12 57",
        "setup": "f2f4",
        "moves": [
          "e3f4",
          "h4h3",
          "e1g3"
        ],
        "title": "Detener el peón",
        "explanation": "exf4 captura la torre. Ante h3, Ag3 impide que el peón avance libremente hacia h1."
      }
    ]
  },
  {
    "tag": "promotion",
    "unit": "unit-10",
    "skill": "endgames",
    "difficulty": 2,
    "mentor": "aelyra",
    "title": "Coronación con cálculo",
    "concept": "El peón pasado puede decidir el final. Calcula la carrera, los jaques y la última casilla de promoción.",
    "prompt": "Haz avanzar o prepara la coronación del peón pasado, siguiendo la variante.",
    "items": [
      {
        "id": "03SEl",
        "fen": "8/1p3K2/1k6/5N2/2p2P2/6P1/8/8 w - - 0 54",
        "setup": "f5g7",
        "moves": [
          "c4c3",
          "g7e6",
          "c3c2",
          "g3g4",
          "c2c1q"
        ],
        "title": "Tres pasos hacia c1",
        "explanation": "c3, c2 y c1=D coronan antes de que el caballo pueda detener el avance."
      },
      {
        "id": "03rbu",
        "fen": "8/8/4k3/N3P3/1P1K1pPp/5P2/8/8 w - - 1 42",
        "setup": "a5c4",
        "moves": [
          "h4h3",
          "c4b2",
          "h3h2",
          "b2d3",
          "h2h1q"
        ],
        "title": "El peón de h",
        "explanation": "h3, h2 y h1=D convierten el peón pasado. El caballo no llega a tiempo en esta línea."
      },
      {
        "id": "02jRz",
        "fen": "8/5k2/2pn3P/4B3/4p3/7K/8/8 b - - 2 56",
        "setup": "d6c4",
        "moves": [
          "h6h7",
          "c4e5",
          "h7h8q"
        ],
        "title": "Dos pasos hasta h8",
        "explanation": "h7 obliga al rival a reaccionar; Cxe5 gana el alfil, pero h8=D corona."
      },
      {
        "id": "00XoP",
        "fen": "6r1/p6k/1p4rp/3q1Q2/8/P7/4Rp1P/5R1K w - - 0 37",
        "setup": "f5d5",
        "moves": [
          "g6g1",
          "f1g1",
          "f2g1q"
        ],
        "title": "Sacrificio para coronar",
        "explanation": "Tg1+ obliga Txg1. fxg1=D# corona con mate."
      },
      {
        "id": "012tD",
        "fen": "1Q6/5ppk/7p/2pr4/4p3/4P3/2p2PPP/R5K1 w - - 1 36",
        "setup": "b8b2",
        "moves": [
          "d5d1",
          "a1d1",
          "c2d1q"
        ],
        "title": "Desviar la torre",
        "explanation": "Td1+ fuerza Txd1; cxd1=D# corona capturando con mate."
      }
    ]
  },
  {
    "tag": "rook",
    "unit": "unit-9",
    "skill": "checkmate",
    "difficulty": 2,
    "mentor": "varkhan",
    "title": "Remates de torre en finales",
    "concept": "La torre controla filas y columnas. Busca jaques definitivos, interposiciones y la coordinación con las demás piezas.",
    "prompt": "Identifica cómo la torre puede encerrar al rey rival y dar mate.",
    "items": [
      {
        "id": "01ZiW",
        "fen": "8/8/R7/5k2/3r3p/6pP/6P1/6K1 w - - 4 70",
        "setup": "a6a7",
        "moves": [
          "d4d1"
        ],
        "title": "Jaque por la primera fila",
        "explanation": "Td1# es mate: los peones y la torre restringen las salidas del rey blanco."
      },
      {
        "id": "01zaV",
        "fen": "7k/6pp/8/8/R7/2P4r/1P4K1/8 b - - 1 42",
        "setup": "h3d3",
        "moves": [
          "a4a8",
          "d3d8",
          "a8d8"
        ],
        "title": "La torre defensora se interpone",
        "explanation": "Ta8+ fuerza Td8. Txd8# mantiene el control de la octava fila."
      },
      {
        "id": "01Kn5",
        "fen": "8/8/8/1R3p2/1P6/6k1/r6p/7K w - - 2 50",
        "setup": "b5f5",
        "moves": [
          "a2a1",
          "f5f1",
          "a1f1"
        ],
        "title": "Rey negro colaborador",
        "explanation": "Ta1+ fuerza Tf1 y la torre captura en f1 con mate; el rey negro controla g2 y h2."
      },
      {
        "id": "01qHx",
        "fen": "5k2/p4p1p/1p4p1/8/4P3/2r5/P4PPP/1R4K1 w - - 0 23",
        "setup": "b1b2",
        "moves": [
          "c3c1"
        ],
        "title": "Final de pasillo",
        "explanation": "Tc1# controla la primera fila mientras los peones blancos bloquean las salidas."
      },
      {
        "id": "01N7E",
        "fen": "1r4k1/5ppp/p7/3R4/2p5/PrP5/1P3PPP/3R2K1 b - - 0 23",
        "setup": "b3b2",
        "moves": [
          "d5d8",
          "b8d8",
          "d1d8"
        ],
        "title": "Dos torres coordinadas",
        "explanation": "Td8+ permite Txd8, pero la segunda torre captura en d8 con jaque mate."
      }
    ]
  },
  {
    "tag": "pawn",
    "unit": "unit-10",
    "skill": "endgames",
    "difficulty": 3,
    "mentor": "varkhan",
    "title": "Carreras de peones y rey activo",
    "concept": "En finales cada tiempo importa. Decide cuándo mover el rey y cuándo avanzar un peón pasado.",
    "prompt": "Calcula los tempos y sigue la defensa rival hasta completar el plan.",
    "items": [
      {
        "id": "05flI",
        "fen": "8/8/3K2p1/pkP4p/1P6/8/8/8 b - - 1 59",
        "setup": "a5b4",
        "moves": [
          "c5c6",
          "b4b3",
          "c6c7"
        ],
        "title": "Ganar la carrera",
        "explanation": "c6 y c7 acercan el peón a la coronación antes de que el peón b llegue."
      },
      {
        "id": "01cFH",
        "fen": "8/8/p7/5p1P/4p3/4k3/6P1/3K4 b - - 0 42",
        "setup": "e3f4",
        "moves": [
          "h5h6",
          "f4e5",
          "h6h7"
        ],
        "title": "Peón alejado",
        "explanation": "h6 y h7 mantienen el avance; el rey negro está demasiado lejos en esta línea."
      },
      {
        "id": "02n7t",
        "fen": "8/6K1/8/5k1p/8/8/7P/8 w - - 0 54",
        "setup": "h2h4",
        "moves": [
          "f5g4",
          "g7f6",
          "g4h4",
          "f6f5",
          "h4g3"
        ],
        "title": "El rey captura el peón",
        "explanation": "Rg4 ataca el peón h4. Después de Rf6, Rxh4 gana el peón; Rg3 activa el rey."
      },
      {
        "id": "02tM3",
        "fen": "6k1/5p2/5P2/K5p1/P7/8/8/8 w - - 0 56",
        "setup": "a5b6",
        "moves": [
          "g5g4",
          "b6c5",
          "g4g3",
          "c5d4",
          "g3g2"
        ],
        "title": "Carrera del peón g",
        "explanation": "g4, g3, g2 avanzan mientras el rey blanco está lejos; calcula cada tiempo."
      },
      {
        "id": "00aU5",
        "fen": "8/8/8/p3k2p/P1K4P/8/8/8 b - - 5 47",
        "setup": "e5f4",
        "moves": [
          "c4b5",
          "f4e5",
          "b5a5"
        ],
        "title": "El rey gana un peón",
        "explanation": "Rb5 se aproxima al peón a5; tras Re5, Rxa5 gana el peón."
      }
    ]
  },
  {
    "tag": "deflect",
    "unit": "unit-11",
    "skill": "tactics",
    "difficulty": 3,
    "mentor": "varkhan",
    "title": "Desviación: eliminar al defensor",
    "concept": "Una amenaza forzada puede obligar al defensor a abandonar una casilla. Aprende a identificar la pieza que protege el objetivo.",
    "prompt": "Obliga al defensor a apartarse y aprovecha la consecuencia concreta.",
    "items": [
      {
        "id": "01bFi",
        "fen": "8/5k2/6R1/6K1/8/3r4/8/8 w - - 1 58",
        "setup": "g5h6",
        "moves": [
          "d3h3",
          "h6g5",
          "h3g3",
          "g5f4",
          "g3g6"
        ],
        "title": "Dos jaques de torre",
        "explanation": "Th3+ y Tg3+ desplazan al rey blanco; finalmente Txg6 captura la torre que estaba defendida."
      },
      {
        "id": "00ybx",
        "fen": "6k1/p7/2p1r1bp/3p2p1/8/1PP3BP/P4P2/3R1K2 w - - 0 35",
        "setup": "d1e1",
        "moves": [
          "g6d3",
          "f1g2",
          "e6e1"
        ],
        "title": "El alfil abre el camino",
        "explanation": "Ad3+ obliga al rey blanco a dejar f1; Txe1 captura la torre."
      },
      {
        "id": "00yIS",
        "fen": "3r3k/p5p1/5q1p/8/P1b5/4Q1RP/6BK/8 b - - 6 42",
        "setup": "d8d3",
        "moves": [
          "e3e8",
          "c4g8",
          "g3d3"
        ],
        "title": "Dama y torre coordinadas",
        "explanation": "De8+ obliga al alfil a cubrir en g8 y permite Txd3."
      },
      {
        "id": "00AoZ",
        "fen": "8/1R6/p1pk4/6bp/1QP5/P7/KP6/3r2q1 b - - 2 44",
        "setup": "g1c5",
        "moves": [
          "b7d7",
          "d6d7",
          "b4c5"
        ],
        "title": "Sacrificio de desviación",
        "explanation": "Td7+ lleva al rey a d7 al capturar. Dxc5 gana la dama."
      },
      {
        "id": "00L76",
        "fen": "5rk1/5pp1/4p3/7R/2P5/2n2N2/5r2/2K4R b - - 2 37",
        "setup": "g7g6",
        "moves": [
          "h5h8",
          "g8g7",
          "h1h7",
          "g7f6",
          "h8f8"
        ],
        "title": "Dos torres persiguen al rey",
        "explanation": "Th8+ y T1h7+ apartan al rey negro; Txf8 gana la torre."
      }
    ]
  }
];
export const REAL_POSITION_LESSONS:LessonDefinition[]=specs.map((s,index)=>({
  id:'real-'+s.tag,unitId:s.unit,order:110+index,title:s.title,subtitle:s.prompt,nodeType:'lesson',skill:s.skill,difficulty:s.difficulty,mentorId:s.mentor,
  objectives:[s.prompt,'Considerar la respuesta más exigente antes de mover.','Ejecutar cinco ejemplos sin memorizar únicamente el primer movimiento.'],prerequisites:[],
  conceptSummary:s.concept,summaryTakeaways:[s.concept,'Una variante es una secuencia de decisiones: revisa las respuestas y el resultado concreto.'],xpReward:85+s.difficulty*5,crystalReward:18,published:true,
  references:s.items.map(i=>'https://lichess.org/training/'+i.id),
  exercises:s.items.map((i,j):LessonExercise=>{
    const start=tryPlayMove(i.fen,i.setup);if(!start)throw Error('Preparación inválida '+i.id);
    const fen=start.nextFen,first=i.moves[0],p=tryPlayMove(fen,first);if(!p)throw Error('Solución inválida '+i.id);
    const player=i.moves.filter((_,k)=>k%2===0),replies=i.moves.filter((_,k)=>k%2===1);
    const b=new Chess(fen);i.moves.forEach(m=>b.move({from:m.slice(0,2),to:m.slice(2,4),promotion:m[4]}));
    const mate=b.isCheckmate();
    return {id:'real-'+s.tag+'-'+i.id,type:player.length>1?'sequence':mate?'checkmate':'move',stageLabel:j===0?'Ejemplo aplicado':j===4?'Reto independiente':'Practica el patrón',
      title:i.title,prompt:s.prompt,fen,orientation:p.move.color,solutions:[first],
      ...(player.length>1?{sequence:{playerMoves:player,opponentReplies:replies,goal:mate?'checkmate':'line'}}:{}),
      hints:[s.concept,'Examina jaques, capturas y amenazas antes de decidir.','La pieza inicial está en '+first.slice(0,2)+'.','Busca la casilla '+first.slice(2,4)+'.','Prueba '+formatSanEs(p.move.san)+' y calcula la defensa.'],
      hintPieceSquare:first.slice(0,2),hintArrow:{from:first.slice(0,2),to:first.slice(2,4),color:'gold'},
      successExplanation:i.explanation,errorExplanation:'Esta posición estudia una variante concreta. Vuelve a examinar las amenazas y la respuesta del adversario.',principle:s.concept};
  })
}));
