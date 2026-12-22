import { useState } from 'react';
import { ChevronDown, Check, Flag, ArrowRight, ShieldCheck } from 'lucide-react';
import {
  advance,
  days,
  freshRoute,
  goal,
  mission,
  passed,
  weeks,
  type Route,
} from '../../services/route28.ts';
import type { ThemeFilter } from '../../services/trainingDeck.ts';
import type { SkillProgress } from '../../types/index.ts';
import { getTodayKey } from '../../services/gamification.ts';
import './route28.css';

type Props = {
  route?: Route;
  stats: SkillProgress[];
  placed: boolean;
  save: (next: Route) => Promise<unknown>;
  lesson: (id: string) => void;
  train: (topic: ThemeFilter, level: string, test: boolean) => void;
  play: () => void;
  analyze: () => void;
  placement: () => void;
  reviews: () => void;
  due: number;
};
const labels = {
  apertura: 'Apertura',
  defensa: 'Defensa',
  tactica: 'Táctica',
  mate1: 'Mate en 1',
  mate2: 'Mate en 2',
  mate3: 'Mate en 3',
  final: 'Finales',
  todos: 'Mixto',
};
export function Route28(p: Props) {
  const r = p.route ?? freshRoute(),
    h = r.history,
    d = h.length,
    done = d === 28,
    i = Math.min(d, 27),
    w = Math.floor(i / 7),
    n = goal(i),
    test = n === 10;
  const [open, setOpen] = useState(!!p.route && !done),
    [peek, setPeek] = useState<number | null>(null),
    [busy, setBusy] = useState(false),
    [failed, setFailed] = useState(false);
  const [title, id, , tip] = days[i],
    { topic, focus, reinforce, level } = mission(r, p.stats);
  const score = r.attempts.filter((a) => a.ok).length,
    full = r.attempts.length === n;
  async function save(next: Route) {
    setBusy(true);
    setFailed(false);
    try {
      await p.save(next);
      setPeek(null);
      setOpen(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }
  const last = h.at(-1);
  return (
    <section aria-label="Ruta de 28 días" className="route28">
      <button className="r-head" aria-expanded={open} onClick={() => setOpen(!open)}>
        <span className="r-icon">
          <Flag size={21} />
        </span>
        <span className="grow">
          <small>RUTA DE 28 DÍAS · {done ? 'COMPLETADA' : 'SEMANA ' + (w + 1)}</small>
          <strong>
            {done
              ? '¡Lo lograste'+(r.name?', '+r.name:'')+'!'
              : p.route
                ? 'Día ' + (d + 1) + ' · ' + title
                : 'Rumbo a 600'}
          </strong>
        </span>
        <ChevronDown className={open ? 'rotate-180' : ''} size={19} />
      </button>
      <div className="r-track">
        {weeks.map((v, j) => (
          <span key={v}>
            <i style={{ width: Math.min(100, Math.max(0, ((d - j * 7) * 100) / 7)) + '%' }} />
          </span>
        ))}
      </div>
      {failed && <p role="alert">No se guardó. Revisa el espacio disponible y vuelve a intentar.</p>}
      {open && (
        <div className="r-body">
          <p>
            {r.name ? r.name + ' · ' : ''}Meta personal de rápidas en Chess.com · {d}/28 sesiones. Avanza a tu ritmo. Tu puntuación se
            registra a mano y los bots no la modifican.
          </p>
          {!p.route && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const start = Number(new FormData(e.currentTarget).get('start'));
                const name = String(new FormData(e.currentTarget).get('alias') ?? '').trim();
                void save({ ...r, start, name });
              }}
            >
              <label>Nombre o apodo · opcional<input name="alias" maxLength={24} autoComplete="off" placeholder="Solo en este perfil" /></label>
              <label>
                Puntuación inicial
                <input name="start" defaultValue="100" type="number" min="0" max="5000" required />
              </label>
              <button className="r-primary" disabled={busy}>
                Comenzar la ruta <ArrowRight size={16} />
              </button>
            </form>
          )}
          {p.route && !done && (
            <div key={d}>
              <h3>{weeks[w]} · 60 min</h3>
              <p>{tip}</p>
              {last && <p>Tu última regla · {last.note}</p>}
              <div className="r-grid">
                <button onClick={() => (p.due ? p.reviews() : p.train(focus, 'easy', false))}>
                  <small>05 MIN · CALENTAR</small>
                  {p.due ? 'Repasos pendientes · ' + p.due : 'Refuerzo · ' + labels[focus]}
                </button>
                <button onClick={() => (!d && !p.placed ? p.placement() : p.lesson(id))}>
                  <small>10 MIN · APRENDER</small>
                  {!d && !p.placed ? 'Diagnóstico inicial' : 'Abrir lección'}
                </button>
                <button
                  className="r-primary"
                  disabled={full}
                  onClick={() => p.train(topic, level, true)}
                >
                  <small>
                    15 MIN · {test ? 'PRUEBA' : 'PRÁCTICA'} · {r.attempts.length}/{n}
                  </small>
                  {full ? score + ' aciertos sin ayuda' : labels[topic] + ' →'}
                </button>
                <button onClick={p.play}>
                  <small>20 MIN · JUGAR</small>
                  {d === 27 ? 'Ensayo contra un bot' : 'Practicar contra un bot'}
                </button>
                <button onClick={p.analyze}>
                  <small>05 MIN · REVISAR</small>Analizar o importar PGN
                </button>
                <button
                  onClick={() => document.getElementById('r-log')?.scrollIntoView({ block: 'center' })}
                >
                  <small>05 MIN · CIERRE</small>Registrar la sesión
                </button>
              </div>
              <p>
                {reinforce ? 'Hoy refuerza tu punto débil antes de avanzar. ' : ''}
                {test ? 'Prueba semanal · necesitas 8 de 10. ' : 'Resuelve 5 posiciones. '}Cuenta el
                primer intento sin pista en el bloque de 15 min. Si necesitas más tiempo, retoma la
                sesión mañana.
              </p>
              {full && !passed(r) && (
                <button
                  disabled={busy}
                  onClick={() => save({ ...r, attempts: [], retries: r.retries + 1 })}
                >
                  Repasa la lección y reinicia la prueba con otras posiciones
                </button>
              )}
              <details>
                <summary>
                  <ShieldCheck size={17} /> Antes de mover y al terminar
                </summary>
                <ol>
                  <li>¿Qué cambió? Busca los jaques, capturas y amenazas de tu rival.</li>
                  <li>¿Qué puedo aprovechar? Mira tus jaques, capturas y piezas rivales sueltas.</li>
                  <li>Imagina tu jugada. ¿Qué queda sin defender? Calcula su mejor respuesta.</li>
                </ol>
                <p>
                  Para competir, juega una rápida 10+0 en Chess.com en lugar del bot. Cierra las ayudas
                  mientras juegas. Si terminas pronto, repasa. Si se alarga, termina la partida y deja el
                  cierre para después.
                </p>
                <p>
                  Revisión · 2 min para localizar el primer error sin motor, 2 para comprobar una
                  alternativa y 1 para escribir tu regla. Tras dos derrotas seguidas, descansa y vuelve
                  con un ejercicio sencillo.
                </p>
              </details>
              <form
                key={d}
                id="r-log"
                onSubmit={(e) => {
                  e.preventDefault();
                  const data = new FormData(e.currentTarget),
                    str = (k: string) => String(data.get(k) ?? '').trim(),
                    num = (k: string) => (str(k) ? Number(str(k)) : undefined);
                  if (!passed(r) || !str('note')) return;
                  void save(
                    advance(r, {
                      date: getTodayKey(),
                      result: str('result'),
                      rating: num('rating'),
                      lost: num('lost'),
                      missed: num('missed'),
                      note: str('note'),
                      error: str('error'),
                      score,
                      total: n,
                    }),
                  );
                }}
              >
                <h3>Diario de partida</h3>
                <div className="r-grid">
                  <label>
                    Resultado
                    <select name="result" required defaultValue="">
                      <option value="" disabled>
                        Elige…
                      </option>
                      {['Victoria', 'Tablas', 'Derrota', 'Sin partida'].map((v) => (
                        <option key={v}>{v}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Rápidas · opcional
                    <input type="number" min="0" max="5000" name="rating" placeholder="Chess.com" />
                  </label>
                  <label>
                    Piezas regaladas
                    <input type="number" min="0" max="100" name="lost" placeholder="Sin contar" />
                  </label>
                  <label>
                    Mates en 1 omitidos
                    <input type="number" min="0" max="500" name="missed" placeholder="Sin contar" />
                  </label>
                </div>
                <label>
                  Primer error
                  <select name="error">
                    {[
                      'Sin identificar',
                      'Pieza suelta',
                      'Amenaza ignorada',
                      'Mate omitido',
                      'Desarrollo',
                      'Reloj',
                      'Final',
                    ].map((v) => (
                      <option key={v}>{v}</option>
                    ))}
                  </select>
                </label>
                <label>
                  ¿Qué recordarás mañana?
                  <input
                    name="note"
                    required
                    maxLength={160}
                    pattern=".*\S.*"
                    placeholder="Mirar los saltos del caballo"
                  />
                </label>
                <button className="r-primary" disabled={busy || !passed(r)}>
                  {passed(r)
                    ? 'Guardar y cerrar el día ' + (d + 1)
                    : 'Completa ' + (test ? 'la prueba' : 'la práctica') + ' para avanzar'}
                </button>
              </form>
            </div>
          )}
          <h3>Calendario y logros</h3>
          <p>
            Inicio · {r.start ?? '—'} / Última rápida registrada ·{' '}
            {h.filter((x) => x.rating != null).at(-1)?.rating ?? r.start ?? '—'}
          </p>
          {weeks.map((name, j) => {
            const a = h.slice(j * 7, j * 7 + 7),
              counted = a.filter((x) => x.result !== 'Sin partida' && x.lost != null);
            return (
              <div key={name} className="r-week">
                <b>
                  {a.length === 7 ? '🏅 ' : ''}
                  {j + 1} · {name}
                </b>
                <div>
                  {days.slice(j * 7, j * 7 + 7).map((day, k) => {
                    const v = j * 7 + k;
                    return (
                      <button
                        key={v}
                        aria-label={'Día ' + (v + 1) + ' ' + day[0]}
                        aria-pressed={peek === v}
                        className={v === d ? 'r-primary' : ''}
                        onClick={() => setPeek(peek === v ? null : v)}
                      >
                        {v < d ? <Check size={16} /> : v + 1}
                      </button>
                    );
                  })}
                </div>
                {a.length > 0 && (
                  <p>
                    {a.reduce((s, x) => s + x.score, 0)}/{a.reduce((s, x) => s + x.total, 0)} sin ayuda ·{' '}
                    {counted.length
                      ? (counted.reduce((s, x) => s + x.lost!, 0) / counted.length).toFixed(1)
                      : '—'}{' '}
                    piezas regaladas por partida
                  </p>
                )}
                {peek !== null && Math.floor(peek / 7) === j && (
                  <div className="r-preview">
                    <b>
                      Día {peek + 1} · {days[peek][0]}
                    </b>
                    <p>{days[peek][3]}</p>
                    {h[peek] && (
                      <p>
                        {h[peek].date} · {h[peek].result} · {h[peek].score}/{h[peek].total} · Rápidas{' '}
                        {h[peek].rating ?? '—'} · Regalos {h[peek].lost ?? '—'} · Mates omitidos{' '}
                        {h[peek].missed ?? '—'} · {h[peek].error} · {h[peek].note}
                      </p>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
