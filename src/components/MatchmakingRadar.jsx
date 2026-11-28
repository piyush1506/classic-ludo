import React from 'react';
import { useApp } from '../context/AppContext';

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
          <span>⏱️</span>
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
          <div className="radar-center-logo">👑</div>
        </div>

        {/* Matchmaking Player Slots */}
        <div className="mm-slots-grid" id="mm-slots-container">
          {slots.map((p, idx) => {
            if (p) {
              return (
                <div key={p.userId || idx} className="mm-slot ready">
                  <div className="mm-avatar">{p.avatar || '👑'}</div>
                  <span className="mm-flag">{p.flag || '🇮🇳'}</span>
                  <span className="mm-name">{p.name}</span>
                  <span className="mm-badge">READY</span>
                </div>
              );
            }
            return (
              <div key={`wait-${idx}`} className="mm-slot">
                <div className="mm-avatar spinner-avatar">?</div>
                <span className="mm-flag">--</span>
                <span className="mm-name">Searching...</span>
                <span className="mm-badge">WAITING</span>
              </div>
            );
          })}
        </div>

        <div className="mm-actions-row">
          {isRoomHost && mmCountdown > 2 && (
            <button className="btn-start-bots" onClick={startWithBotsNow}>
              ⚡ Play Now (Auto-Fill Open Slots)
            </button>
          )}

          <button className="btn-cancel" id="btn-cancel-matchmaking" onClick={cancelMatchmaking}>
            ✕ Cancel Search
          </button>
        </div>
      </div>
    </div>
  );
}
