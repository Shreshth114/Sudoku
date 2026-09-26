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
