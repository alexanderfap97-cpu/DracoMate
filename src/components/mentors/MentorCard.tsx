import React from 'react';
import {AlertTriangle, CheckCircle2, HelpCircle, Sparkles} from 'lucide-react';
import type {MentorId, MentorMood} from '../../types/index.ts';
import {MENTORS} from './mentorData.ts';

interface MentorCardProps {
  mentorId: MentorId;
  mood?: MentorMood;
  message: string;
  principle?: string;
  compact?: boolean;
}

const MOOD_META: Record<MentorMood, {label: string; colorClass: string; icon: React.ReactNode}> = {
  neutral: {
    label: 'Guía',
    colorClass: 'text-[#D4AF37]',
    icon: <HelpCircle className="h-3.5 w-3.5" />,
  },
  thinking: {
    label: 'Observa',
    colorClass: 'text-[#B497EE]',
    icon: <HelpCircle className="h-3.5 w-3.5" />,
  },
  happy: {
    label: 'Acierto',
    colorClass: 'text-[#35C98A]',
    icon: <CheckCircle2 className="h-3.5 w-3.5" />,
  },
  proud: {
    label: 'Maestría',
    colorClass: 'text-[#35C98A]',
    icon: <Sparkles className="h-3.5 w-3.5" />,
  },
  warning: {
    label: 'Revisa',
    colorClass: 'text-[#EF4444]',
    icon: <AlertTriangle className="h-3.5 w-3.5" />,
  },
};

export const MentorCard: React.FC<MentorCardProps> = ({
  mentorId,
  mood = 'neutral',
  message,
  principle,
  compact = false,
}) => {
  const mentor = MENTORS[mentorId];
  const meta = MOOD_META[mood];

  return (
    <div
      className={`rounded-xl border border-white/10 bg-[#1B2332] ${
        compact ? 'p-2.5' : 'p-4'
      }`}
    >
      <div className={`flex items-start ${compact ? 'gap-2.5' : 'gap-3'}`}>
        <div
          className={`relative shrink-0 overflow-hidden rounded-lg border border-white/15 bg-[#10141D] ${
            compact ? 'h-9 w-9' : 'h-14 w-14 rounded-xl'
          }`}
        >
          <img
            src={mentor.portraitUrl}
            alt={`Retrato de ${mentor.name}`}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
            <span className={`${compact ? 'text-xs' : 'text-sm'} font-semibold text-[#E6EBF5]`}>
              {mentor.name}
            </span>
            <span className="text-xs text-[#98A4BA]" aria-hidden="true">
              ·
            </span>
            <span
              className={`inline-flex items-center gap-1 ${
                compact ? 'text-[11px]' : 'text-xs'
              } font-medium ${meta.colorClass}`}
            >
              {meta.icon}
              {meta.label}
            </span>
          </div>
          <p
            className={`${
              compact
                ? 'mt-0.5 text-[13px] leading-snug'
                : 'mt-1 text-sm leading-relaxed'
            } text-[#E6EBF5]/95`}
          >
            {message}
          </p>
          {principle && (
            <p
              className={`${
                compact
                  ? 'mt-1.5 border-t border-white/8 pt-1.5 text-[11px] leading-snug'
                  : 'mt-2 border-t border-white/8 pt-2 text-xs'
              } text-[#D4AF37]`}
            >
              Principio: <span className="text-[#E6EBF5]/85">{principle}</span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
