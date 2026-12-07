import React, { useState } from 'react';
import {
  Bell, Gift, Trophy, Settings, Globe, Users, Dices,
  Volume2, VolumeX, BookOpen, Flame, Play, CheckCircle2, UserCheck, User
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { sounds } from '../utils/audio';
import { AvatarPortrait, FlagIcon, CoinSvg, GemSvg } from '../utils/avatars';
import { fastTap } from '../utils/fastTap';

// Warm the socket only when the browser is idle, after the modal has painted.
function warmSocketAfterPaint(ensureSocket) {
  if (typeof window !== 'undefined' && 'requestIdleCallback' in window) {
    window.requestIdleCallback(() => ensureSocket(), { timeout: 800 });
  } else {
    setTimeout(() => ensureSocket(), 250);
  }
}

export default function LobbyScreen() {
  const {
    user,
    hasUnreadNotify,
    setHasUnreadNotify,
    setActiveModal,
    ensureSocket,
    showToast,
    updateWallet
  } = useApp();

  const [soundOn, setSoundOn] = useState(sounds.soundEnabled);

  const handleToggleSound = () => {
    const next = !soundOn;
    sounds.setSoundEnabled(next);
    setSoundOn(next);
    if (next) sounds.playClick();
  };

  const handleDailyGift = () => {
    sounds.playClick();
    const today = new Date().toDateString();
    if (localStorage.getItem('lk_daily_gift') === today) {
      showToast('Daily Gift already claimed today! Open Daily Rewards for more bonus coins!');
    } else {
      localStorage.setItem('lk_daily_gift', today);
      updateWallet(100, 1);
      sounds.playWin();
      showToast('Daily Gift Claimed: +100 Coins & +1 Gem!');
    }
  };

  const getStatusLabel = () => {
    if (user.authProvider === 'google') {
      return (
        <span style={{ color: '#64b5f6', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          <CheckCircle2 size={10} /> Google Verified
        </span>
      );
    }
    if (user.authProvider === 'manual') {
      return (
        <span style={{ color: '#00e676', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
          <UserCheck size={10} /> Member Account
        </span>
      );
    }
    return (
      <span style={{ color: '#ffd700', display: 'inline-flex', alignItems: 'center', gap: 3 }}>
        <User size={10} /> Guest Player (Tap to Login)
      </span>
    );
  };

  return (
    <div id="lobby-screen" className="screen active">
      <div className="royal-bg-swoosh" />
      <div className="royal-watermark wm-dice-1" aria-hidden="true">
        <Dices size={64} />
      </div>
      <div className="royal-watermark wm-crown-1" aria-hidden="true">
        <Trophy size={60} />
      </div>

      {/* Top Header Bar */}
      <header className="lobby-header">
        <div
          className="user-profile"
          id="btn-profile"
          {...fastTap(() => {
            setActiveModal('auth');
            sounds.playClick();
          })}
        >
          <div className="avatar-ring">
            <div className="avatar-img-wrap">
              <AvatarPortrait avatar={user.avatar} pictureUrl={user.pictureUrl} name={user.username} />
            </div>
            <span className="lvl-badge">{user.level || 1}</span>
          </div>
          <div className="user-meta">
            <div className="user-flag-row">
              <span className="status-dot-online" />
              <FlagIcon flag={user.flag || 'IN'} width={15} height={10} />
              <span className="user-name" id="lobby-username">{user.username}</span>
            </div>
            <span className="user-title">{getStatusLabel()}</span>
          </div>
        </div>

        <div className="header-right-tools">
          <div className="currency-group">
            <div className="currency-pill coin-pill">
              <CoinSvg size={15} />
              <span className="curr-val" id="user-coins">{(user.coins || 0).toLocaleString()}</span>
              <button
                className="add-curr-btn"
                title="Earn Free Coins"
                {...fastTap(() => {
                  setActiveModal('rewards');
                  sounds.playClick();
                })}
              >
                +
              </button>
            </div>
            <div className="currency-pill gem-pill">
              <GemSvg size={15} />
              <span className="curr-val" id="user-gems">{(user.gems || 0).toLocaleString()}</span>
              <button
                className="add-curr-btn"
                title="Daily Rewards"
                {...fastTap(() => {
                  setActiveModal('rewards');
                  sounds.playClick();
                })}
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
              {...fastTap(() => {
                setHasUnreadNotify(false);
                setActiveModal('notify');
                sounds.playClick();
              })}
            >
              <Bell size={15} color="#ffd54f" />
              {hasUnreadNotify && <span className="red-dot-badge" />}
            </button>
            <button className="icon-btn-royal" id="btn-gift" aria-label="Daily Gift" {...fastTap(handleDailyGift)}>
              <Gift size={15} color="#ff80ab" />
            </button>
            <button
              className="icon-btn-royal"
              id="btn-trophy"
              aria-label="Leaderboard"
              {...fastTap(() => {
                setActiveModal('leaderboard');
                sounds.playClick();
              })}
            >
              <Trophy size={15} color="#ffd54f" />
            </button>
            <button
              className="icon-btn-royal"
              id="btn-settings"
              aria-label="Settings"
              {...fastTap(() => {
                setActiveModal('settings');
                sounds.playClick();
              })}
            >
              <Settings size={15} color="#b3e5fc" />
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
            <path d="M10 42 L5 14 L24 27 L40 6 L56 27 L75 14 L70 42 Z" fill="url(#crownGold)" stroke="#ffe082" strokeWidth="2" strokeLinejoin="round" />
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
          <h1 className="game-logo">
            CLASSIC <span className="logo-gold">LUDO</span>
          </h1>
        </div>
        <div className="royal-ribbon-wrap">
          <span className="logo-tagline">THE ULTIMATE REALTIME BOARD GAME</span>
        </div>
      </div>

      {/* Mode Cards */}
      <div className="mode-grid">
        <button
          className="mode-card card-online featured-card"
          id="btn-mode-online"
          {...fastTap(() => {
            setActiveModal('online');
            sounds.playClick();
            warmSocketAfterPaint(ensureSocket);
          })}
        >
          <div className="hot-ribbon" style={{ display: 'inline-flex', alignItems: 'center', gap: 2 }}>
            <Flame size={10} /> HOT
          </div>
          <div className="card-icon-circle">
            <Globe size={24} color="#fff" />
          </div>
          <div className="card-text">
            <h3>PLAY ONLINE</h3>
            <p>Realtime Matchmaking with Online Players</p>
          </div>
          <span className="card-play-tri"><Play size={18} fill="#ffd700" color="#ffd700" /></span>
        </button>

        <button
          className="mode-card card-local"
          id="btn-mode-local"
          {...fastTap(() => {
            setActiveModal('passplay');
            sounds.playClick();
          })}
        >
          <div className="card-icon-circle">
            <Users size={24} color="#fff" />
          </div>
          <div className="card-text">
            <h3>PLAY WITH FRIENDS</h3>
            <p>Local Match on Same Phone</p>
          </div>
          <span className="card-play-tri"><Play size={18} fill="#ffd700" color="#ffd700" /></span>
        </button>

        <div className="mini-games-row">
          <button
            className="mini-card card-spin"
            id="btn-mode-rewards"
            {...fastTap(() => {
              setActiveModal('rewards');
              sounds.playClick();
            })}
          >
            <Gift size={19} color="#ffd54f" />
            <span className="mini-label">Daily Rewards</span>
          </button>
          <button
            className="mini-card card-seven"
            id="btn-mode-leaderboard"
            {...fastTap(() => {
              setActiveModal('leaderboard');
              sounds.playClick();
            })}
          >
            <Trophy size={19} color="#ffd54f" />
            <span className="mini-label">Leaderboard</span>
          </button>
        </div>

        <footer className="lobby-footer">
          <button className="footer-btn" id="btn-sound-toggle" {...fastTap(handleToggleSound)} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            {soundOn ? <Volume2 size={15} /> : <VolumeX size={15} />}
            <span>{soundOn ? 'Sound: ON' : 'Sound: OFF'}</span>
          </button>
          <button
            className="footer-btn"
            {...fastTap(() => {
              setActiveModal('leaderboard');
              sounds.playClick();
            })}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <Trophy size={15} color="#ffd54f" />
            <span>Ranks</span>
          </button>
          <button
            className="footer-btn"
            id="btn-rules"
            {...fastTap(() => {
              setActiveModal('rules');
              sounds.playClick();
            })}
            style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}
          >
            <BookOpen size={15} />
            <span>Rules</span>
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
          <div className="m3d-center" />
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
