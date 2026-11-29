import React from 'react';

export const AVATAR_LIST = [
  { id: 'king', label: 'Royal King', bg: 'linear-gradient(135deg,#ffd54f,#e65100)', skin: '#f5cba7', hair: '#3e2723', accent: '#ffd700', type: 'crown' },
  { id: 'queen', label: 'Queen Star', bg: 'linear-gradient(135deg,#f48fb1,#880e4f)', skin: '#fad7a0', hair: '#4a235a', accent: '#ff80ab', type: 'tiara' },
  { id: 'ninja', label: 'Shadow Ace', bg: 'linear-gradient(135deg,#4fc3f7,#0d47a1)', skin: '#f5cba7', hair: '#1a237e', accent: '#00e5ff', type: 'visor' },
  { id: 'tiger', label: 'Bengal Hero', bg: 'linear-gradient(135deg,#ffb74d,#bf360c)', skin: '#edbb99', hair: '#212121', accent: '#ff9100', type: 'headband' },
  { id: 'gem', label: 'Diamond Pro', bg: 'linear-gradient(135deg,#b388ff,#4a148c)', skin: '#fce4ec', hair: '#311b92', accent: '#ea80fc', type: 'glasses' },
  { id: 'emerald', label: 'Emerald Knight', bg: 'linear-gradient(135deg,#69f0ae,#1b5e20)', skin: '#e6b89c', hair: '#1b5e20', accent: '#00e676', type: 'cap' },
  { id: 'crimson', label: 'Crimson Boss', bg: 'linear-gradient(135deg,#ff8a80,#b71c1c)', skin: '#f5cba7', hair: '#263238', accent: '#ff5252', type: 'shades' },
  { id: 'gold', label: 'Golden Champ', bg: 'linear-gradient(135deg,#ffe57f,#ff8f00)', skin: '#d4a373', hair: '#1c1c1c', accent: '#fff176', type: 'headphones' }
];

// Legacy emoji-to-avatar-id mapping so existing DB records render clean portraits
const LEGACY_MAP = {
  '👑': 'king',
  '👩': 'queen',
  '🌸': 'queen',
  '⚡': 'ninja',
  '🚀': 'ninja',
  '🐯': 'tiger',
  '🦁': 'tiger',
  '💎': 'gem',
  '🌻': 'emerald',
  '🌿': 'emerald',
  '👨': 'crimson',
  '🎯': 'crimson',
  '🌟': 'gold',
  '👤': 'king',
  '💙': 'ninja'
};

export function resolveAvatarId(avatar) {
  if (!avatar) return 'king';
  if (AVATAR_LIST.some(a => a.id === avatar)) return avatar;
  if (LEGACY_MAP[avatar]) return LEGACY_MAP[avatar];
  return 'king';
}

export function AvatarPortrait({ avatar, pictureUrl, name, size = '100%' }) {
  const [imgFailed, setImgFailed] = React.useState(false);

  if (pictureUrl && !imgFailed) {
    return (
      <img
        src={pictureUrl}
        alt={name || 'Avatar'}
        onError={() => setImgFailed(true)}
        style={{ width: size, height: size, borderRadius: '50%', objectFit: 'cover', display: 'block' }}
      />
    );
  }

  const resolvedId = resolveAvatarId(avatar);
  const spec = AVATAR_LIST.find(a => a.id === resolvedId) || AVATAR_LIST[0];

  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      style={{ borderRadius: '50%', display: 'block', background: spec.bg }}
      aria-label={spec.label}
    >
      <defs>
        <linearGradient id={`bg-${spec.id}`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
          <stop offset="100%" stopColor="rgba(0,0,0,0.25)" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="32" fill={`url(#bg-${spec.id})`} />
      {/* Shoulders / Jersey */}
      <path d="M12 64 C14 48, 50 48, 52 64 Z" fill={spec.hair} />
      <path d="M24 49 L32 57 L40 49" fill="none" stroke={spec.accent} strokeWidth="2.5" strokeLinecap="round" />
      {/* Neck & Head */}
      <rect x="27" y="38" width="10" height="10" rx="4" fill={spec.skin} />
      <circle cx="32" cy="30" r="14" fill={spec.skin} />
      {/* Hair */}
      <path d="M18 28 C18 16, 46 16, 46 28 C44 21, 20 21, 18 28 Z" fill={spec.hair} />
      {/* Eyes */}
      <circle cx="27" cy="30" r="2" fill="#1a1a1a" />
      <circle cx="37" cy="30" r="2" fill="#1a1a1a" />
      <circle cx="27.6" cy="29.3" r="0.6" fill="#fff" />
      <circle cx="37.6" cy="29.3" r="0.6" fill="#fff" />
      {/* Smile */}
      <path d="M27 36 Q32 40 37 36" fill="none" stroke="#8d4b3e" strokeWidth="2" strokeLinecap="round" />

      {/* Accessories */}
      {spec.type === 'crown' && (
        <path d="M21 19 L20 10 L27 15 L32 8 L37 15 L44 10 L43 19 Z" fill="#ffd700" stroke="#fff8e1" strokeWidth="1.2" />
      )}
      {spec.type === 'tiara' && (
        <path d="M22 19 Q32 10 42 19 Z" fill="#ff80ab" stroke="#fff" strokeWidth="1.2" />
      )}
      {spec.type === 'shades' && (
        <g>
          <rect x="21" y="27" width="9.5" height="6" rx="2" fill="#111" stroke="#ffd700" strokeWidth="1" />
          <rect x="33.5" y="27" width="9.5" height="6" rx="2" fill="#111" stroke="#ffd700" strokeWidth="1" />
          <line x1="30.5" y1="29.5" x2="33.5" y2="29.5" stroke="#ffd700" strokeWidth="1.2" />
        </g>
      )}
      {spec.type === 'glasses' && (
        <g>
          <circle cx="27" cy="30" r="4.5" fill="rgba(255,255,255,0.18)" stroke="#ea80fc" strokeWidth="1.5" />
          <circle cx="37" cy="30" r="4.5" fill="rgba(255,255,255,0.18)" stroke="#ea80fc" strokeWidth="1.5" />
          <line x1="31.5" y1="30" x2="32.5" y2="30" stroke="#ea80fc" strokeWidth="1.5" />
        </g>
      )}
      {spec.type === 'visor' && (
        <rect x="20" y="26.5" width="24" height="6" rx="3" fill="rgba(0,229,255,0.75)" stroke="#fff" strokeWidth="1" />
      )}
      {spec.type === 'headband' && (
        <rect x="18" y="21" width="28" height="4" rx="2" fill="#ff5722" />
      )}
      {spec.type === 'cap' && (
        <path d="M18 23 C18 14, 46 14, 46 23 L50 25 L18 24 Z" fill="#00e676" />
      )}
      {spec.type === 'headphones' && (
        <g>
          <path d="M17 30 C17 15, 47 15, 47 30" fill="none" stroke="#ffd54f" strokeWidth="3" />
          <rect x="14" y="26" width="4.5" height="9" rx="2" fill="#ff8f00" />
          <rect x="45.5" y="26" width="4.5" height="9" rx="2" fill="#ff8f00" />
        </g>
      )}
    </svg>
  );
}

const FLAG_MAP = {
  IN: { code: 'IN', bands: ['#ff9933', '#ffffff', '#138808'], dot: '#000080' },
  '🇮🇳': { code: 'IN', bands: ['#ff9933', '#ffffff', '#138808'], dot: '#000080' },
  US: { code: 'US', bands: ['#b22234', '#ffffff', '#b22234'], corner: '#3c3b6e' },
  '🇺🇸': { code: 'US', bands: ['#b22234', '#ffffff', '#b22234'], corner: '#3c3b6e' },
  GB: { code: 'GB', bands: ['#012169', '#ffffff', '#c8102e'], cross: true },
  '🇬🇧': { code: 'GB', bands: ['#012169', '#ffffff', '#c8102e'], cross: true },
  AU: { code: 'AU', bands: ['#00008b', '#00008b', '#00008b'], corner: '#c8102e' },
  '🇦🇺': { code: 'AU', bands: ['#00008b', '#00008b', '#00008b'], corner: '#c8102e' },
  CA: { code: 'CA', bands: ['#ff0000', '#ffffff', '#ff0000'], vertical: true },
  '🇨🇦': { code: 'CA', bands: ['#ff0000', '#ffffff', '#ff0000'], vertical: true }
};

export function FlagIcon({ flag = 'IN', width = 16, height = 11 }) {
  const f = FLAG_MAP[flag] || FLAG_MAP.IN;
  return (
    <svg
      viewBox="0 0 24 16"
      width={width}
      height={height}
      style={{ borderRadius: 2, flexShrink: 0, boxShadow: '0 0 0 0.7px rgba(255,255,255,0.4)' }}
      aria-label={f.code}
    >
      {f.vertical ? (
        <>
          <rect x="0" y="0" width="6" height="16" fill={f.bands[0]} />
          <rect x="6" y="0" width="12" height="16" fill={f.bands[1]} />
          <rect x="18" y="0" width="6" height="16" fill={f.bands[2]} />
          <circle cx="12" cy="8" r="3" fill="#ff0000" />
        </>
      ) : (
        <>
          <rect x="0" y="0" width="24" height="5.4" fill={f.bands[0]} />
          <rect x="0" y="5.3" width="24" height="5.4" fill={f.bands[1]} />
          <rect x="0" y="10.6" width="24" height="5.4" fill={f.bands[2]} />
          {f.dot && <circle cx="12" cy="8" r="2" fill={f.dot} />}
          {f.corner && <rect x="0" y="0" width="11" height="8" fill={f.corner} />}
          {f.cross && (
            <g>
              <rect x="0" y="0" width="24" height="16" fill="#012169" />
              <line x1="0" y1="0" x2="24" y2="16" stroke="#fff" strokeWidth="2.5" />
              <line x1="24" y1="0" x2="0" y2="16" stroke="#fff" strokeWidth="2.5" />
              <rect x="10" y="0" width="4" height="16" fill="#c8102e" />
              <rect x="0" y="6" width="24" height="4" fill="#c8102e" />
            </g>
          )}
        </>
      )}
    </svg>
  );
}

export function CoinSvg({ size = 15 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} style={{ flexShrink: 0 }}>
      <defs>
        <radialGradient id="coinGold" cx="35%" cy="30%">
          <stop offset="0%" stopColor="#fff59d" />
          <stop offset="55%" stopColor="#ffb300" />
          <stop offset="100%" stopColor="#e65100" />
        </radialGradient>
      </defs>
      <circle cx="12" cy="12" r="10.5" fill="url(#coinGold)" stroke="#fff8e1" strokeWidth="1.4" />
      <circle cx="12" cy="12" r="7" fill="none" stroke="#8d4e00" strokeWidth="1.2" opacity="0.55" />
      <text x="12" y="15.5" textAnchor="middle" fontSize="10" fontWeight="900" fill="#5d2900">$</text>
    </svg>
  );
}

export function GemSvg({ size = 15 }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} style={{ flexShrink: 0 }}>
      <defs>
        <linearGradient id="gemBlue" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#80d8ff" />
          <stop offset="50%" stopColor="#00b0ff" />
          <stop offset="100%" stopColor="#1a237e" />
        </linearGradient>
      </defs>
      <polygon points="6,4 18,4 22,10 12,21 2,10" fill="url(#gemBlue)" stroke="#e1f5fe" strokeWidth="1.3" />
      <polyline points="2,10 22,10" fill="none" stroke="#e1f5fe" strokeWidth="1" opacity="0.8" />
      <polyline points="6,4 9,10 12,21 15,10 18,4" fill="none" stroke="#e1f5fe" strokeWidth="1" opacity="0.65" />
    </svg>
  );
}
