// ================= CLOUD DATABASE ADAPTER (POSTGRESQL + LOCAL JSON FALLBACK) =================
const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');

const DATA_DIR = path.join(__dirname, 'data');
const USERS_FILE = path.join(DATA_DIR, 'users.json');
const MATCHES_FILE = path.join(DATA_DIR, 'matches.json');

let pool = null;
let cloudActive = false;
let usersCache = {};
let matchesCache = [];

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function loadLocalJson() {
  ensureDataDir();
  try {
    if (fs.existsSync(USERS_FILE)) {
      usersCache = JSON.parse(fs.readFileSync(USERS_FILE, 'utf8')) || {};
    }
  } catch (err) {
    console.error('[DB] Error reading users.json:', err.message);
    usersCache = {};
  }
  try {
    if (fs.existsSync(MATCHES_FILE)) {
      matchesCache = JSON.parse(fs.readFileSync(MATCHES_FILE, 'utf8')) || [];
    }
  } catch {
    matchesCache = [];
  }
}

function saveLocalUsersJson() {
  ensureDataDir();
  try {
    fs.writeFileSync(USERS_FILE, JSON.stringify(usersCache, null, 2), 'utf8');
  } catch (err) {
    console.error('[DB] Error saving users.json:', err.message);
  }
}

function saveLocalMatchesJson() {
  ensureDataDir();
  try {
    fs.writeFileSync(MATCHES_FILE, JSON.stringify(matchesCache.slice(0, 100), null, 2), 'utf8');
  } catch (err) {
    console.error('[DB] Error saving matches.json:', err.message);
  }
}

function rowToUser(row) {
  return {
    id: row.id,
    username: row.username,
    email: row.email || null,
    avatar: row.avatar || '👑',
    pictureUrl: row.picture_url || null,
    country: row.country || 'India',
    flag: row.flag || '🇮🇳',
    googleId: row.google_id || null,
    authProvider: row.auth_provider || 'guest',
    passwordHash: row.password_hash || null,
    salt: row.salt || null,
    token: row.token || null,
    coins: Number(row.coins ?? 10000),
    gems: Number(row.gems ?? 50),
    level: Number(row.level ?? 1),
    stats: {
      matches: Number(row.matches_played ?? 0),
      wins: Number(row.wins ?? 0),
      trophies: Number(row.trophies ?? 50)
    },
    createdAt: row.created_at ? new Date(row.created_at).toISOString() : new Date().toISOString()
  };
}

async function createPostgresSchema() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      username TEXT NOT NULL,
      email TEXT,
      avatar TEXT DEFAULT '👑',
      picture_url TEXT,
      country TEXT DEFAULT 'India',
      flag TEXT DEFAULT '🇮🇳',
      google_id TEXT,
      auth_provider TEXT DEFAULT 'guest',
      password_hash TEXT,
      salt TEXT,
      token TEXT,
      coins BIGINT DEFAULT 10000,
      gems INTEGER DEFAULT 50,
      level INTEGER DEFAULT 1,
      matches_played INTEGER DEFAULT 0,
      wins INTEGER DEFAULT 0,
      trophies INTEGER DEFAULT 50,
      created_at TIMESTAMPTZ DEFAULT NOW(),
      updated_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);

  await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_token ON users (token);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_google_id ON users (google_id);`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_lower_name ON users (LOWER(username));`);
  await pool.query(`CREATE INDEX IF NOT EXISTS idx_users_lower_email ON users (LOWER(email));`);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS matches (
      id SERIAL PRIMARY KEY,
      room_code TEXT NOT NULL,
      mode TEXT DEFAULT 'quick_match',
      player_count INTEGER NOT NULL,
      bet_amount INTEGER NOT NULL,
      prize_pot INTEGER NOT NULL,
      winner_user_id TEXT,
      winner_name TEXT,
      winner_color INTEGER,
      players_json JSONB NOT NULL,
      played_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
}

async function initDatabase() {
  const dbUrl = (process.env.DATABASE_URL || '').trim();
  loadLocalJson();

  if (!dbUrl) {
    cloudActive = false;
    console.log('[DB] DATABASE_URL not configured -> using local JSON storage (server/data/users.json).');
    return { cloud: false, usersCount: Object.keys(usersCache).length };
  }

  const isLocalHost = dbUrl.includes('localhost') || dbUrl.includes('127.0.0.1');
  const requireSsl = dbUrl.includes('sslmode=require') || !isLocalHost;

  pool = new Pool({
    connectionString: dbUrl,
    ssl: requireSsl ? { rejectUnauthorized: false } : false,
    max: 10,
    idleTimeoutMillis: 30000,
    connectionTimeoutMillis: 10000
  });

  try {
    await pool.query('SELECT 1');
    await createPostgresSchema();

    const res = await pool.query('SELECT * FROM users');
    const pgUsers = {};
    res.rows.forEach(r => {
      pgUsers[r.id] = rowToUser(r);
    });

    // If PostgreSQL is empty on first migration, import any existing local JSON users
    if (Object.keys(pgUsers).length === 0 && Object.keys(usersCache).length > 0) {
      for (const localUser of Object.values(usersCache)) {
        await upsertUserToPostgres(localUser);
        pgUsers[localUser.id] = localUser;
      }
      console.log(`[DB] Migrated ${Object.keys(pgUsers).length} local users to PostgreSQL.`);
    }

    usersCache = pgUsers;
    cloudActive = true;
    console.log(`[DB] Connected to Cloud PostgreSQL! Loaded ${Object.keys(usersCache).length} users.`);
    return { cloud: true, usersCount: Object.keys(usersCache).length };
  } catch (err) {
    console.error('[DB] PostgreSQL connection failed, falling back to local JSON:', err.message);
    cloudActive = false;
    pool = null;
    return { cloud: false, error: err.message, usersCount: Object.keys(usersCache).length };
  }
}

async function upsertUserToPostgres(user) {
  if (!pool) return;
  const stats = user.stats || { matches: 0, wins: 0, trophies: 50 };
  await pool.query(
    `INSERT INTO users (
      id, username, email, avatar, picture_url, country, flag,
      google_id, auth_provider, password_hash, salt, token,
      coins, gems, level, matches_played, wins, trophies, created_at, updated_at
    ) VALUES (
      $1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,NOW()
    )
    ON CONFLICT (id) DO UPDATE SET
      username = EXCLUDED.username,
      email = EXCLUDED.email,
      avatar = EXCLUDED.avatar,
      picture_url = EXCLUDED.picture_url,
      country = EXCLUDED.country,
      flag = EXCLUDED.flag,
      google_id = EXCLUDED.google_id,
      auth_provider = EXCLUDED.auth_provider,
      password_hash = EXCLUDED.password_hash,
      salt = EXCLUDED.salt,
      token = EXCLUDED.token,
      coins = EXCLUDED.coins,
      gems = EXCLUDED.gems,
      level = EXCLUDED.level,
      matches_played = EXCLUDED.matches_played,
      wins = EXCLUDED.wins,
      trophies = EXCLUDED.trophies,
      updated_at = NOW()`,
    [
      user.id,
      user.username,
      user.email || null,
      user.avatar || '👑',
      user.pictureUrl || null,
      user.country || 'India',
      user.flag || '🇮🇳',
      user.googleId || null,
      user.authProvider || 'guest',
      user.passwordHash || null,
      user.salt || null,
      user.token || null,
      Math.max(0, Number(user.coins ?? 10000)),
      Math.max(0, Number(user.gems ?? 50)),
      Number(user.level ?? 1),
      Number(stats.matches ?? 0),
      Number(stats.wins ?? 0),
      Number(stats.trophies ?? 50),
      user.createdAt || new Date().toISOString()
    ]
  );
}

function getUsersMap() {
  return usersCache;
}

async function upsertUser(user) {
  if (!user || !user.id) return user;
  usersCache[user.id] = user;
  if (cloudActive && pool) {
    try {
      await upsertUserToPostgres(user);
    } catch (err) {
      console.error('[DB] upsertUser error:', err.message);
    }
  } else {
    saveLocalUsersJson();
  }
  return user;
}

async function recordMatch(match) {
  const entry = {
    roomCode: match.roomCode,
    mode: match.mode || 'quick_match',
    playerCount: match.playerCount || 4,
    betAmount: match.betAmount || 500,
    prizePot: match.prizePot || 2000,
    winnerUserId: match.winnerUserId || null,
    winnerName: match.winnerName || 'Player',
    winnerColor: match.winnerColor ?? 0,
    players: match.players || [],
    playedAt: new Date().toISOString()
  };

  if (cloudActive && pool) {
    try {
      await pool.query(
        `INSERT INTO matches (
          room_code, mode, player_count, bet_amount, prize_pot,
          winner_user_id, winner_name, winner_color, players_json
        ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
        [
          entry.roomCode,
          entry.mode,
          entry.playerCount,
          entry.betAmount,
          entry.prizePot,
          entry.winnerUserId,
          entry.winnerName,
          entry.winnerColor,
          JSON.stringify(entry.players)
        ]
      );
    } catch (err) {
      console.error('[DB] recordMatch error:', err.message);
    }
  } else {
    matchesCache.unshift(entry);
    saveLocalMatchesJson();
  }
}

async function getLeaderboard(limit = 20) {
  if (cloudActive && pool) {
    try {
      const res = await pool.query(
        `SELECT id, username, avatar, picture_url, coins, wins, trophies, level
         FROM users
         ORDER BY (wins * 1000 + coins) DESC
         LIMIT $1`,
        [limit]
      );
      return res.rows.map(r => ({
        id: r.id,
        username: r.username,
        avatar: r.avatar || '👑',
        pictureUrl: r.picture_url || null,
        coins: Number(r.coins || 0),
        wins: Number(r.wins || 0),
        trophies: Number(r.trophies || 50),
        level: Number(r.level || 1)
      }));
    } catch (err) {
      console.error('[DB] getLeaderboard error:', err.message);
    }
  }

  return Object.values(usersCache)
    .map(u => ({
      id: u.id,
      username: u.username,
      avatar: u.avatar || '👑',
      pictureUrl: u.pictureUrl || null,
      coins: u.coins || 0,
      wins: (u.stats && u.stats.wins) || 0,
      trophies: (u.stats && u.stats.trophies) || 50,
      level: u.level || 1
    }))
    .sort((a, b) => (b.wins * 1000 + b.coins) - (a.wins * 1000 + a.coins))
    .slice(0, limit);
}

async function getMatchHistory(userId, limit = 15) {
  if (cloudActive && pool) {
    try {
      const res = await pool.query(
        `SELECT room_code, mode, player_count, bet_amount, prize_pot,
                winner_user_id, winner_name, winner_color, players_json, played_at
         FROM matches
         WHERE winner_user_id = $1
            OR players_json @> $2::jsonb
         ORDER BY played_at DESC
         LIMIT $3`,
        [userId, JSON.stringify([{ userId }]), limit]
      );
      return res.rows.map(r => ({
        roomCode: r.room_code,
        mode: r.mode,
        playerCount: r.player_count,
        betAmount: r.bet_amount,
        prizePot: r.prize_pot,
        winnerUserId: r.winner_user_id,
        winnerName: r.winner_name,
        winnerColor: r.winner_color,
        players: r.players_json,
        playedAt: r.played_at
      }));
    } catch (err) {
      console.error('[DB] getMatchHistory error:', err.message);
    }
  }

  return matchesCache
    .filter(m => m.winnerUserId === userId || (m.players || []).some(p => p.userId === userId))
    .slice(0, limit);
}

function isCloudDb() {
  return cloudActive;
}

async function closeDatabase() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}

module.exports = {
  initDatabase,
  getUsersMap,
  upsertUser,
  recordMatch,
  getLeaderboard,
  getMatchHistory,
  isCloudDb,
  closeDatabase
};
