import React, {useMemo, useState} from 'react';
import {ArrowRight, Award, BookOpen, CheckCircle2, Compass, RotateCcw} from 'lucide-react';
import {ChessBoard} from '../../components/chess/ChessBoard.tsx';
import {MENTORS} from '../../components/mentors/mentorData.ts';
import {PLACEMENT_QUESTIONS} from '../../data/placement.ts';
import {
  localizeNotationTextEs,
  normalizeMoveToUci,
  tryPlayMove,
} from '../../services/chessRules.ts';
import {playSound} from '../../services/audio.ts';
import {SKILL_LABELS, type SkillKey} from '../../types/index.ts';

interface OnboardingModalProps {
  soundEnabled: boolean;
  onSkipAssessment: () => void;
  onCompletePlacement: (result: {
    skillScores: Record<SkillKey, {correct: number; total: number}>;
    recommendedUnitId: string;
    estimatedEloBand: string;
  }) => void;
}

type Stage = 'welcome' | 'exam' | 'result';

export const OnboardingModal: React.FC<OnboardingModalProps> = ({
  soundEnabled,
  onSkipAssessment,
  onCompletePlacement,
}) => {
  const [stage, setStage] = useState<Stage>('welcome');
  const [index, setIndex] = useState(0);
  const [displayFen, setDisplayFen] = useState(PLACEMENT_QUESTIONS[0].fen);
  const [lastMove, setLastMove] = useState<{from: string; to: string} | null>(null);
  const [feedback, setFeedback] = useState<{ok: boolean; text: string} | null>(null);
  const [answers, setAnswers] = useState<Array<{skill: SkillKey; ok: boolean}>>([]);

  const current = PLACEMENT_QUESTIONS[index];

  const handleMove = (move: {from: string; to: string; promotion?: string}) => {
    if (!current || feedback) return;
    const played = tryPlayMove(displayFen, move);
    if (!played) return;

    const accepted = new Set(
      [...current.solutions, ...(current.acceptableAlternatives ?? [])]
        .map((m) => normalizeMoveToUci(current.fen, m))
        .filter((x): x is string => Boolean(x)),
    );
    const ok = accepted.has(played.uci);
    setDisplayFen(played.nextFen);
    setLastMove({from: move.from, to: move.to});
    setFeedback({ok, text: current.explanation});
    setAnswers((prev) => [...prev, {skill: current.skill, ok}]);
    playSound(ok ? 'success' : 'error', soundEnabled);
  };

  const handleNext = () => {
    if (index + 1 >= PLACEMENT_QUESTIONS.length) {
      setStage('result');
    } else {
      const nextIdx = index + 1;
      setIndex(nextIdx);
      setDisplayFen(PLACEMENT_QUESTIONS[nextIdx].fen);
      setLastMove(null);
      setFeedback(null);
    }
  };

  const summary = useMemo(() => {
    const scores: Record<SkillKey, {correct: number; total: number}> = {
      vision: {correct: 0, total: 0},
      safety: {correct: 0, total: 0},
      threats: {correct: 0, total: 0},
      development: {correct: 0, total: 0},
      tactics: {correct: 0, total: 0},
      checkmate: {correct: 0, total: 0},
      endgames: {correct: 0, total: 0},
      strategy: {correct: 0, total: 0},
    };
    let totalOk = 0;
    for (const a of answers) {
      scores[a.skill].total += 1;
      if (a.ok) {
        scores[a.skill].correct += 1;
        totalOk += 1;
      }
    }
    const pct = answers.length > 0 ? totalOk / answers.length : 0;
    const recommendedUnitId=scores.development.correct<3&&scores.development.correct<=scores.tactics.correct?'unit-3':'unit-6';
    const estimatedEloBand=pct>=0.85?'750–950':pct>=0.65?'500–700':pct>=0.4?'350–500':'250–400';
    return {scores, totalOk, pct, recommendedUnitId, estimatedEloBand};
  }, [answers]);

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-[#10141D]/95 backdrop-blur-sm">
      <div className="mx-auto flex min-h-full max-w-4xl items-center justify-center px-3 sm:px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {stage === 'welcome' && (
          <div className="w-full overflow-hidden rounded-2xl border border-[#D4AF37]/25 bg-[#1B2332] shadow-2xl">
            <div className="relative h-48 sm:h-60 w-full overflow-hidden bg-[#10141D]">
              <img
                src="/art/academy_hero_banner_1797614811214.webp"
                alt="Fortaleza de la Academia del Dragón sobre acantilados de obsidiana"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#1B2332] via-[#10141D]/45 to-transparent" />
              <div className="absolute bottom-4 left-5 right-5">
                <p className="text-xs font-medium tracking-wide text-[#D4AF37]">
                  DracoMate · Ajedrez para un jugador
                </p>
                <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-[#E6EBF5]">
                  Academia del Dragón
                </h1>
              </div>
            </div>

            <div className="p-5 sm:p-7">
              <p className="max-w-2xl text-sm sm:text-base leading-relaxed text-[#E6EBF5]/90">
                Ya sabes mover las piezas. Ahora aprende a desarrollarlas con un propósito, detectar amenazas y calcular la respuesta rival. El diagnóstico adapta tu práctica a lo que ya dominas.
              </p>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                {(['varkhan', 'aelyra'] as const).map((id) => {
                  const m = MENTORS[id];
                  return (
                    <div
                      key={id}
                      className="flex items-center gap-3 rounded-xl border border-white/10 bg-[#151B27] p-3"
                    >
                      <img
                        src={m.portraitUrl}
                        alt={m.name}
                        referrerPolicy="no-referrer"
                        className="h-14 w-14 shrink-0 rounded-xl object-cover border border-white/10"
                      />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[#E6EBF5]">{m.name}</div>
                        <div className="text-xs text-[#D4AF37]">{m.title}</div>
                        <p className="mt-0.5 text-xs text-[#98A4BA] line-clamp-2">{m.personality}</p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-6 flex flex-col gap-3 sm:flex-row">
                <button
                  type="button"
                  onClick={() => setStage('exam')}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-5 text-sm font-semibold text-[#10141D] transition hover:bg-[#E8C95F]"
                >
                  <Compass className="h-4 w-4" />
                  Hacer examen de nivel (15 posiciones)
                </button>
                <button
                  type="button"
                  onClick={onSkipAssessment}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#151B27] px-5 text-sm font-medium text-[#E6EBF5] transition hover:border-[#D4AF37]/50"
                >
                  <BookOpen className="h-4 w-4 text-[#D4AF37]" />
                  Ir a la academia
                </button>
              </div>
              <p className="mt-3 text-center text-xs text-[#98A4BA]">
                Sin examen empezarás por desarrollo y táctica. Puedes elegir otra unidad cuando quieras.
              </p>
            </div>
          </div>
        )}

        {stage === 'exam' && current && (
          <div className="w-full rounded-2xl border border-white/10 bg-[#1B2332] p-4 sm:p-6 shadow-2xl">
            <div className="mb-4 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs text-[#D4AF37]">
                  Examen inicial · {SKILL_LABELS[current.skill]}
                </div>
                <h2 className="text-lg font-semibold text-[#E6EBF5]">
                  Posición {index + 1} de {PLACEMENT_QUESTIONS.length}
                </h2>
              </div>
              <button
                type="button"
                onClick={onSkipAssessment}
                className="text-xs text-[#98A4BA] hover:text-white whitespace-nowrap"
              >
                Saltar examen
              </button>
            </div>

            <div className="mb-4 h-1.5 w-full overflow-hidden rounded-full bg-[#10141D]">
              <div
                className="h-full rounded-full bg-[#D4AF37] transition-all duration-300"
                style={{width: `${((index + (feedback ? 1 : 0)) / PLACEMENT_QUESTIONS.length) * 100}%`}}
              />
            </div>

            <div className="grid min-w-0 grid-cols-1 gap-4 sm:gap-5 md:grid-cols-[minmax(0,440px)_1fr] md:items-start">
              <div className="mx-auto w-full min-w-0 max-w-[min(100%,calc(100dvh-230px),440px)]">
                <ChessBoard
                  fen={displayFen}
                  orientation={current.orientation}
                  allowedColor={current.orientation}
                  interactive={!feedback}
                  onMove={handleMove}
                  lastMove={lastMove}
                />
              </div>
              <div className="flex min-w-0 flex-col gap-4">
                <div className="rounded-xl border border-white/10 bg-[#151B27] p-4">
                  <p className="text-sm sm:text-base leading-relaxed text-[#E6EBF5]">
                    {localizeNotationTextEs(current.prompt)}
                  </p>
                </div>

                {feedback && (
                  <div
                    className={`rounded-xl border p-4 ${
                      feedback.ok
                        ? 'border-[#35C98A]/40 bg-[#35C98A]/10'
                        : 'border-[#EF4444]/40 bg-[#EF4444]/10'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-sm font-semibold">
                      <CheckCircle2
                        className={`h-4 w-4 ${feedback.ok ? 'text-[#35C98A]' : 'text-[#EF4444]'}`}
                      />
                      <span className={feedback.ok ? 'text-[#35C98A]' : 'text-[#EF4444]'}>
                        {feedback.ok ? 'Respuesta acertada' : 'Oportunidad de aprendizaje'}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm text-[#E6EBF5]/90">
                      {localizeNotationTextEs(feedback.text)}
                    </p>
                    <button
                      type="button"
                      onClick={handleNext}
                      className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 text-sm font-semibold text-[#10141D] hover:bg-[#E8C95F]"
                    >
                      {index + 1 >= PLACEMENT_QUESTIONS.length ? 'Ver resultado' : 'Siguiente posición'}
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {stage === 'result' && (
          <div className="w-full max-w-xl rounded-2xl border border-[#D4AF37]/30 bg-[#1B2332] p-6 shadow-2xl">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#D4AF37]/15 text-[#D4AF37]">
                <Award className="h-6 w-6" />
              </div>
              <div>
                <div className="text-xs text-[#D4AF37]">Diagnóstico inicial completado</div>
                <h2 className="text-xl font-bold text-[#E6EBF5]">
                  {summary.totalOk} de {PLACEMENT_QUESTIONS.length} aciertos
                </h2>
              </div>
            </div>

            <p className="mt-3 text-sm text-[#E6EBF5]/90">
              Nivel pedagógico orientativo:{' '}
              <strong className="font-mono text-[#D4AF37]">{summary.estimatedEloBand}</strong> (no
              equivale automáticamente a ratings externos).
            </p>

            <p className="mt-3 text-sm text-[#D4AF37]">{summary.recommendedUnitId==='unit-3'?'Refuerza el desarrollo. Busca una jugada que active una pieza y cumpla una segunda tarea.':'Practica táctica. Calcula la mejor respuesta del rival antes de mover.'}</p>
            <div className="mt-4 space-y-2.5">
              {(Object.keys(summary.scores) as SkillKey[])
                .filter((k) => summary.scores[k].total > 0)
                .map((skill) => {
                  const s = summary.scores[skill];
                  const pct = Math.round((s.correct / s.total) * 100);
                  return (
                    <div key={skill}>
                      <div className="flex items-center justify-between text-xs">
                        <span className="text-[#E6EBF5]">{SKILL_LABELS[skill]}</span>
                        <span className="font-mono text-[#98A4BA]">
                          {s.correct}/{s.total}
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#10141D]">
                        <div
                          className="h-full rounded-full transition-all"
                          style={{
                            width: `${pct}%`,
                            backgroundColor: pct >= 70 ? '#35C98A' : pct >= 40 ? '#D4AF37' : '#EF4444',
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
            </div>

            <div className="mt-6 flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={() =>
                  onCompletePlacement({
                    skillScores: summary.scores,
                    recommendedUnitId: summary.recommendedUnitId,
                    estimatedEloBand: summary.estimatedEloBand,
                  })
                }
                className="inline-flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#D4AF37] px-4 text-sm font-semibold text-[#10141D] hover:bg-[#E8C95F]"
              >
                Entrar a la Academia
                <ArrowRight className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setStage('exam');
                  setIndex(0);
                  setDisplayFen(PLACEMENT_QUESTIONS[0].fen);
                  setAnswers([]);
                  setFeedback(null);
                  setLastMove(null);
                }}
                className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-xl border border-white/15 px-4 text-sm text-[#E6EBF5] hover:border-white/30"
              >
                <RotateCcw className="h-4 w-4" />
                Repetir
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
