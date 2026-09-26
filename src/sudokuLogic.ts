export type CellData = {
  value: number | null;
  notes: number[];
  isGiven: boolean;
};

export type BoardState = CellData[];

export function getEmptyBoard(): BoardState {
  return Array.from({ length: 81 }, () => ({
    value: null,
    notes: [],
    isGiven: false,
  }));
}

export function isValidSudoku(board: BoardState): boolean {
  // Check if fully filled
  if (board.some(cell => cell.value === null)) return false;

  for (let i = 0; i < 9; i++) {
    if (!isValidSet(getRow(board, i))) return false;
    if (!isValidSet(getCol(board, i))) return false;
    if (!isValidSet(getBox(board, i))) return false;
  }
  return true;
}

function isValidSet(cells: CellData[]): boolean {
  const seen = new Set<number>();
  for (const cell of cells) {
    if (cell.value === null || cell.value === 0) return false;
    if (seen.has(cell.value)) return false;
    seen.add(cell.value);
  }
  return seen.size === 9;
}

function getRow(board: BoardState, rowIndex: number): CellData[] {
  const start = rowIndex * 9;
  return board.slice(start, start + 9);
}

function getCol(board: BoardState, colIndex: number): CellData[] {
  const col: CellData[] = [];
  for (let i = 0; i < 9; i++) {
    col.push(board[i * 9 + colIndex]);
  }
  return col;
}

function getBox(board: BoardState, boxIndex: number): CellData[] {
  const box: CellData[] = [];
  const startRow = Math.floor(boxIndex / 3) * 3;
  const startCol = (boxIndex % 3) * 3;

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      box.push(board[(startRow + r) * 9 + (startCol + c)]);
    }
  }
  return box;
}

export function solveSudoku(initialValues: number[]): number[] | null {
  const board = [...initialValues];

  function isValid(b: number[], r: number, c: number, k: number): boolean {
    for (let i = 0; i < 9; i++) {
      const m = 3 * Math.floor(r / 3) + Math.floor(i / 3);
      const n = 3 * Math.floor(c / 3) + (i % 3);
      if (b[r * 9 + i] === k || b[i * 9 + c] === k || b[m * 9 + n] === k) {
        return false;
      }
    }
    return true;
  }

  // Check initial givens for validity
  for (let i = 0; i < 81; i++) {
    if (board[i] !== 0) {
      const v = board[i];
      board[i] = 0;
      const r = Math.floor(i / 9);
      const c = i % 9;
      if (!isValid(board, r, c, v)) return null; // Conflict found
      board[i] = v;
    }
  }

  function solve(b: number[]): boolean {
    for (let i = 0; i < 81; i++) {
      if (b[i] === 0) {
        const r = Math.floor(i / 9);
        const c = i % 9;
        for (let k = 1; k <= 9; k++) {
          if (isValid(b, r, c, k)) {
            b[i] = k;
            if (solve(b)) return true;
            b[i] = 0;
          }
        }
        return false; // Backtrack
      }
    }
    return true;
  }

  if (solve(board)) return board;
  return null;
}
