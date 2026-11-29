// ================= LUDO KING REALTIME BACKEND SERVER =================
const express = require('express');
const http = require('http');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { Server } = require('socket.io');

// Load local .env file if present (never required in production like Render)
for (const envPath of [path.join(__dirname, '.env'), path.join(__dirname, '..', '.env')]) {
  if (fs.existsSync(envPath)) {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const line of lines) {
      const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
      if (m && !process.env[m[1]]) {
        process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, '');
      }
    }
  }
}

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  }
});

const PORT = process.env.PORT || 3000;

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept, Authorization');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(204);
  }
  next();
});

app.use(express.json());
app.use(express.urlencoded({ extended: true }));

const rootWwwPath = path.join(__dirname, '..', 'www');
const localWwwPath = path.join(__dirname, 'www');
const activeStaticPath = fs.existsSync(rootWwwPath) ? rootWwwPath : (fs.existsSync(localWwwPath) ? localWwwPath : null);
if (activeStaticPath) {
  app.use(express.static(activeStaticPath));
}

// ================= PERSISTENT CLOUD DATABASE (POSTGRESQL + LOCAL FALLBACK) =================
const db = require('./db');

function getUsers() {
  return db.getUsersMap();
}

async function saveUser(user) {
  return db.upsertUser(user);
}

// Password & Token Utilities
function hashPassword(password, salt) {
  return crypto.pbkdf2Sync(password, salt, 1000, 64, 'sha512').toString('hex');
}

function generateToken() {
  return crypto.randomBytes(32).toString('hex');
}

function findUserByToken(token) {
  if (!token) return null;
  return Object.values(getUsers()).find(u => u.token === token) || null;
}

function sanitizeUser(u) {
  if (!u) return null;
  const { passwordHash, salt, ...safe } = u;
  return safe;
}

// ================= AUTHENTICATION REST APIS =================

// 1. REGISTER NEW USER (Manual Account)
app.post('/api/auth/register', async (req, res) => {
  const { username, email, password, avatar = '👑' } = req.body || {};
  const cleanName = (username || '').trim();
  const cleanEmail = (email || '').trim().toLowerCase();

  if (!cleanName || cleanName.length < 2) {
    return res.status(400).json({ success: false, message: 'Username must be at least 2 characters.' });
  }
  if (!password || password.length < 4) {
    return res.status(400).json({ success: false, message: 'Password must be at least 4 characters.' });
  }

  // Check if username or email already exists
  const existing = Object.values(getUsers()).find(
    u => u.username.toLowerCase() === cleanName.toLowerCase() || (cleanEmail && u.email && u.email.toLowerCase() === cleanEmail)
  );
  if (existing) {
    return res.status(400).json({ success: false, message: 'Username or Email is already registered.' });
  }

  const userId = 'usr_' + crypto.randomUUID().slice(0, 8);
  const salt = crypto.randomBytes(16).toString('hex');
  const token = generateToken();

  const newUser = {
    id: userId,
    username: cleanName,
    email: cleanEmail || null,
    avatar: avatar || '👑',
    pictureUrl: null,
    authProvider: 'manual',
    passwordHash: hashPassword(password, salt),
    salt,
    token,
    coins: 10000,
    gems: 50,
    level: 1,
    stats: { matches: 0, wins: 0, trophies: 100 },
    createdAt: new Date().toISOString()
  };

  await saveUser(newUser);
  console.log(`[Auth] Registered new user: ${cleanName} (${userId})`);

  res.json({
    success: true,
    message: 'Account created successfully!',
    token,
    user: sanitizeUser(newUser)
  });
});

// 2. LOGIN (Manual Account)
app.post('/api/auth/login', async (req, res) => {
  const { identifier, password } = req.body || {};
  const cleanId = (identifier || '').trim().toLowerCase();

  if (!cleanId || !password) {
    return res.status(400).json({ success: false, message: 'Please provide username/email and password.' });
  }

  const user = Object.values(getUsers()).find(
    u => (u.username && u.username.toLowerCase() === cleanId) || (u.email && u.email.toLowerCase() === cleanId)
  );

  if (!user || !user.salt || !user.passwordHash) {
    return res.status(401).json({ success: false, message: 'Invalid username/email or password.' });
  }

  const inputHash = hashPassword(password, user.salt);
  if (inputHash !== user.passwordHash) {
    return res.status(401).json({ success: false, message: 'Invalid username/email or password.' });
  }

  user.token = generateToken();
  await saveUser(user);
  console.log(`[Auth] User logged in: ${user.username} (${user.id})`);

  res.json({
    success: true,
    token: user.token,
    user: sanitizeUser(user)
  });
});

// 3. GOOGLE SIGN-IN (Google Auth & One-Tap)
app.post('/api/auth/google', async (req, res) => {
  const { credential, userInfo } = req.body || {};
  let email = '';
  let name = '';
  let picture = '';
  let googleId = '';

  if (userInfo && (userInfo.email || userInfo.name)) {
    email = (userInfo.email || '').toLowerCase();
    name = (userInfo.name || 'Google Player').slice(0, 14);
    picture = userInfo.picture || '';
    googleId = userInfo.sub || userInfo.id || '';
  } else if (credential) {
    try {
      const parts = credential.split('.');
      if (parts.length >= 2) {
        const payloadStr = Buffer.from(parts[1], 'base64').toString('utf8');
        const payload = JSON.parse(payloadStr);
        email = (payload.email || '').toLowerCase();
        name = (payload.name || payload.given_name || 'Google Player').slice(0, 14);
        picture = payload.picture || '';
        googleId = payload.sub || '';
      }
    } catch (e) {
      console.warn('[Auth] Error decoding Google credential:', e);
    }
  }

  if (!email && !googleId) {
    return res.status(400).json({ success: false, message: 'Invalid Google authentication data.' });
  }

  // Find existing user by googleId or email
  let user = Object.values(getUsers()).find(
    u => (googleId && u.googleId === googleId) || (email && u.email && u.email.toLowerCase() === email)
  );

  if (user) {
    user.googleId = googleId || user.googleId;
    user.pictureUrl = picture || user.pictureUrl;
    user.token = generateToken();
    user.authProvider = 'google';
  } else {
    const userId = 'usr_g_' + (googleId ? googleId.slice(-6) : crypto.randomUUID().slice(0, 6));
    user = {
      id: userId,
      username: name || 'Player ' + userId.slice(-4),
      email: email || null,
      avatar: '👑',
      pictureUrl: picture || null,
      googleId: googleId || null,
      authProvider: 'google',
      token: generateToken(),
      coins: 15000,
      gems: 100,
      level: 1,
      stats: { matches: 0, wins: 0, trophies: 150 },
      createdAt: new Date().toISOString()
    };
  }

  await saveUser(user);
  console.log(`[Auth] Google login successful: ${user.username} (${user.id})`);

  res.json({
    success: true,
    token: user.token,
    user: sanitizeUser(user)
  });
});

// 4. GUEST LOGIN (Persistent Unique Guest Account)
app.post('/api/auth/guest', async (req, res) => {
  const { existingGuestId, name, avatar = '👤' } = req.body || {};
  const allUsers = getUsers();

  let user = null;
  if (existingGuestId && allUsers[existingGuestId]) {
    user = allUsers[existingGuestId];
  } else {
    const guestSuffix = Math.floor(1000 + Math.random() * 9000);
    const userId = 'guest_' + crypto.randomUUID().slice(0, 8);
    user = {
      id: userId,
      username: (name || 'Guest ' + guestSuffix).slice(0, 14),
      email: null,
      avatar: avatar || '👤',
      pictureUrl: null,
      authProvider: 'guest',
      token: generateToken(),
      coins: 10000,
      gems: 50,
      level: 1,
      stats: { matches: 0, wins: 0, trophies: 50 },
      createdAt: new Date().toISOString()
    };
    await saveUser(user);
    console.log(`[Auth] Created persistent guest account: ${user.username} (${user.id})`);
  }

  res.json({
    success: true,
    token: user.token,
    user: sanitizeUser(user)
  });
});

// 5. CURRENT USER PROFILE (/api/auth/me)
app.get('/api/auth/me', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const user = findUserByToken(token);

  if (!user) {
    return res.status(401).json({ success: false, message: 'Session expired or invalid.' });
  }

  res.json({
    success: true,
    user: sanitizeUser(user)
  });
});

// 6. UPDATE PROFILE (Name, Avatar, Country)
app.post('/api/auth/update', async (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const user = findUserByToken(token);

  if (!user) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }

  const { name, avatar, country, flag } = req.body || {};
  if (name && name.trim().length >= 2) user.username = name.trim().slice(0, 14);
  if (avatar) user.avatar = avatar;
  if (country) user.country = country;
  if (flag) user.flag = flag;

  await saveUser(user);
  res.json({ success: true, user: sanitizeUser(user) });
});

// 7. SYNC WALLET / REWARDS (Lucky Wheel, Daily Gift, 7 Up 7 Down)
app.post('/api/user/wallet', async (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const user = findUserByToken(token);

  if (!user) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }

  const { coinsDelta = 0, gemsDelta = 0 } = req.body || {};
  const cDelta = parseInt(coinsDelta, 10) || 0;
  const gDelta = parseInt(gemsDelta, 10) || 0;
  user.coins = Math.max(0, (user.coins || 0) + cDelta);
  user.gems = Math.max(0, (user.gems || 0) + gDelta);
  await saveUser(user);

  res.json({ success: true, user: sanitizeUser(user) });
});

// 8. USER MATCH HISTORY
app.get('/api/user/matches', async (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.replace(/^Bearer\s+/i, '').trim();
  const user = findUserByToken(token);

  if (!user) {
    return res.status(401).json({ success: false, message: 'Unauthorized' });
  }

  const history = await db.getMatchHistory(user.id, 15);
  res.json({ success: true, matches: history });
});

// 9. GLOBAL LEADERBOARD
app.get('/api/leaderboard', async (req, res) => {
  const top = await db.getLeaderboard(20);
  res.json({ success: true, leaderboard: top });
});

// 10. LIVE SERVER STATS
app.get('/api/stats', (req, res) => {
  const waitingRooms = Object.values(rooms).filter(r => r.status === 'waiting').length;
  const activeMatches = Object.values(rooms).filter(r => r.status === 'in_game').length;
  res.json({
    success: true,
    onlineSockets: io.engine ? io.engine.clientsCount : 0,
    waitingRooms,
    activeMatches,
    matchmakingWaitSec: MATCHMAKING_WAIT_SEC,
    dbMode: db.isCloudDb() ? 'postgresql' : 'local_json'
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({
    status: 'online',
    dbMode: db.isCloudDb() ? 'postgresql' : 'local_json',
    activeRooms: Object.keys(rooms).length,
    totalRegisteredUsers: Object.keys(getUsers()).length,
    timestamp: new Date().toISOString()
  });
});

// ================= REALTIME MULTIPLAYER MATCH ENGINE =================
const rooms = {};
const MATCHMAKING_WAIT_SEC = 25; // Wait 25s to pair real users first before adding bots
const HUMAN_TURN_TIMEOUT_MS = parseInt(process.env.TURN_TIMEOUT_MS || '15000', 10); // 15s turn timer before counting as a skip
const MAX_TURN_SKIPS = 3; // 3 skips = elimination / opponent wins & room destroyed

const HUMAN_BOTS = [
  { name: 'Aravind', flag: '🇮🇳', country: 'India', avatar: '👨' },
  { name: 'Surya Reddy', flag: '🇮🇳', country: 'India', avatar: '🌻' },
  { name: 'Queen B', flag: '🇺🇸', country: 'USA', avatar: '👩' },
  { name: 'Rohan J.', flag: '🇮🇳', country: 'India', avatar: '👑' },
  { name: 'Alex M.', flag: '🇬🇧', country: 'UK', avatar: '⚡' },
  { name: 'David K.', flag: '🇦🇺', country: 'Australia', avatar: '🦁' },
  { name: 'Priya S.', flag: '🇮🇳', country: 'India', avatar: '🌸' },
  { name: 'Vikram S.', flag: '🇮🇳', country: 'India', avatar: '🐯' },
  { name: 'Sophia L.', flag: '🇨🇦', country: 'Canada', avatar: '💎' },
  { name: 'Kabir Khan', flag: '🇮🇳', country: 'India', avatar: '🎯' }
];

// Ludo board geometry constants (must match client www/js/game.js)
const START_SQUARES = [0, 13, 26, 39];
const STAR_SQUARES = [8, 21, 34, 47];
const SAFE_SQUARES = [...START_SQUARES, ...STAR_SQUARES];
const COLOR_NAMES = ['Red', 'Green', 'Yellow', 'Blue'];

function generateRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 4; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return rooms[code] ? generateRoomCode() : code;
}

function createFreshBoard() {
  return {
    0: [-1, -1, -1, -1],
    1: [-1, -1, -1, -1],
    2: [-1, -1, -1, -1],
    3: [-1, -1, -1, -1]
  };
}

function getLegalMoves(board, p, d) {
  const res = [];
  const tokens = board[p] || [-1, -1, -1, -1];
  tokens.forEach((k, i) => {
    if (k < 0) {
      if (d === 6) res.push(i);
    } else if (k + d <= 56) {
      res.push(i);
    }
  });
  return res;
}

function isThreatened(board, activeColors, p, posK) {
  if (posK < 0 || posK > 50) return false;
  const sq = (START_SQUARES[p] + posK) % 52;
  if (SAFE_SQUARES.includes(sq)) return false;
  return activeColors.some(opp => {
    if (opp === p) return false;
    return (board[opp] || []).some(oppK => {
      if (oppK < 0 || oppK > 50) return false;
      const oppSq = (START_SQUARES[opp] + oppK) % 52;
      const dist = (sq - oppSq + 52) % 52;
      return dist >= 1 && dist <= 6;
    });
  });
}

function pickSmartBotMove(board, activeColors, p, moves, d) {
  let bestMove = moves[0];
  let bestScore = -1e9;
  const tokensOut = (board[p] || []).filter(k => k >= 0 && k < 56).length;

  moves.forEach(i => {
    const k = board[p][i];
    const targetK = k < 0 ? 0 : k + d;
    let score = Math.random() * 2 + (k < 0 ? 0 : k) * 0.35;

    if (targetK <= 50) {
      const land = (START_SQUARES[p] + targetK) % 52;
      if (!SAFE_SQUARES.includes(land)) {
        const canCapture = activeColors.some(q =>
          q !== p && (board[q] || []).some(x => x >= 0 && x <= 50 && (START_SQUARES[q] + x) % 52 === land)
        );
        if (canCapture) score += 160;
      }
      if (SAFE_SQUARES.includes(land)) score += 45;
      if (isThreatened(board, activeColors, p, targetK)) score -= 35;
    }

    if (k >= 0 && isThreatened(board, activeColors, p, k)) score += 40;
    if (targetK === 56) score += 130;
    if (k < 0) score += (tokensOut < 2 ? 95 : 65);
    if (targetK > 50 && targetK < 56) score += 50;

    if (score > bestScore) {
      bestScore = score;
      bestMove = i;
    }
  });

  return bestMove;
}

function clearRoomTimers(room) {
  if (!room) return;
  if (room.botTimer) {
    clearTimeout(room.botTimer);
    room.botTimer = null;
  }
  if (room.mmTickInterval) {
    clearInterval(room.mmTickInterval);
    room.mmTickInterval = null;
  }
  if (room.turnActionTimer) {
    clearTimeout(room.turnActionTimer);
    room.turnActionTimer = null;
  }
}

async function destroyRoom(roomCode, reason = 'finished') {
  const room = rooms[roomCode];
  if (!room) return;
  clearRoomTimers(room);
  try {
    const socketsInRoom = await io.in(roomCode).fetchSockets();
    for (const s of socketsInRoom) {
      s.leave(roomCode);
      if (s.currentRoom === roomCode) s.currentRoom = null;
    }
  } catch (err) {
    console.warn('[Room Cleanup] fetchSockets error:', err.message);
  }
  delete rooms[roomCode];
  console.log(`[Room Destroyed] ${roomCode} (${reason})`);
}

async function awardWinnerAndFinish(roomCode, winnerPlayer, reason = 'completed') {
  const room = rooms[roomCode];
  if (!room || room.status === 'finished') return;

  room.status = 'finished';
  clearRoomTimers(room);

  const potWon = (room.betAmount || 500) * room.players.length;
  console.log(`[Game Won] ${winnerPlayer.name} won room ${roomCode} (${reason})! Prize: ${potWon}`);

  const allUsers = getUsers();
  for (const p of room.players) {
    if (!p.isBot && p.userId && allUsers[p.userId]) {
      const u = allUsers[p.userId];
      u.stats = u.stats || { matches: 0, wins: 0, trophies: 50 };
      u.stats.matches = (u.stats.matches || 0) + 1;
      if (p.color === winnerPlayer.color) {
        u.coins = (u.coins || 0) + potWon;
        u.stats.wins = (u.stats.wins || 0) + 1;
        u.stats.trophies = (u.stats.trophies || 50) + 25;
        console.log(`[DB Award] Credited ${potWon} coins to ${u.username}. New balance: ${u.coins}`);
      }
      await saveUser(u);
    }
  }

  await db.recordMatch({
    roomCode,
    mode: room.isQuickMatch ? 'quick_match' : 'private_room',
    playerCount: room.players.length,
    betAmount: room.betAmount || 500,
    prizePot: potWon,
    winnerUserId: winnerPlayer.userId,
    winnerName: winnerPlayer.name,
    winnerColor: winnerPlayer.color,
    players: room.players.map(p => ({
      userId: p.userId,
      name: p.name,
      color: p.color,
      isBot: !!p.isBot
    }))
  });

  io.to(roomCode).emit('game_over', {
    winnerColor: winnerPlayer.color,
    winnerName: winnerPlayer.name,
    userId: winnerPlayer.userId,
    prizePot: potWon,
    reason
  });

  await destroyRoom(roomCode, reason);
}

function handlePlayerTimeoutSkip(roomCode, activePlayer) {
  const room = rooms[roomCode];
  if (!room || room.status !== 'in_game') return;
  if (room.currentTurnColor !== activePlayer.color) return;

  if (room.turnActionTimer) {
    clearTimeout(room.turnActionTimer);
    room.turnActionTimer = null;
  }

  room.skips = room.skips || {};
  const nextSkips = (room.skips[activePlayer.color] || 0) + 1;
  room.skips[activePlayer.color] = nextSkips;

  console.log(`[Turn Skipped] Room ${roomCode}: ${activePlayer.name} (${COLOR_NAMES[activePlayer.color]}) skip ${nextSkips}/${MAX_TURN_SKIPS}`);

  io.to(roomCode).emit('turn_skipped', {
    playerColor: activePlayer.color,
    playerName: activePlayer.name,
    skips: nextSkips,
    maxSkips: MAX_TURN_SKIPS
  });

  if (nextSkips < MAX_TURN_SKIPS) {
    advanceTurn(roomCode);
    return;
  }

  // Reached 3 skips: Eliminate player!
  activePlayer.eliminated = true;
  room.board[activePlayer.color] = [-1, -1, -1, -1];
  const prevColors = [...room.activeColors];
  const elimPos = prevColors.indexOf(activePlayer.color);
  room.activeColors = room.activeColors.filter(c => c !== activePlayer.color);

  io.to(roomCode).emit('player_eliminated', {
    playerColor: activePlayer.color,
    playerName: activePlayer.name,
    reason: '3_skips',
    activeColors: room.activeColors
  });

  const remainingPlayers = room.players.filter(p => room.activeColors.includes(p.color) && !p.eliminated);
  const remainingHumans = remainingPlayers.filter(p => !p.isBot);

  if (remainingPlayers.length === 1 || remainingHumans.length === 0) {
    if (remainingPlayers.length > 0) {
      awardWinnerAndFinish(roomCode, remainingPlayers[0], 'opponent_3_skips');
    } else {
      destroyRoom(roomCode, 'all_eliminated');
    }
    return;
  }

  // Advance to next surviving player cleanly
  const nextColor = prevColors
    .slice(elimPos + 1)
    .concat(prevColors.slice(0, elimPos))
    .find(c => room.activeColors.includes(c)) ?? room.activeColors[0];

  room.currentTurnColor = nextColor;
  room.turnPhase = 'roll';
  room.consecutiveSixes = 0;

  const nextPlayer = room.players.find(p => p.color === nextColor);
  io.to(roomCode).emit('turn_changed', {
    nextPlayerColor: nextColor,
    userId: nextPlayer ? nextPlayer.userId : null
  });
  scheduleTurn(roomCode, 850);
}

function startMatchSession(roomCode) {
  const room = rooms[roomCode];
  if (!room || room.status !== 'waiting') return;

  if (room.botTimer) { clearTimeout(room.botTimer); room.botTimer = null; }
  if (room.mmTickInterval) { clearInterval(room.mmTickInterval); room.mmTickInterval = null; }

  room.players.sort((a, b) => a.color - b.color);
  room.status = 'in_game';
  room.activeColors = room.players.map(p => p.color);
  room.currentTurnColor = room.activeColors[0];
  room.board = createFreshBoard();
  room.turnPhase = 'roll';
  room.consecutiveSixes = 0;
  room.lastDiceVal = 1;
  room.skips = {};
  room.activeColors.forEach(c => { room.skips[c] = 0; });

  console.log(`[Match Started] Room ${roomCode}:`, room.players.map(p => `${p.name} (${p.colorName}${p.isBot ? ' - Bot' : ''})`).join(', '));

  io.to(roomCode).emit('player_list_updated', { players: room.players, maxPlayers: room.maxPlayers });
  io.to(roomCode).emit('game_started', {
    players: room.players,
    activeColors: room.activeColors,
    currentTurnColor: room.currentTurnColor,
    pot: room.betAmount * room.players.length,
    maxSkips: MAX_TURN_SKIPS
  });

  // Allow 1.3s for clients to finish launching game board before first turn/bot fires
  scheduleTurn(roomCode, 1300);
}

// Fill remaining empty slots in room with realistic bots and start
function fillRoomWithBotsAndStart(roomCode) {
  const room = rooms[roomCode];
  if (!room || room.status !== 'waiting') return;

  const usedColors = room.players.map(p => p.color);
  const usedNames = room.players.map(p => p.name.toLowerCase());
  const availableBots = HUMAN_BOTS.filter(b => !usedNames.includes(b.name.toLowerCase()));

  const requiredColors = room.maxPlayers === 2 ? [0, 2] : room.maxPlayers === 3 ? [0, 1, 2] : [0, 1, 2, 3];

  requiredColors.forEach((col, idx) => {
    if (!usedColors.includes(col)) {
      const botProfile = availableBots[idx % availableBots.length] || { name: `Player ${col + 1}`, flag: '🌍', country: 'Global', avatar: '👑' };
      room.players.push({
        userId: `bot_${col}_${Date.now()}_${idx}`,
        id: `bot_${col}_${Date.now()}_${idx}`,
        name: botProfile.name,
        flag: botProfile.flag,
        country: botProfile.country,
        avatar: botProfile.avatar,
        color: col,
        colorName: COLOR_NAMES[col],
        isHost: false,
        isBot: true
      });
    }
  });

  startMatchSession(roomCode);
}

function advanceTurn(roomCode) {
  const room = rooms[roomCode];
  if (!room || room.status !== 'in_game') return;

  if (room.turnActionTimer) {
    clearTimeout(room.turnActionTimer);
    room.turnActionTimer = null;
  }

  const currIdx = room.activeColors.indexOf(room.currentTurnColor);
  const nextIdx = (currIdx + 1) % room.activeColors.length;
  room.currentTurnColor = room.activeColors[nextIdx];
  room.turnPhase = 'roll';
  room.consecutiveSixes = 0;

  const nextPlayer = room.players.find(p => p.color === room.currentTurnColor);
  console.log(`[Turn Advance] Room: ${roomCode} -> ${nextPlayer ? nextPlayer.name : room.currentTurnColor} (${COLOR_NAMES[room.currentTurnColor]}${nextPlayer && nextPlayer.isBot ? ' - Bot' : ''})`);

  io.to(roomCode).emit('turn_changed', {
    nextPlayerColor: room.currentTurnColor,
    userId: nextPlayer ? nextPlayer.userId : null
  });

  scheduleTurn(roomCode, 850);
}

function scheduleTurn(roomCode, botDelayMs = 950) {
  const room = rooms[roomCode];
  if (!room || room.status !== 'in_game') return;

  if (room.turnActionTimer) {
    clearTimeout(room.turnActionTimer);
    room.turnActionTimer = null;
  }

  const activePlayer = room.players.find(p => p.color === room.currentTurnColor);
  if (!activePlayer) return;

  if (activePlayer.isBot) {
    room.turnActionTimer = setTimeout(() => {
      performRoll(roomCode, activePlayer);
    }, botDelayMs);
  } else {
    // Human has 15s to roll; missing counts as a skip (3 skips = eliminated & opponent wins)
    room.turnActionTimer = setTimeout(() => {
      const r = rooms[roomCode];
      if (!r || r.status !== 'in_game' || r.currentTurnColor !== activePlayer.color) return;
      if (r.turnPhase === 'roll') {
        handlePlayerTimeoutSkip(roomCode, activePlayer);
      }
    }, HUMAN_TURN_TIMEOUT_MS);
  }
}

function performRoll(roomCode, activePlayer, isAfkAuto = false) {
  const room = rooms[roomCode];
  if (!room || room.status !== 'in_game') return;
  if (room.turnPhase !== 'roll' || room.currentTurnColor !== activePlayer.color) return;

  if (room.turnActionTimer) {
    clearTimeout(room.turnActionTimer);
    room.turnActionTimer = null;
  }

  const diceVal = Math.floor(Math.random() * 6) + 1;
  room.lastDiceVal = diceVal;
  room.consecutiveSixes = diceVal === 6 ? (room.consecutiveSixes || 0) + 1 : 0;

  console.log(`[Dice Rolled] Room: ${roomCode}, Player: ${activePlayer.name} (${COLOR_NAMES[activePlayer.color]}), Val: ${diceVal}`);

  io.to(roomCode).emit('dice_rolled', {
    playerColor: activePlayer.color,
    diceVal,
    userId: activePlayer.userId
  });

  // Rule: Three consecutive 6s loses turn
  if (room.consecutiveSixes === 3) {
    room.consecutiveSixes = 0;
    room.turnPhase = 'anim';
    room.turnActionTimer = setTimeout(() => advanceTurn(roomCode), 1300);
    return;
  }

  const validMoves = getLegalMoves(room.board, activePlayer.color, diceVal);
  if (validMoves.length === 0) {
    room.turnPhase = 'anim';
    room.turnActionTimer = setTimeout(() => advanceTurn(roomCode), 1250);
    return;
  }

  room.turnPhase = 'move';

  if (activePlayer.isBot || isAfkAuto) {
    // Wait for client dice roll animation (~450ms) + human-like pause (~500ms)
    room.turnActionTimer = setTimeout(() => {
      const r = rooms[roomCode];
      if (!r || r.status !== 'in_game' || r.turnPhase !== 'move' || r.currentTurnColor !== activePlayer.color) return;
      const movesNow = getLegalMoves(r.board, activePlayer.color, r.lastDiceVal);
      if (movesNow.length === 0) {
        return advanceTurn(roomCode);
      }
      const chosenIdx = pickSmartBotMove(r.board, r.activeColors, activePlayer.color, movesNow, r.lastDiceVal);
      performMove(roomCode, activePlayer, chosenIdx);
    }, 950);
  } else {
    // Human has 15s to move pawn; missing counts as a skip (3 skips = eliminated & opponent wins)
    room.turnActionTimer = setTimeout(() => {
      const r = rooms[roomCode];
      if (!r || r.status !== 'in_game' || r.turnPhase !== 'move' || r.currentTurnColor !== activePlayer.color) return;
      handlePlayerTimeoutSkip(roomCode, activePlayer);
    }, HUMAN_TURN_TIMEOUT_MS);
  }
}

function performMove(roomCode, activePlayer, requestedTokenIdx) {
  const room = rooms[roomCode];
  if (!room || room.status !== 'in_game') return;
  if (room.turnPhase !== 'move' || room.currentTurnColor !== activePlayer.color) return;

  if (room.turnActionTimer) {
    clearTimeout(room.turnActionTimer);
    room.turnActionTimer = null;
  }

  const diceVal = room.lastDiceVal;
  const validMoves = getLegalMoves(room.board, activePlayer.color, diceVal);
  if (validMoves.length === 0) {
    return advanceTurn(roomCode);
  }

  const tokenIndex = validMoves.includes(requestedTokenIdx) ? requestedTokenIdx : validMoves[0];
  const p = activePlayer.color;
  const startK = room.board[p][tokenIndex];
  const endK = startK < 0 ? 0 : startK + diceVal;
  room.board[p][tokenIndex] = endK;

  let captured = false;
  if (endK <= 50) {
    const landingSquare = (START_SQUARES[p] + endK) % 52;
    if (!SAFE_SQUARES.includes(landingSquare)) {
      room.activeColors.forEach(opp => {
        if (opp === p) return;
        room.board[opp].forEach((oppK, oppIdx) => {
          if (oppK >= 0 && oppK <= 50 && (START_SQUARES[opp] + oppK) % 52 === landingSquare) {
            room.board[opp][oppIdx] = -1;
            captured = true;
          }
        });
      });
    }
  }

  room.turnPhase = 'anim';

  console.log(`[Token Moved] Room: ${roomCode}, Player: ${activePlayer.name}, Token: ${tokenIndex}, ${startK} -> ${endK}${captured ? ' (CAPTURED!)' : ''}`);

  io.to(roomCode).emit('token_moved', {
    playerColor: p,
    tokenIndex,
    diceVal,
    userId: activePlayer.userId
  });

  // Match client animation duration: 220ms out of base or 140ms per hop + 400ms capture
  const hopMs = startK < 0 ? 220 : diceVal * 140;
  const capMs = captured ? 400 : 0;
  const totalAnimMs = hopMs + capMs + 160;

  room.turnActionTimer = setTimeout(() => {
    const r = rooms[roomCode];
    if (!r || r.status !== 'in_game') return;

    if (r.board[p].every(k => k === 56)) {
      awardWinnerAndFinish(roomCode, activePlayer);
      return;
    }

    if (diceVal === 6 || captured || endK === 56) {
      r.turnPhase = 'roll';
      io.to(roomCode).emit('bonus_turn', {
        playerColor: p,
        reason: diceVal === 6 ? 'six' : (captured ? 'capture' : 'home')
      });
      scheduleTurn(roomCode, 650);
    } else {
      advanceTurn(roomCode);
    }
  }, totalAnimMs);
}

function leaveCurrentRoom(socket) {
  const code = socket.currentRoom;
  if (!code || !rooms[code]) {
    socket.currentRoom = null;
    return;
  }

  const room = rooms[code];
  socket.leave(code);
  socket.currentRoom = null;

  if (room.status === 'waiting') {
    room.players = room.players.filter(p => p.id !== socket.id);
    if (room.players.length === 0 || room.players.every(p => p.isBot)) {
      clearRoomTimers(room);
      delete rooms[code];
      console.log(`[x] Waiting room closed: ${code}`);
    } else {
      if (!room.players.some(p => p.isHost)) {
        const nextHost = room.players.find(p => !p.isBot) || room.players[0];
        if (nextHost) {
          nextHost.isHost = true;
          room.hostId = nextHost.id;
          room.hostUserId = nextHost.userId;
        }
      }
      io.to(code).emit('player_list_updated', { players: room.players, maxPlayers: room.maxPlayers });
    }
  } else if (room.status === 'in_game') {
    const leavingPlayer = room.players.find(p => p.id === socket.id);
    if (leavingPlayer) {
      leavingPlayer.isBot = true;
      leavingPlayer.isHost = false;
      console.log(`[-] ${leavingPlayer.name} left in-game room ${code} -> converted slot to bot`);
    }

    const realHumansLeft = room.players.filter(p => !p.isBot);
    if (realHumansLeft.length === 0) {
      clearRoomTimers(room);
      delete rooms[code];
      console.log(`[x] In-game room closed (no humans left): ${code}`);
    } else {
      if (leavingPlayer && room.currentTurnColor === leavingPlayer.color) {
        // Trigger bot continuation immediately for the departed player's active turn
        if (room.turnPhase === 'roll') {
          scheduleTurn(code, 400);
        } else if (room.turnPhase === 'move') {
          const movesNow = getLegalMoves(room.board, leavingPlayer.color, room.lastDiceVal);
          if (movesNow.length > 0) {
            const chosen = pickSmartBotMove(room.board, room.activeColors, leavingPlayer.color, movesNow, room.lastDiceVal);
            performMove(code, leavingPlayer, chosen);
          } else {
            advanceTurn(code);
          }
        }
      }
      io.to(code).emit('player_left', {
        socketId: socket.id,
        userId: socket.user ? socket.user.id : null,
        players: room.players
      });
    }
  }
}

// Socket Authentication Middleware
io.use((socket, next) => {
  const auth = socket.handshake.auth || {};
  const token = auth.token;
  let user = findUserByToken(token);

  if (!user && auth.userId && getUsers()[auth.userId]) {
    user = getUsers()[auth.userId];
  }

  if (user) {
    socket.user = sanitizeUser(user);
  } else {
    socket.user = {
      id: auth.userId || 'anon_' + socket.id.slice(0, 6),
      username: auth.name || 'Player',
      avatar: auth.avatar || '👑',
      flag: auth.flag || '🇮🇳'
    };
  }

  next();
});

io.on('connection', (socket) => {
  console.log(`[+] Player connected: ${socket.id} (User: ${socket.user.username} | ${socket.user.id})`);

  // 1. RANDOM MATCHMAKING (PRIORITIZES REAL PLAYERS FIRST FOR 25s, THEN BOT FALLBACK)
  socket.on('quick_match', (data, callback) => {
    leaveCurrentRoom(socket);

    const { numPlayers = 4, bet = 500, flag = '🇮🇳' } = data || {};
    const wantedCount = parseInt(numPlayers, 10) || 4;
    const wantedBet = parseInt(bet, 10) || 500;
    const user = socket.user;

    // Prioritize waiting rooms with matching player count & bet first, fallback to same player count
    let foundRoom = null;
    for (const code in rooms) {
      const r = rooms[code];
      if (r.isQuickMatch && r.status === 'waiting' && r.maxPlayers === wantedCount && r.betAmount === wantedBet && r.players.length < wantedCount) {
        foundRoom = r;
        break;
      }
    }
    if (!foundRoom) {
      for (const code in rooms) {
        const r = rooms[code];
        if (r.isQuickMatch && r.status === 'waiting' && r.maxPlayers === wantedCount && r.players.length < wantedCount) {
          foundRoom = r;
          break;
        }
      }
    }

    if (foundRoom) {
      const targetColors = wantedCount === 2 ? [0, 2] : wantedCount === 3 ? [0, 1, 2] : [0, 1, 2, 3];
      const usedColors = foundRoom.players.map(p => p.color);
      const assignedColor = targetColors.find(c => !usedColors.includes(c)) ?? 0;

      const player = {
        userId: user.id,
        id: socket.id,
        name: (user.username || 'Player').slice(0, 14),
        flag: flag || user.flag || '🇮🇳',
        country: 'India',
        avatar: user.avatar || '👑',
        pictureUrl: user.pictureUrl || null,
        color: assignedColor,
        colorName: COLOR_NAMES[assignedColor],
        isHost: false,
        isBot: false
      };

      foundRoom.players.push(player);
      socket.join(foundRoom.code);
      socket.currentRoom = foundRoom.code;

      const remainingSec = Math.max(0, Math.ceil((foundRoom.matchDeadline - Date.now()) / 1000));
      console.log(`[Quick Match] ${player.name} (${user.id}) joined real room ${foundRoom.code} (${foundRoom.players.length}/${foundRoom.maxPlayers})`);

      if (typeof callback === 'function') {
        callback({
          success: true,
          roomCode: foundRoom.code,
          players: foundRoom.players,
          yourColor: assignedColor,
          remainingSec
        });
      }

      io.to(foundRoom.code).emit('player_list_updated', {
        players: foundRoom.players,
        maxPlayers: foundRoom.maxPlayers,
        remainingSec
      });

      if (foundRoom.players.length >= foundRoom.maxPlayers) {
        startMatchSession(foundRoom.code);
      }
    } else {
      const code = generateRoomCode();
      const matchDeadline = Date.now() + MATCHMAKING_WAIT_SEC * 1000;
      const room = {
        code,
        hostId: socket.id,
        hostUserId: user.id,
        maxPlayers: wantedCount,
        betAmount: wantedBet,
        status: 'waiting',
        isQuickMatch: true,
        matchDeadline,
        activeColors: [],
        currentTurnColor: 0,
        board: createFreshBoard(),
        players: [
          {
            userId: user.id,
            id: socket.id,
            name: (user.username || 'Player').slice(0, 14),
            flag: flag || user.flag || '🇮🇳',
            country: 'India',
            avatar: user.avatar || '👑',
            pictureUrl: user.pictureUrl || null,
            color: 0,
            colorName: COLOR_NAMES[0],
            isHost: true,
            isBot: false
          }
        ]
      };

      rooms[code] = room;
      socket.join(code);
      socket.currentRoom = code;

      console.log(`[Quick Match Created] Room: ${code} by ${user.username} (${user.id}) waiting ${MATCHMAKING_WAIT_SEC}s for real players.`);

      if (typeof callback === 'function') {
        callback({
          success: true,
          roomCode: code,
          players: room.players,
          yourColor: 0,
          remainingSec: MATCHMAKING_WAIT_SEC
        });
      }

      // Broadcast live countdown ticks every second
      room.mmTickInterval = setInterval(() => {
        const r = rooms[code];
        if (!r || r.status !== 'waiting') {
          if (r && r.mmTickInterval) clearInterval(r.mmTickInterval);
          return;
        }
        const rem = Math.max(0, Math.ceil((r.matchDeadline - Date.now()) / 1000));
        io.to(code).emit('matchmaking_tick', { remainingSec: rem, playersCount: r.players.length, maxPlayers: r.maxPlayers });
      }, 1000);

      // Fill remaining slots with bots ONLY after waiting 25s for real players
      room.botTimer = setTimeout(() => {
        if (rooms[code] && rooms[code].status === 'waiting') {
          console.log(`[Matchmaking Timeout ${MATCHMAKING_WAIT_SEC}s] Filling open slots in ${code} with smart bots...`);
          fillRoomWithBotsAndStart(code);
        }
      }, MATCHMAKING_WAIT_SEC * 1000);
    }
  });

  // Allow user in quick-match waiting room to skip remaining countdown and start now
  socket.on('start_with_bots', () => {
    const code = socket.currentRoom;
    const room = rooms[code];
    if (!room || room.status !== 'waiting') return;
    if (room.hostId !== socket.id && room.hostUserId !== socket.user.id) return;
    console.log(`[Manual Bot Start] Host ${socket.user.username} skipped wait in room ${code}`);
    fillRoomWithBotsAndStart(code);
  });

  socket.on('cancel_matchmaking', () => {
    leaveCurrentRoom(socket);
  });

  // 2. CREATE PRIVATE ROOM
  socket.on('create_room', (data, callback) => {
    leaveCurrentRoom(socket);

    const { numPlayers = 4, bet = 500, flag = '🇮🇳' } = data || {};
    const code = generateRoomCode();
    const user = socket.user;

    const room = {
      code,
      hostId: socket.id,
      hostUserId: user.id,
      maxPlayers: parseInt(numPlayers, 10) || 4,
      betAmount: parseInt(bet, 10) || 500,
      status: 'waiting',
      isQuickMatch: false,
      activeColors: [],
      currentTurnColor: 0,
      board: createFreshBoard(),
      players: [
        {
          userId: user.id,
          id: socket.id,
          name: (user.username || 'Host').slice(0, 14),
          flag: flag || user.flag || '🇮🇳',
          country: 'India',
          avatar: user.avatar || '👑',
          pictureUrl: user.pictureUrl || null,
          color: 0,
          colorName: COLOR_NAMES[0],
          isHost: true,
          isBot: false
        }
      ]
    };

    rooms[code] = room;
    socket.join(code);
    socket.currentRoom = code;

    console.log(`[Private Room Created] Code: ${code} by ${user.username} (${user.id})`);
    if (typeof callback === 'function') {
      callback({ success: true, roomCode: code, players: room.players, yourColor: 0 });
    }
  });

  // 3. JOIN PRIVATE ROOM
  socket.on('join_room', (data, callback) => {
    leaveCurrentRoom(socket);

    const { code, flag = '🇮🇳' } = data || {};
    const cleanCode = (code || '').trim().toUpperCase();
    const room = rooms[cleanCode];
    const user = socket.user;

    if (!room) {
      if (typeof callback === 'function') callback({ success: false, message: 'Room not found! Check code.' });
      return;
    }

    if (room.status !== 'waiting') {
      if (typeof callback === 'function') callback({ success: false, message: 'Game already in progress!' });
      return;
    }

    if (room.players.length >= room.maxPlayers) {
      if (typeof callback === 'function') callback({ success: false, message: 'Room is full!' });
      return;
    }

    const targetColors = room.maxPlayers === 2 ? [0, 2] : room.maxPlayers === 3 ? [0, 1, 2] : [0, 1, 2, 3];
    const usedColors = room.players.map(p => p.color);
    const assignedColor = targetColors.find(c => !usedColors.includes(c)) ?? 1;

    const newPlayer = {
      userId: user.id,
      id: socket.id,
      name: (user.username || 'Guest').slice(0, 14),
      flag: flag || user.flag || '🇮🇳',
      country: 'India',
      avatar: user.avatar || '💙',
      pictureUrl: user.pictureUrl || null,
      color: assignedColor,
      colorName: COLOR_NAMES[assignedColor],
      isHost: false,
      isBot: false
    };

    room.players.push(newPlayer);
    socket.join(cleanCode);
    socket.currentRoom = cleanCode;

    console.log(`[Player Joined] ${user.username} (${user.id}) joined ${cleanCode} as ${COLOR_NAMES[assignedColor]}`);

    if (typeof callback === 'function') {
      callback({
        success: true,
        roomCode: cleanCode,
        players: room.players,
        yourColor: assignedColor,
        betAmount: room.betAmount
      });
    }

    io.to(cleanCode).emit('player_list_updated', { players: room.players, maxPlayers: room.maxPlayers });
  });

  // 4. HOST STARTS THE MATCH
  socket.on('start_game', () => {
    const code = socket.currentRoom;
    const room = rooms[code];
    if (!room || room.status !== 'waiting') return;

    if (room.hostId !== socket.id && room.hostUserId !== socket.user.id) {
      socket.emit('error_msg', 'Only the host can start the match.');
      return;
    }

    if (room.players.length < room.maxPlayers) {
      fillRoomWithBotsAndStart(code);
    } else {
      startMatchSession(code);
    }
  });

  // 5. SYNCHRONIZED & SERVER-AUTHORITATIVE DICE ROLL
  socket.on('roll_dice', (data) => {
    const code = socket.currentRoom;
    const room = rooms[code];
    if (!room || room.status !== 'in_game') return;

    const activePlayer = room.players.find(p => p.color === room.currentTurnColor);
    if (!activePlayer) return;

    // Bots are driven autonomously by the server; ignore duplicate client roll triggers for bots
    if (activePlayer.isBot) return;

    if (activePlayer.userId !== socket.user.id && activePlayer.id !== socket.id) {
      console.warn(`[Turn Check Blocked] ${socket.user.username} tried rolling for ${COLOR_NAMES[room.currentTurnColor]} out of turn!`);
      return socket.emit('error_msg', `Not your turn! It's ${activePlayer.name}'s turn.`);
    }

    performRoll(code, activePlayer, false);
  });

  // 6. SYNCHRONIZED & TURN-VALIDATED TOKEN MOVE
  socket.on('move_token', (data) => {
    const code = socket.currentRoom;
    const room = rooms[code];
    if (!code || !room || room.status !== 'in_game') return;

    const activePlayer = room.players.find(p => p.color === room.currentTurnColor);
    if (!activePlayer || activePlayer.isBot) return;

    if (activePlayer.userId !== socket.user.id && activePlayer.id !== socket.id) {
      return socket.emit('error_msg', 'Not your turn to move!');
    }

    performMove(code, activePlayer, data ? data.tokenIndex : 0);
  });

  // 7. COMPATIBILITY NO-OP FOR CLIENT TURN SYNC (SERVER IS NOW AUTHORITATIVE)
  socket.on('change_turn', () => {
    // Turn progression is handled server-side in performRoll / performMove / advanceTurn
  });

  // 8. WINNER REWARD / PERSISTENCE FALLBACK
  socket.on('player_won', (data) => {
    const code = socket.currentRoom;
    const room = rooms[code];
    if (!room || room.status === 'finished') return;

    const winnerColor = data ? data.playerColor : null;
    const winnerPlayer = room.players.find(p => p.color === winnerColor);
    if (!winnerPlayer) return;

    // Only honor if board verifies win or player claims in good faith
    if (room.board && room.board[winnerColor] && room.board[winnerColor].every(k => k === 56)) {
      awardWinnerAndFinish(code, winnerPlayer);
    }
  });

  // 9. EMOJI & CHAT REACTIONS
  socket.on('send_reaction', (data) => {
    const code = socket.currentRoom;
    if (!code) return;

    io.to(code).emit('reaction_received', {
      playerColor: data.playerColor,
      emoji: data.emoji,
      userId: socket.user.id
    });
  });

  socket.on('send_chat', (data) => {
    const code = socket.currentRoom;
    if (!code || !data || !data.text) return;
    io.to(code).emit('chat_received', {
      playerColor: data.playerColor,
      senderName: socket.user.username,
      text: String(data.text).slice(0, 120),
      userId: socket.user.id,
      timestamp: Date.now()
    });
  });

  // 10. DISCONNECT & CLEANUP
  socket.on('disconnect', () => {
    leaveCurrentRoom(socket);
  });
});

app.get('/', (req, res) => {
  if (activeStaticPath) {
    const indexPath = path.join(activeStaticPath, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
  }
  res.json({ status: 'online', service: 'Ludo King Multiplayer & Auth Server', matchmakingWaitSec: MATCHMAKING_WAIT_SEC });
});

async function startServer() {
  const dbInfo = await db.initDatabase();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n=================================================`);
    console.log(`  👑 LUDO KING MULTIPLAYER + AUTH SERVER (ONLINE)`);
    console.log(`  🚀 Port: ${PORT}`);
    console.log(`  🗄️ Database: ${dbInfo.cloud ? 'PostgreSQL (Cloud)' : 'Local JSON Fallback'}`);
    console.log(`  🌐 Web Access: http://localhost:${PORT}`);
    console.log(`  👥 Total Registered Users: ${Object.keys(getUsers()).length}`);
    console.log(`=================================================\n`);
  });
}

startServer();
