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
  },
  transports: ['websocket', 'polling'],
  pingInterval: 10000,
  pingTimeout: 10000,
  perMessageDeflate: false,
  httpCompression: false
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

app.get('/privacy-policy', (req, res) => {
  const candidates = [
    path.join(__dirname, '..', 'public', 'privacy-policy.html'),
    path.join(__dirname, '..', 'www', 'privacy-policy.html'),
    path.join(__dirname, 'www', 'privacy-policy.html')
  ];
  const found = candidates.find(p => fs.existsSync(p));
  if (found) return res.sendFile(found);
  return res.status(404).send('Privacy policy not found');
});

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
    coins: 500,
    gems: 10,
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
      coins: 1000,
      gems: 20,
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
      coins: 500,
      gems: 10,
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

const { RoomManager, COLOR_NAMES } = require('./roomManager');

const MATCHMAKING_WAIT_SEC = parseInt(process.env.MATCHMAKING_WAIT_SEC || '25', 10);
const HUMAN_TURN_TIMEOUT_MS = parseInt(process.env.TURN_TIMEOUT_MS || '15000', 10);
const MAX_TURN_SKIPS = 3;

const roomManager = new RoomManager({
  io,
  db,
  getUsers,
  saveUser,
  matchmakingWaitSec: MATCHMAKING_WAIT_SEC,
  turnTimeoutMs: HUMAN_TURN_TIMEOUT_MS,
  maxTurnSkips: MAX_TURN_SKIPS
});

// 10. LIVE SERVER STATS
app.get('/api/stats', (req, res) => {
  const stats = roomManager.getStats();
  res.json({
    success: true,
    onlineSockets: io.engine ? io.engine.clientsCount : 0,
    waitingRooms: stats.waitingRooms,
    activeMatches: stats.activeMatches,
    totalRooms: stats.totalRooms,
    matchmakingWaitSec: MATCHMAKING_WAIT_SEC,
    dbMode: db.isCloudDb() ? 'postgresql' : 'local_json'
  });
});

// Health check endpoint
app.get('/health', (req, res) => {
  const stats = roomManager.getStats();
  res.json({
    status: 'online',
    dbMode: db.isCloudDb() ? 'postgresql' : 'local_json',
    activeRooms: stats.totalRooms,
    waitingRooms: stats.waitingRooms,
    activeMatches: stats.activeMatches,
    onlineSockets: io.engine ? io.engine.clientsCount : 0,
    totalRegisteredUsers: Object.keys(getUsers()).length,
    timestamp: new Date().toISOString()
  });
});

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
  // Fast ping/pong latency probe
  socket.on('ping_check', (cb) => {
    if (typeof cb === 'function') cb({ ts: Date.now() });
  });

  // 1. RANDOM MATCHMAKING (O(1) BUCKETS, REAL PLAYERS FIRST FOR 25s THEN SMART BOTS)
  socket.on('quick_match', (data, callback) => {
    roomManager.quickMatch(socket, data, callback);
  });

  // Host skips remaining wait countdown to start immediately with bots
  socket.on('start_with_bots', () => {
    const code = socket.currentRoom;
    const room = roomManager.rooms.get(code);
    if (!room || room.status !== 'waiting') return;
    if (room.hostId !== socket.id && room.hostUserId !== socket.user.id) return;
    roomManager.fillRoomWithBotsAndStart(code);
  });

  socket.on('cancel_matchmaking', () => {
    roomManager.leaveCurrentRoom(socket);
  });

  // 2. CREATE PRIVATE ROOM
  socket.on('create_room', (data, callback) => {
    roomManager.createPrivateRoom(socket, data, callback);
  });

  // 3. JOIN PRIVATE ROOM
  socket.on('join_room', (data, callback) => {
    roomManager.joinPrivateRoom(socket, data, callback);
  });

  // 4. HOST STARTS PRIVATE MATCH
  socket.on('start_game', () => {
    const code = socket.currentRoom;
    const room = roomManager.rooms.get(code);
    if (!room || room.status !== 'waiting') return;

    if (room.hostId !== socket.id && room.hostUserId !== socket.user.id) {
      socket.emit('error_msg', 'Only the host can start the match.');
      return;
    }

    if (room.players.length < room.maxPlayers) {
      roomManager.fillRoomWithBotsAndStart(code);
    } else {
      roomManager.startMatchSession(code);
    }
  });

  // 5. SYNCHRONIZED & SERVER-AUTHORITATIVE DICE ROLL
  socket.on('roll_dice', () => {
    const code = socket.currentRoom;
    const room = roomManager.rooms.get(code);
    if (!room || room.status !== 'in_game') return;

    const activePlayer = room.players.find(p => p.color === room.currentTurnColor);
    if (!activePlayer || activePlayer.isBot) return;

    if (activePlayer.userId !== socket.user.id && activePlayer.id !== socket.id) {
      return socket.emit('error_msg', `Not your turn! It's ${activePlayer.name}'s turn.`);
    }

    roomManager.performRoll(code, activePlayer);
  });

  // 6. SYNCHRONIZED & TURN-VALIDATED TOKEN MOVE
  socket.on('move_token', (data) => {
    const code = socket.currentRoom;
    const room = roomManager.rooms.get(code);
    if (!code || !room || room.status !== 'in_game') return;

    const activePlayer = room.players.find(p => p.color === room.currentTurnColor);
    if (!activePlayer || activePlayer.isBot) return;

    if (activePlayer.userId !== socket.user.id && activePlayer.id !== socket.id) {
      return socket.emit('error_msg', 'Not your turn to move!');
    }

    roomManager.performMove(code, activePlayer, data ? data.tokenIndex : 0);
  });

  // 7. COMPATIBILITY NO-OP FOR CLIENT TURN SYNC
  socket.on('change_turn', () => {});

  // 8. WINNER VERIFICATION FALLBACK
  socket.on('player_won', (data) => {
    const code = socket.currentRoom;
    const room = roomManager.rooms.get(code);
    if (!room || room.status === 'finished') return;

    const winnerColor = data ? data.playerColor : null;
    const winnerPlayer = room.players.find(p => p.color === winnerColor);
    if (!winnerPlayer) return;

    if (room.board && room.board[winnerColor] && room.board[winnerColor].every(k => k === 56)) {
      roomManager.awardWinnerAndFinish(code, winnerPlayer, 'completed');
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
    roomManager.leaveCurrentRoom(socket);
  });
});

app.get('/', (req, res) => {
  if (activeStaticPath) {
    const indexPath = path.join(activeStaticPath, 'index.html');
    if (fs.existsSync(indexPath)) {
      return res.sendFile(indexPath);
    }
  }
  res.json({
    status: 'online',
    service: 'Ludo King Dedicated Multiplayer & Auth Server',
    matchmakingWaitSec: MATCHMAKING_WAIT_SEC,
    stats: roomManager.getStats()
  });
});

async function startServer() {
  const dbInfo = await db.initDatabase();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`\n=================================================`);
    console.log(`  👑 LUDO KING DEDICATED REALTIME SERVER (ONLINE)`);
    console.log(`  🚀 Port: ${PORT}`);
    console.log(`  🗄️ Database: ${dbInfo.cloud ? 'PostgreSQL (Cloud)' : 'Local JSON Fallback'}`);
    console.log(`  🌐 Web Access: http://localhost:${PORT}`);
    console.log(`  👥 Total Registered Users: ${Object.keys(getUsers()).length}`);
    console.log(`=================================================\n`);
  });
}

startServer();
