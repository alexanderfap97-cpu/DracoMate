import React, {useMemo, useState} from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Compass,
  Flame,
  LayoutGrid,
  Play,
  Sparkles,
} from 'lucide-react';
import {PUBLISHED_LESSONS} from '../../curriculum/lessons.ts';
import {CURRICULUM_UNITS} from '../../curriculum/units.ts';
import {MENTORS} from '../../components/mentors/mentorData.ts';
import {StudyPlan} from './StudyPlan.tsx';
import {learningFocus,recommendLesson} from '../../services/learning.ts';
import {getDragonRank} from '../../services/gamification.ts';
import type {
  ActiveLessonRecord,
  SkillProgress,ReviewItemRecord,
  LessonDefinition,
  LessonProgressRecord,
  UnitDefinition,
  UserProfileRecord,
} from '../../types/index.ts';

interface AcademyViewProps {
  profile: UserProfileRecord;
  lessonProgressMap: Map<string, LessonProgressRecord>;
  activeLesson: ActiveLessonRecord | null;
  skillStats:SkillProgress[];reviewQueue:ReviewItemRecord[];
  onStartTraining:(mode:'adaptive'|'reviews')=>void;
  onStartLesson: (lesson: LessonDefinition, resumeIndex?: number) => void;
  onOpenPlacement: () => void;
}

export const AcademyView: React.FC<AcademyViewProps> = ({
  profile,
  lessonProgressMap,
  activeLesson,
  skillStats,reviewQueue,onStartTraining,
  onStartLesson,
  onOpenPlacement,
}) => {
  const rank = getDragonRank(profile.xp);
  const completedCount = PUBLISHED_LESSONS.filter(
    (l) => lessonProgressMap.get(l.id)?.status === 'completed',
  ).length;
  const overallPct =
    PUBLISHED_LESSONS.length > 0
      ? Math.round((completedCount / PUBLISHED_LESSONS.length) * 100)
      : 0;
  const resumeTarget = activeLesson
    ? PUBLISHED_LESSONS.find((l) => l.id === activeLesson.lessonId) ?? null
    : null;
  const nextLessonTarget =
    resumeTarget ??
    recommendLesson(PUBLISHED_LESSONS,lessonProgressMap,learningFocus(skillStats,reviewQueue).skill,skillStats.some(s=>s.attempts>0),profile.recommendedUnitId);

  const defaultUnitId = useMemo(() => {
    if (resumeTarget) return resumeTarget.unitId;
    if (profile.recommendedUnitId) return profile.recommendedUnitId;
    return nextLessonTarget?.unitId ?? CURRICULUM_UNITS[0].id;
  }, [resumeTarget, profile.recommendedUnitId, nextLessonTarget?.unitId]);

  const [selectedUnitId, setSelectedUnitId] = useState<string>(defaultUnitId);
  const [showAllMap, setShowAllMap] = useState(false);

  const selectedUnitIdx = Math.max(
    0,
    CURRICULUM_UNITS.findIndex((u) => u.id === selectedUnitId),
  );
  const selectedUnit = CURRICULUM_UNITS[selectedUnitIdx] ?? CURRICULUM_UNITS[0];

  const renderUnitCard = (unit: UnitDefinition) => {
    const unitLessons = PUBLISHED_LESSONS.filter((l) => l.unitId === unit.id);
    const unitDoneCount = unitLessons.filter(
      (l) => lessonProgressMap.get(l.id)?.status === 'completed',
    ).length;
    const unitPct =
      unitLessons.length > 0 ? Math.round((unitDoneCount / unitLessons.length) * 100) : 0;
    const allUnitDone = unitLessons.length > 0 && unitDoneCount === unitLessons.length;
    const mentor = MENTORS[unit.mentorId];
    const isRecommended = profile.recommendedUnitId === unit.id;

    return (
      <div
        className={`min-w-0 overflow-hidden rounded-2xl border bg-[#1B2332] p-3.5 transition duration-150 sm:p-5 ${
          isRecommended && !allUnitDone
            ? 'border-[#D4AF37]/45 shadow-[0_10px_28px_-18px_rgba(212,175,55,0.35)]'
            : allUnitDone
              ? 'border-[#35C98A]/30'
              : 'border-white/8'
        }`}
      >
        <div className="flex min-w-0 items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-3">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-mono text-sm font-bold text-[#10141D] tabular-nums shadow-inner"
              style={{backgroundColor: unit.accentColor}}
            >
              {String(unit.order).padStart(2, '0')}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#98A4BA]">
                <span>Unidad {unit.order}</span>
                <span aria-hidden="true">·</span>
                <span
                  className={`font-mono tabular-nums ${
                    allUnitDone ? 'text-[#35C98A]' : 'text-[#E6EBF5]'
                  }`}
                >
                  {unitDoneCount}/{unitLessons.length}
                </span>
                {isRecommended && !allUnitDone && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span className="font-medium text-[#D4AF37]">Recomendada</span>
                  </>
                )}
              </div>
              <h3 className="mt-0.5 text-base font-semibold leading-snug text-[#E6EBF5] sm:text-lg">
                {unit.title}
              </h3>
              <p className="mt-0.5 text-xs leading-relaxed text-[#98A4BA] sm:mt-1 sm:text-sm">
                {unit.description}
              </p>
            </div>
          </div>

          <div className="hidden shrink-0 items-center gap-2 text-xs text-[#98A4BA] sm:flex">
            <img
              src={mentor.portraitUrl}
              alt={mentor.name}
              referrerPolicy="no-referrer"
              className="h-7 w-7 rounded-full border border-white/15 object-cover"
            />
            <span className="whitespace-nowrap">{mentor.name}</span>
          </div>
        </div>

        {unitLessons.length > 0 && (
          <div className="mt-3 h-1 w-full overflow-hidden rounded-full bg-[#10141D] sm:mt-3.5">
            <div
              className="h-full rounded-full transition-all duration-300 ease-out"
              style={{
                width: `${unitPct}%`,
                backgroundColor: allUnitDone ? '#35C98A' : unit.accentColor,
              }}
            />
          </div>
        )}

        {unitLessons.length > 0 && (
          <div className="mt-3 grid min-w-0 grid-cols-1 gap-2 sm:mt-4 sm:grid-cols-2 sm:gap-2.5">
            {unitLessons.map((lesson) => {
              const prog = lessonProgressMap.get(lesson.id);
              const isDone = prog?.status === 'completed';
              const inProgress = prog?.status === 'in_progress';
              return (
                <button
                  key={lesson.id}
                  type="button"
                  onClick={() => onStartLesson(lesson,activeLesson?.lessonId===lesson.id?activeLesson.exerciseIndex:0)}
                  className={`group flex min-h-[68px] w-full min-w-0 max-w-full items-center justify-between gap-3 overflow-hidden rounded-xl border p-3 text-left transition duration-150 sm:min-h-[76px] sm:p-3.5 sm:hover:-translate-y-0.5 ${
                    isDone
                      ? 'border-[#35C98A]/35 bg-[#35C98A]/8 hover:border-[#35C98A]/65'
                      : 'border-white/10 bg-[#151B27] hover:border-[#D4AF37]/50 active:border-[#D4AF37]/60'
                  }`}
                >
                  <div className="min-w-0 flex-1 overflow-hidden">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#98A4BA] tabular-nums sm:text-xs">
                      <span>{lesson.exercises.length} ejercicios</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#D4AF37]">+{lesson.xpReward} XP</span>
                      {isDone && prog?.bestAccuracy ? (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono text-[#35C98A]">{prog.bestAccuracy}%</span>
                        </>
                      ) : null}
                    </div>
                    <div className="mt-0.5 break-words text-sm font-semibold leading-snug text-[#E6EBF5] sm:mt-1">
                      {lesson.title}
                    </div>
                    <div className="mt-0.5 text-xs leading-relaxed text-[#B0BBD0]">
                      {inProgress ? 'En progreso · reanudar' : lesson.subtitle}
                    </div>
                  </div>
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition duration-150 ${
                      isDone
                        ? 'bg-[#35C98A]/20 text-[#35C98A]'
                        : 'bg-[#D4AF37]/15 text-[#D4AF37] group-hover:bg-[#D4AF37] group-hover:text-[#10141D]'
                    }`}
                  >
                    {isDone ? (
                      <CheckCircle2 className="h-4 w-4" />
                    ) : (
                      <Play className="h-4 w-4" />
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1320px] space-y-4 overflow-x-clip px-3 py-3 sm:space-y-6 sm:px-6 lg:py-6">
      {/* Compact Game-First Hero Banner */}
      <section className="relative min-w-0 overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-[#1B2332] shadow-[0_16px_44px_-22px_rgba(0,0,0,0.85)]">
        {/* Mobile ambient art backdrop so hero stays compact */}
        <img
          src="/art/academy_hero_banner_1797614811214.webp"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-20 lg:hidden"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#1B2332]/95 via-[#1B2332]/82 to-[#1B2332]/72 lg:hidden"
        />

        <div className="grid min-w-0 grid-cols-1 lg:grid-cols-[1.28fr_0.92fr] lg:items-stretch">
          <div className="relative z-10 flex min-w-0 flex-col justify-between p-4 sm:p-6 lg:p-7">
            <div>
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-medium tracking-wide text-[#D4AF37]">
                  {rank.current.name} · Nivel {profile.estimatedEloBand}
                </p>
                <span className="shrink-0 font-mono text-xs tabular-nums text-[#E6EBF5] lg:hidden">
                  {completedCount}/{PUBLISHED_LESSONS.length}
                </span>
              </div>
              <h1 className="font-display-serif mt-1.5 text-xl font-bold leading-tight text-[#E6EBF5] sm:mt-2 sm:text-3xl lg:text-[2.05rem]">
                Domina el tablero. Despierta al dragón.
              </h1>
              <p className="mt-2 hidden max-w-xl text-sm leading-relaxed text-[#98A4BA] lg:block">
                Avanza por 12 etapas guiadas por Varkhan y Aelyra.{' '}
                <span className="font-mono text-[#E6EBF5] tabular-nums">
                  {completedCount}/{PUBLISHED_LESSONS.length}
                </span>{' '}
                lecciones completadas ({overallPct}%).
              </p>
              <p className="mt-3 text-sm leading-snug text-[#E6EBF5]"><span className="text-[#98A4BA]">Siguiente: </span>{nextLessonTarget.title}</p>
              <div className="mt-2.5 max-w-sm lg:mt-3">
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#10141D]">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#D4AF37] to-[#E8C95F] transition-all duration-300 ease-out"
                    style={{width: `${overallPct}%`}}
                  />
                </div>
              </div>
            </div>

            <div className="mt-3.5 flex min-w-0 items-center gap-2 lg:mt-5 lg:gap-3">
              <button
                type="button"
                onClick={() =>
                  resumeTarget && activeLesson
                    ? onStartLesson(resumeTarget, activeLesson.exerciseIndex)
                    : onStartLesson(nextLessonTarget)
                }
                className="inline-flex min-h-[46px] min-w-0 flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 text-sm font-semibold text-[#10141D] shadow-sm transition duration-150 hover:bg-[#E8C95F] active:scale-[0.99] lg:flex-none lg:px-5"
              >
                <Play className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">
                  {resumeTarget
                    ? 'Continuar lección'
                    : completedCount === 0
                      ? 'Empezar ahora'
                      : 'Siguiente lección'}
                </span>
              </button>

              <button
                type="button"
                onClick={onOpenPlacement}
                aria-label="Evaluación de nivel"
                className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#151B27]/90 px-2.5 text-xs font-medium sm:px-3.5 sm:text-sm text-[#E6EBF5] transition duration-150 hover:border-[#D4AF37]/45 active:scale-[0.99] lg:px-4"
              >
                <Compass className="h-4 w-4 shrink-0 text-[#D4AF37]" />
                <span className="inline">Evaluación</span>
              </button>
            </div>

            {/* Quiet numeric strip (desktop only — mobile header already shows streak & XP) */}
            <div className="mt-5 hidden flex-wrap items-center gap-x-5 gap-y-2 border-t border-white/8 pt-4 text-xs text-[#98A4BA] lg:flex">
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Flame className="h-3.5 w-3.5 text-[#D4AF37]" />
                {profile.streakDays === 1
                  ? '1 día de racha'
                  : `${profile.streakDays} días de racha`}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                <Sparkles className="h-3.5 w-3.5 text-[#B497EE]" />
                {profile.xp} XP
              </span>
              <span className="font-mono tabular-nums">
                {profile.crystals} cristales
              </span>
            </div>
          </div>

          <div className="relative hidden min-h-[210px] lg:block lg:min-h-full">
            <img
              src="/art/academy_hero_banner_1797614811214.webp"
              alt="Fortaleza de DracoMate"
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover object-center"
            />
            <div className="absolute inset-0 bg-gradient-to-r from-[#1B2332] via-[#1B2332]/20 to-transparent" />
          </div>
        </div>
      </section>

      <StudyPlan skillStats={skillStats} reviewQueue={reviewQueue} onStart={onStartTraining}/>
      {/* Mobile-first Focused Unit Selector — all 12 units visible with zero scrollbar */}
      <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1fr)_280px] 2xl:grid-cols-[minmax(0,1fr)_300px]">
      <section aria-label="Camino de aprendizaje" className="min-w-0 space-y-3">
        <div className="flex items-center justify-between gap-3 border-b border-white/8 pb-2">
          <div className="flex min-w-0 items-baseline gap-2">
            <h2 className="font-display-serif text-lg font-bold tracking-tight text-[#E6EBF5] sm:text-xl">
              Etapas
            </h2>
            <span className="font-mono text-xs tabular-nums text-[#98A4BA] lg:hidden">
              {selectedUnit.order}/{CURRICULUM_UNITS.length}
            </span>
          </div>
          <button
            type="button"
            onClick={() => setShowAllMap((v) => !v)}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs font-medium text-[#D4AF37] transition hover:bg-[#D4AF37]/10 lg:hidden"
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            <span>{showAllMap ? 'Vista enfocada' : 'Ver todas'}</span>
          </button>
          <span className="hidden text-xs tabular-nums text-[#98A4BA] lg:inline">
            {CURRICULUM_UNITS.length} unidades · {PUBLISHED_LESSONS.length} lecciones
          </span>
        </div>

        {/* Focused single-unit view with sleek 6x2 chapter grid (no clipping, no raw scrollbar) */}
        <div className={showAllMap ? 'hidden' : 'space-y-3 lg:hidden'}>
          <div
            role="tablist"
            aria-label="Selector de etapas"
            className="grid grid-cols-6 gap-1 rounded-xl border border-white/8 bg-[#151B27] p-1"
          >
            {CURRICULUM_UNITS.map((unit) => {
              const unitLessons = PUBLISHED_LESSONS.filter((l) => l.unitId === unit.id);
              const doneCount = unitLessons.filter(
                (l) => lessonProgressMap.get(l.id)?.status === 'completed',
              ).length;
              const pct = unitLessons.length > 0 ? Math.round((doneCount / unitLessons.length) * 100) : 0;
              const allDone = unitLessons.length > 0 && doneCount === unitLessons.length;
              const isSelected = unit.id === selectedUnit.id;
              return (
                <button
                  key={unit.id}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  aria-label={`Unidad ${unit.order}: ${unit.title}`}
                  onClick={() => setSelectedUnitId(unit.id)}
                  className={`relative flex min-h-[44px] flex-col items-center justify-center overflow-hidden rounded-lg font-mono text-xs font-semibold tabular-nums transition duration-150 active:scale-95 ${
                    isSelected
                      ? 'bg-[#D4AF37] text-[#10141D] shadow-sm'
                      : allDone
                        ? 'bg-[#35C98A]/14 text-[#35C98A] hover:bg-[#35C98A]/22'
                        : 'text-[#98A4BA] hover:bg-white/5 hover:text-[#E6EBF5]'
                  }`}
                >
                  <span className="leading-none">{String(unit.order).padStart(2, '0')}</span>
                  {pct > 0 && !isSelected && (
                    <span
                      aria-hidden="true"
                      className="absolute bottom-0 left-0 h-[2px] transition-all duration-300"
                      style={{
                        width: `${pct}%`,
                        backgroundColor: allDone ? '#35C98A' : unit.accentColor,
                      }}
                    />
                  )}
                </button>
              );
            })}
          </div>

          {renderUnitCard(selectedUnit)}

          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              disabled={selectedUnitIdx <= 0}
              onClick={() =>
                setSelectedUnitId(CURRICULUM_UNITS[Math.max(0, selectedUnitIdx - 1)].id)
              }
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-xl border border-white/8 bg-[#151B27] px-3 text-xs font-medium text-[#E6EBF5] transition hover:border-white/20 disabled:opacity-35"
            >
              <ChevronLeft className="h-4 w-4 shrink-0" />
              <span>Anterior</span>
            </button>
            <button
              type="button"
              disabled={selectedUnitIdx >= CURRICULUM_UNITS.length - 1}
              onClick={() =>
                setSelectedUnitId(
                  CURRICULUM_UNITS[Math.min(CURRICULUM_UNITS.length - 1, selectedUnitIdx + 1)].id,
                )
              }
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1 rounded-xl border border-white/8 bg-[#151B27] px-3 text-xs font-medium text-[#E6EBF5] transition hover:border-white/20 disabled:opacity-35"
            >
              <span>Siguiente</span>
              <ChevronRight className="h-4 w-4 shrink-0" />
            </button>
          </div>
        </div>

        {/* Full 12-unit path (always on desktop, toggleable on mobile) */}
        <div
          className={`relative min-w-0 space-y-4 sm:space-y-5 sm:pl-9 ${
            showAllMap ? 'block' : 'hidden lg:block'
          }`}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-8 left-[15px] top-8 hidden w-px bg-gradient-to-b from-[#D4AF37]/50 via-[#7853BA]/35 to-[#35C98A]/35 sm:block"
          />

          {CURRICULUM_UNITS.map((unit) => {
            const unitLessons = PUBLISHED_LESSONS.filter((l) => l.unitId === unit.id);
            const allUnitDone =
              unitLessons.length > 0 &&
              unitLessons.every((l) => lessonProgressMap.get(l.id)?.status === 'completed');
            const isRecommended = profile.recommendedUnitId === unit.id;

            return (
              <div id={`map-${unit.id}`} key={unit.id} className="relative min-w-0 scroll-mt-5">
                <div
                  aria-hidden="true"
                  className={`pointer-events-none absolute -left-[27px] top-7 hidden h-3 w-3 rounded-full border-2 sm:block ${
                    allUnitDone
                      ? 'border-[#35C98A] bg-[#35C98A]'
                      : isRecommended
                        ? 'border-[#D4AF37] bg-[#10141D]'
                        : 'border-white/25 bg-[#10141D]'
                  }`}
                />
                {renderUnitCard(unit)}
              </div>
            );
          })}
        </div>
      </section>
      <aside className="hidden min-w-0 self-start xl:block xl:sticky xl:top-5">
        <div className="rounded-2xl border border-white/10 bg-[#151B27] p-4">
          <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-3">
            <h2 className="font-sans text-base font-semibold">Mapa de la academia</h2>
            <Compass className="h-5 w-5 text-[#D4AF37]" />
          </div>
          <nav aria-label="Acceso directo a unidades" className="mt-2 space-y-1">
            {CURRICULUM_UNITS.map(unit=>{
              const lessons=PUBLISHED_LESSONS.filter(l=>l.unitId===unit.id);
              const completed=lessons.filter(l=>lessonProgressMap.get(l.id)?.status==='completed').length;
              const current=nextLessonTarget.unitId===unit.id;
              return <button key={unit.id} onClick={()=>document.getElementById(`map-${unit.id}`)?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})} className={`flex min-h-[42px] w-full items-center gap-2.5 rounded-lg px-2 text-left text-xs hover:bg-white/5 ${current?'bg-[#D4AF37]/10 text-[#D4AF37]':'text-[#B0BBD0]'}`}>
                <span className="font-mono font-semibold tabular-nums" style={{color:unit.accentColor}}>{String(unit.order).padStart(2,'0')}</span>
                <span className="flex-1 leading-snug">{unit.title}</span>
                <span className="font-mono tabular-nums">{completed}/{lessons.length}</span>
              </button>;
            })}
          </nav>
        </div>
      </aside>
      </div>
    </div>
  );
};
