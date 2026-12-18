import React, {useState} from 'react';
import type {BotProfile} from '../../types/index.ts';

interface BotAvatarProps {
  bot: BotProfile;
  size?: 'sm' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<BotAvatarProps['size']>, string> = {
  sm: 'h-10 w-10 rounded-lg',
  md: 'h-12 w-12 rounded-xl',
  lg: 'h-16 w-16 rounded-xl',
};

/** Renders the bot's illustrated portrait, with bespoke heraldic SVG crests for secondary slots. */
export const BotAvatar: React.FC<BotAvatarProps> = ({bot, size = 'md'}) => {
  const [imgFailed, setImgFailed] = useState(false);

  if (bot.portraitUrl && !imgFailed) {
    return (
      <img
        src={bot.portraitUrl}
        alt={`Retrato de ${bot.name}`}
        referrerPolicy="no-referrer"
        onError={() => setImgFailed(true)}
        className={`${SIZE_CLASSES[size]} shrink-0 object-cover border border-white/15 bg-[#10141D]`}
      />
    );
  }

  // Bespoke heraldic SVG emblem for Tizne (shield & ash flame) and Orin (dawn bastion)
  const isOrin = bot.id === 'orion';
  return (
    <div
      aria-label={`Emblema de ${bot.name}`}
      className={`${SIZE_CLASSES[size]} relative flex shrink-0 items-center justify-center overflow-hidden border border-white/15`}
      style={{
        background: `radial-gradient(circle at 30% 25%, ${bot.accentColor}38, #10141D 78%)`,
      }}
    >
      <svg viewBox="0 0 48 48" className="h-[72%] w-[72%]" aria-hidden="true">
        {isOrin ? (
          <>
            <path
              d="M24 6L38 14V26C38 33.5 31.8 39.6 24 42C16.2 39.6 10 33.5 10 26V14L24 6Z"
              fill="#151B27"
              stroke={bot.accentColor}
              strokeWidth="2.2"
            />
            <path
              d="M17 30H31V22L28 24V20H24V24L20 20V24L17 22V30Z"
              fill={bot.accentColor}
            />
            <circle cx="24" cy="14" r="3" fill="#E6EBF5" fillOpacity="0.9" />
          </>
        ) : (
          <>
            <path
              d="M24 6L38 13V25C38 32.8 31.7 39.4 24 42C16.3 39.4 10 32.8 10 25V13L24 6Z"
              fill="#151B27"
              stroke={bot.accentColor}
              strokeWidth="2.2"
            />
            <path
              d="M24 13C27.5 18 31 20.5 31 25.5C31 29.6 27.9 33 24 33C20.1 33 17 29.6 17 25.5C17 22.8 18.6 20.4 20.5 18.8C20.3 21.1 21.5 22.2 22.4 22.5C22 19 22.8 15.8 24 13Z"
              fill={bot.accentColor}
            />
          </>
        )}
      </svg>
    </div>
  );
};
