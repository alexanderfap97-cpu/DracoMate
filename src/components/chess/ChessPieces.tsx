import React from 'react';
import type {PieceColor, PieceType} from '../../types/index.ts';

interface PieceProps {
  type: PieceType;
  color: PieceColor;
  className?: string;
}

/**
 * Original Staunton-inspired vector chess pieces optimized for high contrast
 * on dark obsidian and warm stone boards. Works fully offline with zero assets.
 */
export const ChessPiece: React.FC<PieceProps> = ({type, color, className = 'w-full h-full'}) => {
  const fill = color === 'w' ? '#F4F0E6' : '#1E222B';
  const stroke = color === 'w' ? '#1B1F27' : '#D4CBB8';
  const detail = color === 'w' ? '#2A303C' : '#9E937C';
  const shade = color === 'w' ? '#DCD4C0' : '#11141B';

  return (
    <svg
      viewBox="0 0 45 45"
      className={className}
      aria-hidden="true"
      focusable="false"
      style={{
        filter:
          color === 'w'
            ? 'drop-shadow(0 1.5px 1.5px rgba(0,0,0,0.45))'
            : 'drop-shadow(0 1.5px 2px rgba(0,0,0,0.55))',
      }}
    >
      {type === 'p' && (
        <g stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M22.5 9c-2.21 0-4 1.79-4 4 0 .89.29 1.71.78 2.38C17.33 16.5 16 18.59 16 21c0 2.03.94 3.84 2.41 5.03-3 1.06-7.41 5.55-7.41 13.47h23c0-7.92-4.41-12.41-7.41-13.47 1.47-1.19 2.41-3 2.41-5.03 0-2.41-1.33-4.5-3.28-5.62.49-.67.78-1.49.78-2.38 0-2.21-1.79-4-4-4z"
            fill={fill}
          />
          <path d="M13 36.5h19" stroke={detail} strokeWidth="1.4" />
        </g>
      )}

      {type === 'r' && (
        <g stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round">
          <path d="M9 39h27v-3H9v3zM12.5 32l1.5-2.5h17l1.5 2.5h-20zM12 36v-4h21v4H12z" fill={shade} />
          <path d="M14 29.5v-13h17v13H14z" fill={fill} />
          <path d="M14 16.5L11 14h23l-3 2.5H14zM11 14V9h4v2h5V9h5v2h5V9h4v5H11z" fill={fill} />
          <path d="M12 35.5h21M13 31.5h19M14 29.5h17M14 16.5h17M11 14h23" fill="none" stroke={detail} strokeWidth="1.2" />
        </g>
      )}

      {type === 'n' && (
        <g stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M22 10c10.5 1 16.5 8 16 29H15c0-9 10-6.5 8-21"
            fill={fill}
          />
          <path
            d="M24 18c.38 2.91-5.55 7.37-8 9-3 2-2.82 4.34-5 4-1.04-.94 1.41-3.04 0-3-1 0 .19 1.23-1 2-1 0-4 1-4-4 0-2 6-12 6-12s1.89-1.9 2-3.5c-.73-.99-.5-2-.5-3 1-1 3 2.5 3 2.5h2s.78-1.99 2.5-3c1 0 1 3 1 3"
            fill={fill}
          />
          <circle cx="15" cy="14.5" r="1.2" fill={detail} stroke="none" />
          <path d="M9.5 25.5c-.3.8-.8 1.2-1.3 1.4" fill="none" stroke={detail} strokeWidth="1.4" />
          <path d="M24.55 10.4l-.45 1.45.5.15c3.15 1 5.65 2.49 7.9 6.75S35.75 29.06 35.25 39l-.05.5h2.25l.05-.5c.5-10.06-.88-16.85-3.25-21.34-2.37-4.49-5.79-6.64-9.19-7.16l-.51-.1z" fill={detail} stroke="none" />
          <path d="M12 39h27" stroke={stroke} strokeWidth="1.6" />
        </g>
      )}

      {type === 'b' && (
        <g stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round">
          <path
            d="M9 36c3.39-.97 10.11.43 13.5-2 3.39 2.43 10.11 1.03 13.5 2 0 0 1.65.54 3 2-.68.97-1.65.99-3 .5-3.39-.97-10.11.46-13.5-1-3.39 1.46-10.11.03-13.5 1-1.35.49-2.32.47-3-.5 1.35-1.94 3-2 3-2z"
            fill={shade}
          />
          <path
            d="M15 32c2.5 2.5 12.5 2.5 15 0 .5-1.5 0-2 0-2 0-2.5-2.5-4-2.5-4 5.5-1.5 6-11.5-5-15.5-11 4-10.5 14-5 15.5 0 0-2.5 1.5-2.5 4 0 0-.5.5 0 2z"
            fill={fill}
          />
          <circle cx="22.5" cy="8" r="2.5" fill={fill} />
          <path d="M17.5 26h10M15 30h15M22.5 15.5v5M20 18h5" fill="none" stroke={detail} strokeWidth="1.5" />
        </g>
      )}

      {type === 'q' && (
        <g stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round">
          <circle cx="6" cy="12" r="2.2" fill={fill} />
          <circle cx="14" cy="9" r="2.2" fill={fill} />
          <circle cx="22.5" cy="8" r="2.2" fill={fill} />
          <circle cx="31" cy="9" r="2.2" fill={fill} />
          <circle cx="39" cy="12" r="2.2" fill={fill} />
          <path
            d="M9 26c8.5-1.5 21-1.5 27 0l2.5-12.5L31 25l-.3-14.1-5.2 13.6-3-14.5-3 14.5-5.2-13.6L14 25 6.5 13.5 9 26z"
            fill={fill}
          />
          <path
            d="M9 26c0 2 1.5 2 2.5 4 1 1.5 1 1 .5 3.5-1.5 1-1.5 2.5-1.5 2.5-1.5 1.5.5 2.5.5 2.5 6.5 1 16.5 1 23 0 0 0 1.5-1 0-2.5 0 0 .5-1.5-1-2.5-.5-2.5-.5-2 .5-3.5 1-2 2.5-2 2.5-4-8.5-1.5-18.5-1.5-27 0z"
            fill={shade}
          />
          <path d="M11.5 30c3.5-1 18.5-1 22 0M12 33.5c6-1 15-1 21 0" fill="none" stroke={detail} strokeWidth="1.4" />
        </g>
      )}

      {type === 'k' && (
        <g stroke={stroke} strokeWidth="1.75" strokeLinejoin="round" strokeLinecap="round">
          <path d="M22.5 11.63V6M20 8h5" fill="none" stroke={stroke} strokeWidth="2" />
          <path
            d="M22.5 25s4.5-7.5 3-10.5c0 0-1-2.5-3-2.5s-3 2.5-3 2.5c-1.5 3 3 10.5 3 10.5"
            fill={fill}
          />
          <path
            d="M11.5 37c5.5 3.5 15.5 3.5 21 0v-7s9-4.5 6-10.5c-4-6.5-13.5-3.5-16 4V27v-3.5c-3.5-7.5-13-10.5-16-4-3 6 5 10 5 10V37z"
            fill={fill}
          />
          <path
            d="M11.5 30c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0m-21 3.5c5.5-3 15.5-3 21 0"
            fill="none"
            stroke={detail}
            strokeWidth="1.35"
          />
        </g>
      )}
    </svg>
  );
};
