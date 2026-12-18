import type {MentorId, MentorProfile} from '../../types/index.ts';

export const MENTORS: Record<MentorId, MentorProfile> = {
  varkhan: {
    id: 'varkhan',
    name: 'Varkhan',
    title: 'Estratega de la Guardia',
    personality: 'Veterano, disciplinado y directo. Exige rigor antes de mover.',
    specialties: [
      'Principios de apertura',
      'Evaluación de amenazas',
      'Estrategia y medio juego',
      'Defensa y análisis',
    ],
    accentColor: '#D4AF37',
    portraitUrl: '/src/assets/images/mentor_varkhan_1797614811981.jpg',
    greetings: [
      'Observa todo el tablero antes de tocar una sola pieza.',
      'En cada turno pregunta primero: ¿qué amenaza mi rival?',
      'La paciencia vence a la prisa. Evalúa tus jugadas candidatas.',
    ],
    praiseLines: [
      'Cálculo limpio. Así piensa un verdadero jinete.',
      'Buena disciplina: detectaste la clave de la posición.',
      'Decisión sólida. Cada pieza cumple ahora un propósito.',
    ],
    mistakeLines: [
      'Frena un instante. Antes de responder, revisa qué deja expuesto ese movimiento.',
      'No castigues una ilusión; comprueba primero los jaques y capturas del rival.',
      'Ese plan pierde fuerza ante la respuesta directa. Busca una opción más firme.',
    ],
    hintLeadIns: [
      'Mira el tablero con calma:',
      'Un estratega se fijaría en esto:',
      'Recuerda el principio:',
    ],
  },
  aelyra: {
    id: 'aelyra',
    name: 'Aelyra',
    title: 'Maestra del Vuelo',
    personality: 'Curiosa, paciente, optimista y cercana. Celebra cada descubrimiento.',
    specialties: [
      'Fundamentos del tablero',
      'Tácticas y combinaciones',
      'Patrones de jaque mate',
      'Finales y repaso de errores',
    ],
    accentColor: '#7853BA',
    portraitUrl: '/src/assets/images/mentor_aelyra_1797614810822.jpg',
    greetings: [
      '¡Qué bien verte de nuevo! Cada posición es un pequeño acertijo.',
      'Tómate tu tiempo; equivocarse es cómo entrenamos el ojo.',
      'Despertemos tu visión táctica una casilla a la vez.',
    ],
    praiseLines: [
      '¡Excelente ojo! Viste el patrón con mucha claridad.',
      '¡Muy bien resuelto! Tu visión del tablero está creciendo.',
      '¡Así se hace! Ese movimiento encaja como una runa exacta.',
    ],
    mistakeLines: [
      'Buen intento, pero el rival tiene una respuesta molesta. ¡Probemos otra mirada!',
      'Casi lo tienes. Fíjate qué casillas quedaron desprotegidas.',
      'No pasa nada: este error enseña mucho más que un acierto rápido.',
    ],
    hintLeadIns: [
      'Te dejo una pista suave:',
      'Prueba a observar esta idea:',
      '¿Qué te parece si miras aquí?',
    ],
  },
};

export function pickMentorLine(
  mentorId: MentorId,
  bucket: 'greetings' | 'praiseLines' | 'mistakeLines' | 'hintLeadIns',
  seed?: number,
): string {
  const lines = MENTORS[mentorId][bucket];
  if (seed !== undefined) {
    return lines[Math.abs(seed) % lines.length];
  }
  return lines[Math.floor(Math.random() * lines.length)];
}
