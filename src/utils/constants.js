export const SERVER_URL =
  (typeof window !== 'undefined' && window.LUDO_SERVER_URL) ||
  (typeof import.meta !== 'undefined' && import.meta.env && import.meta.env.VITE_SERVER_URL) ||
  'https://classic-ludo.onrender.com';

export const C = ['#e53935', '#2e7d32', '#fbc02d', '#1565c0'];
export const COLOR_NAMES = ['Red', 'Green', 'Yellow', 'Blue'];

// Board Coordinates (15x15 Grid)
export const P = [
  [6,1],[6,2],[6,3],[6,4],[6,5],[5,6],[4,6],[3,6],[2,6],[1,6],[0,6],[0,7],[0,8],
  [1,8],[2,8],[3,8],[4,8],[5,8],[6,9],[6,10],[6,11],[6,12],[6,13],[6,14],[7,14],
  [8,14],[8,13],[8,12],[8,11],[8,10],[8,9],[9,8],[10,8],[11,8],[12,8],[13,8],[14,8],
  [14,7],[14,6],[13,6],[12,6],[11,6],[10,6],[9,6],[8,5],[8,4],[8,3],[8,2],[8,1],[8,0],[7,0],[6,0]
];

export const S = [0, 13, 26, 39];
export const STAR = [8, 21, 34, 47];
export const SAFE = [...S, ...STAR];

export const H = [
  [1,2,3,4,5].map(c => [7, c]),      // Red
  [1,2,3,4,5].map(r => [r, 7]),      // Green
  [13,12,11,10,9].map(c => [7, c]),  // Yellow
  [13,12,11,10,9].map(r => [r, 7])   // Blue
];

export const YO = [
  [0, 0],  // Red: Top-Left
  [0, 9],  // Green: Top-Right
  [9, 9],  // Yellow: Bottom-Right
  [9, 0]   // Blue: Bottom-Left
];

export const SP = [[1.5, 1.5], [1.5, 4.5], [4.5, 1.5], [4.5, 4.5]];

export const DICE_DOT_LAYOUT = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8]
};

export const WHEEL_ITEMS = [
  { label: '100 Coins', color: '#e53935', coins: 100, gems: 0 },
  { label: '500 Coins', color: '#1e88e5', coins: 500, gems: 0 },
  { label: '2 Gems', color: '#8e24aa', coins: 0, gems: 2 },
  { label: '1,000 Coins', color: '#43a047', coins: 1000, gems: 0 },
  { label: '5 Gems', color: '#f57c00', coins: 0, gems: 5 },
  { label: '2,500 Coins', color: '#d32f2f', coins: 2500, gems: 0 },
  { label: '5,000 Coins', color: '#ffd600', coins: 5000, gems: 0 },
  { label: '10 Gems', color: '#00b0ff', coins: 0, gems: 10 }
];

export const QUICK_CHATS = [
  'Good Luck!',
  'Nice Move!',
  'Oops!',
  'Hurry Up!',
  'Well Played!'
];

export const EMOJI_REACTIONS = ['👍', '😂', '😡', '😱', '🔥', '🎉'];

export function cellOf(p, k) {
  if (k < 0) return null;
  if (k <= 50) return P[(S[p] + k) % 52];
  if (k < 56) return H[p][k - 51];
  return null;
}

export function getPixelPos(board, p, i) {
  const k = board[p][i];
  if (k < 0) {
    return [YO[p][0] + SP[i][0], YO[p][1] + SP[i][1]];
  }
  if (k === 56) {
    const centerOffsets = [[0, -0.9], [-0.9, 0], [0, 0.9], [0.9, 0]];
    return [7.5 + centerOffsets[p][0] + (i - 1.5) * 0.12, 7.5 + centerOffsets[p][1] + (i - 1.5) * 0.12];
  }
  const [r, c] = cellOf(p, k);
  return [r + 0.5, c + 0.5];
}

export function getLegalMoves(board, p, d) {
  const res = [];
  (board[p] || [-1, -1, -1, -1]).forEach((k, i) => {
    if (k < 0) {
      if (d === 6) res.push(i);
    } else if (k + d <= 56) {
      res.push(i);
    }
  });
  return res;
}

export function createInitialBoard() {
  return [
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
    [-1, -1, -1, -1],
    [-1, -1, -1, -1]
  ];
}
