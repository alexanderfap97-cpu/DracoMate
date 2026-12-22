import type { ThemeFilter } from './trainingDeck.ts';
import type { SkillProgress } from '../types/index.ts';

export const weeks = [
  'Protege tus piezas',
  'Aprovecha los errores',
  'Convierte tu ventaja',
  'Juega con calma',
];
export const days: [string, string, ThemeFilter, string][] = [
  [
    '¿Qué está en peligro?',
    'u1-l1',
    'defensa',
    'Señala qué cambió con la última jugada. Si atacan tu caballo, busca una retirada segura o una defensa.',
  ],
  [
    'Captura con seguridad',
    'u1-l2',
    'tactica',
    'Antes de capturar, imagina la recaptura y cuenta el material de ambos lados.',
  ],
  ['Lee las amenazas', 'u2-l1', 'defensa', 'Imagina que pasas el turno. ¿Qué haría tu rival?'],
  [
    'Conquista el centro',
    'u3-l1',
    'apertura',
    'Ocupa el centro con un peón y desarrolla un caballo hacia él.',
  ],
  [
    'Pon al rey a salvo',
    'u3-l2',
    'apertura',
    'Despeja el camino para enrocar y comprueba las casillas de paso.',
  ],
  [
    'Encuentra el mate',
    'u9-l1',
    'mate1',
    'Prueba cada jaque y descarta las posibles fugas, capturas y bloqueos.',
  ],
  ['Prueba de seguridad', 'u1-l3', 'defensa', 'Identifica la amenaza antes de tocar una pieza.'],
  ['Jaques y capturas', 'u2-l2', 'tactica', 'Compara dos jugadas forzadas antes de elegir.'],
  [
    'Dos objetivos',
    'real-fork',
    'tactica',
    'Busca una casilla desde la que tu caballo ataque dos piezas.',
  ],
  [
    'La pieza clavada',
    'real-pin',
    'tactica',
    'Mira qué se esconde detrás del defensor. ¿Puede moverse legalmente?',
  ],
  [
    'La enfilada',
    'real-skewer',
    'tactica',
    'Ataca la pieza de delante y calcula si puedes tomar la de atrás.',
  ],
  ['Ataque descubierto', 'real-discovered', 'tactica', 'Busca qué línea abres cuando mueves una pieza.'],
  [
    'Calcula el remate',
    'u9-calculation-mate2',
    'mate2',
    'Antes del primer jaque, prevé la mejor defensa y el mate siguiente.',
  ],
  ['Prueba de táctica', 'u6-l1', 'tactica', 'Nombra el motivo y comprueba la respuesta más fuerte.'],
  [
    'Calcula tres turnos',
    'u8-l1',
    'defensa',
    'Visualiza tu jugada, la respuesta rival y tu continuación.',
  ],
  [
    'Cambia con ventaja',
    'u7-l2',
    'tactica',
    'Si llevas una torre de más, busca un cambio de damas seguro.',
  ],
  [
    'Mate con dama',
    'u9-l3',
    'mate1',
    'Reduce el espacio del rey rival, acerca tu rey y deja una salida hasta el jaque final.',
  ],
  [
    'La torre y el rey',
    'real-rook',
    'final',
    'Corta una fila con la torre. Acerca tu rey para que cubra las fugas antes del jaque.',
  ],
  [
    'Evita el ahogado',
    'u9-l2',
    'mate1',
    'Si tu rival no está en jaque, comprueba que aún tenga una jugada legal.',
  ],
  [
    'La carrera del peón',
    'u10-l2',
    'final',
    'Traza el cuadrado hasta la coronación y comprueba si el rey llega.',
  ],
  ['Prueba de finales', 'u10-l1', 'final', 'Calcula la carrera hasta coronar sin mover las piezas.'],
  [
    'Desarrolla con intención',
    'workshop-development',
    'apertura',
    'Activa una pieza nueva y explica qué casilla controla.',
  ],
  ['Mantén la calma', 'real-defense', 'defensa', 'Ante un jaque compara capturar, bloquear y escapar.'],
  ['Localiza la pieza suelta', 'u11-l2', 'todos', 'Señala la pieza menos defendida de cada bando.'],
  ['Anticipa el mate', 'u8-l2', 'todos', 'Comprueba los jaques del rival antes de atacar.'],
  [
    'Administra tu reloj',
    'u11-l1',
    'todos',
    'Reserva tiempo para los cruces de capturas. Evita las respuestas automáticas.',
  ],
  [
    'Ensayo general',
    'u12-l2',
    'todos',
    'Repite en voz alta la regla que te habría evitado tu último error.',
  ],
  [
    'El duelo final',
    'u12-l1',
    'todos',
    'Juega con tu pareja o con alguien de confianza en un tablero físico o en Chess.com. Al terminar, expliquen juntos una decisión de cada uno. Ganar es opcional.',
  ],
];
export type Entry = {
  date: string;
  score: number;
  total: number;
  rating?: number;
  result: string;
  lost?: number;
  missed?: number;
  note: string;
  error: string;
};
export type Route = {
  history: Entry[];
  attempts: { key: string; ok: boolean }[];
  retries: number;
  start?: number;
  name?: string;
};
export const freshRoute = (): Route => ({ history: [], attempts: [], retries: 0 });
export function goal(day: number) {
  return (day + 1) % 7 === 0 ? 10 : 5;
}
export function record(r: Route, key: string, ok: boolean): Route {
  if (
    r.history.length >= 28 ||
    r.attempts.length >= goal(r.history.length) ||
    r.attempts.some((a) => a.key === key)
  )
    return r;
  return { ...r, attempts: [...r.attempts, { key, ok }] };
}
export function passed(r: Route) {
  const n = goal(r.history.length);
  return r.attempts.length === n && (n === 5 || r.attempts.filter((a) => a.ok).length >= 8);
}
export function advance(r: Route, entry: Entry): Route {
  if (!passed(r) || r.history.length >= 28) return r;
  return {
    ...r,
    history: [
      ...r.history,
      { ...entry, score: r.attempts.filter((a) => a.ok).length, total: r.attempts.length },
    ],
    attempts: [],
    retries: 0,
  };
}
export function mission(r: Route, stats: SkillProgress[]) {
  const d = r.history.length,
    previous = r.history.at(-1);
  const weak = stats
    .filter((s) => s.diagnostic?.total)
    .sort(
      (a, b) =>
        a.diagnostic!.correct / a.diagnostic!.total - b.diagnostic!.correct / b.diagnostic!.total,
    )[0];
  const themes: Record<string, ThemeFilter> = {
    vision: 'defensa',
    safety: 'defensa',
    threats: 'defensa',
    development: 'apertura',
    tactics: 'tactica',
    checkmate: 'mate1',
    endgames: 'final',
    strategy: 'tactica',
  };
  const topic = days[d]?.[2] ?? 'todos';
  const reinforce = previous && (previous.score / previous.total < 0.6 || (previous.lost ?? 0) >= 2);
  const focus: ThemeFilter =
    reinforce && (previous.lost ?? 0) >= 2
      ? 'defensa'
      : reinforce
        ? days[d - 1][2]
        : weak?.diagnostic && weak.diagnostic.correct < weak.diagnostic.total
          ? themes[weak.skill]
          : topic;
  return {
    topic,
    focus,
    reinforce,
    level: r.retries || reinforce || !previous || previous.score < previous.total ? 'easy' : 'medium',
  };
}

export function validRoute(r?: Route) {
  if (r === undefined) return true;
  const optional = (v?: number) => v === undefined || (Number.isInteger(v) && v >= 0);
  return (
    !!r &&
    optional(r.start) &&
    (r.name === undefined || typeof r.name === 'string') &&
    Number.isInteger(r.retries) &&
    r.retries >= 0 &&
    Array.isArray(r.history) &&
    r.history.length <= 28 &&
    r.history.every(
      (e, d) =>
        e &&
        [e.date, e.note, e.error, e.result].every((v) => typeof v === 'string') &&
        optional(e.rating) &&
        optional(e.lost) &&
        optional(e.missed) &&
        e.total === goal(d) &&
        Number.isInteger(e.score) &&
        e.score >= 0 &&
        e.score <= e.total,
    ) &&
    Array.isArray(r.attempts) &&
    r.attempts.length <= goal(r.history.length) &&
    r.attempts.every((a) => a && typeof a.key === 'string' && typeof a.ok === 'boolean')
  );
}
