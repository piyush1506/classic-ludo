import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { ArrowLeft, Volume2, VolumeX, Heart, MessageCircle, Trophy, Crown } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  C, COLOR_NAMES, P, S, STAR, SAFE, H, YO, SP,
  DICE_DOT_LAYOUT, QUICK_CHATS, EMOJI_REACTIONS,
  getPixelPos, getLegalMoves, createInitialBoard
} from '../utils/constants';
import { sounds } from '../utils/audio';
import { showMatchEndInterstitial } from '../utils/admob';
import { AvatarPortrait, FlagIcon, CoinSvg } from '../utils/avatars';
import { fastTap } from '../utils/fastTap';

const sleep = ms => new Promise(r => setTimeout(r, ms));

function MiniDice({ val, isRolling }) {
  const dots = DICE_DOT_LAYOUT[val] || [4];
  return (
    <div className={`mini-dice ${isRolling ? 'rolling' : ''}`}>
      {Array.from({ length: 9 }, (_, j) => (
        <div
          key={j}
          className={dots.includes(j) ? `dot ${val === 1 ? 'red-dot' : ''}` : ''}
        />
      ))}
    </div>
  );
}

const StaticLudoBoard = React.memo(function StaticLudoBoard() {
  return (
    <>
      {P.map(([r, c], i) => {
        const sIdx = S.indexOf(i);
        const isStar = STAR.includes(i);
        return (
          <div
            key={`p-${i}`}
            className={`c ${sIdx >= 0 ? 'arrow' : ''} ${isStar ? 'star' : ''}`}
            style={{
              gridArea: `${r + 1} / ${c + 1}`,
              background: sIdx >= 0 ? C[sIdx] : undefined
            }}
          >
            {sIdx >= 0 ? ['→', '↓', '←', '↑'][sIdx] : (isStar ? '★' : '')}
          </div>
        );
      })}

      {H.map((path, p) =>
        path.map(([r, c], idx) => (
          <div
            key={`h-${p}-${idx}`}
            className="c"
            style={{
              gridArea: `${r + 1} / ${c + 1}`,
              background: C[p]
            }}
          />
        ))
      )}

      {YO.map(([r, c], p) => (
        <div
          key={`y-${p}`}
          className="y"
          style={{
            gridArea: `${r + 1} / ${c + 1} / span 6 / span 6`,
            background: C[p]
          }}
        >
          <i />
          {SP.map(([a, b], sIdx) => (
            <b
              key={sIdx}
              style={{
                left: `${(b / 6) * 100}%`,
                top: `${(a / 6) * 100}%`,
                background: C[p]
              }}
            />
          ))}
        </div>
      ))}

      <div id="ctr" />
    </>
  );
});

const PlayerPanel = React.memo(function PlayerPanel({
  color,
  playerInfo,
  isMirrored,
  isActive,
  isMe,
  finishedCount,
  diceFace,
  isRolling,
  turnSeq,
  timerRunning,
  skipsCount = 0,
  maxSkips = 3,
  isEliminated = false,
  reactionEmoji,
  chatText,
  onDiceClick
}) {
  const livesLeft = Math.max(0, maxSkips - skipsCount);
  const animActive = isActive && !isEliminated && timerRunning;
  const avatarNode = (
    <div className="p-avatar-wrap">
      <svg className="timer-ring" viewBox="0 0 44 44">
        <circle className="ring-bg" cx="22" cy="22" r="18" />
        <circle
          key={animActive ? `run-${turnSeq}` : 'idle'}
          className={`ring-bar ${animActive ? 'ring-running' : ''}`}
          cx="22"
          cy="22"
          r="18"
        />
      </svg>
      <div className="p-avatar" style={{ background: C[color], overflow: 'hidden' }}>
        <AvatarPortrait avatar={playerInfo?.avatar} pictureUrl={playerInfo?.pictureUrl} name={playerInfo?.name} />
      </div>
      {reactionEmoji && <div className="reaction-bubble pop">{reactionEmoji}</div>}
      {chatText && <div className="chat-bubble-toast">{chatText}</div>}
    </div>
  );

  const infoNode = (
    <div className="p-info">
      <span className="p-name">
        {playerInfo ? (isMe ? `${playerInfo.name} (You)` : playerInfo.name) : `${COLOR_NAMES[color]}`}
      </span>
      <span className="p-coins" style={{ display: 'inline-flex', alignItems: 'center', gap: 3 }}>
        <CoinSvg size={11} /> {(playerInfo?.coins ?? 10000).toLocaleString()}
      </span>
      <span className="p-tokens">
        {isEliminated ? 'OUT (3 Skips)' : `Home: ${finishedCount}/4`}
      </span>
    </div>
  );

  const diceNode = (
    <div className="p-dice-box" {...fastTap(() => onDiceClick(color))}>
      <MiniDice val={diceFace} isRolling={isRolling} />
    </div>
  );

  return (
    <div className={`player-panel ${isActive && !isEliminated ? 'active-turn' : ''} ${isEliminated ? 'eliminated' : ''}`}>
      <div className="p-panel-top">
        <div className="p-flag-badge" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <FlagIcon flag={playerInfo?.flag || 'IN'} width={13} height={9} />
          <span>{playerInfo?.country || 'India'}</span>
        </div>
        {!playerInfo?.isBot && (
          <div className="p-lives" title={`Skip chances left: ${livesLeft}/${maxSkips}`}>
            {Array.from({ length: maxSkips }, (_, idx) => (
              <Heart
                key={idx}
                size={10}
                fill={idx < livesLeft ? '#ff1744' : 'transparent'}
                color={idx < livesLeft ? '#ff1744' : '#78909c'}
              />
            ))}
          </div>
        )}
      </div>
      <div className="p-panel-body">
        {isMirrored ? (
          <>
            {diceNode}
            {infoNode}
            {avatarNode}
          </>
        ) : (
          <>
            {avatarNode}
            {infoNode}
            {diceNode}
          </>
        )}
      </div>
    </div>
  );
});

export default function GameArena() {
  const {
    matchConfig,
    myOnlineColor,
    socketRef,
    registerGameHandlers,
    leaveMatchToLobby,
    updateWallet,
    startLocalPassAndPlay,
    showToast
  } = useApp();

  const isOnline = matchConfig?.mode === 'online';
  const maxSkips = matchConfig?.maxSkips || 3;
  const initialColors = useMemo(
    () => matchConfig?.activeColors || [0, 1, 2, 3],
    [matchConfig]
  );
  const [activePlayers, setActivePlayers] = useState(initialColors);
  const [eliminatedColors, setEliminatedColors] = useState([]);
  const [skipsMap, setSkipsMap] = useState({ 0: 0, 1: 0, 2: 0, 3: 0 });
  const playersMap = useMemo(() => {
    const map = {};
    (matchConfig?.players || []).forEach(p => {
      map[p.color] = p;
    });
    return map;
  }, [matchConfig]);

  const [board, setBoard] = useState(createInitialBoard);
  const [currentTurnColor, setCurrentTurnColor] = useState(matchConfig?.currentTurnColor ?? 0);
  const [phase, setPhase] = useState('roll'); // 'roll' | 'rolling' | 'move' | 'anim'
  const [diceVal, setDiceVal] = useState(1);
  const [diceFaces, setDiceFaces] = useState({ 0: 6, 1: 6, 2: 6, 3: 6 });
  const [rollingColor, setRollingColor] = useState(null);
  const [validMoves, setValidMoves] = useState([]);
  const [statusMsg, setStatusMsg] = useState('Match started! Tap your dice to roll.');
  const [soundOn, setSoundOn] = useState(sounds.soundEnabled);
  const [turnSeq, setTurnSeq] = useState(0);
  const [reactions, setReactions] = useState({});
  const [chats, setChats] = useState({});
  const [winnerInfo, setWinnerInfo] = useState(null);

  const boardRef = useRef(createInitialBoard());
  const activePlayersRef = useRef(initialColors);
  const skipsRef = useRef({ 0: 0, 1: 0, 2: 0, 3: 0 });
  const phaseRef = useRef('roll');
  const turnColorRef = useRef(matchConfig?.currentTurnColor ?? 0);
  const diceValRef = useRef(1);
  const validMovesRef = useRef([]);
  const consecutiveSixesRef = useRef(0);
  const gameOverRef = useRef(false);
  const confettiCanvasRef = useRef(null);
  const confettiReqRef = useRef(null);
  const localDiceSpinRef = useRef(null);
  const localDiceSpinTimeoutRef = useRef(null);

  const syncPhase = useCallback((p) => {
    phaseRef.current = p;
    setPhase(p);
  }, []);

  const stopLocalDiceSpin = useCallback(() => {
    if (localDiceSpinRef.current) {
      clearInterval(localDiceSpinRef.current);
      localDiceSpinRef.current = null;
    }
    if (localDiceSpinTimeoutRef.current) {
      clearTimeout(localDiceSpinTimeoutRef.current);
      localDiceSpinTimeoutRef.current = null;
    }
  }, []);

  // Reset board when a new match starts
  useEffect(() => {
    const fresh = createInitialBoard();
    boardRef.current = fresh;
    setBoard(fresh);
    activePlayersRef.current = initialColors;
    setActivePlayers(initialColors);
    setEliminatedColors([]);
    const zeroSkips = { 0: 0, 1: 0, 2: 0, 3: 0 };
    skipsRef.current = zeroSkips;
    setSkipsMap(zeroSkips);
    const startCol = matchConfig?.currentTurnColor ?? initialColors[0] ?? 0;
    turnColorRef.current = startCol;
    setCurrentTurnColor(startCol);
    syncPhase('roll');
    validMovesRef.current = [];
    setValidMoves([]);
    consecutiveSixesRef.current = 0;
    gameOverRef.current = false;
    setWinnerInfo(null);
    setDiceFaces({ 0: 6, 1: 6, 2: 6, 3: 6 });
    setStatusMsg(`Match Started! ${COLOR_NAMES[startCol]}'s Turn.`);
    setTurnSeq(n => n + 1);
  }, [matchConfig, initialColors, syncPhase]);

  // Clean up an in-flight optimistic dice spin when leaving the arena.
  useEffect(() => () => stopLocalDiceSpin(), [stopLocalDiceSpin]);

  // Confetti Particle System on Win
  useEffect(() => {
    if (!winnerInfo) return;
    const canvas = confettiCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const particles = Array.from({ length: 90 }, () => ({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height - canvas.height,
      r: Math.random() * 6 + 3,
      d: Math.random() * 50 + 10,
      color: ['#ffd700', '#e53935', '#2e7d32', '#1565c0', '#fbc02d', '#ff4081'][Math.floor(Math.random() * 6)],
      tilt: Math.random() * 10 - 10,
      tiltAngleIncremental: Math.random() * 0.07 + 0.05,
      tiltAngle: 0
    }));

    const draw = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        ctx.beginPath();
        ctx.lineWidth = p.r;
        ctx.strokeStyle = p.color;
        ctx.moveTo(p.x + p.tilt + p.r / 2, p.y);
        ctx.lineTo(p.x + p.tilt, p.y + p.tilt + p.r / 2);
        ctx.stroke();

        p.tiltAngle += p.tiltAngleIncremental;
        p.y += (Math.cos(p.d) + 3 + p.r / 2) / 2;
        p.x += Math.sin(p.d);
        p.tilt = Math.sin(p.tiltAngle) * 15;
        if (p.y > canvas.height) {
          p.x = Math.random() * canvas.width;
          p.y = -20;
        }
      });
      confettiReqRef.current = requestAnimationFrame(draw);
    };
    draw();

    return () => {
      if (confettiReqRef.current) cancelAnimationFrame(confettiReqRef.current);
    };
  }, [winnerInfo]);

  const triggerReactionBubble = useCallback((pColor, emoji) => {
    sounds.playClick();
    setReactions(prev => ({ ...prev, [pColor]: emoji }));
    setTimeout(() => {
      setReactions(prev => {
        const copy = { ...prev };
        if (copy[pColor] === emoji) delete copy[pColor];
        return copy;
      });
    }, 2000);
  }, []);

  const triggerChatBubble = useCallback((pColor, text) => {
    sounds.playClick();
    setChats(prev => ({ ...prev, [pColor]: text }));
    setTimeout(() => {
      setChats(prev => {
        const copy = { ...prev };
        if (copy[pColor] === text) delete copy[pColor];
        return copy;
      });
    }, 2800);
  }, []);

  const animateTokenMove = useCallback(async (p, tokenIndex, steps) => {
    syncPhase('anim');
    validMovesRef.current = [];
    setValidMoves([]);

    const workingBoard = boardRef.current.map(arr => [...arr]);
    const startK = workingBoard[p][tokenIndex];

    if (startK < 0) {
      workingBoard[p][tokenIndex] = 0;
      boardRef.current = workingBoard.map(arr => [...arr]);
      setBoard(boardRef.current);
      sounds.playStep();
      await sleep(150);
    } else {
      for (let s = 0; s < steps; s++) {
        workingBoard[p][tokenIndex] += 1;
        boardRef.current = workingBoard.map(arr => [...arr]);
        setBoard(boardRef.current);
        sounds.playStep();
        await sleep(100);
      }
    }

    const endK = workingBoard[p][tokenIndex];
    let captured = false;

    if (endK <= 50) {
      const landingSquare = (S[p] + endK) % 52;
      if (!SAFE.includes(landingSquare)) {
        activePlayers.forEach(opp => {
          if (opp === p) return;
          workingBoard[opp].forEach((oppK, oppIdx) => {
            if (oppK >= 0 && oppK <= 50 && (S[opp] + oppK) % 52 === landingSquare) {
              workingBoard[opp][oppIdx] = -1;
              captured = true;
            }
          });
        });
      }
    }

    if (captured) {
      boardRef.current = workingBoard.map(arr => [...arr]);
      setBoard(boardRef.current);
      sounds.playCapture();
      setStatusMsg(`Boom! ${COLOR_NAMES[p]} captured an opponent pawn!`);
      await sleep(280);
    }

    if (endK === 56) {
      sounds.playHome();
      setStatusMsg(`Pawn reached Home! Bonus roll!`);
    }

    return { captured, endK, won: workingBoard[p].every(k => k === 56) };
  }, [activePlayers, syncPhase]);

  const advanceLocalTurn = useCallback(() => {
    const idx = activePlayers.indexOf(turnColorRef.current);
    const nextCol = activePlayers[(idx + 1) % activePlayers.length];
    turnColorRef.current = nextCol;
    setCurrentTurnColor(nextCol);
    syncPhase('roll');
    validMovesRef.current = [];
    setValidMoves([]);
    consecutiveSixesRef.current = 0;
    setTurnSeq(n => n + 1);
    setStatusMsg(`${COLOR_NAMES[nextCol]}'s turn. Roll the dice!`);
  }, [activePlayers, syncPhase]);

  const performLocalMove = useCallback(async (p, tokenIndex) => {
    if (phaseRef.current !== 'move' || gameOverRef.current) return;
    const dVal = diceValRef.current;
    const { captured, endK, won } = await animateTokenMove(p, tokenIndex, dVal);

    if (won) {
      gameOverRef.current = true;
      sounds.playWin();
      const pot = matchConfig?.pot || 2000;
      updateWallet(pot, 0);
      setWinnerInfo({
        winnerColor: p,
        winnerName: playersMap[p]?.name || COLOR_NAMES[p],
        prizePot: pot
      });
      return;
    }

    if (dVal === 6 || captured || endK === 56) {
      syncPhase('roll');
      setTurnSeq(n => n + 1);
      setStatusMsg(`${COLOR_NAMES[p]} gets a bonus roll!`);
    } else {
      advanceLocalTurn();
    }
  }, [animateTokenMove, matchConfig, playersMap, updateWallet, syncPhase, advanceLocalTurn]);

  const performLocalRoll = useCallback(async () => {
    if (phaseRef.current !== 'roll' || gameOverRef.current) return;
    const curr = turnColorRef.current;
    syncPhase('rolling');
    setRollingColor(curr);
    sounds.playDiceRoll();

    for (let r = 0; r < 6; r++) {
      const tempVal = 1 + Math.floor(Math.random() * 6);
      setDiceFaces(prev => ({ ...prev, [curr]: tempVal }));
      await sleep(60);
    }

    const rolled = 1 + Math.floor(Math.random() * 6);
    diceValRef.current = rolled;
    setDiceVal(rolled);
    setDiceFaces(prev => ({ ...prev, [curr]: rolled }));
    setRollingColor(null);
    setStatusMsg(`${COLOR_NAMES[curr]} rolled a ${rolled}!`);

    const nextSixes = rolled === 6 ? consecutiveSixesRef.current + 1 : 0;
    consecutiveSixesRef.current = nextSixes;

    if (nextSixes === 3) {
      setStatusMsg('Three 6s! Turn passed.');
      consecutiveSixesRef.current = 0;
      await sleep(800);
      advanceLocalTurn();
      return;
    }

    let moves = getLegalMoves(boardRef.current, curr, rolled);
    if (moves.every(idx => boardRef.current[curr][idx] < 0)) {
      moves = moves.slice(0, 1);
    }

    if (moves.length === 0) {
      setStatusMsg('No valid moves.');
      await sleep(750);
      advanceLocalTurn();
      return;
    }

    validMovesRef.current = moves;
    setValidMoves(moves);
    syncPhase('move');
    setTurnSeq(n => n + 1);

    if (moves.length === 1) {
      await sleep(320);
      performLocalMove(curr, moves[0]);
    }
  }, [advanceLocalTurn, performLocalMove, syncPhase]);

  // Register authoritative Online Socket event handlers
  useEffect(() => {
    if (!isOnline) {
      registerGameHandlers({});
      return;
    }

    registerGameHandlers({
      onDiceRolled: async ({ playerColor, diceVal: rolledVal }) => {
        if (gameOverRef.current) return;
        const wasLocalSpin = localDiceSpinRef.current !== null;
        stopLocalDiceSpin();
        turnColorRef.current = playerColor;
        setCurrentTurnColor(playerColor);
        syncPhase('rolling');
        setRollingColor(playerColor);
        if (!wasLocalSpin) sounds.playDiceRoll();

        for (let r = 0; r < (wasLocalSpin ? 1 : 4); r++) {
          setDiceFaces(prev => ({ ...prev, [playerColor]: 1 + Math.floor(Math.random() * 6) }));
          await sleep(38);
        }

        diceValRef.current = rolledVal;
        setDiceVal(rolledVal);
        setDiceFaces(prev => ({ ...prev, [playerColor]: rolledVal }));
        setRollingColor(null);
        setStatusMsg(`${COLOR_NAMES[playerColor]} rolled a ${rolledVal}!`);

        let moves = getLegalMoves(boardRef.current, playerColor, rolledVal);
        if (moves.every(idx => boardRef.current[playerColor][idx] < 0)) {
          moves = moves.slice(0, 1);
        }

        if (moves.length === 0) {
          setStatusMsg('No valid moves.');
          validMovesRef.current = [];
          setValidMoves([]);
          return;
        }

        validMovesRef.current = moves;
        setValidMoves(moves);
        syncPhase('move');
        setTurnSeq(n => n + 1);

        // If it's MY turn and only 1 move, auto-emit quickly
        if (playerColor === myOnlineColor && moves.length === 1 && socketRef.current) {
          await sleep(180);
          if (phaseRef.current === 'move' && turnColorRef.current === myOnlineColor) {
            socketRef.current.emit('move_token', {
              playerColor,
              tokenIndex: moves[0],
              diceVal: rolledVal
            });
          }
        }
      },

      onTokenMoved: async ({ playerColor, tokenIndex, diceVal: steps }) => {
        if (gameOverRef.current) return;
        diceValRef.current = steps;
        setDiceVal(steps);
        await animateTokenMove(playerColor, tokenIndex, steps);
      },

      onBonusTurn: ({ playerColor }) => {
        if (gameOverRef.current) return;
        turnColorRef.current = playerColor;
        setCurrentTurnColor(playerColor);
        validMovesRef.current = [];
        setValidMoves([]);
        syncPhase('roll');
        setTurnSeq(n => n + 1);
        setStatusMsg(`${COLOR_NAMES[playerColor]} gets a bonus roll!`);
      },

      onTurnChanged: ({ nextPlayerColor }) => {
        if (gameOverRef.current) return;
        turnColorRef.current = nextPlayerColor;
        setCurrentTurnColor(nextPlayerColor);
        validMovesRef.current = [];
        setValidMoves([]);
        syncPhase('roll');
        setTurnSeq(n => n + 1);
        setStatusMsg(`${COLOR_NAMES[nextPlayerColor]}'s turn. Roll the dice!`);
      },

      onTurnSkipped: ({ playerColor, playerName, skips, maxSkips: srvMax }) => {
        if (gameOverRef.current) return;
        const limit = srvMax || 3;
        skipsRef.current = { ...skipsRef.current, [playerColor]: skips };
        setSkipsMap(skipsRef.current);
        const msg = `⚠️ ${playerName || COLOR_NAMES[playerColor]} skipped turn (${skips}/${limit})`;
        setStatusMsg(msg);
        showToast(msg);
      },

      onPlayerEliminated: ({ playerColor, playerName, activeColors: nextColors }) => {
        if (gameOverRef.current) return;
        setEliminatedColors(prev => (prev.includes(playerColor) ? prev : [...prev, playerColor]));
        const cleanedBoard = boardRef.current.map(arr => [...arr]);
        cleanedBoard[playerColor] = [-1, -1, -1, -1];
        boardRef.current = cleanedBoard;
        setBoard(cleanedBoard);
        if (Array.isArray(nextColors)) {
          activePlayersRef.current = nextColors;
          setActivePlayers(nextColors);
        }
        showToast(`❌ ${playerName || COLOR_NAMES[playerColor]} eliminated (3 skips)!`);
      },

      onGameOver: ({ winnerColor, winnerName, prizePot, reason }) => {
        gameOverRef.current = true;
        sounds.playWin();
        if (winnerColor === myOnlineColor) {
          updateWallet(prizePot || 2000, 0);
        }
        setWinnerInfo({
          winnerColor,
          winnerName: winnerName || COLOR_NAMES[winnerColor],
          prizePot: prizePot || matchConfig?.pot || 2000,
          reason: reason || 'completed'
        });
      },

      onReaction: ({ playerColor, emoji }) => {
        triggerReactionBubble(playerColor, emoji);
      },

      onChat: ({ playerColor, text }) => {
        triggerChatBubble(playerColor, text);
      },

      onPlayerLeft: () => {
        showToast('A player left — smart replacement continues their turn!');
      }
    });

    return () => registerGameHandlers({});
  }, [
    isOnline,
    myOnlineColor,
    socketRef,
    registerGameHandlers,
    syncPhase,
    stopLocalDiceSpin,
    animateTokenMove,
    updateWallet,
    matchConfig,
    triggerReactionBubble,
    triggerChatBubble,
    showToast
  ]);

  // Single 15s timeout for local Pass N Play (online timer is server-authoritative; visual ring runs in CSS)
  useEffect(() => {
    if (isOnline || winnerInfo || phase === 'rolling' || phase === 'anim') return;

    const timeout = setTimeout(() => {
      const timedOutCol = turnColorRef.current;
      const nextSkips = (skipsRef.current[timedOutCol] || 0) + 1;
      skipsRef.current = { ...skipsRef.current, [timedOutCol]: nextSkips };
      setSkipsMap(skipsRef.current);

      if (nextSkips >= maxSkips) {
        const cleaned = boardRef.current.map(arr => [...arr]);
        cleaned[timedOutCol] = [-1, -1, -1, -1];
        boardRef.current = cleaned;
        setBoard(cleaned);
        const remaining = activePlayersRef.current.filter(c => c !== timedOutCol);
        setEliminatedColors(el => (el.includes(timedOutCol) ? el : [...el, timedOutCol]));
        activePlayersRef.current = remaining;
        setActivePlayers(remaining);
        showToast(`${COLOR_NAMES[timedOutCol]} eliminated after 3 skips!`);

        if (remaining.length <= 1 && remaining[0] !== undefined) {
          gameOverRef.current = true;
          sounds.playWin();
          const pot = matchConfig?.pot || 2000;
          updateWallet(pot, 0);
          setWinnerInfo({
            winnerColor: remaining[0],
            winnerName: playersMap[remaining[0]]?.name || COLOR_NAMES[remaining[0]],
            prizePot: pot,
            reason: 'opponent_3_skips'
          });
        } else {
          advanceLocalTurn();
        }
      } else {
        showToast(`${COLOR_NAMES[timedOutCol]} skipped turn (${nextSkips}/${maxSkips})`);
        advanceLocalTurn();
      }
    }, 15000);

    return () => clearTimeout(timeout);
  }, [currentTurnColor, phase, turnSeq, winnerInfo, isOnline, maxSkips, matchConfig, playersMap, updateWallet, advanceLocalTurn, showToast]);

  const handleDiceClick = useCallback((panelColor) => {
    if (winnerInfo || phaseRef.current !== 'roll') return;
    if (panelColor !== turnColorRef.current) return;

    if (isOnline) {
      if (panelColor !== myOnlineColor) return;
      if (socketRef.current) {
        if (localDiceSpinRef.current) return; // already waiting for the server
        // Give instant feedback: spin locally while the server confirms the roll.
        // The authoritative value replaces this as soon as `dice_rolled` arrives.
        stopLocalDiceSpin();
        setRollingColor(myOnlineColor);
        sounds.playDiceRoll();
        localDiceSpinRef.current = setInterval(() => {
          setDiceFaces(prev => ({
            ...prev,
            [myOnlineColor]: 1 + Math.floor(Math.random() * 6)
          }));
        }, 45);
        localDiceSpinTimeoutRef.current = setTimeout(() => {
          stopLocalDiceSpin();
          if (phaseRef.current === 'roll') setRollingColor(null);
        }, 1500);
        socketRef.current.emit('roll_dice', { playerColor: myOnlineColor });
      }
    } else {
      performLocalRoll();
    }
  }, [winnerInfo, isOnline, myOnlineColor, socketRef, performLocalRoll, stopLocalDiceSpin]);

  const handleTokenClick = useCallback((pColor, tokenIndex) => {
    if (winnerInfo || phaseRef.current !== 'move') return;
    if (pColor !== turnColorRef.current) return;
    if (!validMovesRef.current.includes(tokenIndex)) return;

    if (isOnline) {
      if (pColor !== myOnlineColor) return;
      if (socketRef.current) {
        socketRef.current.emit('move_token', {
          playerColor: pColor,
          tokenIndex,
          diceVal: diceValRef.current
        });
      }
    } else {
      performLocalMove(pColor, tokenIndex);
    }
  }, [winnerInfo, isOnline, myOnlineColor, socketRef, performLocalMove]);

  const sendEmoji = (emoji) => {
    const myCol = isOnline ? myOnlineColor : currentTurnColor;
    triggerReactionBubble(myCol, emoji);
    if (isOnline && socketRef.current) {
      socketRef.current.emit('send_reaction', { playerColor: myCol, emoji });
    }
  };

  const sendQuickChat = (text) => {
    const myCol = isOnline ? myOnlineColor : currentTurnColor;
    triggerChatBubble(myCol, text);
    if (isOnline && socketRef.current) {
      socketRef.current.emit('send_chat', { playerColor: myCol, text });
    }
  };

  // Compute stacked token positions
  const tokenRenderList = useMemo(() => {
    const cellGroups = {};
    activePlayers.forEach(p => {
      (board[p] || []).forEach((_, i) => {
        const [r, c] = getPixelPos(board, p, i);
        const key = `${r.toFixed(1)},${c.toFixed(1)}`;
        if (!cellGroups[key]) cellGroups[key] = [];
        cellGroups[key].push([p, i, r, c]);
      });
    });

    const items = [];
    Object.values(cellGroups).forEach(group => {
      const total = group.length;
      group.forEach(([p, i, r, c], idx) => {
        const offset = total > 1 ? (idx - (total - 1) / 2) * 0.32 : 0;
        const canHighlight =
          phase === 'move' &&
          p === currentTurnColor &&
          (!isOnline || p === myOnlineColor) &&
          validMoves.includes(i);

        items.push({
          key: `${p}-${i}`,
          p,
          i,
          left: `${((c + offset) / 15) * 100}%`,
          top: `${(r / 15) * 100}%`,
          scale: total > 1 ? 0.82 : 1,
          canMove: canHighlight
        });
      });
    });
    return items;
  }, [activePlayers, board, phase, currentTurnColor, isOnline, myOnlineColor, validMoves]);

  const handleExit = () => {
    sounds.playClick();
    if (window.confirm('Leave current match?')) {
      leaveMatchToLobby();
    }
  };

  const toggleSound = () => {
    const next = !soundOn;
    sounds.setSoundEnabled(next);
    setSoundOn(next);
    if (next) sounds.playClick();
  };

  return (
    <div id="game-screen" className="screen active">
      {/* Top Game Bar */}
      <div className="game-header">
        <button className="game-nav-btn" {...fastTap(handleExit)} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
          <ArrowLeft size={14} /> Exit
        </button>
        <div className="pot-badge">
          <span className="pot-label">WIN REWARD</span>
          <span className="pot-amount" style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
            <CoinSvg size={14} /> {(matchConfig?.pot || 2000).toLocaleString()}
          </span>
        </div>
        <button className="game-nav-btn" {...fastTap(toggleSound)} aria-label="Toggle Sound">
          {soundOn ? <Volume2 size={16} /> : <VolumeX size={16} />}
        </button>
      </div>

      {/* Status Bar */}
      <div id="game-status-bar">
        <span>{statusMsg}</span>
      </div>

      {/* Arena */}
      <div className="game-arena">
        {/* TOP ROW: RED (0) & GREEN (1) */}
        <div className="players-row top-row">
          {initialColors.includes(0) ? (
            <PlayerPanel
              color={0}
              playerInfo={playersMap[0]}
              isMirrored={false}
              isActive={currentTurnColor === 0}
              isMe={isOnline && myOnlineColor === 0}
              finishedCount={board[0].filter(k => k === 56).length}
              diceFace={diceFaces[0]}
              isRolling={rollingColor === 0}
              turnSeq={turnSeq}
              timerRunning={!winnerInfo && (phase === 'roll' || phase === 'move')}
              skipsCount={skipsMap[0] || 0}
              maxSkips={maxSkips}
              isEliminated={eliminatedColors.includes(0)}
              reactionEmoji={reactions[0]}
              chatText={chats[0]}
              onDiceClick={handleDiceClick}
            />
          ) : <div style={{ flex: 1 }} />}

          {initialColors.includes(1) ? (
            <PlayerPanel
              color={1}
              playerInfo={playersMap[1]}
              isMirrored={true}
              isActive={currentTurnColor === 1}
              isMe={isOnline && myOnlineColor === 1}
              finishedCount={board[1].filter(k => k === 56).length}
              diceFace={diceFaces[1]}
              isRolling={rollingColor === 1}
              turnSeq={turnSeq}
              timerRunning={!winnerInfo && (phase === 'roll' || phase === 'move')}
              skipsCount={skipsMap[1] || 0}
              maxSkips={maxSkips}
              isEliminated={eliminatedColors.includes(1)}
              reactionEmoji={reactions[1]}
              chatText={chats[1]}
              onDiceClick={handleDiceClick}
            />
          ) : <div style={{ flex: 1 }} />}
        </div>

        {/* LUDO BOARD */}
        <div id="board-wrap">
          <div id="board">
            <StaticLudoBoard />

            {/* 3D Glossy Tokens */}
            {tokenRenderList.map(tok => (
              <div
                key={tok.key}
                className={`t ${tok.canMove ? 'm' : ''}`}
                style={{
                  '--c': C[tok.p],
                  left: tok.left,
                  top: tok.top,
                  transform: `translate(-50%, -60%) scale(${tok.scale})`
                }}
                {...fastTap(() => handleTokenClick(tok.p, tok.i))}
              />
            ))}
          </div>
        </div>

        {/* BOTTOM ROW: BLUE (3) & YELLOW (2) */}
        <div className="players-row bottom-row">
          {initialColors.includes(3) ? (
            <PlayerPanel
              color={3}
              playerInfo={playersMap[3]}
              isMirrored={false}
              isActive={currentTurnColor === 3}
              isMe={isOnline && myOnlineColor === 3}
              finishedCount={board[3].filter(k => k === 56).length}
              diceFace={diceFaces[3]}
              isRolling={rollingColor === 3}
              turnSeq={turnSeq}
              timerRunning={!winnerInfo && (phase === 'roll' || phase === 'move')}
              skipsCount={skipsMap[3] || 0}
              maxSkips={maxSkips}
              isEliminated={eliminatedColors.includes(3)}
              reactionEmoji={reactions[3]}
              chatText={chats[3]}
              onDiceClick={handleDiceClick}
            />
          ) : <div style={{ flex: 1 }} />}

          {initialColors.includes(2) ? (
            <PlayerPanel
              color={2}
              playerInfo={playersMap[2]}
              isMirrored={true}
              isActive={currentTurnColor === 2}
              isMe={isOnline && myOnlineColor === 2}
              finishedCount={board[2].filter(k => k === 56).length}
              diceFace={diceFaces[2]}
              isRolling={rollingColor === 2}
              turnSeq={turnSeq}
              timerRunning={!winnerInfo && (phase === 'roll' || phase === 'move')}
              skipsCount={skipsMap[2] || 0}
              maxSkips={maxSkips}
              isEliminated={eliminatedColors.includes(2)}
              reactionEmoji={reactions[2]}
              chatText={chats[2]}
              onDiceClick={handleDiceClick}
            />
          ) : <div style={{ flex: 1 }} />}
        </div>

        {/* Quick Reactions & Chat */}
        <div className="reactions-bar">
          {EMOJI_REACTIONS.map(em => (
            <button key={em} className="emoji-btn" onClick={() => sendEmoji(em)}>
              {em}
            </button>
          ))}
        </div>
        <div className="quick-chat-bar">
          {QUICK_CHATS.map(txt => (
            <button key={txt} className="quick-chat-chip" onClick={() => sendQuickChat(txt)} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <MessageCircle size={11} /> {txt}
            </button>
          ))}
        </div>
      </div>

      {/* WINNER CELEBRATION MODAL */}
      {winnerInfo && (
        <div id="modal-win" className="modal-overlay active">
          <canvas ref={confettiCanvasRef} id="confetti-canvas" />
          <div className="modal-card win-card">
            <div className="trophy-wrap">
              <div className="trophy-icon">
                <Trophy size={60} color="#ffd700" fill="#ffb300" />
              </div>
            </div>
            <h2 className="win-title">VICTORY!</h2>
            <p className="win-name" style={{ color: C[winnerInfo.winnerColor], display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              {winnerInfo.winnerName.toUpperCase()} WINS! <Crown size={18} color="#ffd700" />
            </p>
            {winnerInfo.reason === 'opponent_3_skips' && (
              <p style={{ fontSize: 12, color: '#ffca28', fontWeight: 700, marginTop: -6 }}>
                Opponent missed 3 turns — Match Forfeited!
              </p>
            )}
            <div className="win-coins" style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 5 }}>
              {isOnline && winnerInfo.winnerColor !== myOnlineColor
                ? 'Better luck next time!'
                : <><CoinSvg size={17} /> +{((winnerInfo.prizePot || 2000)).toLocaleString()} Bonus Coins!</>}
            </div>
            {!isOnline && (
              <button
                className="btn-gold"
                onClick={() => {
                  sounds.playClick();
                  startLocalPassAndPlay(initialColors.length, Math.round((matchConfig?.pot || 2000) / initialColors.length));
                }}
              >
                PLAY AGAIN
              </button>
            )}
            <button
              className="btn-cancel"
              onClick={() => {
                sounds.playClick();
                showMatchEndInterstitial();
                leaveMatchToLobby();
              }}
            >
              Back to Lobby
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
