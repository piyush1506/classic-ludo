import React, { useState, useEffect, useRef, useCallback } from 'react';
import { X, Trophy, Disc, Dices, Settings, BookOpen, Bell, Play, Globe, Zap, Shield } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { SERVER_URL, WHEEL_ITEMS } from '../utils/constants';
import { sounds } from '../utils/audio';
import { showRewardedCoinsAd, showMatchEndInterstitial } from '../utils/admob';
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
            <label>MATCH POT FEE</label>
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

const DAILY_SPIN_LIMIT = 3;

function getTodaySpinCount() {
  const today = new Date().toDateString();
  if (localStorage.getItem('lk_spin_date') !== today) {
    localStorage.setItem('lk_spin_date', today);
    localStorage.setItem('lk_spin_count', '0');
    return 0;
  }
  return parseInt(localStorage.getItem('lk_spin_count') || '0', 10);
}

function LuckyWheelModal() {
  const { activeModal, setActiveModal, updateWallet, showToast } = useApp();
  const canvasRef = useRef(null);
  const angleRef = useRef(0);
  const [spinning, setSpinning] = useState(false);
  const [adLoading, setAdLoading] = useState(false);
  const [spinsUsed, setSpinsUsed] = useState(() => getTodaySpinCount());

  const drawWheel = useCallback((angle) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const cx = 140, cy = 140, r = 130;
    const step = (Math.PI * 2) / WHEEL_ITEMS.length;

    ctx.clearRect(0, 0, 280, 280);
    WHEEL_ITEMS.forEach((item, i) => {
      const a = angle + i * step;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.arc(cx, cy, r, a, a + step);
      ctx.fillStyle = item.color;
      ctx.fill();
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();

      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(a + step / 2);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 12px Trebuchet MS';
      ctx.fillText(item.label, r - 14, 4);
      ctx.restore();
    });

    ctx.beginPath();
    ctx.arc(cx, cy, 22, 0, Math.PI * 2);
    ctx.fillStyle = '#ffd700';
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
  }, []);

  useEffect(() => {
    if (activeModal === 'spin') {
      setSpinsUsed(getTodaySpinCount());
      drawWheel(angleRef.current);
    }
  }, [activeModal, drawWheel]);

  if (activeModal !== 'spin') return null;

  const spinsLeft = Math.max(0, DAILY_SPIN_LIMIT - spinsUsed);

  const handleSpin = () => {
    if (spinning || adLoading) return;
    const used = getTodaySpinCount();
    if (used >= DAILY_SPIN_LIMIT) {
      showToast(`Daily limit reached (${DAILY_SPIN_LIMIT}/${DAILY_SPIN_LIMIT} spins). Watch an ad for +200 Coins!`);
      return;
    }

    const nextUsed = used + 1;
    localStorage.setItem('lk_spin_date', new Date().toDateString());
    localStorage.setItem('lk_spin_count', String(nextUsed));
    setSpinsUsed(nextUsed);

    setSpinning(true);
    sounds.playClick();

    const extraSpins = 5 + Math.random() * 4;
    const targetRad = extraSpins * Math.PI * 2;
    const startAngle = angleRef.current;
    const duration = 3500;
    const startTime = performance.now();

    const animate = (now) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      angleRef.current = startAngle + targetRad * ease;
      drawWheel(angleRef.current);

      if (progress < 1) {
        requestAnimationFrame(animate);
      } else {
        setSpinning(false);
        const step = (Math.PI * 2) / WHEEL_ITEMS.length;
        const normalized = (Math.PI * 1.5 - (angleRef.current % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
        const prizeIdx = Math.floor(normalized / step) % WHEEL_ITEMS.length;
        const prize = WHEEL_ITEMS[prizeIdx];

        sounds.playWin();
        updateWallet(prize.coins, prize.gems);
        showToast(`Lucky Spin Won: ${prize.label}!`);
        setTimeout(() => showMatchEndInterstitial({ force: true }), 450);
      }
    };
    requestAnimationFrame(animate);
  };

  return (
    <div id="modal-spin" className="modal-overlay active">
      <div className="modal-card spin-card">
        <h2 className="modal-title" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Disc size={22} color="#ffd700" /> LUCKY WHEEL
        </h2>
        <p className="modal-subtitle">
          Daily Spins Left: <strong style={{ color: spinsLeft > 0 ? '#00e676' : '#ff8a80' }}>{spinsLeft} / {DAILY_SPIN_LIMIT}</strong>
        </p>

        <div className="wheel-outer">
          <div className="wheel-pointer">▼</div>
          <canvas ref={canvasRef} id="wheel-canvas" width="280" height="280" />
        </div>

        <button className="btn-gold" disabled={spinning || adLoading || spinsLeft <= 0} onClick={handleSpin}>
          {spinning ? 'SPINNING...' : (spinsLeft > 0 ? `SPIN NOW (${spinsLeft} LEFT)` : 'DAILY LIMIT REACHED')}
        </button>
        <button
          className="btn-gold"
          disabled={spinning || adLoading}
          style={{ marginTop: 8, background: 'linear-gradient(180deg, #43a047 0%, #1b5e20 100%)', color: '#fff', border: '1px solid #81c784' }}
          onClick={async () => {
            if (spinning || adLoading) return;
            sounds.playClick();
            setAdLoading(true);
            const res = await showRewardedCoinsAd();
            setAdLoading(false);
            if (res.rewarded) {
              sounds.playWin();
              updateWallet(res.coins, res.gems || 0);
              showToast(`Ad Reward: +${res.coins} Coins!`);
            } else {
              showToast(res.message || 'Ad not available right now.');
            }
          }}
        >
          {adLoading ? 'LOADING AD...' : 'WATCH AD (+200 COINS)'}
        </button>
        <button className="btn-cancel" onClick={() => { if (!spinning && !adLoading) { sounds.playClick(); setActiveModal(null); } }}>
          Close
        </button>
      </div>
    </div>
  );
}

function SevenUpModal() {
  const { activeModal, setActiveModal, user, updateWallet, showToast } = useApp();
  const [target, setTarget] = useState('seven');
  const [betAmt, setBetAmt] = useState(100);
  const [rolling, setRolling] = useState(false);
  const [d1, setD1] = useState(3);
  const [d2, setD2] = useState(4);
  const [resultMsg, setResultMsg] = useState({ text: 'Total: 7', color: '#ffca28' });

  if (activeModal !== 'seven') return null;

  const handleRoll = () => {
    if (rolling) return;
    if ((user.coins || 0) < betAmt) {
      showToast('Not enough coins for that bet!');
      return;
    }

    setRolling(true);
    updateWallet(-betAmt, 0);
    sounds.playDiceRoll();

    let count = 0;
    const iv = setInterval(() => {
      count += 1;
      const v1 = 1 + Math.floor(Math.random() * 6);
      const v2 = 1 + Math.floor(Math.random() * 6);
      setD1(v1);
      setD2(v2);
      setResultMsg({ text: `Sum: ${v1 + v2}`, color: '#ffca28' });

      if (count > 12) {
        clearInterval(iv);
        const f1 = 1 + Math.floor(Math.random() * 6);
        const f2 = 1 + Math.floor(Math.random() * 6);
        const sum = f1 + f2;
        setD1(f1);
        setD2(f2);

        let won = false;
        let winAmt = 0;
        if (target === 'down' && sum < 7) {
          won = true;
          winAmt = betAmt * 2;
        } else if (target === 'seven' && sum === 7) {
          won = true;
          winAmt = betAmt * 3;
        } else if (target === 'up' && sum > 7) {
          won = true;
          winAmt = betAmt * 2;
        }

        if (won) {
          sounds.playWin();
          updateWallet(winAmt, 0);
          setResultMsg({ text: `Won +${winAmt.toLocaleString()} Coins! (Total ${sum})`, color: '#4caf50' });
        } else {
          setResultMsg({ text: `Try Again! Sum was ${sum}`, color: '#ff5252' });
        }
        setRolling(false);
      }
    }, 75);
  };

  return (
    <div id="modal-seven" className="modal-overlay active">
      <div className="modal-card seven-card">
        <h2 className="modal-title" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}>
          <Dices size={22} color="#ffd700" /> 7 UP 7 DOWN
        </h2>
        <p className="modal-subtitle">Predict the Dice Sum to Win Big!</p>

        <div className="seven-dice-stage">
          <div className="seven-die">{d1}</div>
          <div className="seven-die">{d2}</div>
        </div>
        <div className="seven-result" style={{ color: resultMsg.color }}>{resultMsg.text}</div>

        <div className="seven-bet-grid">
          <button className={`seven-box ${target === 'down' ? 'selected' : ''}`} onClick={() => { sounds.playClick(); setTarget('down'); }}>
            <span className="box-head">2 - 6</span>
            <span className="box-sub">7 DOWN</span>
            <span className="box-rate">2x Coins</span>
          </button>
          <button className={`seven-box lucky7 ${target === 'seven' ? 'selected' : ''}`} onClick={() => { sounds.playClick(); setTarget('seven'); }}>
            <span className="box-head">7</span>
            <span className="box-sub">LUCKY 7</span>
            <span className="box-rate">3x Coins</span>
          </button>
          <button className={`seven-box ${target === 'up' ? 'selected' : ''}`} onClick={() => { sounds.playClick(); setTarget('up'); }}>
            <span className="box-head">8 - 12</span>
            <span className="box-sub">7 UP</span>
            <span className="box-rate">2x Coins</span>
          </button>
        </div>

        <div className="seven-bet-select">
          <label>Bet:</label>
          {[100, 500, 1000].map(amt => (
            <button
              key={amt}
              className={`chip-btn ${betAmt === amt ? 'active' : ''}`}
              onClick={() => { sounds.playClick(); setBetAmt(amt); }}
            >
              {amt}
            </button>
          ))}
        </div>

        <button className="btn-gold" disabled={rolling} onClick={handleRoll}>
          {rolling ? 'ROLLING...' : 'ROLL DICE'}
        </button>
        <button className="btn-cancel" onClick={() => { if (!rolling) { sounds.playClick(); setActiveModal(null); } }}>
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
      <LuckyWheelModal />
      <SevenUpModal />
      <LeaderboardModal />
      <SettingsModal />
      <RulesModal />
      <NotifyModal />
    </>
  );
}
