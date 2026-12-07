import React, { useState } from 'react';
import { Globe, Rocket, Users, Link2, Play, X, Copy, Crown } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { C } from '../utils/constants';
import { sounds } from '../utils/audio';
import { CoinSvg, FlagIcon } from '../utils/avatars';
import { fastTap } from '../utils/fastTap';

export default function OnlineModal() {
  const {
    activeModal,
    setActiveModal,
    startQuickMatch,
    createPrivateRoom,
    joinPrivateRoom,
    startPrivateRoomGame,
    onlineRoomCode,
    roomPlayers,
    isRoomHost,
    disconnectSocket,
    showToast
  } = useApp();

  const [tab, setTab] = useState('quick');
  const [quickPlayers, setQuickPlayers] = useState(4);
  const [quickBet, setQuickBet] = useState(100);

  const [createPlayers, setCreatePlayers] = useState(4);
  const [createBet, setCreateBet] = useState(100);
  const [createdLobby, setCreatedLobby] = useState(false);

  const [joinCode, setJoinCode] = useState('');
  const [joinStatus, setJoinStatus] = useState('');

  if (activeModal !== 'online') return null;

  const handleClose = () => {
    sounds.playClick();
    if (createdLobby) {
      setCreatedLobby(false);
      disconnectSocket();
    }
    setActiveModal(null);
  };

  const handleCreateRoom = async () => {
    sounds.playClick();
    const res = await createPrivateRoom(createPlayers, createBet);
    if (res && res.success) {
      setCreatedLobby(true);
    } else {
      showToast((res && res.message) || 'Failed to create room.');
    }
  };

  const handleJoinRoom = async () => {
    sounds.playClick();
    if (!joinCode.trim() || joinCode.trim().length < 4) {
      setJoinStatus('Please enter a valid 4-character Room Code.');
      return;
    }
    setJoinStatus('Joining room...');
    const res = await joinPrivateRoom(joinCode.trim());
    if (res && res.success) {
      setJoinStatus('Joined! Waiting for Host to start...');
      setTab('create');
      setCreatedLobby(true);
    } else {
      setJoinStatus((res && res.message) || 'Could not join room.');
    }
  };

  const copyCode = async () => {
    sounds.playClick();
    try {
      await navigator.clipboard.writeText(onlineRoomCode || '');
      showToast(`Room code ${onlineRoomCode} copied!`);
    } catch {
      showToast(`Share code: ${onlineRoomCode}`);
    }
  };

  return (
    <div id="modal-online" className="modal-overlay active">
      <div className="modal-card royal-modal-card">
        <button className="modal-close-x" aria-label="Close" {...fastTap(handleClose)}>
          <X size={15} />
        </button>

        {/* Header */}
        <div className="online-header-wreath">
          <Globe size={22} color="#64b5f6" />
          <h2 className="modal-title royal-online-title">
            PLAY <span className="gold-txt">ONLINE</span>
          </h2>
        </div>
        <div className="title-glow-line" />

        {/* Tabs */}
        <div className="seg-ctrl royal-tabs" id="online-tabs">
          <button
            className={`seg-btn ${tab === 'quick' ? 'active' : ''}`}
            {...fastTap(() => { setTab('quick'); sounds.playClick(); })}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <Rocket size={13} /> Quick Match
          </button>
          <button
            className={`seg-btn ${tab === 'create' ? 'active' : ''}`}
            {...fastTap(() => { setTab('create'); sounds.playClick(); })}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <Users size={13} /> Create Room
          </button>
          <button
            className={`seg-btn ${tab === 'join' ? 'active' : ''}`}
            {...fastTap(() => { setTab('join'); sounds.playClick(); })}
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}
          >
            <Link2 size={13} /> Join Room
          </button>
        </div>

        {/* TAB 1: QUICK MATCH */}
        {tab === 'quick' && (
          <div className="online-tab-content">
            <div className="divider-subtitle">
              <span>Auto-matches with online players in real-time</span>
            </div>

            <div className="royal-inner-box">
              <div className="modal-section">
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <Users size={13} /> Select Mode:
                </label>
                <div className="seg-ctrl royal-mode-pills">
                  {[2, 3, 4].map((val) => (
                    <button
                      key={val}
                      className={`seg-btn checkable-pill ${quickPlayers === val ? 'active' : ''}`}
                      {...fastTap(() => { setQuickPlayers(val); sounds.playClick(); })}
                    >
                      <Users size={12} /> {val} Players
                      <span className="check-badge">✓</span>
                    </button>
                  ))}
                </div>
              </div>

              <div className="modal-section" style={{ marginTop: '12px' }}>
                <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                  <CoinSvg size={13} /> Match Reward:
                </label>
                <div className="bet-row royal-bet-row">
                  {[100, 250, 500].map((amt) => (
                    <button
                      key={amt}
                      className={`bet-chip checkable-pill ${quickBet === amt ? 'active' : ''}`}
                      {...fastTap(() => { setQuickBet(amt); sounds.playClick(); })}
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
              id="btn-start-quick"
              {...fastTap(() => {
                startQuickMatch(quickPlayers, quickBet);
                sounds.playClick();
              })}
            >
              <span className="cta-play-circle"><Play size={11} fill="#ffd54f" color="#ffd54f" /></span>
              FIND MATCH NOW
            </button>
          </div>
        )}

        {/* TAB 2: CREATE ROOM */}
        {tab === 'create' && (
          <div className="online-tab-content">
            {!createdLobby ? (
              <>
                <div className="divider-subtitle">
                  <span>Host a private room and invite friends</span>
                </div>
                <div className="royal-inner-box">
                  <div className="modal-section">
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <Users size={13} /> Players:
                    </label>
                    <div className="seg-ctrl royal-mode-pills">
                      {[2, 3, 4].map((val) => (
                        <button
                          key={val}
                          className={`seg-btn checkable-pill ${createPlayers === val ? 'active' : ''}`}
                          onClick={() => { sounds.playClick(); setCreatePlayers(val); }}
                        >
                          <Users size={12} /> {val} Players
                          <span className="check-badge">✓</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="modal-section" style={{ marginTop: '12px' }}>
                    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                      <CoinSvg size={13} /> Match Reward:
                    </label>
                    <div className="bet-row royal-bet-row">
                      {[100, 250, 500].map((amt) => (
                        <button
                          key={amt}
                          className={`bet-chip checkable-pill ${createBet === amt ? 'active' : ''}`}
                          onClick={() => { sounds.playClick(); setCreateBet(amt); }}
                        >
                          <CoinSvg size={13} /> {amt.toLocaleString()}
                          <span className="check-badge">✓</span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                <button className="btn-gold royal-cta-pill" onClick={handleCreateRoom}>
                  <span className="cta-play-circle"><Play size={11} fill="#ffd54f" color="#ffd54f" /></span>
                  GENERATE ROOM CODE
                </button>
              </>
            ) : (
              <div style={{ marginTop: '12px' }}>
                <div className="room-code-card">
                  <span style={{ fontSize: '11px', color: '#ffca28', fontWeight: 800 }}>
                    SHARE ROOM CODE WITH FRIENDS
                  </span>
                  <div className="room-code-big">{onlineRoomCode}</div>
                  <button className="copy-code-btn" onClick={copyCode} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                    <Copy size={12} /> Copy Room Code
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '12px' }}>
                  {roomPlayers.map((p) => (
                    <div
                      key={p.userId || p.color}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '6px 10px',
                        background: 'rgba(255,255,255,0.1)',
                        borderRadius: '8px'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <FlagIcon flag={p.flag || 'IN'} />
                        <span
                          style={{
                            width: 13,
                            height: 13,
                            borderRadius: '50%',
                            background: C[p.color],
                            border: '1.5px solid #fff'
                          }}
                        />
                        <span style={{ fontSize: '13px', fontWeight: 800, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                          {p.name} {p.isHost && <Crown size={12} color="#ffd700" />}
                        </span>
                      </div>
                      <span style={{ fontSize: '11px', color: '#ffd700', fontWeight: 700 }}>{p.colorName}</span>
                    </div>
                  ))}
                </div>

                {isRoomHost ? (
                  <button
                    className="btn-gold royal-cta-pill"
                    onClick={() => { sounds.playClick(); startPrivateRoomGame(); }}
                  >
                    <span className="cta-play-circle"><Play size={11} fill="#ffd54f" color="#ffd54f" /></span>
                    START MATCH ({roomPlayers.length} Players)
                  </button>
                ) : (
                  <p style={{ fontSize: '12px', color: '#80d8ff', fontWeight: 700 }}>
                    Waiting for Host to start match...
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: JOIN ROOM */}
        {tab === 'join' && (
          <div className="online-tab-content">
            <div className="divider-subtitle">
              <span>Enter 4-character invite code</span>
            </div>

            <div className="royal-inner-box">
              <div className="modal-section">
                <label>ENTER ROOM CODE</label>
                <input
                  type="text"
                  maxLength={6}
                  placeholder="E.g. A7K9"
                  value={joinCode}
                  onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
                  style={{
                    padding: '12px',
                    borderRadius: '10px',
                    border: '2px solid #ffd700',
                    background: 'rgba(0,0,0,0.55)',
                    color: '#fff',
                    fontSize: '20px',
                    fontWeight: 900,
                    textAlign: 'center',
                    letterSpacing: '4px',
                    textTransform: 'uppercase',
                    outline: 'none'
                  }}
                />
              </div>
            </div>

            {joinStatus && (
              <div style={{ fontSize: '12px', color: '#ffca28', marginTop: '8px', fontWeight: 700 }}>
                {joinStatus}
              </div>
            )}

            <button className="btn-gold royal-cta-pill" onClick={handleJoinRoom}>
              <span className="cta-play-circle"><Play size={11} fill="#ffd54f" color="#ffd54f" /></span>
              JOIN & PLAY
            </button>
          </div>
        )}

        <button className="btn-close-pill" onClick={handleClose} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <X size={13} /> Close
        </button>

        {/* Bottom Corner Decorations */}
        <div className="modal-corner-decor left-decor" aria-hidden="true">
          <span className="mini-pawn mp-blue" />
          <span className="mini-die">⚄</span>
          <span className="mini-pawn mp-red" />
        </div>
        <div className="modal-corner-decor right-decor" aria-hidden="true">
          <span className="mini-pawn mp-green" />
          <span className="mini-die">⚂</span>
          <span className="mini-pawn mp-yellow" />
        </div>
      </div>
    </div>
  );
}
