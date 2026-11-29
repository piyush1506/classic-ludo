import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import { sounds } from '../utils/audio';

export default function LobbyScreen() {
  const {
    user,
    onlineStats,
    pingMs,
    hasUnreadNotify,
    setHasUnreadNotify,
    setActiveModal,
    ensureSocket,
    showToast
  } = useApp();

  const [soundOn, setSoundOn] = useState(sounds.soundEnabled);

  const handleToggleSound = () => {
    const next = !soundOn;
    sounds.setSoundEnabled(next);
    setSoundOn(next);
    if (next) sounds.playClick();
  };

  const getStatusLabel = () => {
    if (user.authProvider === 'google') {
      return <span style={{ color: '#4285F4' }}>🟢 Google Verified</span>;
    }
    if (user.authProvider === 'manual') {
      return <span style={{ color: '#00e676' }}>🟢 Member Account</span>;
    }
    return <span style={{ color: '#ffd700' }}>👤 Guest Player (Tap to Login)</span>;
  };

  return (
    <div id="lobby-screen" className="screen active">
      {/* Decorative Royal Background Swooshes & Watermarks */}
      <div className="royal-bg-swoosh" />
      <div className="royal-watermark wm-dice-1">🎲</div>
      <div className="royal-watermark wm-crown-1">👑</div>

      {/* Top Header Bar */}
      <header className="lobby-header">
        <div
          className="user-profile"
          id="btn-profile"
          onClick={() => {
            sounds.playClick();
            setActiveModal('auth');
          }}
        >
          <div className="avatar-ring">
            <div className="avatar-img-wrap">
              {user.pictureUrl ? (
                <img
                  src={user.pictureUrl}
                  alt="Avatar"
                  style={{ width: '100%', height: '100%', borderRadius: '50%', objectFit: 'cover' }}
                />
              ) : (
                user.avatar || '👑'
              )}
            </div>
            <span className="lvl-badge">{user.level || 1}</span>
          </div>
          <div className="user-meta">
            <div className="user-flag-row">
              <span className="status-dot-online" />
              <span className="flag-icon" id="user-flag">🇮🇳</span>
              <span className="user-name" id="lobby-username">{user.username}</span>
            </div>
            <span className="user-title">{getStatusLabel()}</span>
          </div>
        </div>

        <div className="header-right-tools">
          <div className="currency-group">
            <div className="currency-pill coin-pill">
              <span className="curr-icon">🪙</span>
              <span className="curr-val" id="user-coins">{(user.coins || 0).toLocaleString()}</span>
              <button
                className="add-curr-btn"
                title="Earn Free Coins"
                onClick={() => {
                  sounds.playClick();
                  setActiveModal('spin');
                }}
              >
                +
              </button>
            </div>
            <div className="currency-pill gem-pill">
              <span className="curr-icon">💎</span>
              <span className="curr-val" id="user-gems">{(user.gems || 0).toLocaleString()}</span>
              <button
                className="add-curr-btn"
                title="Earn Gems"
                onClick={() => {
                  sounds.playClick();
                  setActiveModal('spin');
                }}
              >
                +
              </button>
            </div>
          </div>

          <div className="header-action-icons">
            <button
              className="icon-btn-royal has-badge"
              id="btn-notify"
              aria-label="Notifications"
              onClick={() => {
                sounds.playClick();
                setHasUnreadNotify(false);
                setActiveModal('notify');
              }}
            >
              🔔
              {hasUnreadNotify && <span className="red-dot-badge" />}
            </button>
            <button
              className="icon-btn-royal"
              id="btn-gift"
              aria-label="Daily Gift"
              onClick={() => {
                sounds.playClick();
                setActiveModal('gift');
              }}
            >
              🎁
            </button>
            <button
              className="icon-btn-royal"
              id="btn-trophy"
              aria-label="Leaderboard"
              onClick={() => {
                sounds.playClick();
                setActiveModal('leaderboard');
              }}
            >
              🏆
            </button>
            <button
              className="icon-btn-royal"
              id="btn-settings"
              aria-label="Settings"
              onClick={() => {
                sounds.playClick();
                setActiveModal('settings');
              }}
            >
              ⚙️
            </button>
          </div>
        </div>
      </header>

      {/* Main Branding */}
      <div className="hero-brand">
        <div className="crown-icon-wrap">
          <svg className="royal-crown-svg" viewBox="0 0 80 50" width="64" height="40">
            <defs>
              <linearGradient id="crownGold" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#fff59d" />
                <stop offset="50%" stopColor="#ffc107" />
                <stop offset="100%" stopColor="#b26a00" />
              </linearGradient>
            </defs>
            <path
              d="M10 42 L5 14 L24 27 L40 6 L56 27 L75 14 L70 42 Z"
              fill="url(#crownGold)"
              stroke="#ffe082"
              strokeWidth="2"
              strokeLinejoin="round"
            />
            <circle cx="5" cy="12" r="4" fill="#fff59d" />
            <circle cx="40" cy="5" r="5" fill="#fff59d" />
            <circle cx="75" cy="12" r="4" fill="#fff59d" />
            <rect x="10" y="38" width="60" height="7" rx="3" fill="#ff8f00" stroke="#ffe082" strokeWidth="1" />
            <circle cx="40" cy="30" r="3.5" fill="#e53935" />
            <circle cx="24" cy="33" r="2.5" fill="#1e88e5" />
            <circle cx="56" cy="33" r="2.5" fill="#43a047" />
          </svg>
        </div>
        <div className="logo-wreath-row">
          <span className="laurel laurel-left">🌿</span>
          <h1 className="game-logo">
            LUDO <span className="logo-gold">KING</span>
          </h1>
          <span className="laurel laurel-right">🌿</span>
        </div>
        <div className="royal-ribbon-wrap">
          <span className="logo-tagline">THE ULTIMATE REALTIME BOARD GAME</span>
        </div>
        <div>
          <span className="online-live-pill">
            🟢 {onlineStats.onlineSockets} Online • {onlineStats.activeMatches} Matches
            {pingMs !== null ? ` • ${pingMs}ms` : ' • Connecting...'}
          </span>
        </div>
      </div>

      {/* Game Mode Cards Grid */}
      <div className="mode-grid">
        {/* 1. ONLINE MULTIPLAYER */}
        <button
          className="mode-card card-online featured-card"
          id="btn-mode-online"
          onClick={() => {
            sounds.playClick();
            ensureSocket();
            setActiveModal('online');
          }}
        >
          <div className="hot-ribbon">🔥 HOT</div>
          <div className="card-icon-circle">🌐</div>
          <div className="card-text">
            <h3>PLAY ONLINE</h3>
            <p>Realtime Matchmaking with Online Players</p>
          </div>
          <span className="card-play-tri">▶</span>
        </button>

        {/* 2. PASS N PLAY */}
        <button
          className="mode-card card-local"
          id="btn-mode-local"
          onClick={() => {
            sounds.playClick();
            setActiveModal('passplay');
          }}
        >
          <div className="card-icon-circle">👥</div>
          <div className="card-text">
            <h3>PASS N PLAY</h3>
            <p>2 to 4 Players on Same Device</p>
          </div>
          <span className="card-play-tri">▶</span>
        </button>

        {/* 3. MINI GAMES ROW */}
        <div className="mini-games-row">
          <button
            className="mini-card card-spin"
            id="btn-mode-spin"
            onClick={() => {
              sounds.playClick();
              setActiveModal('spin');
            }}
          >
            <span className="mini-icon">🎡</span>
            <span className="mini-label">Lucky Wheel</span>
          </button>
          <button
            className="mini-card card-seven"
            id="btn-mode-seven"
            onClick={() => {
              sounds.playClick();
              setActiveModal('seven');
            }}
          >
            <span className="mini-icon">🎲</span>
            <span className="mini-label">7 Up 7 Down</span>
          </button>
        </div>

        {/* Lobby Footer Pills */}
        <footer className="lobby-footer">
          <button className="footer-btn" id="btn-sound-toggle" onClick={handleToggleSound}>
            {soundOn ? '🔊 Sound: ON' : '🔇 Sound: OFF'}
          </button>
          <button
            className="footer-btn"
            onClick={() => {
              sounds.playClick();
              setActiveModal('leaderboard');
            }}
          >
            🏆 Ranks
          </button>
          <button
            className="footer-btn"
            id="btn-rules"
            onClick={() => {
              sounds.playClick();
              setActiveModal('rules');
            }}
          >
            📖 Rules
          </button>
        </footer>
      </div>

      {/* Decorative 3D Corner Artwork */}
      <div className="lobby-3d-decor" aria-hidden="true">
        <div className="mini-3d-board">
          <div className="m3d-quad m3d-blue" />
          <div className="m3d-quad m3d-red" />
          <div className="m3d-quad m3d-yellow" />
          <div className="m3d-quad m3d-green" />
          <div className="m3d-center">👑</div>
        </div>
        <div className="decor-pawn dp-blue" />
        <div className="decor-pawn dp-red" />
        <div className="decor-pawn dp-yellow" />
        <div className="decor-pawn dp-green" />
        <div className="decor-die dd-1">⚄</div>
        <div className="decor-die dd-2">⚂</div>
      </div>
    </div>
  );
}
