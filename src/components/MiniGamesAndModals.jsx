import React, { useState, useEffect } from 'react';
import { X, Trophy, Gift, Settings, BookOpen, Bell, Play, Globe, Zap, Shield } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SERVER_URL } from '../utils/constants';
import { sounds } from '../utils/audio';
import { showRewardedCoinsAd } from '../utils/admob';
import { AVATAR_LIST, AvatarPortrait, CoinSvg, resolveAvatarId } from '../utils/avatars';

const LOCAL_COLOR_DOTS = ['#e53935', '#2e7d32', '#fbc02d', '#1565c0'];

function PassPlayModal() {
  const { activeModal, setActiveModal, startLocalPassAndPlay } = useApp();
  const [players, setPlayers] = useState(4);
  const [bet, setBet] = useState(100);
  const [playerNames, setPlayerNames] = useState(['', '', '', '']);

  if (activeModal !== 'passplay') return null;

  const activeColors = players === 2 ? [0, 2] : players === 3 ? [0, 1, 2] : [0, 1, 2, 3];

  return (
    <div id="modal-mode" className="modal-overlay active">
      <div className="modal-card royal-modal-card" style={{ maxHeight: '90vh', overflowY: 'auto' }}>
        <button className="modal-close-x" onClick={() => { sounds.playClick(); setActiveModal(null); }}><X size={15} /></button>
        <h2 className="modal-title">PLAY WITH FRIENDS</h2>
        <p className="modal-subtitle">2 to 4 Players on the Same Phone</p>

        <div className="royal-inner-box">
          <div className="modal-section">
            <label>PLAYERS</label>
            <div className="seg-ctrl royal-mode-pills">
              {[2, 3, 4].map(v => (
                <button
                  key={v}
                  className={`seg-btn checkable-pill ${players === v ? 'active' : ''}`}
                  onClick={() => { sounds.playClick(); setPlayers(v); }}
                >
                  {v} Players
                  <span className="check-badge">✓</span>
                </button>
              ))}
            </div>
          </div>

          <div className="modal-section" style={{ marginTop: 12 }}>
            <label>PLAYER NAMES (OPTIONAL)</label>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 4 }}>
              {activeColors.map((colorIdx, idx) => (
                <div key={colorIdx} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span
                    style={{
                      width: 14,
                      height: 14,
                      borderRadius: '50%',
                      background: LOCAL_COLOR_DOTS[colorIdx],
                      border: '1.5px solid #fff',
                      flexShrink: 0,
                    }}
                  />
                  <input
                    type="text"
                    className="auth-input"
                    maxLength={14}
                    placeholder={`Player ${idx + 1}`}
                    value={playerNames[idx]}
                    onChange={(e) => {
                      const next = [...playerNames];
                      next[idx] = e.target.value;
                      setPlayerNames(next);
                    }}
                    style={{ padding: '7px 10px', fontSize: 13 }}
                  />
                </div>
              ))}
            </div>
          </div>

          <div className="modal-section" style={{ marginTop: 12 }}>
            <label>VICTORY BONUS COINS</label>
            <div className="bet-row royal-bet-row">
              {[100, 250, 500].map(amt => (
                <button
                  key={amt}
                  className={`bet-chip checkable-pill ${bet === amt ? 'active' : ''}`}
                  onClick={() => { sounds.playClick(); setBet(amt); }}
                >
                  <CoinSvg size={13} /> {amt.toLocaleString()}
                  <span className="check-badge">✓</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <button
          className="btn-gold royal-cta-pill"
          onClick={() => {
            sounds.playClick();
            startLocalPassAndPlay(players, bet, playerNames);
          }}
        >
          <span className="cta-play-circle"><Play size={11} fill="#ffd54f" color="#ffd54f" /></span> START MATCH
        </button>

        <button className="btn-close-pill" onClick={() => { sounds.playClick(); setActiveModal(null); }}>
          Cancel
        </button>
      </div>
    </div>
  );
}

function DailyRewardsModal() {
  const { activeModal, setActiveModal, updateWallet, showToast } = useApp();
  const [adLoading, setAdLoading] = useState(false);

  if (activeModal !== 'rewards' && activeModal !== 'spin') return null;

  const today = new Date().toDateString();
  const claimedToday = localStorage.getItem('lk_daily_gift') === today;

  const handleClaimDaily = () => {
    sounds.playClick();
    if (claimedToday) {
      showToast('Daily Bonus already claimed today! Watch an Ad for +200 Bonus Coins.');
      return;
    }
    localStorage.setItem('lk_daily_gift', today);
    updateWallet(100, 1);
    sounds.playWin();
    showToast('Daily Bonus Claimed: +100 Coins & +1 Gem!');
  };

  return (
    <div id="modal-rewards" className="modal-overlay active">
      <div className="modal-card royal-modal-card">
        <button className="modal-close-x" onClick={() => { if (!adLoading) { sounds.playClick(); setActiveModal(null); } }}>
          <X size={15} />
        </button>
        <h2 className="modal-title" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Gift size={22} color="#ffd700" /> DAILY REWARDS
        </h2>
        <p className="modal-subtitle">Collect Free Virtual Coins &amp; Gems Every Day!</p>

        <div className="royal-inner-box" style={{ textAlign: 'center', padding: '14px 12px' }}>
          <p style={{ fontSize: 13, color: '#cfe0ff', marginBottom: 10 }}>
            Daily Login Gift: <strong style={{ color: '#ffd700' }}>+100 Coins &amp; +1 Gem</strong>
          </p>
          <button
            className="btn-gold"
            disabled={claimedToday || adLoading}
            onClick={handleClaimDaily}
            style={{ width: '100%', opacity: claimedToday ? 0.65 : 1 }}
          >
            {claimedToday ? 'CLAIMED FOR TODAY ✓' : 'CLAIM DAILY BONUS'}
          </button>

          <button
            className="btn-gold"
            disabled={adLoading}
            style={{
              width: '100%',
              marginTop: 10,
              background: 'linear-gradient(180deg, #43a047 0%, #1b5e20 100%)',
              color: '#fff',
              border: '1px solid #81c784'
            }}
            onClick={async () => {
              if (adLoading) return;
              sounds.playClick();
              setAdLoading(true);
              const res = await showRewardedCoinsAd();
              setAdLoading(false);
              if (res.rewarded) {
                sounds.playWin();
                updateWallet(res.coins, res.gems || 0);
                showToast(`Reward Earned: +${res.coins} Coins!`);
              } else {
                showToast(res.message || 'Video reward not available right now.');
              }
            }}
          >
            {adLoading ? 'LOADING VIDEO...' : 'WATCH VIDEO (+200 COINS)'}
          </button>
        </div>

        <button className="btn-close-pill" onClick={() => { if (!adLoading) { sounds.playClick(); setActiveModal(null); } }}>
          Close
        </button>
      </div>
    </div>
  );
}

function LeaderboardModal() {
  const { activeModal, setActiveModal, user } = useApp();
  const [list, setList] = useState([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (activeModal !== 'leaderboard') return;
    setLoading(true);
    fetch(`${SERVER_URL}/api/leaderboard`)
      .then(r => r.json())
      .then(data => {
        if (data.success && Array.isArray(data.leaderboard)) {
          setList(data.leaderboard);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [activeModal]);

  if (activeModal !== 'leaderboard') return null;

  return (
    <div className="modal-overlay active">
      <div className="modal-card royal-modal-card">
        <button className="modal-close-x" onClick={() => { sounds.playClick(); setActiveModal(null); }}><X size={15} /></button>
        <h2 className="modal-title" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Trophy size={22} color="#ffd700" /> LEADERBOARD
        </h2>
        <p className="modal-subtitle">Top Online Ludo Champions</p>

        <div className="leaderboard-list">
          {loading && <p style={{ textAlign: 'center', fontSize: 13 }}>Loading champions...</p>}
          {!loading && list.length === 0 && (
            <p style={{ textAlign: 'center', fontSize: 13, color: '#bdbdbd' }}>
              Play matches online to climb the global ranks!
            </p>
          )}
          {list.map((entry, idx) => (
            <div key={entry.id} className={`lb-row ${entry.id === user.id ? 'me' : ''}`}>
              <div className="lb-left">
                <span className="lb-rank">#{idx + 1}</span>
                <div style={{ width: 32, height: 32, borderRadius: '50%', overflow: 'hidden', border: '1.5px solid #ffd700', flexShrink: 0 }}>
                  <AvatarPortrait avatar={entry.avatar} pictureUrl={entry.pictureUrl} name={entry.username} />
                </div>
                <div>
                  <div style={{ fontSize: 13, fontWeight: 800 }}>{entry.username}</div>
                  <div style={{ fontSize: 10, color: '#80d8ff' }}>Wins: {entry.wins}</div>
                </div>
              </div>
              <div style={{ fontSize: 12, fontWeight: 900, color: '#ffd700', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <CoinSvg size={13} /> {entry.coins.toLocaleString()}
              </div>
            </div>
          ))}
        </div>

        <button className="btn-close-pill" onClick={() => { sounds.playClick(); setActiveModal(null); }}>
          Close
        </button>
      </div>
    </div>
  );
}

function SettingsModal() {
  const { activeModal, setActiveModal, user, updateProfile, showToast } = useApp();
  const [nameInput, setNameInput] = useState(user.username || '');
  const [avatarChoice, setAvatarChoice] = useState(resolveAvatarId(user.avatar));
  const [soundChk, setSoundChk] = useState(sounds.soundEnabled);
  const [vibChk, setVibChk] = useState(sounds.vibEnabled);

  useEffect(() => {
    if (activeModal === 'settings') {
      setNameInput(user.username || '');
      setAvatarChoice(resolveAvatarId(user.avatar));
    }
  }, [activeModal, user.username, user.avatar]);

  if (activeModal !== 'settings') return null;

  const handleSave = async () => {
    sounds.playClick();
    await updateProfile(nameInput.trim() || user.username, avatarChoice);
    showToast('Profile & settings saved!');
    setActiveModal(null);
  };

  return (
    <div id="modal-settings" className="modal-overlay active">
      <div className="modal-card">
        <h2 className="modal-title" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Settings size={21} color="#ffd700" /> SETTINGS
        </h2>
        <div className="setting-row">
          <span>Sound Effects</span>
          <input
            type="checkbox"
            checked={soundChk}
            onChange={(e) => {
              setSoundChk(e.target.checked);
              sounds.setSoundEnabled(e.target.checked);
            }}
          />
        </div>
        <div className="setting-row">
          <span>Vibration</span>
          <input
            type="checkbox"
            checked={vibChk}
            onChange={(e) => {
              setVibChk(e.target.checked);
              sounds.setVibEnabled(e.target.checked);
            }}
          />
        </div>
        <div className="modal-section" style={{ marginTop: 6 }}>
          <label>PLAYER NAME</label>
          <input
            type="text"
            className="auth-input"
            maxLength={14}
            value={nameInput}
            onChange={(e) => setNameInput(e.target.value)}
            placeholder="Your Name"
          />
        </div>
        <div className="modal-section">
          <label>AVATAR PORTRAIT</label>
          <div className="avatar-choices-grid">
            {AVATAR_LIST.map((av) => (
              <button
                key={av.id}
                type="button"
                title={av.label}
                className={`avatar-choice-btn ${avatarChoice === av.id ? 'selected' : ''}`}
                style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 4 }}
                onClick={() => { sounds.playClick(); setAvatarChoice(av.id); }}
              >
                <AvatarPortrait avatar={av.id} size={34} />
              </button>
            ))}
          </div>
        </div>
        <button className="btn-gold" onClick={handleSave}>SAVE & CLOSE</button>
      </div>
    </div>
  );
}

function RulesModal() {
  const { activeModal, setActiveModal } = useApp();
  if (activeModal !== 'rules') return null;

  return (
    <div className="modal-overlay active">
      <div className="modal-card royal-modal-card">
        <button className="modal-close-x" onClick={() => { sounds.playClick(); setActiveModal(null); }}><X size={15} /></button>
        <h2 className="modal-title" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <BookOpen size={21} color="#ffd700" /> LUDO RULES
        </h2>
        <div className="rules-list">
          <p>1. Roll a <strong>6</strong> to bring a pawn out of its colored home base.</p>
          <p>2. Rolling a <strong>6</strong>, capturing an opponent pawn, or reaching the center crown grants a <strong>BONUS ROLL</strong>.</p>
          <p>3. Safe squares marked with <strong>Stars (★)</strong> or colored arrows protect pawns from capture.</p>
          <p>4. Rolling three consecutive 6s passes your turn to the next player.</p>
          <p>5. Each player has <strong>3 Skip Chances</strong> (15s per turn). Missing 3 turns forfeits the match to the opponent.</p>
        </div>
        <button className="btn-close-pill" onClick={() => { sounds.playClick(); setActiveModal(null); }}>
          Got It!
        </button>
      </div>
    </div>
  );
}

function NotifyModal() {
  const { activeModal, setActiveModal, onlineStats, pingMs } = useApp();
  if (activeModal !== 'notify') return null;

  return (
    <div className="modal-overlay active">
      <div className="modal-card royal-modal-card">
        <button className="modal-close-x" onClick={() => { sounds.playClick(); setActiveModal(null); }}><X size={15} /></button>
        <h2 className="modal-title" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Bell size={21} color="#ffd700" /> SERVER STATUS
        </h2>
        <div className="rules-list">
          <p style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Globe size={15} color="#64b5f6" />
            <span><strong>Priority Matchmaking:</strong> Searches 25s for real online users before adding bots.</span>
          </p>
          <p style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Shield size={15} color="#ff5252" />
            <span><strong>3-Skip Anti-AFK Rule:</strong> Missing 3 turns forfeits the match cleanly.</span>
          </p>
          <p style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <Zap size={15} color="#00e676" />
            <span><strong>Live Status:</strong> {onlineStats.onlineSockets} players online{pingMs !== null ? ` (${pingMs}ms ping)` : ''}.</span>
          </p>
        </div>
        <button className="btn-close-pill" onClick={() => { sounds.playClick(); setActiveModal(null); }}>
          Close
        </button>
      </div>
    </div>
  );
}

export default function MiniGamesAndModals() {
  return (
    <>
      <PassPlayModal />
      <DailyRewardsModal />
      <LeaderboardModal />
      <SettingsModal />
      <RulesModal />
      <NotifyModal />
    </>
  );
}
