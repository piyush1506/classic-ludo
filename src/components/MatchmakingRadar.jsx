import React from 'react';
import { Clock, Zap, X, Crown, Search } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AvatarPortrait, FlagIcon } from '../utils/avatars';

export default function MatchmakingRadar() {
  const {
    roomPlayers,
    roomMaxPlayers,
    mmCountdown,
    mmStatusText,
    isRoomHost,
    startWithBotsNow,
    cancelMatchmaking
  } = useApp();

  const totalSlots = roomMaxPlayers || 4;
  const slots = Array.from({ length: totalSlots }, (_, idx) => roomPlayers[idx] || null);

  return (
    <div id="matchmaking-screen" className="screen active">
      <div className="radar-container">
        <h2 className="radar-title">SEARCHING FOR OPPONENTS</h2>
        <p className="radar-subtitle" id="mm-status-txt">{mmStatusText}</p>

        <div className="mm-timer-pill">
          <Clock size={15} />
          <span>
            {mmCountdown > 0
              ? `Finding real online players (${mmCountdown}s)`
              : 'Connecting opponents...'}
          </span>
        </div>

        {/* Radar Animation Box */}
        <div className="radar-circle-wrap">
          <div className="radar-sweep" />
          <div className="radar-ping" />
          <div className="radar-center-logo">
            <Crown size={34} color="#ffd700" fill="#ffd700" />
          </div>
        </div>

        {/* Matchmaking Player Slots */}
        <div className="mm-slots-grid" id="mm-slots-container">
          {slots.map((p, idx) => {
            if (p) {
              return (
                <div key={p.userId || idx} className="mm-slot ready">
                  <div className="mm-avatar" style={{ overflow: 'hidden' }}>
                    <AvatarPortrait avatar={p.avatar} pictureUrl={p.pictureUrl} name={p.name} />
                  </div>
                  <div className="mm-flag">
                    <FlagIcon flag={p.flag || 'IN'} />
                  </div>
                  <span className="mm-name">{p.name}</span>
                  <span className="mm-badge">READY</span>
                </div>
              );
            }
            return (
              <div key={`wait-${idx}`} className="mm-slot">
                <div className="mm-avatar spinner-avatar">
                  <Search size={18} color="#90caf9" />
                </div>
                <span className="mm-flag" style={{ fontSize: 11, color: '#90a4ae' }}>--</span>
                <span className="mm-name">Searching...</span>
                <span className="mm-badge">WAITING</span>
              </div>
            );
          })}
        </div>

        <div className="mm-actions-row">
          {isRoomHost && mmCountdown > 2 && (
            <button
              className="btn-start-bots"
              onClick={startWithBotsNow}
              style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}
            >
              <Zap size={15} fill="#fff" /> Play Now (Auto-Fill Open Slots)
            </button>
          )}

          <button
            className="btn-cancel"
            id="btn-cancel-matchmaking"
            onClick={cancelMatchmaking}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <X size={15} /> Cancel Search
          </button>
        </div>
      </div>
    </div>
  );
}
