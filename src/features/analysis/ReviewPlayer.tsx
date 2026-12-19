import {useEffect, useRef} from 'react';
import {ChevronLeft, ChevronRight, Pause, Play, RotateCcw, X} from 'lucide-react';
import {formatSanEs} from '../../services/chessRules.ts';
import {REVIEW_CATEGORIES} from '../../services/gameReview.ts';
import {buildReview, moveNumber, type ReviewBranch} from '../../services/reviewCoach.ts';
import type {AnalyzedMove} from '../../types/index.ts';

export type ReviewData = ReturnType<typeof buildReview>;
export interface Playback {
  branch: ReviewBranch;
  index: number;
  running: boolean;
}
const controls =
  'inline-flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-white/15 text-sm text-[#E6EBF5] disabled:opacity-35 hover:bg-white/10';
const branchNames = {
  played: 'Jugada real',
  best: 'Mejor opción',
  other: 'Otra opción',
  game: 'Así se jugó',
  defense: 'Defensa posible',
};
function BranchButtons({
  data,
  active,
  choose,
}: {
  data: ReviewData;
  active?: ReviewBranch;
  choose: (key: ReviewBranch) => void;
}) {
  return (
    <div className="grid grid-cols-2 gap-2">
      {(['played', 'best', 'other', 'defense', 'game'] as const).map((key) => {
        const first = data.lines[key][0];
        if (!first) return null;
        const selected = active === key;
        return (
          <button
            key={key}
            type="button"
            aria-pressed={selected}
            onClick={() => choose(key)}
            className={
              'flex only:col-span-2 min-h-11 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-lg border px-1.5 py-1 text-xs font-semibold ' +
              (selected || (!active && key === 'played')
                ? 'border-[#D4AF37]/60 bg-[#D4AF37]/10 text-[#F3D875]'
                : 'border-[#35C98A]/40 bg-[#35C98A]/5 text-[#83DFBC]')
            }
          >
            {!active && <Play className="size-3.5 shrink-0" aria-hidden="true" />}
            <span>
              {key === 'defense' || key === 'game'
                ? branchNames[key]
                : branchNames[key] + ' · ' + formatSanEs(first.move.san, false)}
            </span>
          </button>
        );
      })}
    </div>
  );
}
export function CoachExplanation({
  data,
  move,
  actualReply,
  onPlay,
}: {
  data: ReviewData;
  move: AnalyzedMove;
  actualReply?: string;
  onPlay: (key: ReviewBranch) => void;
}) {
  const category = REVIEW_CATEGORIES.find((x) => x.id === move.classification);
  const next = data.lines.played[1]?.move;
  const differs = data.lines.game.findIndex(
    (f, i) => data.lines.played[i] && data.lines.played[i].move.lan !== f.move.lan,
  );
  return (
    <section aria-label="Explicación de la jugada" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-1">
        <h2 className="text-lg font-bold">
          {moveNumber(move.fenBefore)} {formatSanEs(move.san)}
        </h2>
        {category && (
          <span
            style={{color: category.color}}
            className="rounded-lg border border-current px-2 py-1 text-xs font-semibold"
          >
            {category.symbol} {category.label}
          </span>
        )}
      </div>
      <p className="text-sm leading-relaxed text-[#EFF3FC]">{data.why}</p>
      {data.comparison && (
        <p className="border-l-2 border-[#35C98A] pl-3 text-sm leading-relaxed text-[#A4E9CF]">
          {data.comparison}
        </p>
      )}
      <BranchButtons data={data} choose={onPlay} />
      {data.reason && <p className="text-xs leading-relaxed text-[#C4CDE0]">{data.reason}</p>}
      {next && (
        <p className="text-xs leading-relaxed text-[#BAC7DA]">
          {differs > 0
            ? 'En la partida se jugó ' +
              data.lines.game[differs].label +
              '. El motor propone ' +
              data.lines.played[differs].label +
              '.'
            : actualReply
              ? data.lines.played.length === 2
                ? 'La respuesta coincide con la partida.'
                : 'La secuencia coincide con la partida en el tramo compartido.'
              : 'Stockfish propone una continuación desde la última jugada.'}
        </p>
      )}
    </section>
  );
}
export function ReviewPlayer({
  playback,
  data,
  change,
  close,
  explore,
}: {
  playback: Playback;
  data: ReviewData;
  change: (p: Playback) => void;
  close: () => void;
  explore: () => void;
}) {
  const {branch, index, running} = playback;
  const line = data.lines[branch],
    step = line[index - 1],
    done = index >= line.length;
  const hint =
    branch === 'game'
      ? 'Así continuó la partida guardada.'
      : branch === 'defense'
        ? 'Prueba la misma amenaza después de la alternativa. Es un ejemplo legal, no la línea principal.'
        : branch === 'played'
          ? 'La primera jugada es la real. Después responde Stockfish.'
          : branch === 'best'
            ? 'Esta línea muestra la primera opción del motor.'
            : 'Compara la segunda opción del motor.';
  const current = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const el = current.current;
    if (!el || !el.parentElement) return;
    const row = el.parentElement;
    row.scrollLeft = el.offsetLeft - row.clientWidth / 2 + el.offsetWidth / 2;
  }, [index, branch]);
  useEffect(() => {
    if (!running || done) return;
    const timer = window.setTimeout(
      () => change({branch, index: index + 1, running: index + 1 < line.length}),
      index === 0 ? 950 : 2600,
    );
    return () => window.clearTimeout(timer);
  }, [running, done, index, branch, line.length, change]);
  const go = (i: number) => change({branch, index: i, running: false});
  return (
    <section
      aria-label="Reproducción guiada"
      className="space-y-2 rounded-xl border border-[#D4AF37]/30 bg-[#1B2332] p-2.5"
    >
      <div className="flex items-center gap-1.5">
        <button className={controls} disabled={!index} onClick={() => go(index - 1)} aria-label="Paso anterior">
          <ChevronLeft size={18} />
        </button>
        <button
          className={controls + ' flex-1 gap-1.5 text-[#F3D875]'}
          onClick={() => change({branch, index: done ? 0 : index, running: !running})}
        >
          {done ? <RotateCcw size={16} /> : running ? <Pause size={16} /> : <Play size={16} />}
          {done ? 'Repetir' : running ? 'Pausar' : 'Reproducir'}
        </button>
        <button className={controls} disabled={done} onClick={() => go(index + 1)} aria-label="Paso siguiente">
          <ChevronRight size={18} />
        </button>
        <button className={controls} onClick={close} aria-label="Cerrar secuencia">
          <X size={18} />
        </button>
      </div>
      <div aria-live="polite" aria-atomic="true" className="min-h-[4.5rem] text-sm leading-relaxed">
        <strong className="text-[#F3D875]">
          {step?.label ?? 'Posición inicial'} · {index}/{line.length}{' '}
        </strong>
        {step?.note ?? (line.length === 1 ? 'La flecha indica la jugada que vas a ver.' : hint)}
        {done && !step?.move.san.endsWith('#') && (
          <p className="mt-1 text-xs text-[#83DFBC]">{data.outcomes[branch]}</p>
        )}
      </div>
      <BranchButtons
        data={data}
        active={branch}
        choose={(key) => change({branch: key, index: 0, running: false})}
      />
      <div className="relative flex gap-1 overflow-x-auto pb-1">
        <button className={controls + ' px-2 text-xs'} onClick={() => go(0)} ref={index === 0 ? current : null}>
          Inicio
        </button>
        {line.map((f, i) => (
          <button
            key={i}
            ref={i + 1 === index ? current : null}
            aria-current={i + 1 === index ? 'step' : undefined}
            className={
              controls +
              ' shrink-0 px-2 font-mono text-xs aria-[current=step]:bg-[#D4AF37] aria-[current=step]:text-[#10141D]'
            }
            onClick={() => go(i + 1)}
          >
            {f.label}
          </button>
        ))}
      </div>
      <div className="flex flex-wrap justify-between gap-1 text-xs">
        <button className="min-h-10 text-[#D6CDF5]" onClick={explore}>
          Probar otra jugada
        </button>
        <button className="min-h-10 text-[#D4AF37]" onClick={close}>
          Volver a la partida
        </button>
      </div>
    </section>
  );
}
