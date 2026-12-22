import type {
  AchievementDefinition,
  BoardThemeDefinition,
  UserProfileRecord,
} from '../types/index.ts';

export interface DragonRank {
  level: number;
  name: string;
  minXp: number;
  description: string;
}

export const DRAGON_RANKS: DragonRank[] = [
  {level: 1, name: 'Huevo de dragón', minXp: 0, description: 'Das tus primeros pasos en las cavernas de obsidiana.'},
  {level: 2, name: 'Aprendiz', minXp: 150, description: 'Empiezas a ver casillas, amenazas y defensas.'},
  {level: 3, name: 'Cadete', minXp: 400, description: 'Dominas los principios básicos de la apertura.'},
  {level: 4, name: 'Jinete', minXp: 800, description: 'Coordinas tus piezas y detectas tácticas reales.'},
  {level: 5, name: 'Guardián', minXp: 1400, description: 'Proteges a tu rey y castigas los descuidos rivales.'},
  {level: 6, name: 'Maestro del fuego', minXp: 2200, description: 'Calculas combinaciones y juegas finales con criterio.'},
  {level: 7, name: 'Maestro dragón', minXp: 3400, description: 'Has despertado al dragón sobre las 64 casillas.'},
];

export function getDragonRank(xp: number): {
  current: DragonRank;
  next: DragonRank | null;
  progressPct: number;
} {
  let current = DRAGON_RANKS[0];
  let next: DragonRank | null = DRAGON_RANKS[1];
  for (let i = DRAGON_RANKS.length - 1; i >= 0; i--) {
    if (xp >= DRAGON_RANKS[i].minXp) {
      current = DRAGON_RANKS[i];
      next = DRAGON_RANKS[i + 1] ?? null;
      break;
    }
  }
  const progressPct = next
    ? Math.min(100, Math.round(((xp - current.minXp) / (next.minXp - current.minXp)) * 100))
    : 100;
  return {current, next, progressPct};
}

export const BOARD_THEMES: BoardThemeDefinition[] = [
  {id:'lavanda',name:'Luna de lavanda',description:'Marfil lila y violeta profundo.',costCrystals:0,lightSquare:'#EEE4FC',darkSquare:'#8166A4',coordLight:'#48335E',coordDark:'#FFFFFF',lastMoveOverlay:'rgba(255,206,80,.50)'},
  {
    id: 'obsidiana',
    name: 'Obsidiana Real',
    description: 'Pizarra oscura y marfil cálido, el tablero clásico de la Academia.',
    costCrystals: 0,
    lightSquare: '#C9C4B4',
    darkSquare: '#3F4B5E',
    coordLight: '#3F4B5E',
    coordDark: '#C9C4B4',
    lastMoveOverlay: 'rgba(212, 175, 55, 0.34)',
  },
  {
    id: 'esmeralda',
    name: 'Esmeralda Antigua',
    description: 'Piedra jade y pergamino suave para máxima calma visual.',
    costCrystals: 40,
    lightSquare: '#D6D9CE',
    darkSquare: '#316354',
    coordLight: '#316354',
    coordDark: '#D6D9CE',
    lastMoveOverlay: 'rgba(212, 175, 55, 0.32)',
  },
  {
    id: 'amatista',
    name: 'Amatista Nocturna',
    description: 'Inspirado en las crestas de Aelyra sobre pizarra violeta.',
    costCrystals: 60,
    lightSquare: '#CEC8D8',
    darkSquare: '#4B3E66',
    coordLight: '#4B3E66',
    coordDark: '#CEC8D8',
    lastMoveOverlay: 'rgba(53, 201, 138, 0.30)',
  },
  {
    id: 'forja',
    name: 'Piedra de la Forja',
    description: 'Tonos bronce y carbón templado en honor a Varkhan.',
    costCrystals: 90,
    lightSquare: '#D7C7B2',
    darkSquare: '#644835',
    coordLight: '#644835',
    coordDark: '#D7C7B2',
    lastMoveOverlay: 'rgba(212, 175, 55, 0.38)',
  },
];

export const ACHIEVEMENTS: AchievementDefinition[] = [
  {
    id: 'primer_vuelo',
    title: 'Primer vuelo',
    description: 'Completa tu primera lección en la academia.',
    xpReward: 40,
    crystalReward: 15,
  },
  {
    id: 'evaluado',
    title: 'Mirada atenta',
    description: 'Completa la evaluación inicial de habilidades.',
    xpReward: 50,
    crystalReward: 20,
  },
  {
    id: 'tres_lecciones',
    title: 'Disciplina de cadete',
    description: 'Completa tres lecciones diferentes.',
    xpReward: 80,
    crystalReward: 25,
  },
  {
    id: 'racha_3',
    title: 'Llama constante',
    description: 'Mantén una racha de estudio de 3 días.',
    xpReward: 60,
    crystalReward: 20,
  },
  {
    id: 'primera_victoria',
    title: 'Primera victoria',
    description: 'Gana una partida completa contra un bot o Stockfish.',
    xpReward: 65,
    crystalReward: 25,
  },
  {
    id: 'diez_problemas',
    title: 'Ojo táctico',
    description: 'Resuelve 10 problemas tácticos en Entrenar.',
    xpReward: 75,
    crystalReward: 25,
  },
  {
    id: 'unidad_completa',
    title: 'Maestro de unidad',
    description: 'Completa todas las lecciones publicadas de una unidad.',
    xpReward: 120,
    crystalReward: 40,
  },
];

export function getTodayKey(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getWeekKey(date = new Date()): string {
  const temp = new Date(date.getTime());
  temp.setHours(0, 0, 0, 0);
  temp.setDate(temp.getDate() + 3 - ((temp.getDay() + 6) % 7));
  const week1 = new Date(temp.getFullYear(), 0, 4);
  const weekNo =
    1 +
    Math.round(
      ((temp.getTime() - week1.getTime()) / 86400000 - 3 + ((week1.getDay() + 6) % 7)) / 7,
    );
  return `${temp.getFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function applyStudyStreak(profile: UserProfileRecord): UserProfileRecord {
  const today = getTodayKey();
  if (profile.lastStudyDate === today) return profile;
  const yesterdayDate = new Date();
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = getTodayKey(yesterdayDate);
  const streakDays = profile.lastStudyDate === yesterday ? profile.streakDays + 1 : 1;
  return {
    ...profile,
    streakDays,
    longestStreakDays: Math.max(profile.longestStreakDays, streakDays),
    lastStudyDate: today,
  };
}

export function getDailyAndWeeklyMissions(profile: UserProfileRecord) {
  const today = getTodayKey();
  const week = getWeekKey();
  const dailyXp = profile.dailyXpDate === today ? profile.dailyXpEarned : 0;
  const weeklyLessons = profile.weeklyKey === week ? profile.weeklyLessonsDone : 0;

  const dailyPuzzles=profile.dailyPuzzlesDate===today?profile.dailyPuzzles??0:0;
  const dailyReviews=profile.dailyReviewsDate===today?profile.dailyReviews??0:0;
  const weeklyGames=profile.weeklyGamesKey===week?profile.weeklyGames??0:0;
  return {
    daily: [
      {
        id: 'daily-xp',
        title: 'Avanza en tu práctica diaria',
        description: 'Gana 60 XP hoy entre lecciones, problemas o partidas.',
        progress: Math.min(60, dailyXp),
        target: 60,
        completed: dailyXp >= 60,
      },
      {
        id: 'daily-puzzles',
        title: 'Calentamiento táctico',
        description: 'Resuelve 3 problemas nuevos hoy.',
        progress: Math.min(3,dailyPuzzles),
        target: 3,
        completed: dailyPuzzles>=3,
      },
      {id:'daily-review',title:'Memoria de dragón',description:'Resuelve 2 repasos sin pistas hoy, si tienes pendientes.',progress:Math.min(2,dailyReviews),target:2,completed:dailyReviews>=2},
    ],
    weekly: [
      {
        id: 'weekly-lessons',
        title: 'Constancia en la academia',
        description: 'Completa 4 lecciones esta semana.',
        progress: Math.min(4, weeklyLessons),
        target: 4,
        completed: weeklyLessons >= 4,
      },
      {
        id: 'weekly-games',
        title: 'Práctica en el tablero real',
        description: 'Termina 2 partidas contra los bots o Stockfish.',
        progress: Math.min(2,weeklyGames),
        target: 2,
        completed: weeklyGames>=2,
      },
    ],
  };
}
