// ================= HIGH-SPEED DEDICATED MULTI-ROOM & MATCHMAKING ENGINE =================
const START_SQUARES = [0, 13, 26, 39];
const STAR_SQUARES = [8, 21, 34, 47];
const SAFE_SQUARES = [...START_SQUARES, ...STAR_SQUARES];
const COLOR_NAMES = ['Red', 'Green', 'Yellow', 'Blue'];

const HUMAN_BOTS = [
  { name: 'Aravind', flag: 'IN', country: 'India', avatar: 'crimson', coins: 17450 },
  { name: 'Surya Reddy', flag: 'IN', country: 'India', avatar: 'emerald', coins: 19180 },
  { name: 'Queen B', flag: 'US', country: 'USA', avatar: 'queen', coins: 60470 },
  { name: 'Rohan J.', flag: 'IN', country: 'India', avatar: 'king', coins: 14890 },
  { name: 'Alex M.', flag: 'GB', country: 'UK', avatar: 'ninja', coins: 28340 },
  { name: 'David K.', flag: 'AU', country: 'Australia', avatar: 'tiger', coins: 34200 },
  { name: 'Priya S.', flag: 'IN', country: 'India', avatar: 'queen', coins: 22150 },
  { name: 'Vikram S.', flag: 'IN', country: 'India', avatar: 'tiger', coins: 41600 },
  { name: 'Sophia L.', flag: 'CA', country: 'Canada', avatar: 'gem', coins: 31900 },
  { name: 'Kabir Khan', flag: 'IN', country: 'India', avatar: 'gold', coins: 26750 }
];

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
  for (let i = 0; i < tokens.length; i++) {
    const k = tokens[i];
    if (k < 0) {
      if (d === 6) res.push(i);
    } else if (k + d <= 56) {
      res.push(i);
    }
  }
  return res;
}

function isThreatened(board, activeColors, p, posK) {
  if (posK < 0 || posK > 50) return false;
  const sq = (START_SQUARES[p] + posK) % 52;
  if (SAFE_SQUARES.includes(sq)) return false;
  for (let a = 0; a < activeColors.length; a++) {
    const opp = activeColors[a];
    if (opp === p) continue;
    const oppTokens = board[opp] || [];
    for (let j = 0; j < oppTokens.length; j++) {
      const oppK = oppTokens[j];
      if (oppK < 0 || oppK > 50) continue;
      const oppSq = (START_SQUARES[opp] + oppK) % 52;
      const dist = (sq - oppSq + 52) % 52;
      if (dist >= 1 && dist <= 6) return true;
    }
  }
  return false;
}

function pickSmartBotMove(board, activeColors, p, moves, d) {
  let bestMove = moves[0];
  let bestScore = -1e9;
  const pTokens = board[p] || [];
  let tokensOut = 0;
  for (let t = 0; t < pTokens.length; t++) {
    if (pTokens[t] >= 0 && pTokens[t] < 56) tokensOut++;
  }

  for (let m = 0; m < moves.length; m++) {
    const i = moves[m];
    const k = pTokens[i];
    const targetK = k < 0 ? 0 : k + d;
    let score = Math.random() * 2 + (k < 0 ? 0 : k) * 0.35;

    if (targetK <= 50) {
      const land = (START_SQUARES[p] + targetK) % 52;
      if (!SAFE_SQUARES.includes(land)) {
        let canCapture = false;
        for (let a = 0; a < activeColors.length && !canCapture; a++) {
          const q = activeColors[a];
          if (q === p) continue;
          const qt = board[q] || [];
          for (let j = 0; j < qt.length; j++) {
            const x = qt[j];
            if (x >= 0 && x <= 50 && (START_SQUARES[q] + x) % 52 === land) {
              canCapture = true;
              break;
            }
          }
        }
        if (canCapture) score += 160;
      }
      if (SAFE_SQUARES.includes(land)) score += 45;
      if (isThreatened(board, activeColors, p, targetK)) score -= 35;
    }

    if (k >= 0 && isThreatened(board, activeColors, p, k)) score += 40;
    if (targetK === 56) score += 130;
    if (k < 0) score += tokensOut < 2 ? 95 : 65;
    if (targetK > 50 && targetK < 56) score += 50;

    if (score > bestScore) {
      bestScore = score;
      bestMove = i;
    }
  }
  return bestMove;
}

class RoomManager {
  constructor({ io, db, getUsers, saveUser, matchmakingWaitSec = 25, turnTimeoutMs = 15000, maxTurnSkips = 3 }) {
    this.io = io;
    this.db = db;
    this.getUsers = getUsers;
    this.saveUser = saveUser;
    this.matchmakingWaitSec = matchmakingWaitSec;
    this.turnTimeoutMs = turnTimeoutMs;
    this.maxTurnSkips = maxTurnSkips;

    // O(1) multi-room stores & indexed matchmaking queues
    this.rooms = new Map();
    this.waitingByExact = new Map(); // `${maxPlayers}:${betAmount}` -> Set<roomCode>
    this.waitingByCount = new Map(); // `${maxPlayers}` -> Set<roomCode>
    this.inGameCount = 0;
    this.waitingCount = 0;

    // Garbage collector for orphaned rooms every 60s
    this.gcInterval = setInterval(() => this.sweepStaleRooms(), 60000);
    if (this.gcInterval.unref) this.gcInterval.unref();
  }

  generateRoomCode() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    for (let attempt = 0; attempt < 15; attempt++) {
      let code = '';
      for (let i = 0; i < 4; i++) {
        code += chars.charAt(Math.floor(Math.random() * chars.length));
      }
      if (!this.rooms.has(code)) return code;
    }
    return `R${Math.random().toString(36).slice(2, 7).toUpperCase()}`;
  }

  addToWaitingIndex(room) {
    if (!room.isQuickMatch || room.status !== 'waiting') return;
    const exactKey = `${room.maxPlayers}:${room.betAmount}`;
    const countKey = `${room.maxPlayers}`;
    if (!this.waitingByExact.has(exactKey)) this.waitingByExact.set(exactKey, new Set());
    if (!this.waitingByCount.has(countKey)) this.waitingByCount.set(countKey, new Set());
    this.waitingByExact.get(exactKey).add(room.code);
    this.waitingByCount.get(countKey).add(room.code);
  }

  removeFromWaitingIndex(room) {
    if (!room) return;
    const exactKey = `${room.maxPlayers}:${room.betAmount}`;
    const countKey = `${room.maxPlayers}`;
    this.waitingByExact.get(exactKey)?.delete(room.code);
    this.waitingByCount.get(countKey)?.delete(room.code);
  }

  findWaitingRoom(wantedCount, wantedBet) {
    const exactSet = this.waitingByExact.get(`${wantedCount}:${wantedBet}`);
    if (exactSet) {
      for (const code of exactSet) {
        const r = this.rooms.get(code);
        if (r && r.status === 'waiting' && r.players.length < r.maxPlayers) return r;
        exactSet.delete(code);
      }
    }
    const countSet = this.waitingByCount.get(`${wantedCount}`);
    if (countSet) {
      for (const code of countSet) {
        const r = this.rooms.get(code);
        if (r && r.status === 'waiting' && r.players.length < r.maxPlayers) return r;
        countSet.delete(code);
      }
    }
    return null;
  }

  clearRoomTimers(room) {
    if (!room) return;
    if (room.botTimer) { clearTimeout(room.botTimer); room.botTimer = null; }
    if (room.mmTickInterval) { clearInterval(room.mmTickInterval); room.mmTickInterval = null; }
    if (room.turnActionTimer) { clearTimeout(room.turnActionTimer); room.turnActionTimer = null; }
  }

  destroyRoom(roomCode, reason = 'finished') {
    const room = this.rooms.get(roomCode);
    if (!room) return;
    this.clearRoomTimers(room);
    this.removeFromWaitingIndex(room);
    if (room.status === 'waiting') this.waitingCount = Math.max(0, this.waitingCount - 1);
    if (room.status === 'in_game') this.inGameCount = Math.max(0, this.inGameCount - 1);
    this.rooms.delete(roomCode);

    // Non-blocking socket room cleanup
    this.io.in(roomCode).fetchSockets()
      .then(sockets => {
        for (const s of sockets) {
          s.leave(roomCode);
          if (s.currentRoom === roomCode) s.currentRoom = null;
        }
      })
      .catch(() => {});

    console.log(`[Room Destroyed] ${roomCode} (${reason}) | Active rooms: ${this.rooms.size}`);
  }

  sweepStaleRooms() {
    const now = Date.now();
    for (const [code, room] of this.rooms.entries()) {
      const ageMs = now - (room.createdAtMs || now);
      if ((room.status === 'waiting' && ageMs > 5 * 60 * 1000) || (room.status === 'in_game' && ageMs > 90 * 60 * 1000)) {
        this.destroyRoom(code, 'stale_gc');
      }
    }
  }

  awardWinnerAndFinish(roomCode, winnerPlayer, reason = 'completed') {
    const room = this.rooms.get(roomCode);
    if (!room || room.status === 'finished') return;

    const potWon = (room.betAmount || 500) * room.players.length;
    const snapshotPlayers = room.players.map(p => ({
      userId: p.userId,
      name: p.name,
      color: p.color,
      isBot: !!p.isBot
    }));
    const isQuick = !!room.isQuickMatch;
    const betAmt = room.betAmount || 500;

    // 1. Emit game_over & destroy room IMMEDIATELY (zero DB blocking!)
    this.io.to(roomCode).emit('game_over', {
      winnerColor: winnerPlayer.color,
      winnerName: winnerPlayer.name,
      userId: winnerPlayer.userId,
      prizePot: potWon,
      reason
    });
    this.destroyRoom(roomCode, reason);

    // 2. Persist coin rewards & match record asynchronously in parallel
    const allUsers = this.getUsers();
    const writes = [];
    for (const p of snapshotPlayers) {
      if (!p.isBot && p.userId && allUsers[p.userId]) {
        const u = allUsers[p.userId];
        u.stats = u.stats || { matches: 0, wins: 0, trophies: 50 };
        u.stats.matches = (u.stats.matches || 0) + 1;
        if (p.color === winnerPlayer.color) {
          u.coins = (u.coins || 0) + potWon;
          u.stats.wins = (u.stats.wins || 0) + 1;
          u.stats.trophies = (u.stats.trophies || 0) + 25;
        }
        writes.push(this.saveUser(u));
      }
    }
    writes.push(
      this.db.recordMatch({
        roomCode,
        mode: isQuick ? 'quick_match' : 'private_room',
        playerCount: snapshotPlayers.length,
        betAmount: betAmt,
        prizePot: potWon,
        winnerUserId: winnerPlayer.userId,
        winnerName: winnerPlayer.name,
        winnerColor: winnerPlayer.color,
        players: snapshotPlayers
      })
    );
    Promise.allSettled(writes).catch(() => {});
  }

  startMatchSession(roomCode) {
    const room = this.rooms.get(roomCode);
    if (!room || room.status !== 'waiting') return;

    this.clearRoomTimers(room);
    this.removeFromWaitingIndex(room);
    this.waitingCount = Math.max(0, this.waitingCount - 1);
    this.inGameCount += 1;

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

    this.io.to(roomCode).emit('player_list_updated', { players: room.players, maxPlayers: room.maxPlayers });
    this.io.to(roomCode).emit('game_started', {
      players: room.players,
      activeColors: room.activeColors,
      currentTurnColor: room.currentTurnColor,
      pot: room.betAmount * room.players.length,
      maxSkips: this.maxTurnSkips
    });

    // Crisp 350ms start before first turn/bot fires
    this.scheduleTurn(roomCode, 350);
  }

  fillRoomWithBotsAndStart(roomCode) {
    const room = this.rooms.get(roomCode);
    if (!room || room.status !== 'waiting') return;

    const usedColors = room.players.map(p => p.color);
    const usedNames = room.players.map(p => p.name.toLowerCase());
    const availableBots = HUMAN_BOTS.filter(b => !usedNames.includes(b.name.toLowerCase()));
    const requiredColors = room.maxPlayers === 2 ? [0, 2] : room.maxPlayers === 3 ? [0, 1, 2] : [0, 1, 2, 3];

    requiredColors.forEach((col, idx) => {
      if (!usedColors.includes(col)) {
        const botProfile = availableBots[idx % availableBots.length] || { name: `Player ${col + 1}`, flag: 'IN', country: 'India', avatar: 'king', coins: 15000 };
        room.players.push({
          userId: `bot_${col}_${Date.now()}_${idx}`,
          id: `bot_${col}_${Date.now()}_${idx}`,
          name: botProfile.name,
          flag: botProfile.flag,
          country: botProfile.country,
          avatar: botProfile.avatar,
          coins: botProfile.coins || 15000,
          color: col,
          colorName: COLOR_NAMES[col],
          isHost: false,
          isBot: true
        });
      }
    });

    this.startMatchSession(roomCode);
  }

  advanceTurn(roomCode) {
    const room = this.rooms.get(roomCode);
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
    this.io.to(roomCode).emit('turn_changed', {
      nextPlayerColor: room.currentTurnColor,
      userId: nextPlayer ? nextPlayer.userId : null
    });

    this.scheduleTurn(roomCode, 320);
  }

  scheduleTurn(roomCode, botDelayMs = 350) {
    const room = this.rooms.get(roomCode);
    if (!room || room.status !== 'in_game') return;

    if (room.turnActionTimer) {
      clearTimeout(room.turnActionTimer);
      room.turnActionTimer = null;
    }

    const activePlayer = room.players.find(p => p.color === room.currentTurnColor);
    if (!activePlayer) return;

    if (activePlayer.isBot) {
      room.turnActionTimer = setTimeout(() => {
        this.performRoll(roomCode, activePlayer);
      }, botDelayMs);
    } else {
      room.turnActionTimer = setTimeout(() => {
        const r = this.rooms.get(roomCode);
        if (!r || r.status !== 'in_game' || r.currentTurnColor !== activePlayer.color) return;
        if (r.turnPhase === 'roll') {
          this.handlePlayerTimeoutSkip(roomCode, activePlayer);
        }
      }, this.turnTimeoutMs);
    }
  }

  handlePlayerTimeoutSkip(roomCode, activePlayer) {
    const room = this.rooms.get(roomCode);
    if (!room || room.status !== 'in_game' || room.currentTurnColor !== activePlayer.color) return;

    if (room.turnActionTimer) {
      clearTimeout(room.turnActionTimer);
      room.turnActionTimer = null;
    }

    room.skips = room.skips || {};
    const nextSkips = (room.skips[activePlayer.color] || 0) + 1;
    room.skips[activePlayer.color] = nextSkips;

    this.io.to(roomCode).emit('turn_skipped', {
      playerColor: activePlayer.color,
      playerName: activePlayer.name,
      skips: nextSkips,
      maxSkips: this.maxTurnSkips
    });

    if (nextSkips < this.maxTurnSkips) {
      this.advanceTurn(roomCode);
      return;
    }

    activePlayer.eliminated = true;
    room.board[activePlayer.color] = [-1, -1, -1, -1];
    const prevColors = [...room.activeColors];
    const elimPos = prevColors.indexOf(activePlayer.color);
    room.activeColors = room.activeColors.filter(c => c !== activePlayer.color);

    this.io.to(roomCode).emit('player_eliminated', {
      playerColor: activePlayer.color,
      playerName: activePlayer.name,
      reason: '3_skips',
      activeColors: room.activeColors
    });

    const remainingPlayers = room.players.filter(p => room.activeColors.includes(p.color) && !p.eliminated);
    const remainingHumans = remainingPlayers.filter(p => !p.isBot);

    if (remainingPlayers.length === 1 || remainingHumans.length === 0) {
      if (remainingPlayers.length > 0) {
        this.awardWinnerAndFinish(roomCode, remainingPlayers[0], 'opponent_3_skips');
      } else {
        this.destroyRoom(roomCode, 'all_eliminated');
      }
      return;
    }

    const nextColor = prevColors
      .slice(elimPos + 1)
      .concat(prevColors.slice(0, elimPos))
      .find(c => room.activeColors.includes(c)) ?? room.activeColors[0];

    room.currentTurnColor = nextColor;
    room.turnPhase = 'roll';
    room.consecutiveSixes = 0;

    const nextPlayer = room.players.find(p => p.color === nextColor);
    this.io.to(roomCode).emit('turn_changed', {
      nextPlayerColor: nextColor,
      userId: nextPlayer ? nextPlayer.userId : null
    });
    this.scheduleTurn(roomCode, 350);
  }

  performRoll(roomCode, activePlayer) {
    const room = this.rooms.get(roomCode);
    if (!room || room.status !== 'in_game') return;
    if (room.turnPhase !== 'roll' || room.currentTurnColor !== activePlayer.color) return;

    if (room.turnActionTimer) {
      clearTimeout(room.turnActionTimer);
      room.turnActionTimer = null;
    }

    const diceVal = Math.floor(Math.random() * 6) + 1;
    room.lastDiceVal = diceVal;
    room.consecutiveSixes = diceVal === 6 ? (room.consecutiveSixes || 0) + 1 : 0;

    this.io.to(roomCode).emit('dice_rolled', {
      playerColor: activePlayer.color,
      diceVal,
      userId: activePlayer.userId
    });

    if (room.consecutiveSixes === 3) {
      room.consecutiveSixes = 0;
      room.turnPhase = 'anim';
      room.turnActionTimer = setTimeout(() => this.advanceTurn(roomCode), 600);
      return;
    }

    const validMoves = getLegalMoves(room.board, activePlayer.color, diceVal);
    if (validMoves.length === 0) {
      room.turnPhase = 'anim';
      room.turnActionTimer = setTimeout(() => this.advanceTurn(roomCode), 550);
      return;
    }

    room.turnPhase = 'move';

    if (activePlayer.isBot) {
      room.turnActionTimer = setTimeout(() => {
        const r = this.rooms.get(roomCode);
        if (!r || r.status !== 'in_game' || r.turnPhase !== 'move' || r.currentTurnColor !== activePlayer.color) return;
        const movesNow = getLegalMoves(r.board, activePlayer.color, r.lastDiceVal);
        if (movesNow.length === 0) return this.advanceTurn(roomCode);
        const chosenIdx = pickSmartBotMove(r.board, r.activeColors, activePlayer.color, movesNow, r.lastDiceVal);
        this.performMove(roomCode, activePlayer, chosenIdx);
      }, 420);
    } else {
      room.turnActionTimer = setTimeout(() => {
        const r = this.rooms.get(roomCode);
        if (!r || r.status !== 'in_game' || r.turnPhase !== 'move' || r.currentTurnColor !== activePlayer.color) return;
        this.handlePlayerTimeoutSkip(roomCode, activePlayer);
      }, this.turnTimeoutMs);
    }
  }

  performMove(roomCode, activePlayer, requestedTokenIdx) {
    const room = this.rooms.get(roomCode);
    if (!room || room.status !== 'in_game') return;
    if (room.turnPhase !== 'move' || room.currentTurnColor !== activePlayer.color) return;

    if (room.turnActionTimer) {
      clearTimeout(room.turnActionTimer);
      room.turnActionTimer = null;
    }

    const diceVal = room.lastDiceVal;
    const validMoves = getLegalMoves(room.board, activePlayer.color, diceVal);
    if (validMoves.length === 0) return this.advanceTurn(roomCode);

    const tokenIndex = validMoves.includes(requestedTokenIdx) ? requestedTokenIdx : validMoves[0];
    const p = activePlayer.color;
    const startK = room.board[p][tokenIndex];
    const endK = startK < 0 ? 0 : startK + diceVal;
    room.board[p][tokenIndex] = endK;

    let captured = false;
    if (endK <= 50) {
      const landingSquare = (START_SQUARES[p] + endK) % 52;
      if (!SAFE_SQUARES.includes(landingSquare)) {
        for (let a = 0; a < room.activeColors.length; a++) {
          const opp = room.activeColors[a];
          if (opp === p) continue;
          const oppTokens = room.board[opp];
          for (let oppIdx = 0; oppIdx < oppTokens.length; oppIdx++) {
            const oppK = oppTokens[oppIdx];
            if (oppK >= 0 && oppK <= 50 && (START_SQUARES[opp] + oppK) % 52 === landingSquare) {
              oppTokens[oppIdx] = -1;
              captured = true;
            }
          }
        }
      }
    }

    room.turnPhase = 'anim';

    this.io.to(roomCode).emit('token_moved', {
      playerColor: p,
      tokenIndex,
      diceVal,
      userId: activePlayer.userId
    });

    // Crisp synchronized hop animation duration: 150ms out of base or 100ms per hop + 280ms capture
    const hopMs = startK < 0 ? 150 : diceVal * 100;
    const capMs = captured ? 280 : 0;
    const totalAnimMs = hopMs + capMs + 80;

    room.turnActionTimer = setTimeout(() => {
      const r = this.rooms.get(roomCode);
      if (!r || r.status !== 'in_game') return;

      if (r.board[p].every(k => k === 56)) {
        this.awardWinnerAndFinish(roomCode, activePlayer, 'completed');
        return;
      }

      if (diceVal === 6 || captured || endK === 56) {
        r.turnPhase = 'roll';
        this.io.to(roomCode).emit('bonus_turn', {
          playerColor: p,
          reason: diceVal === 6 ? 'six' : (captured ? 'capture' : 'home')
        });
        this.scheduleTurn(roomCode, 320);
      } else {
        this.advanceTurn(roomCode);
      }
    }, totalAnimMs);
  }

  quickMatch(socket, data, callback) {
    this.leaveCurrentRoom(socket);

    const { numPlayers = 4, bet = 500, flag = '🇮🇳' } = data || {};
    const wantedCount = parseInt(numPlayers, 10) || 4;
    const wantedBet = parseInt(bet, 10) || 500;
    const user = socket.user;

    const foundRoom = this.findWaitingRoom(wantedCount, wantedBet);

    if (foundRoom) {
      const targetColors = wantedCount === 2 ? [0, 2] : wantedCount === 3 ? [0, 1, 2] : [0, 1, 2, 3];
      const usedColors = foundRoom.players.map(p => p.color);
      const assignedColor = targetColors.find(c => !usedColors.includes(c)) ?? 0;

      const player = {
        userId: user.id,
        id: socket.id,
        name: (user.username || 'Player').slice(0, 14),
        flag: flag || user.flag || 'IN',
        country: user.country || 'India',
        avatar: user.avatar || 'king',
        pictureUrl: user.pictureUrl || null,
        coins: Number(user.coins ?? 10000),
        color: assignedColor,
        colorName: COLOR_NAMES[assignedColor],
        isHost: false,
        isBot: false
      };

      foundRoom.players.push(player);
      socket.join(foundRoom.code);
      socket.currentRoom = foundRoom.code;

      const remainingSec = Math.max(0, Math.ceil((foundRoom.matchDeadline - Date.now()) / 1000));
      if (typeof callback === 'function') {
        callback({
          success: true,
          roomCode: foundRoom.code,
          players: foundRoom.players,
          yourColor: assignedColor,
          remainingSec
        });
      }

      this.io.to(foundRoom.code).emit('player_list_updated', {
        players: foundRoom.players,
        maxPlayers: foundRoom.maxPlayers,
        remainingSec
      });

      if (foundRoom.players.length >= foundRoom.maxPlayers) {
        this.startMatchSession(foundRoom.code);
      }
      return;
    }

    const code = this.generateRoomCode();
    const matchDeadline = Date.now() + this.matchmakingWaitSec * 1000;
    const room = {
      code,
      hostId: socket.id,
      hostUserId: user.id,
      maxPlayers: wantedCount,
      betAmount: wantedBet,
      status: 'waiting',
      isQuickMatch: true,
      createdAtMs: Date.now(),
      matchDeadline,
      activeColors: [],
      currentTurnColor: 0,
      board: createFreshBoard(),
      players: [
        {
          userId: user.id,
          id: socket.id,
          name: (user.username || 'Player').slice(0, 14),
          flag: flag || user.flag || 'IN',
          country: user.country || 'India',
          avatar: user.avatar || 'king',
          pictureUrl: user.pictureUrl || null,
          coins: Number(user.coins ?? 10000),
          color: 0,
          colorName: COLOR_NAMES[0],
          isHost: true,
          isBot: false
        }
      ]
    };

    this.rooms.set(code, room);
    this.waitingCount += 1;
    this.addToWaitingIndex(room);
    socket.join(code);
    socket.currentRoom = code;

    if (typeof callback === 'function') {
      callback({
        success: true,
        roomCode: code,
        players: room.players,
        yourColor: 0,
        remainingSec: this.matchmakingWaitSec
      });
    }

    room.mmTickInterval = setInterval(() => {
      const r = this.rooms.get(code);
      if (!r || r.status !== 'waiting') {
        if (r && r.mmTickInterval) clearInterval(r.mmTickInterval);
        return;
      }
      const rem = Math.max(0, Math.ceil((r.matchDeadline - Date.now()) / 1000));
      this.io.to(code).emit('matchmaking_tick', { remainingSec: rem, playersCount: r.players.length, maxPlayers: r.maxPlayers });
    }, 1000);

    room.botTimer = setTimeout(() => {
      const r = this.rooms.get(code);
      if (r && r.status === 'waiting') {
        this.fillRoomWithBotsAndStart(code);
      }
    }, this.matchmakingWaitSec * 1000);
  }

  createPrivateRoom(socket, data, callback) {
    this.leaveCurrentRoom(socket);
    const { numPlayers = 4, bet = 500, flag = '🇮🇳' } = data || {};
    const code = this.generateRoomCode();
    const user = socket.user;

    const room = {
      code,
      hostId: socket.id,
      hostUserId: user.id,
      maxPlayers: parseInt(numPlayers, 10) || 4,
      betAmount: parseInt(bet, 10) || 500,
      status: 'waiting',
      isQuickMatch: false,
      createdAtMs: Date.now(),
      activeColors: [],
      currentTurnColor: 0,
      board: createFreshBoard(),
      players: [
        {
          userId: user.id,
          id: socket.id,
          name: (user.username || 'Host').slice(0, 14),
          flag: flag || user.flag || 'IN',
          country: user.country || 'India',
          avatar: user.avatar || 'king',
          pictureUrl: user.pictureUrl || null,
          coins: Number(user.coins ?? 10000),
          color: 0,
          colorName: COLOR_NAMES[0],
          isHost: true,
          isBot: false
        }
      ]
    };

    this.rooms.set(code, room);
    this.waitingCount += 1;
    socket.join(code);
    socket.currentRoom = code;

    if (typeof callback === 'function') {
      callback({ success: true, roomCode: code, players: room.players, yourColor: 0 });
    }
  }

  joinPrivateRoom(socket, data, callback) {
    this.leaveCurrentRoom(socket);
    const { code, flag = '🇮🇳' } = data || {};
    const cleanCode = (code || '').trim().toUpperCase();
    const room = this.rooms.get(cleanCode);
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

    room.players.push({
      userId: user.id,
      id: socket.id,
      name: (user.username || 'Guest').slice(0, 14),
      flag: flag || user.flag || 'IN',
      country: user.country || 'India',
      avatar: user.avatar || 'ninja',
      pictureUrl: user.pictureUrl || null,
      coins: Number(user.coins ?? 10000),
      color: assignedColor,
      colorName: COLOR_NAMES[assignedColor],
      isHost: false,
      isBot: false
    });

    socket.join(cleanCode);
    socket.currentRoom = cleanCode;

    if (typeof callback === 'function') {
      callback({
        success: true,
        roomCode: cleanCode,
        players: room.players,
        yourColor: assignedColor,
        betAmount: room.betAmount
      });
    }

    this.io.to(cleanCode).emit('player_list_updated', { players: room.players, maxPlayers: room.maxPlayers });
  }

  leaveCurrentRoom(socket) {
    const code = socket.currentRoom;
    if (!code) return;
    const room = this.rooms.get(code);
    if (!room) {
      socket.currentRoom = null;
      return;
    }

    socket.leave(code);
    socket.currentRoom = null;

    if (room.status === 'waiting') {
      room.players = room.players.filter(p => p.id !== socket.id);
      if (room.players.length === 0 || room.players.every(p => p.isBot)) {
        this.destroyRoom(code, 'waiting_empty');
      } else {
        if (!room.players.some(p => p.isHost)) {
          const nextHost = room.players.find(p => !p.isBot) || room.players[0];
          if (nextHost) {
            nextHost.isHost = true;
            room.hostId = nextHost.id;
            room.hostUserId = nextHost.userId;
          }
        }
        this.io.to(code).emit('player_list_updated', { players: room.players, maxPlayers: room.maxPlayers });
      }
    } else if (room.status === 'in_game') {
      const leavingPlayer = room.players.find(p => p.id === socket.id);
      if (leavingPlayer) {
        leavingPlayer.isBot = true;
        leavingPlayer.isHost = false;
      }

      const realHumansLeft = room.players.filter(p => !p.isBot && !p.eliminated);
      if (realHumansLeft.length === 0) {
        this.destroyRoom(code, 'all_humans_left');
      } else {
        if (leavingPlayer && room.currentTurnColor === leavingPlayer.color) {
          if (room.turnPhase === 'roll') {
            this.scheduleTurn(code, 280);
          } else if (room.turnPhase === 'move') {
            const movesNow = getLegalMoves(room.board, leavingPlayer.color, room.lastDiceVal);
            if (movesNow.length > 0) {
              const chosen = pickSmartBotMove(room.board, room.activeColors, leavingPlayer.color, movesNow, room.lastDiceVal);
              this.performMove(code, leavingPlayer, chosen);
            } else {
              this.advanceTurn(code);
            }
          }
        }
        this.io.to(code).emit('player_left', {
          socketId: socket.id,
          userId: socket.user ? socket.user.id : null,
          players: room.players
        });
      }
    }
  }

  getStats() {
    return {
      totalRooms: this.rooms.size,
      waitingRooms: this.waitingCount,
      activeMatches: this.inGameCount,
      matchmakingWaitSec: this.matchmakingWaitSec
    };
  }
}

module.exports = {
  RoomManager,
  COLOR_NAMES
};
