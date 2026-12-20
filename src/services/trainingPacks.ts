import type {AcademyPuzzle} from '../types/index.ts';

// Lichess CC0. Ready-to-play positions, with the setup move already applied.
export type PackRow = [id: string, fen: string, line: string, rating: number, motif: string];
export const packSizes = {
  apertura: 399,
  mate1: 1281,
  mate2: 1596,
  mate3: 1166,
  tactica: 1602,
  defensa: 1371,
  final: 1548,
};
type Group = keyof typeof packSizes;
export type TrainingPack = {group: Group; rows: PackRow[]};
export const files = (Object.keys(packSizes) as Group[]).flatMap((group) =>
  [0, 1].map((part) => ({
    group,
    path: '/data/v2-' + group + '-' + part + '.json',
    size: Math.ceil((packSizes[group] - part) / 2),
  })),
);

// Keep teaching text shared instead of duplicating it in the offline data.
const guides: Record<string, [string, string, string]> = {
  activate: [
    'Desarrollo con tiempo',
    '¿Qué pieza de la primera fila puede salir y crear una amenaza o responder a una?',
    'Al activar una pieza con una amenaza o una captura, puedes ganar tiempo para preparar el enroque.',
  ],
  apertura: [
    'Táctica de apertura',
    'Antes de desarrollar, comprueba los jaques y las capturas de ambos bandos.',
    'Una amenaza inmediata puede tener prioridad sobre el desarrollo. Revisa ahora qué pieza queda por activar.',
  ],
  mate: [
    'Red de mate',
    'Calcula los jaques y cuenta las salidas del rey.',
    'Descarta las huidas, capturas y bloqueos legales.',
  ],
  smotheredMate: [
    'Mate de la coz',
    '¿Qué pieza puede saltar la barrera que rodea al rey?',
    'Las piezas del propio rey le impiden escapar del caballo.',
  ],
  backRankMate: [
    'Mate del pasillo',
    'Revisa la última fila y los peones que bloquean la salida del rey.',
    'Una torre o dama puede usar la última fila si el rey carece de salida.',
  ],
  doubleCheck: [
    'Jaque doble',
    'Busca una pieza que dé jaque al abrir otra línea de ataque.',
    'Ante dos jaques simultáneos solo puede moverse el rey.',
  ],
  discoveredCheck: [
    'Jaque a la descubierta',
    '¿Qué pieza puedes apartar para abrir una línea hacia el rey?',
    'El jaque de la pieza que quedó detrás obliga a responder.',
  ],
  kingsideAttack: [
    'Ataque en el flanco de rey',
    'Mira las columnas f, g y h. ¿Qué casillas rodean al rey?',
    'Compara las casillas de escape antes y después del ataque.',
  ],
  queensideAttack: [
    'Ataque en el flanco de dama',
    'Busca entradas por las columnas a, b y c.',
    'Localiza la línea por la que penetraron tus piezas.',
  ],
  exposedKing: [
    'Rey expuesto',
    'Busca jaques con apoyo. ¿Hacia dónde quedaría obligado a huir el rey?',
    'Las líneas abiertas facilitan que varias piezas ataquen al rey.',
  ],
  fork: [
    'Ataque doble',
    'Busca una casilla desde la que puedas atacar dos objetivos.',
    'Con dos amenazas simultáneas, el rival puede quedarse sin tiempo para defender ambas.',
  ],
  pin: [
    'Clavada',
    'Mira qué pieza valiosa queda detrás de otra en la misma línea.',
    'Al mover la pieza intermedia se expone la que está detrás. Esa restricción cambia la defensa.',
  ],
  skewer: [
    'Enfilada',
    '¿Qué pieza quedaría expuesta si apartas la que está delante?',
    'Cuando la primera pieza se aparta, se abre el ataque a la segunda.',
  ],
  discoveredAttack: [
    'Ataque a la descubierta',
    'Busca una torre, un alfil o una dama detrás de una pieza propia.',
    'Al despejar la línea, la pieza de atrás entra en juego y la de delante puede crear otra amenaza.',
  ],
  hangingPiece: [
    'Pieza indefensa',
    'Compara atacantes y defensores antes de aceptar un cambio.',
    'Revisa qué pieza quedó sin una recaptura favorable.',
  ],
  trappedPiece: [
    'Pieza atrapada',
    'Cuenta las retiradas seguras de las piezas atacadas.',
    'Una pieza puede tener movimientos legales y aun así carecer de una retirada segura.',
  ],
  attraction: [
    'Atracción',
    '¿A qué casilla te conviene atraer una pieza rival?',
    'La pieza atraída a una casilla vulnerable se convierte en un objetivo.',
  ],
  deflection: [
    'Desviación',
    'Busca una pieza que tenga que cumplir dos tareas defensivas.',
    'Si un defensor abandona su puesto, puede dejar otra pieza sin protección.',
  ],
  capturingDefender: [
    'Eliminar al defensor',
    '¿Qué pieza rival sostiene la casilla que necesitas?',
    'Eliminar al defensor cambia el resultado del siguiente intercambio.',
  ],
  intermezzo: [
    'Jugada intermedia',
    'Antes de recapturar, busca una amenaza más urgente.',
    'Intercalar una amenaza puede cambiar el orden favorable de las capturas.',
  ],
  sacrifice: [
    'Sacrificio',
    'Calcula la respuesta después de entregar material. ¿Qué línea se abre?',
    'Para valorar el sacrificio, compara la posición final con la inicial.',
  ],
  defensiveMove: [
    'Defensa activa',
    'Identifica la amenaza rival. Compara retiradas, bloqueos y contraataques.',
    'Vuelve a mirar la amenaza inicial y qué respuesta tienes ahora contra ella.',
  ],
  rescue: [
    'Evita el mate inmediato',
    'Comprueba si el rival puede dar mate en una tras cada salida.',
    'Es la única jugada que evita el mate inmediato. Sigue atento al próximo ataque.',
  ],
  quietMove: [
    'Defensa tranquila',
    'Prueba mejorar la defensa sin capturar ni dar jaque.',
    'Una jugada tranquila puede impedir la amenaza antes de que sea decisiva.',
  ],
  final: [
    'Técnica de finales',
    'Compara la actividad de ambos reyes y los peones que pueden avanzar.',
    'Compara el material y la actividad de los reyes al terminar la secuencia.',
  ],
  promotion: [
    'Coronación',
    'Cuenta los pasos hasta coronar y busca jaques que cambien la carrera.',
    'La posibilidad de coronar obliga a vigilar la última fila.',
  ],
  advancedPawn: [
    'Peón avanzado',
    '¿Cuántos tiempos quedan para alcanzar la última fila?',
    'Un peón avanzado puede obligar a las piezas rivales a quedarse en defensa.',
  ],
  pawnEndgame: [
    'Final de peones',
    'Cuenta los tiempos de ambos reyes para alcanzar los peones.',
    'En un final de peones, un solo tiempo puede decidir la carrera.',
  ],
  rookEndgame: [
    'Final de torres',
    'Busca jaques laterales y torres activas detrás de los peones.',
    'Comprueba qué torre tiene ahora más libertad para apoyar o frenar los peones.',
  ],
  queenEndgame: [
    'Final de damas',
    'Revisa primero todos los jaques de ambas damas.',
    'La seguridad del rey determina si hay tiempo para avanzar o capturar.',
  ],
  bishopEndgame: [
    'Final de alfiles',
    'Mira el color de las casillas de avance y las diagonales libres.',
    'El alfil solo puede vigilar las casillas de su color.',
  ],
  knightEndgame: [
    'Final de caballos',
    'Calcula los saltos con jaque o ataque doble.',
    'El caballo puede atacar dos objetivos incluso con peones en su camino.',
  ],
};

export function expandRow(group: Group, [pid, fen, line, rating, motif]: PackRow): AcademyPuzzle {
  const [title, hint, explanation] = guides[motif];
  return {
    id: (motif === 'rescue' ? 'def-lichess-' : 'lichess-') + pid,
    fen,
    solutionMovesUci: line.split(' '),
    rating,
    title,
    hint,
    explanation,
    source: 'lichess',
    sourceUrl: 'https://lichess.org/training/' + pid,
    acceptAnyMateInOne: group === 'mate1',
    themes: [title],
    skill:
      group === 'apertura'
        ? 'development'
        : group === 'defensa'
          ? 'safety'
          : group === 'final'
            ? 'endgames'
            : group === 'tactica'
              ? 'tactics'
              : 'checkmate',
  };
}

export async function loadTrainingPacks() {
  const read = async (path: string, size: number) => {
    const res = await fetch(path);
    if (!res.ok) throw Error(path);
    const data = await res.json();
    if (!Array.isArray(data) || data.length !== size) throw Error(path);
    return data;
  };
  const [original, extras] = await Promise.all([
    Promise.allSettled([400, 600, 800, 1000, 1200].map((n) => read('/data/lichess-' + n + '.json', 200))),
    Promise.allSettled(
      files.map(async ({group, path, size}) => {
        const rows = await read(path, size);
        if (!rows.every((r) => Array.isArray(r) && r.length === 5 && Object.hasOwn(guides, r[4])))
          throw Error(path);
        return {group, rows: rows as PackRow[]};
      }),
    ),
  ]);
  return {
    base: original.flatMap((r) => (r.status === 'fulfilled' ? r.value : [])) as AcademyPuzzle[],
    packs: extras.flatMap((r) => (r.status === 'fulfilled' ? [r.value] : [])),
    partial: [...original, ...extras].some((r) => r.status === 'rejected'),
  };
}
