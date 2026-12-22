import React, {useEffect, useRef, useState} from 'react';
import {
  Award,
  CheckCircle2,
  Cpu,
  Download,
  Flame,
  HardDrive,
  Lock,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {ProgressAssessment} from './ProgressAssessment.tsx';
import {LearningMilestones} from './LearningMilestones.tsx';
import {StudyPlan} from '../academy/StudyPlan.tsx';
import {PWAInstallButton} from '../../components/ui/PWAInstallButton.tsx';
import {
  ACHIEVEMENTS,
  BOARD_THEMES,
  getDailyAndWeeklyMissions,
  getDragonRank,
} from '../../services/gamification.ts';
import {validatePuzzlePack} from '../../services/puzzleFlow.ts';
import {ACADEMY_PUZZLES} from '../../data/puzzles.ts';
import {
  SKILL_LABELS,
  type AcademyPuzzle,
  type SkillProgress,
  type ReviewItemRecord,
  type UserProfileRecord,
  type UserSettings,
} from '../../types/index.ts';

interface ProgressViewProps {
  profile: UserProfileRecord;
  onStartAssessment:()=>Promise<void>;
  onAssessmentAnswer:(id:string,uci:string|null)=>Promise<void>;
  skillStats: SkillProgress[];
  reviewQueue:ReviewItemRecord[]; onStartTraining:(mode:'adaptive'|'reviews')=>void;
  completedLessonsCount: number;
  externalPuzzleCount: number;
  importedPuzzleCount:number;
  onImportExternalPuzzles: (puzzles: AcademyPuzzle[]) => void|Promise<void>;
  onUpdateSettings: (partial: Partial<UserSettings>) => void;
  onUnlockOrSelectTheme: (themeId: string) => void;
  onExportBackup: () => Promise<void>;
  onImportBackup: (rawJson: string) => Promise<{ok: boolean; message: string}>;
  onResetAll: () => Promise<void>;
}

type ProgressTab = 'resumen' | 'coleccion' | 'ajustes';

export const ProgressView: React.FC<ProgressViewProps> = ({
  profile,onStartAssessment,onAssessmentAnswer,
  skillStats,
  reviewQueue,onStartTraining,
  completedLessonsCount,
  externalPuzzleCount,
  importedPuzzleCount,
  onImportExternalPuzzles,
  onUpdateSettings,
  onUnlockOrSelectTheme,
  onExportBackup,
  onImportBackup,
  onResetAll,
}) => {
  const rank = getDragonRank(profile.xp);
  const missions = getDailyAndWeeklyMissions(profile);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const lichessInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<ProgressTab>('resumen');
  const [backupMessage, setBackupMessage] = useState<{ok: boolean; text: string} | null>(null);
  const [lichessNotice, setLichessNotice] = useState<{ok: boolean; text: string} | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [persistMessage,setPersistMessage]=useState<string|null>(null);
  const [storageInfo, setStorageInfo] = useState<{
    usageMb: number | null;
    quotaMb: number | null;
    online: boolean;
    swActive: boolean;
  }>({
    usageMb: null,
    quotaMb: null,
    online: typeof navigator !== 'undefined' ? navigator.onLine : true,
    swActive: false,
  });

  useEffect(() => {
    let cancelled = false;
    const refreshStorage = async () => {
      let usageMb: number | null = null;
      let quotaMb: number | null = null;
      if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
        try {
          const est = await navigator.storage.estimate();
          if (typeof est.usage === 'number')
            usageMb = Math.round((est.usage / (1024 * 1024)) * 10) / 10;
          if (typeof est.quota === 'number')
            quotaMb = Math.round((est.quota / (1024 * 1024)) * 10) / 10;
        } catch {
          // Ignore estimate errors in restricted contexts
        }
      }
      let swActive = false;
      if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
        swActive = Boolean(navigator.serviceWorker.controller);
      }
      if (!cancelled) {
        setStorageInfo({
          usageMb,
          quotaMb,
          online: typeof navigator !== 'undefined' ? navigator.onLine : true,
          swActive,
        });
      }
    };
    refreshStorage();
    const onNetChange = () => refreshStorage();
    window.addEventListener('online', onNetChange);
    window.addEventListener('offline', onNetChange);
    return () => {
      cancelled = true;
      window.removeEventListener('online', onNetChange);
      window.removeEventListener('offline', onNetChange);
    };
  }, []);

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const text = await file.text();
    const res = await onImportBackup(text);
    setBackupMessage({ok: res.ok, text: res.message});
    e.target.value = '';
  };

  const handleImportLichess = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed: unknown = JSON.parse(await file.text());
      if (!Array.isArray(parsed)) {
        setLichessNotice({ok: false, text: 'El archivo debe ser un listado JSON válido.'});
      } else {
        const valid=validatePuzzlePack(parsed);
        if (valid.length === 0) {
          setLichessNotice({ok: false, text: 'No se encontraron problemas válidos en el JSON.'});
        } else {
          await onImportExternalPuzzles(valid);
          setLichessNotice({
            ok: true,
            text: `${valid.length} problemas válidos guardados localmente; ${parsed.length-valid.length} descartados o duplicados.`,
          });
        }
      }
    } catch {
      setLichessNotice({ok: false, text: 'No se pudo leer el archivo JSON.'});
    } finally {
      e.target.value = '';
    }
  };

  const storagePct =
    storageInfo.usageMb !== null && storageInfo.quotaMb && storageInfo.quotaMb > 0
      ? Math.min(100, Math.max(1, Math.round((storageInfo.usageMb / storageInfo.quotaMb) * 100)))
      : 0;

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1320px] space-y-4 overflow-x-clip px-3 py-3 sm:space-y-5 sm:px-6 lg:py-6">
      {/* Header + 3 focused tabs (kills 7-screen mobile scroll wall) */}
      <div className="flex min-w-0 flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <h1 className="font-display-serif text-2xl font-bold text-[#F6F1FF]">Progreso</h1>
          <p className="mt-0.5 text-sm text-[#B8ADCA]">
            Guardado en este dispositivo, sin cuentas ni servidores.
          </p>
        </div>

        <div className="grid w-full grid-cols-3 gap-1 rounded-xl bg-[#261F38] p-1 sm:inline-flex sm:w-auto sm:items-center">
          {([
            ['resumen', 'Resumen'],
            ['coleccion', 'Colección'],
            ['ajustes', 'Ajustes'],
          ] as const).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setActiveTab(key)}
              className={`min-h-[40px] min-w-0 whitespace-nowrap rounded-lg px-3 text-xs font-semibold transition sm:px-4 ${
                activeTab === key ? 'bg-[#D4B4FF] text-[#120F1D]' : 'text-[#B8ADCA] hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TAB 1: Resumen (Rank + KPIs + Skills + Missions) */}
      {activeTab === 'resumen' && (
        <div className="space-y-4 sm:space-y-5">
          <section className="relative min-w-0 overflow-hidden rounded-2xl border border-[#D4B4FF]/25 bg-[#261F38]">
            {/* Ambient mobile backdrop to avoid tall stacked art image */}
            <img
              src="/art/dragon_awakening_art_1797614811264.webp"
              alt=""
              aria-hidden="true"
              referrerPolicy="no-referrer"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-20 lg:hidden"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#261F38]/95 via-[#261F38]/85 to-[#261F38]/75 lg:hidden"
            />

            <div className="grid min-w-0 grid-cols-1 lg:grid-cols-[1.2fr_0.8fr]">
              <div className="relative z-10 min-w-0 p-4 sm:p-6">
                <div className="text-xs text-[#D4B4FF]">
                  Rango {rank.current.level} de 7 · Nivel {profile.estimatedEloBand}
                </div>
                <h2 className="mt-1 text-xl font-bold text-[#F6F1FF] sm:text-2xl">
                  {rank.current.name}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#B8ADCA] sm:text-sm">
                  {rank.current.description}
                </p>

                <div className="mt-3.5 sm:mt-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 font-mono text-xs tabular-nums">
                    <span className="text-[#F6F1FF]">{profile.xp} XP</span>
                    <span className="text-[#B8ADCA]">
                      {rank.next
                        ? `Siguiente: ${rank.next.name} (${rank.next.minXp} XP)`
                        : 'Rango máximo'}
                    </span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-[#120F1D]">
                    <div
                      className="h-full rounded-full bg-[#D4B4FF] transition-all duration-300"
                      style={{width: `${rank.progressPct}%`}}
                    />
                  </div>
                </div>

                <div className="mt-4 grid grid-cols-4 gap-2 text-center sm:mt-5 sm:gap-3">
                  <div className="rounded-xl bg-[#1C172C]/90 px-1.5 py-2.5 sm:p-3">
                    <div className="font-mono text-base font-bold tabular-nums text-[#D4B4FF] sm:text-lg">
                      {profile.streakDays}
                    </div>
                    <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-[11px] text-[#B8ADCA] sm:text-xs">
                      <Flame className="hidden h-3 w-3 text-[#D4B4FF] sm:inline" />
                      <span>Racha</span>
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#1C172C]/90 px-1.5 py-2.5 sm:p-3">
                    <div className="font-mono text-base font-bold tabular-nums text-[#35C98A] sm:text-lg">
                      {completedLessonsCount}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#B8ADCA] sm:text-xs">Lecciones</div>
                  </div>
                  <div className="rounded-xl bg-[#1C172C]/90 px-1.5 py-2.5 sm:p-3">
                    <div className="font-mono text-base font-bold tabular-nums text-[#F6F1FF] sm:text-lg">
                      {profile.totalGamesPlayed}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#B8ADCA] sm:text-xs">Partidas</div>
                  </div>
                  <div className="rounded-xl bg-[#1C172C]/90 px-1.5 py-2.5 sm:p-3">
                    <div className="font-mono text-base font-bold tabular-nums text-[#CCADFF] sm:text-lg">
                      {profile.crystals}
                    </div>
                    <div className="mt-0.5 inline-flex items-center justify-center gap-1 text-[11px] text-[#B8ADCA] sm:text-xs">
                      <Sparkles className="hidden h-3 w-3 text-[#CCADFF] sm:inline" />
                      <span>Cristales</span>
                    </div>
                  </div>
                </div>
              </div>

              <div className="relative hidden min-h-[200px] lg:block lg:min-h-full">
                <img
                  src="/art/dragon_awakening_art_1797614811264.webp"
                  alt="Evolución del dragón sobre el tablero"
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-[#261F38] via-transparent to-transparent" />
              </div>
            </div>
          </section>

          <ProgressAssessment profile={profile} onStart={onStartAssessment} onAnswer={onAssessmentAnswer}/>
          <LearningMilestones skills={skillStats} profile={profile}/>
          <div className="grid gap-4 lg:grid-cols-2 lg:gap-5">
            <section className="rounded-2xl border border-white/10 bg-[#261F38] p-4 sm:p-5">
              <h3 className="text-base font-semibold text-[#F6F1FF]">Dominio por habilidad</h3>
              <div className="mt-3.5 space-y-3">
                <StudyPlan skillStats={skillStats} reviewQueue={reviewQueue} onStart={onStartTraining}/>
                {skillStats.map((s) => (
                  <div key={s.skill}>
                    <div className="flex justify-between text-xs">
                      <span className="text-[#F6F1FF]">{SKILL_LABELS[s.skill]}</span>
                      <span className="font-mono tabular-nums text-[#B8ADCA]">
                        {s.masteryScore}% · {s.evidence?Object.keys(s.evidence).length+" posiciones":s.attempts?s.correct+"/"+s.attempts+" (histórico)":"sin evidencia"}
                      </span>
                    </div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#120F1D]">
                      <div
                        className="h-full rounded-full transition-all duration-300"
                        style={{
                          width: `${s.masteryScore}%`,
                          backgroundColor:
                            s.masteryScore >= 70
                              ? '#35C98A'
                              : s.masteryScore >= 40
                                ? '#D4B4FF'
                                : '#9771D3',
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>

            <section className="rounded-2xl border border-white/10 bg-[#261F38] p-4 sm:p-5">
              <h3 className="text-base font-semibold text-[#F6F1FF]">Misiones</h3>
              <div className="mt-3 space-y-2.5">
                {[...missions.daily, ...missions.weekly].map((m) => (
                  <div key={m.id} className="rounded-xl bg-[#1C172C] p-3">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="font-medium text-[#F6F1FF]">{m.title}</span>
                      <span
                        className={`font-mono tabular-nums ${
                          m.completed ? 'text-[#35C98A]' : 'text-[#D4B4FF]'
                        }`}
                      >
                        {m.progress}/{m.target}
                      </span>
                    </div>
                    <p className="mt-0.5 text-xs text-[#B8ADCA]">{m.description}</p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: Colección (Board Themes + Achievements) */}
      {activeTab === 'coleccion' && (
        <div className="space-y-4 sm:space-y-5">
          <section className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#261F38] p-4 sm:p-5">
            <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
              <h3 className="text-base font-semibold text-[#F6F1FF]">Temas de tablero</h3>
              <span className="font-mono text-xs tabular-nums text-[#CCADFF]">
                {profile.crystals} cristales disponibles
              </span>
            </div>
            <div className="mt-4 grid min-w-0 grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
              {BOARD_THEMES.map((theme) => {
                const unlocked = profile.settings.unlockedThemeIds.includes(theme.id);
                const active = profile.settings.boardThemeId === theme.id;
                return (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => onUnlockOrSelectTheme(theme.id)}
                    className={`min-w-0 overflow-hidden rounded-xl border p-3 text-left transition duration-150 sm:p-3.5 sm:hover:-translate-y-0.5 ${
                      active
                        ? 'border-[#D4B4FF] bg-[#D4B4FF]/10'
                        : 'border-white/10 bg-[#1C172C] hover:border-white/25'
                    }`}
                  >
                    <div className="mb-2 grid h-10 w-full grid-cols-4 overflow-hidden rounded-lg border border-white/10 sm:mb-2.5 sm:h-12">
                      {[0, 1, 2, 3].map((i) => (
                        <div
                          key={i}
                          style={{
                            backgroundColor: i % 2 === 0 ? theme.lightSquare : theme.darkSquare,
                          }}
                        />
                      ))}
                    </div>
                    <div className="truncate text-sm font-semibold text-[#F6F1FF]">{theme.name}</div>
                    <div className="mt-0.5 text-[11px] text-[#B8ADCA] sm:text-xs">
                      {active ? (
                        <span className="text-[#35C98A]">Activo</span>
                      ) : unlocked ? (
                        'Usar tema'
                      ) : (
                        <span className="inline-flex items-center gap-1 tabular-nums text-[#CCADFF]">
                          <Lock className="h-3 w-3 shrink-0" /> {theme.costCrystals} cristales
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="rounded-2xl border border-white/10 bg-[#261F38] p-4 sm:p-5">
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="text-base font-semibold text-[#F6F1FF]">Logros</h3>
              <span className="font-mono text-xs tabular-nums text-[#B8ADCA]">
                {profile.unlockedAchievements.length}/{ACHIEVEMENTS.length}
              </span>
            </div>
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {ACHIEVEMENTS.map((a) => {
                const done = profile.unlockedAchievements.includes(a.id);
                return (
                  <div
                    key={a.id}
                    className={`flex items-start gap-3 rounded-xl border p-3 ${
                      done
                        ? 'border-[#35C98A]/35 bg-[#35C98A]/8'
                        : 'border-white/8 bg-[#1C172C] opacity-70'
                    }`}
                  >
                    <Award
                      className={`mt-0.5 h-5 w-5 shrink-0 ${
                        done ? 'text-[#35C98A]' : 'text-[#B8ADCA]'
                      }`}
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#F6F1FF]">{a.title}</div>
                      <div className="text-xs text-[#B8ADCA]">{a.description}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: Ajustes (Preferences, Backup, Storage, Puzzle Bank) */}
      {activeTab === 'ajustes' && (
        <div className="space-y-4 sm:space-y-5">
          <section className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#261F38] p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-base font-semibold text-[#F6F1FF]">Preferencias</h3>
              <PWAInstallButton />
            </div>

            <div className="mt-3.5 grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-2 sm:gap-2.5">
              {([
                ['soundEnabled', 'Sonidos del tablero'],
                ['hapticsEnabled', 'Vibración táctil'],
                ['animationsEnabled', 'Animaciones fluidas de piezas'],
                ['showCoordinates', 'Coordenadas visibles (a–h / 1–8)'],
                ['showLegalMoves', 'Mostrar casillas legales'],
              ] as const).map(([key, label]) => {
                const enabled = profile.settings[key];
                return (
                  <button
                    key={key}
                    type="button"
                    role="switch"
                    aria-checked={enabled}
                    onClick={() => onUpdateSettings({[key]: !enabled})}
                    className="flex min-h-[48px] min-w-0 items-center justify-between gap-3 rounded-xl bg-[#1C172C] px-3.5 text-left text-sm text-[#F6F1FF] transition hover:bg-[#1E2636]"
                  >
                    <span className="min-w-0 leading-snug">{label}</span>
                    <span
                      aria-hidden="true"
                      className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-150 ${
                        enabled ? 'bg-[#D4B4FF]' : 'bg-white/15'
                      }`}
                    >
                      <span
                        className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition-transform duration-150 ${
                          enabled ? 'translate-x-5' : 'translate-x-0'
                        }`}
                      />
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          <section className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#261F38] p-4 sm:p-5">
            <h3 className="text-base font-semibold text-[#F6F1FF]">Copia de seguridad</h3>
            <p className="mt-2 text-xs text-[#B8ADCA]">El progreso es local, incluso sin conexión. Puedes pedir al navegador que proteja los datos frente a la limpieza automática; conserva también una copia JSON.</p>
            <button onClick={async()=>{try{const allowed=await navigator.storage?.persist?.();setPersistMessage(allowed?'Almacenamiento persistente concedido por el navegador.':'El navegador no concedió almacenamiento persistente. Exporta una copia JSON periódicamente.');}catch{setPersistMessage('No se pudo solicitar persistencia. Exporta una copia JSON.');}}} className="mt-3 min-h-[44px] rounded-xl border border-[#35C98A]/30 bg-[#35C98A]/10 px-3 text-sm text-[#35C98A]">Proteger progreso local</button>
            {persistMessage&&<p role="status" className="mt-2 text-xs text-[#B8ADCA]">{persistMessage}</p>}
            <div className="mt-3 grid grid-cols-1 gap-2 sm:flex sm:flex-wrap">
              <button
                type="button"
                onClick={onExportBackup}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1C172C] px-4 text-xs font-semibold text-[#F6F1FF] hover:border-[#D4B4FF]/50"
              >
                <Download className="h-4 w-4 shrink-0 text-[#D4B4FF]" />
                Exportar copia JSON
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-white/15 bg-[#1C172C] px-4 text-xs font-semibold text-[#F6F1FF] hover:border-[#D4B4FF]/50"
              >
                <Upload className="h-4 w-4 shrink-0 text-[#35C98A]" />
                Importar copia JSON
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-red-500/30 bg-red-950/30 px-4 text-xs font-semibold text-red-200 hover:bg-red-950/50"
              >
                <Trash2 className="h-4 w-4 shrink-0" />
                Restablecer datos
              </button>
            </div>

            {backupMessage && (
              <p
                className={`mt-2 text-xs ${
                  backupMessage.ok ? 'text-[#35C98A]' : 'text-[#EF4444]'
                }`}
              >
                {backupMessage.ok && <CheckCircle2 className="mr-1 inline h-3.5 w-3.5" />}
                {backupMessage.text}
              </p>
            )}
          </section>

          <section className="min-w-0 overflow-hidden rounded-2xl border border-white/10 bg-[#261F38] p-4 sm:p-5">
            <h3 className="text-base font-semibold text-[#F6F1FF]">
              Dispositivo y banco de problemas
            </h3>
            <div className="mt-3.5 grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0 overflow-hidden rounded-xl border border-white/8 bg-[#1C172C] p-4">
                <div className="flex items-center gap-2 text-sm font-medium text-[#F6F1FF]">
                  <HardDrive className="h-4 w-4 shrink-0 text-[#D4B4FF]" />
                  Espacio usado
                </div>
                {storageInfo.usageMb !== null && storageInfo.quotaMb !== null ? (
                  <div className="mt-2.5">
                    <div className="flex flex-wrap justify-between gap-x-2 font-mono text-xs tabular-nums text-[#B8ADCA]">
                      <span className="text-[#F6F1FF]">{storageInfo.usageMb} MB usados</span>
                      <span>{storageInfo.quotaMb} MB disponibles</span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#120F1D]">
                      <div
                        className="h-full rounded-full bg-[#D4B4FF]"
                        style={{width: `${storagePct}%`}}
                      />
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs leading-relaxed text-[#B8ADCA]">
                    Tus datos permanecen guardados de forma local en este dispositivo.
                  </p>
                )}
                <p className="mt-2.5 text-xs text-[#B8ADCA]">
                  {storageInfo.online ? 'Con conexión' : 'Sin conexión'} · Modo sin conexión:{' '}
                  {storageInfo.swActive ? 'Listo' : 'En preparación'}
                </p>
              </div>

              <div className="min-w-0 overflow-hidden rounded-xl border border-white/8 bg-[#1C172C] p-4">
                <div className="flex items-center gap-2 text-sm font-medium text-[#F6F1FF]">
                  <Cpu className="h-4 w-4 shrink-0 text-[#35C98A]" />
                  Banco de problemas
                </div>
                <p className="mt-2 break-words text-xs leading-relaxed text-[#B8ADCA]">
                  Problemas activos:{' '}
                  <span className="font-mono text-[#F6F1FF]">{ACADEMY_PUZZLES.length}</span> de la
                  Academia
                  {externalPuzzleCount > 0 && (
                    <>
                      {' '}
                      + <span className="font-mono text-[#35C98A]">{externalPuzzleCount}</span>{' '}
                      externos (incluye el banco Lichess incorporado)
                    </>
                  )}
                  .
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => lichessInputRef.current?.click()}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-white/15 bg-[#261F38] px-3 text-xs font-medium text-[#F6F1FF] hover:border-[#D4B4FF]/50"
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0 text-[#D4B4FF]" />
                    Importar JSON
                  </button>
                  {importedPuzzleCount > 0 && (
                    <button
                      type="button"
                      onClick={async() => {
                        await onImportExternalPuzzles([]);
                        setLichessNotice({ok: true, text: 'Importaciones personales retiradas. Los problemas Lichess incluidos se conservan.'});
                      }}
                      className="inline-flex min-h-[38px] items-center rounded-lg border border-white/10 px-3 text-xs text-[#B8ADCA] hover:text-white"
                    >
                      Quitar importados
                    </button>
                  )}
                  <input
                    ref={lichessInputRef}
                    type="file"
                    accept="application/json"
                    onChange={handleImportLichess}
                    className="hidden"
                  />
                </div>
                {lichessNotice && (
                  <p
                    className={`mt-2 text-xs ${
                      lichessNotice.ok ? 'text-[#35C98A]' : 'text-[#EF4444]'
                    }`}
                  >
                    {lichessNotice.text}
                  </p>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      {confirmReset && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
          <div className="w-full max-w-sm rounded-2xl border border-red-500/40 bg-[#261F38] p-5">
            <h4 className="text-lg font-bold text-[#F6F1FF]">¿Restablecer todo el progreso?</h4>
            <p className="mt-2 text-sm text-[#B8ADCA]">
              Esta acción borrará tus lecciones completadas, partidas, rachas y repasos en este
              dispositivo. Te recomendamos exportar una copia JSON primero.
            </p>
            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={async () => {
                  await onResetAll();
                  setConfirmReset(false);
                }}
                className="min-h-[44px] flex-1 rounded-xl bg-red-600 text-sm font-semibold text-white"
              >
                Sí, borrar todo
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="min-h-[44px] flex-1 rounded-xl border border-white/15 text-sm text-[#F6F1FF]"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
