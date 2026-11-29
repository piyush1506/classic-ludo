import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { SERVER_URL } from '../utils/constants';
import { signOutGoogleNative } from '../utils/googleAuth';
import { sounds } from '../utils/audio';

const AppContext = createContext(null);

export function AppProvider({ children }) {
  const [screen, setScreen] = useState('lobby'); // 'lobby' | 'matchmaking' | 'game'
  const [activeModal, setActiveModal] = useState(null); // null | 'online' | 'auth' | 'passplay' | 'spin' | 'seven' | 'settings' | 'leaderboard' | 'rules' | 'notify'
  const [toast, setToast] = useState(null);

  const [user, setUser] = useState(() => ({
    id: localStorage.getItem('lk_user_id') || localStorage.getItem('lk_guest_id') || 'guest_local',
    username: localStorage.getItem('lk_name') || 'Guest 3417',
    coins: parseInt(localStorage.getItem('lk_coins') || '500', 10),
    gems: parseInt(localStorage.getItem('lk_gems') || '50', 10),
    level: 1,
    avatar: localStorage.getItem('lk_avatar') || '👑',
    pictureUrl: null,
    authProvider: 'guest',
    stats: { matches: 0, wins: 0, trophies: 50 }
  }));

  const [token, setToken] = useState(() => localStorage.getItem('lk_auth_token') || null);
  const [onlineStats, setOnlineStats] = useState({ onlineSockets: 1, waitingRooms: 0, activeMatches: 0 });
  const [pingMs, setPingMs] = useState(null);
  const [hasUnreadNotify, setHasUnreadNotify] = useState(true);

  // Matchmaking & Online Room State
  const [roomCode, setRoomCode] = useState(null);
  const [myOnlineColor, setMyOnlineColor] = useState(0);
  const [isRoomHost, setIsRoomHost] = useState(false);
  const [roomPlayers, setRoomPlayers] = useState([]);
  const [roomMaxPlayers, setRoomMaxPlayers] = useState(4);
  const [mmCountdown, setMmCountdown] = useState(25);
  const [mmStatusText, setMmStatusText] = useState('Connecting to online players...');

  // Active Match Config (Online OR Local Pass & Play)
  const [matchConfig, setMatchConfig] = useState(null);

  const socketRef = useRef(null);
  const toastTimerRef = useRef(null);
  const gameEventHandlersRef = useRef({});

  const showToast = useCallback((msg, duration = 2800) => {
    setToast(msg);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToast(null), duration);
  }, []);

  const persistLocalUser = useCallback((u, tkn) => {
    if (!u) return;
    setUser(prev => ({
      ...prev,
      ...u,
      coins: typeof u.coins === 'number' ? u.coins : prev.coins,
      gems: typeof u.gems === 'number' ? u.gems : prev.gems
    }));
    localStorage.setItem('lk_name', u.username || 'Player');
    localStorage.setItem('lk_coins', String(u.coins ?? 500));
    localStorage.setItem('lk_gems', String(u.gems ?? 50));
    if (u.avatar) localStorage.setItem('lk_avatar', u.avatar);
    if (u.id) localStorage.setItem('lk_user_id', u.id);
    if (tkn) {
      setToken(tkn);
      localStorage.setItem('lk_auth_token', tkn);
    }
  }, []);

  const updateWallet = useCallback(async (coinsDelta = 0, gemsDelta = 0) => {
    setUser(prev => {
      const nextCoins = Math.max(0, (prev.coins || 0) + coinsDelta);
      const nextGems = Math.max(0, (prev.gems || 0) + gemsDelta);
      localStorage.setItem('lk_coins', String(nextCoins));
      localStorage.setItem('lk_gems', String(nextGems));
      return { ...prev, coins: nextCoins, gems: nextGems };
    });

    const activeToken = localStorage.getItem('lk_auth_token');
    if (activeToken) {
      try {
        const res = await fetch(`${SERVER_URL}/api/user/wallet`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`
          },
          body: JSON.stringify({ coinsDelta, gemsDelta })
        });
        const data = await res.json();
        if (data.success && data.user) {
          persistLocalUser(data.user, activeToken);
        }
      } catch {
        // Local update already applied
      }
    }
  }, [persistLocalUser]);

  // Fetch live online stats periodically
  const refreshStats = useCallback(async () => {
    try {
      const res = await fetch(`${SERVER_URL}/api/stats`);
      const data = await res.json();
      if (data.success) {
        const next = {
          onlineSockets: Math.max(1, data.onlineSockets || 1),
          waitingRooms: data.waitingRooms || 0,
          activeMatches: data.activeMatches || 0
        };
        // Keep the same object when nothing changed so the whole app tree
        // doesn't re-render every 15 seconds while the player is tapping.
        setOnlineStats(prev => (
          prev.onlineSockets === next.onlineSockets &&
          prev.waitingRooms === next.waitingRooms &&
          prev.activeMatches === next.activeMatches
        ) ? prev : next);
      }
    } catch {
      // Ignore stats error offline
    }
  }, []);

  // Auth Initialization
  useEffect(() => {
    let mounted = true;
    async function initAuth() {
      const savedToken = localStorage.getItem('lk_auth_token');
      if (savedToken) {
        try {
          const res = await fetch(`${SERVER_URL}/api/auth/me`, {
            headers: { Authorization: `Bearer ${savedToken}` }
          });
          const data = await res.json();
          if (mounted && data.success && data.user) {
            persistLocalUser(data.user, savedToken);
            return;
          }
        } catch {
          // fallback below
        }
      }

      // Guest recovery/creation
      const existingGuestId = localStorage.getItem('lk_guest_id');
      const savedName = localStorage.getItem('lk_name') || `Guest ${Math.floor(1000 + Math.random() * 9000)}`;
      try {
        const res = await fetch(`${SERVER_URL}/api/auth/guest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ existingGuestId, name: savedName, avatar: '👑' })
        });
        const data = await res.json();
        if (mounted && data.success && data.user) {
          localStorage.setItem('lk_guest_id', data.user.id);
          persistLocalUser(data.user, data.token);
        }
      } catch {
        const fallbackId = existingGuestId || `guest_${Math.random().toString(36).slice(2, 9)}`;
        localStorage.setItem('lk_guest_id', fallbackId);
        if (mounted) {
          persistLocalUser({
            id: fallbackId,
            username: savedName,
            coins: parseInt(localStorage.getItem('lk_coins') || '500', 10),
            gems: parseInt(localStorage.getItem('lk_gems') || '50', 10),
            level: 1,
            avatar: '👑',
            authProvider: 'guest'
          }, null);
        }
      }
    }

    initAuth().then(() => {
      if (mounted) ensureSocket();
    });
    refreshStats();
    const iv = setInterval(refreshStats, 15000);
    return () => {
      mounted = false;
      clearInterval(iv);
    };
  }, [persistLocalUser, refreshStats]);

  // Connect or reuse Socket.IO
  const ensureSocket = useCallback(() => {
    if (socketRef.current && (socketRef.current.connected || socketRef.current.active)) {
      return socketRef.current;
    }

    if (socketRef.current) {
      socketRef.current.disconnect();
      socketRef.current = null;
    }

    const activeToken = localStorage.getItem('lk_auth_token');
    const s = io(SERVER_URL, {
      transports: ['websocket', 'polling'],
      upgrade: true,
      rememberUpgrade: true,
      reconnectionAttempts: 10,
      timeout: 15000,
      auth: {
        token: activeToken,
        userId: user.id,
        name: user.username,
        avatar: user.avatar || '👑',
        flag: '🇮🇳'
      }
    });

    const measurePing = () => {
      if (!s.connected) return;
      const t0 = performance.now();
      s.emit('ping_check', () => {
        const next = Math.round(performance.now() - t0);
        // Avoid a full app re-render when the ping reading barely moved.
        setPingMs(prev => (prev !== null && Math.abs(prev - next) < 10 ? prev : next));
      });
    };

    s.on('connect', () => {
      console.log('[Socket] Connected:', s.id);
      measurePing();
    });

    s.on('disconnect', () => {
      setPingMs(null);
    });

    const pingIv = setInterval(measurePing, 8000);
    s.once('disconnect', () => clearInterval(pingIv));

    s.on('connect_error', () => {
      setPingMs(null);
      setMmStatusText('Waking up game server... please wait a moment');
    });

    s.on('player_list_updated', (data) => {
      setRoomPlayers(data.players || []);
      if (data.maxPlayers) setRoomMaxPlayers(data.maxPlayers);
      if (typeof data.remainingSec === 'number') setMmCountdown(data.remainingSec);
    });

    s.on('matchmaking_tick', (data) => {
      if (typeof data.remainingSec === 'number') {
        setMmCountdown(data.remainingSec);
        if (data.remainingSec > 0) {
          setMmStatusText(`Searching for real online players... (${data.playersCount}/${data.maxPlayers})`);
        } else {
          setMmStatusText('Assigning smart opponents & starting...');
        }
      }
    });

    s.on('game_started', (data) => {
      setRoomPlayers(data.players || []);
      setMmStatusText('Match Found! Launching Board...');
      setTimeout(() => {
        setActiveModal(null);
        setMatchConfig({
          mode: 'online',
          players: data.players || [],
          activeColors: data.activeColors || [0, 1, 2, 3],
          currentTurnColor: data.currentTurnColor ?? 0,
          pot: data.pot || 2000,
          maxSkips: data.maxSkips || 3
        });
        setScreen('game');
      }, 100);
    });

    s.on('dice_rolled', (data) => {
      gameEventHandlersRef.current.onDiceRolled?.(data);
    });

    s.on('token_moved', (data) => {
      gameEventHandlersRef.current.onTokenMoved?.(data);
    });

    s.on('bonus_turn', (data) => {
      gameEventHandlersRef.current.onBonusTurn?.(data);
    });

    s.on('turn_changed', (data) => {
      gameEventHandlersRef.current.onTurnChanged?.(data);
    });

    s.on('turn_skipped', (data) => {
      gameEventHandlersRef.current.onTurnSkipped?.(data);
    });

    s.on('player_eliminated', (data) => {
      gameEventHandlersRef.current.onPlayerEliminated?.(data);
    });

    s.on('game_over', (data) => {
      gameEventHandlersRef.current.onGameOver?.(data);
    });

    s.on('reaction_received', (data) => {
      gameEventHandlersRef.current.onReaction?.(data);
    });

    s.on('chat_received', (data) => {
      gameEventHandlersRef.current.onChat?.(data);
    });

    s.on('player_left', (data) => {
      if (data && data.players) setRoomPlayers(data.players);
      gameEventHandlersRef.current.onPlayerLeft?.(data);
    });

    s.on('error_msg', (msg) => {
      showToast(`⚠️ ${msg}`);
    });

    socketRef.current = s;
    return s;
  }, [user, showToast]);

  const disconnectSocket = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.emit('cancel_matchmaking');
      socketRef.current.disconnect();
      socketRef.current = null;
    }
    setRoomCode(null);
    setRoomPlayers([]);
  }, []);

  const startQuickMatch = useCallback((wantedPlayers, betAmount) => {
    const s = ensureSocket();
    setActiveModal(null);
    setScreen('matchmaking');
    setRoomMaxPlayers(wantedPlayers);
    setMmCountdown(25);
    setMmStatusText(`Searching for ${wantedPlayers}-Player real opponents...`);
    setRoomPlayers([{
      userId: user.id,
      name: user.username,
      avatar: user.avatar || 'king',
      pictureUrl: user.pictureUrl || null,
      flag: user.flag || 'IN',
      coins: user.coins || 10000,
      color: 0,
      isHost: true,
      isBot: false
    }]);

    s.emit('quick_match', {
      numPlayers: wantedPlayers,
      bet: betAmount,
      flag: user.flag || 'IN'
    }, (res) => {
      if (res && res.success) {
        setRoomCode(res.roomCode);
        setMyOnlineColor(res.yourColor);
        setIsRoomHost(res.yourColor === 0);
        setRoomPlayers(res.players || []);
        if (typeof res.remainingSec === 'number') {
          setMmCountdown(res.remainingSec);
        }
      }
    });
  }, [ensureSocket, user]);

  const startWithBotsNow = useCallback(() => {
    if (socketRef.current) {
      sounds.playClick();
      setMmStatusText('Adding smart players & starting...');
      socketRef.current.emit('start_with_bots');
    }
  }, []);

  const cancelMatchmaking = useCallback(() => {
    sounds.playClick();
    disconnectSocket();
    setScreen('lobby');
  }, [disconnectSocket]);

  const createPrivateRoom = useCallback((wantedPlayers, betAmount) => {
    const s = ensureSocket();
    return new Promise((resolve) => {
      s.emit('create_room', { numPlayers: wantedPlayers, bet: betAmount, flag: '🇮🇳' }, (res) => {
        if (res && res.success) {
          setRoomCode(res.roomCode);
          setMyOnlineColor(res.yourColor);
          setIsRoomHost(true);
          setRoomMaxPlayers(wantedPlayers);
          setRoomPlayers(res.players || []);
        }
        resolve(res);
      });
    });
  }, [ensureSocket]);

  const joinPrivateRoom = useCallback((code) => {
    const s = ensureSocket();
    return new Promise((resolve) => {
      s.emit('join_room', { code, flag: '🇮🇳' }, (res) => {
        if (res && res.success) {
          setRoomCode(res.roomCode);
          setMyOnlineColor(res.yourColor);
          setIsRoomHost(false);
          setRoomPlayers(res.players || []);
        }
        resolve(res);
      });
    });
  }, [ensureSocket]);

  const startPrivateRoomGame = useCallback(() => {
    if (socketRef.current) {
      socketRef.current.emit('start_game');
    }
  }, []);

  const loginManual = useCallback(async (identifier, password) => {
    try {
      const res = await fetch(`${SERVER_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password })
      });
      const data = await res.json();
      if (data.success && data.user) {
        persistLocalUser(data.user, data.token);
        return { success: true, message: `Welcome back, ${data.user.username}!` };
      }
      return { success: false, message: data.message || 'Invalid username or password.' };
    } catch {
      return { success: false, message: 'Server connection error. Please try again.' };
    }
  }, [persistLocalUser]);

  const registerManual = useCallback(async (username, email, password, avatar = '👑') => {
    try {
      const res = await fetch(`${SERVER_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password, avatar })
      });
      const data = await res.json();
      if (data.success && data.user) {
        persistLocalUser(data.user, data.token);
        return { success: true, message: 'Account created successfully!' };
      }
      return { success: false, message: data.message || 'Registration failed.' };
    } catch {
      return { success: false, message: 'Server connection error. Please try again.' };
    }
  }, [persistLocalUser]);

  const loginGoogle = useCallback(async (displayNameOrUserInfo) => {
    const isProfileObj = displayNameOrUserInfo && typeof displayNameOrUserInfo === 'object';
    const clean = (isProfileObj ? displayNameOrUserInfo.name : displayNameOrUserInfo || 'Google Player').trim();
    const dummyGoogleId = 'g_' + Math.abs(clean.split('').reduce((a, b) => ((a << 5) - a) + b.charCodeAt(0), 0));
    const userInfo = isProfileObj
      ? displayNameOrUserInfo
      : {
          sub: dummyGoogleId,
          name: clean,
          email: `${clean.toLowerCase().replace(/[^a-z0-9]/g, '')}@gmail.com`,
          picture: ''
        };

    try {
      const res = await fetch(`${SERVER_URL}/api/auth/google`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userInfo })
      });
      const data = await res.json();
      if (data.success && data.user) {
        persistLocalUser(data.user, data.token);
        return { success: true, message: 'Google Sign-in successful!' };
      }
      return { success: false, message: data.message || 'Google login failed.' };
    } catch {
      return { success: false, message: 'Google authentication error. Try again.' };
    }
  }, [persistLocalUser]);

  const logoutToGuest = useCallback(async () => {
    localStorage.removeItem('lk_auth_token');
    setToken(null);
    signOutGoogleNative();
    const existingGuestId = localStorage.getItem('lk_guest_id');
    try {
      const res = await fetch(`${SERVER_URL}/api/auth/guest`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ existingGuestId, avatar: '👑' })
      });
      const data = await res.json();
      if (data.success && data.user) {
        localStorage.setItem('lk_guest_id', data.user.id);
        persistLocalUser(data.user, data.token);
        return;
      }
    } catch {
      // Fallback locally
    }
    persistLocalUser({
      id: existingGuestId || 'guest_local',
      username: 'Guest ' + Math.floor(1000 + Math.random() * 9000),
      coins: 500,
      gems: 10,
      avatar: '👑',
      authProvider: 'guest'
    }, null);
  }, [persistLocalUser]);

  const updateProfile = useCallback(async (newName, newAvatar) => {
    const clean = (newName || user.username || '').trim().slice(0, 14);
    if (clean.length < 2) return;
    setUser(prev => {
      localStorage.setItem('lk_name', clean);
      if (newAvatar) localStorage.setItem('lk_avatar', newAvatar);
      return { ...prev, username: clean, avatar: newAvatar || prev.avatar };
    });
    const activeToken = localStorage.getItem('lk_auth_token');
    if (activeToken) {
      try {
        const res = await fetch(`${SERVER_URL}/api/auth/update`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${activeToken}`
          },
          body: JSON.stringify({ name: clean, avatar: newAvatar || user.avatar })
        });
        const data = await res.json();
        if (data.success && data.user) persistLocalUser(data.user, activeToken);
      } catch {
        // Already updated locally
      }
    }
  }, [persistLocalUser, user.username, user.avatar]);

  const startLocalPassAndPlay = useCallback((wantedPlayers, betAmount, customNames = []) => {
    const colors = wantedPlayers === 2 ? [0, 2] : wantedPlayers === 3 ? [0, 1, 2] : [0, 1, 2, 3];
    setActiveModal(null);
    setMatchConfig({
      mode: 'local',
      players: colors.map((c, idx) => ({
        color: c,
        name: (customNames[idx] && customNames[idx].trim()) || `Player ${idx + 1}`,
        flag: 'IN',
        country: 'Local',
        avatar: ['king', 'emerald', 'queen', 'ninja'][c],
        coins: betAmount * 10,
        isBot: false
      })),
      activeColors: colors,
      currentTurnColor: colors[0],
      pot: betAmount * wantedPlayers,
      maxSkips: 3
    });
    setScreen('game');
  }, []);

  const leaveMatchToLobby = useCallback(() => {
    if (matchConfig?.mode === 'online') {
      disconnectSocket();
    }
    setMatchConfig(null);
    setScreen('lobby');
  }, [matchConfig, disconnectSocket]);

  const registerGameHandlers = useCallback((handlers) => {
    gameEventHandlersRef.current = handlers || {};
  }, []);

  return (
    <AppContext.Provider value={{
      screen, setScreen,
      activeModal, setActiveModal,
      toast, showToast,
      user, token, persistLocalUser, updateWallet,
      onlineStats, pingMs, refreshStats,
      hasUnreadNotify, setHasUnreadNotify,
      roomCode, onlineRoomCode: roomCode, setRoomCode,
      myOnlineColor, setMyOnlineColor,
      isRoomHost, setIsRoomHost,
      roomPlayers, setRoomPlayers,
      roomMaxPlayers, setRoomMaxPlayers,
      mmCountdown, mmStatusText,
      matchConfig, setMatchConfig,
      ensureSocket, disconnectSocket, socketRef,
      startQuickMatch, startWithBotsNow, cancelMatchmaking,
      createPrivateRoom, joinPrivateRoom, startPrivateRoomGame,
      loginManual, registerManual, loginGoogle, logoutToGuest, updateProfile,
      startLocalPassAndPlay, leaveMatchToLobby,
      registerGameHandlers
    }}>
      {children}
      {toast && <div className="react-toast">{toast}</div>}
    </AppContext.Provider>
  );
}

export function useApp() {
  return useContext(AppContext);
}
