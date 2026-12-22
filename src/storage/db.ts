import {validRoute} from "../services/route28.ts";
import {validatePuzzlePack} from '../services/puzzleFlow.ts';
import {recordEvidence,type PracticeEvidence} from '../services/learning.ts';
import Dexie, {type EntityTable} from 'dexie';
import type {
  ActiveGameRecord,
  ActiveLessonRecord,
  BackupPayload,
  LessonProgressRecord,
  ReviewItemRecord,
  SavedGameRecord,
  SkillKey,
  SkillProgress,
  UserProfileRecord,
} from '../types/index.ts';

const DB_NAME = 'dracomate_academy_db';
const BACKUP_SCHEMA_VERSION = 2;

export class DracoMateDB extends Dexie {
  profile!: EntityTable<UserProfileRecord, 'id'>;
  lessonProgress!: EntityTable<LessonProgressRecord, 'lessonId'>;
  skillStats!: EntityTable<SkillProgress, 'skill'>;
  games!: EntityTable<SavedGameRecord, 'id'>;
  reviewQueue!: EntityTable<ReviewItemRecord, 'id'>;
  activeGame!: EntityTable<ActiveGameRecord, 'id'>;
  activeLesson!: EntityTable<ActiveLessonRecord, 'id'>;
  meta!: EntityTable<{key: string; value: string}, 'key'>;

  constructor() {
    super(DB_NAME);
    this.version(1).stores({
      profile: 'id',
      lessonProgress: 'lessonId, status, updatedAt',
      skillStats: 'skill',
      games: 'id, createdAt, opponentType',
      reviewQueue: 'id, dueAt, skill, itemType',
      activeGame: 'id',
      activeLesson: 'id',
      meta: 'key',
    });
  }
}

export const db = new DracoMateDB();

export const DEFAULT_SKILLS: SkillKey[] = [
  'vision',
  'safety',
  'threats',
  'development',
  'tactics',
  'checkmate',
  'endgames',
  'strategy',
];

export function createDefaultProfile(): UserProfileRecord {
  const now = Date.now();
  return {
    id: 'local',
    onboardingCompleted: false,
    placementCompleted: false,
    recommendedUnitId: 'unit-1',
    estimatedEloBand: '250–400',
    xp: 0,
    crystals: 20,
    streakDays: 0,
    longestStreakDays: 0,
    lastStudyDate: null,
    unlockedAchievements: [],
    totalGamesPlayed: 0,
    totalGamesWon: 0,
    totalPuzzlesSolved: 0,
    totalPuzzlesAttempted: 0,
    dailyXpEarned: 0,
    dailyXpDate: null,
    weeklyLessonsDone: 0,
    weeklyKey: null,
    settings: {
      soundEnabled: true,
      hapticsEnabled: true,
      animationsEnabled: true,
      showCoordinates: true,
      showLegalMoves: true,
      boardThemeId: 'lavanda',
      unlockedThemeIds: ['obsidiana','lavanda'],
      preferredMentorId: 'aelyra',
      assistanceLevel: 1,
    },
    createdAt: now,
    updatedAt: now,
  };
}

export async function ensureInitialData(): Promise<UserProfileRecord> {
  const existing = await db.profile.get('local');
  if (!existing) {
    const profile = createDefaultProfile();
    await db.profile.put(profile);
    for (const skill of DEFAULT_SKILLS) {
      await db.skillStats.put({
        skill,
        attempts: 0,
        correct: 0,
        lastPracticedAt: null,
        masteryScore: 0,
      });
    }
    return profile;
  }
  return existing;
}

export async function updateSkillStat(
  skill: SkillKey,
  wasCorrect: boolean,
  evidence?: PracticeEvidence,
): Promise<SkillProgress> {
  return db.transaction('rw',db.skillStats,async()=>{
  const prev = (await db.skillStats.get(skill)) ?? {
    skill,
    attempts: 0,
    correct: 0,
    lastPracticedAt: null,
    masteryScore: 0,
  };
  const next=recordEvidence(prev,wasCorrect,evidence);
  await db.skillStats.put(next);
  return next;
  });
}

export async function getSeenPositions():Promise<string[]>{
  const row=await db.meta.get('seenPositions');
  if(!row)return [];
  try{const entries=JSON.parse(row.value);return Array.isArray(entries)?entries.filter(x=>typeof x==='string'):[];}catch{return [];}
}
export async function rememberPosition(key:string){
  return db.transaction('rw',db.meta,async()=>{
    const current=await getSeenPositions();
    await db.meta.put({key:'seenPositions',value:JSON.stringify([...current.filter(x=>x!==key),key])});
  });
}

export async function getSolvedPuzzleIds(): Promise<string[]> {
  const row = await db.meta.get('solvedPuzzleIds');
  if (!row) return [];
  try {
    const parsed = JSON.parse(row.value);
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export async function markPuzzleSolved(puzzleId: string): Promise<string[]> {
  return db.transaction('rw',db.meta,async()=>{
  const current = await getSolvedPuzzleIds();
  if (current.includes(puzzleId)) return current;
  const updated = [...current, puzzleId];
  await db.meta.put({key: 'solvedPuzzleIds', value: JSON.stringify(updated)});
  return updated;
  });
}

export async function exportBackupPayload(): Promise<BackupPayload> {
  const profile = await ensureInitialData();
  const [lessonProgress, skillStats, games, reviewQueue, solvedPuzzleIds,activeGame,activeLesson] = await Promise.all([
    db.lessonProgress.toArray(),
    db.skillStats.toArray(),
    db.games.toArray(),
    db.reviewQueue.toArray(),
    getSolvedPuzzleIds(),db.activeGame.get('current'),db.activeLesson.get('current'),
  ]);
  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    seenPositions:await getSeenPositions(),
    app: 'dracomate',
    exportedAt: new Date().toISOString(),
    profile,
    lessonProgress,
    skillStats,
    games,
    reviewQueue,
    solvedPuzzleIds,activeGame,activeLesson,
    customPuzzles:validatePuzzlePack(JSON.parse((await db.meta.get('customPuzzles'))?.value??'[]')),
  };
}

export async function importBackupPayload(rawJson: string): Promise<{ok: boolean; message: string}> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {ok: false, message: 'El archivo no contiene un JSON válido.'};
  }
  if (!parsed || typeof parsed !== 'object') {
    return {ok: false, message: 'Estructura de copia de seguridad inválida.'};
  }
  const data = parsed as Partial<BackupPayload>;
  if (data.app !== 'dracomate' || ![1,2].includes(data.schemaVersion??0) || !data.profile || typeof data.profile!=='object' || data.profile.id!=='local' || !data.profile.settings || typeof data.profile.settings!=='object' || !Number.isFinite(data.profile.xp)) {
    return {
      ok: false,
      message: 'Este archivo no parece ser una copia válida de DracoMate.',
    };
  }

  if(data.seenPositions!==undefined&&(!Array.isArray(data.seenPositions)||data.seenPositions.some(x=>typeof x!=='string'||x.length>128)))return {ok:false,message:'El historial de posiciones está dañado.'};
  const arrays: [unknown,string][]=[[data.lessonProgress,'lessonId'],[data.skillStats,'skill'],[data.games,'id'],[data.reviewQueue,'id']];
  if(arrays.some(([rows,key])=>!Array.isArray(rows)||rows.some(row=>!row||typeof row!=='object'||typeof row[key]!=='string'))||!Array.isArray(data.solvedPuzzleIds)||data.solvedPuzzleIds.some(x=>typeof x!=='string')||!Array.isArray(data.profile.unlockedAchievements)||!Array.isArray(data.profile.settings.unlockedThemeIds)||data.activeGame&&data.activeGame.id!=='current'||data.activeLesson&&data.activeLesson.id!=='current')return {ok:false,message:'Copia incompleta o dañada. No se ha modificado tu progreso.'};
  const {validAssessmentData}=await import('../services/progressAssessment.ts');
  if(!validRoute(data.profile.route28))return {ok:false,message:'La ruta de 28 días está dañada. Se conserva tu progreso.'};
  if(!validAssessmentData(data.profile))return {ok:false,message:'La medición de aprendizaje de la copia está dañada. No se ha modificado tu progreso.'};
  try { await db.transaction(
    'rw',
    [db.profile, db.lessonProgress, db.skillStats, db.games, db.reviewQueue, db.meta,db.activeGame,db.activeLesson],
    async () => {
      const defaults=createDefaultProfile();
      await db.profile.put({...defaults,...data.profile,settings:{...defaults.settings,...data.profile!.settings},id:'local'});
      await db.activeGame.clear();await db.activeLesson.clear();
      if(data.activeGame)await db.activeGame.put(data.activeGame);if(data.activeLesson)await db.activeLesson.put(data.activeLesson);
      await db.lessonProgress.clear();
      if (Array.isArray(data.lessonProgress)) {
        await db.lessonProgress.bulkPut(data.lessonProgress);
      }
      await db.skillStats.clear();
      if (Array.isArray(data.skillStats)) {
        await db.skillStats.bulkPut(data.skillStats);
      }
      await db.games.clear();
      if (Array.isArray(data.games)) {
        await db.games.bulkPut(data.games);
      }
      await db.reviewQueue.clear();
      if (Array.isArray(data.reviewQueue)) {
        await db.reviewQueue.bulkPut(data.reviewQueue);
      }
      if (Array.isArray(data.solvedPuzzleIds)) {
        await db.meta.put({key:'seenPositions',value:JSON.stringify(data.seenPositions??[])});
        await db.meta.put({key:'customPuzzles',value:JSON.stringify(validatePuzzlePack(data.customPuzzles??[]))});
        await db.meta.put({
          key: 'solvedPuzzleIds',
          value: JSON.stringify(data.solvedPuzzleIds),
        });
      }
    },
  );

  } catch {return {ok:false,message:'No fue posible restaurar la copia. Tu progreso anterior no ha cambiado.'};}
  return {ok: true, message: 'Copia de seguridad restaurada correctamente.'};
}

export async function resetAllProgress(): Promise<UserProfileRecord> {
  await db.transaction(
    'rw',
    [
      db.profile,
      db.lessonProgress,
      db.skillStats,
      db.games,
      db.reviewQueue,
      db.activeGame,
      db.activeLesson,
      db.meta,
    ],
    async () => {
      await db.profile.clear();
      await db.lessonProgress.clear();
      await db.skillStats.clear();
      await db.games.clear();
      await db.reviewQueue.clear();
      await db.activeGame.clear();
      await db.activeLesson.clear();
      await db.meta.clear();
    },
  );
  return ensureInitialData();
}
