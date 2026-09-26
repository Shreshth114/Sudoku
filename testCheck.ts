import { isValidSudoku, BoardState } from './src/sudokuLogic';

const validSudokuValues = [
  5,3,4,6,7,8,9,1,2,
  6,7,2,1,9,5,3,4,8,
  1,9,8,3,4,2,5,6,7,
  8,5,9,7,6,1,4,2,3,
  4,2,6,8,5,3,7,9,1,
  7,1,3,9,2,4,8,5,6,
  9,6,1,5,3,7,2,8,4,
  2,8,7,4,1,9,6,3,5,
  3,4,5,2,8,6,1,7,9
];

function createBoard(values: number[]): BoardState {
  return values.map(v => ({ value: v, notes: [], isGiven: false }));
}

function runTests() {
  console.log("Running Check Tests...");

  // Test A: Incomplete Board
  const incomplete = [...validSudokuValues];
  incomplete[0] = null as any; // simulate empty
  const boardA = createBoard(incomplete);
  console.log(`Test A (Incomplete Board) -> isBoardFull: ${incomplete.filter(v => v !== null).length === 81}`);

  // Test B: Complete valid Sudoku
  const boardB = createBoard(validSudokuValues);
  console.log(`Test B (Complete Valid) -> Result: ${isValidSudoku(boardB) ? "Correct ✓" : "Something's wrong"}`);

  // Test C: Complete but invalid row
  const invalidRow = [...validSudokuValues];
  invalidRow[0] = 3; // R1C1 is now 3, but R1C2 is already 3. Row 1 is invalid.
  const boardC = createBoard(invalidRow);
  console.log(`Test C (Invalid Row) -> Result: ${isValidSudoku(boardC) ? "Correct ✓" : "Something's wrong"}`);

  // Test D: Complete but invalid column
  const invalidCol = [...validSudokuValues];
  invalidCol[0] = 6; // R1C1 is 6, but R2C1 is already 6. Col 1 is invalid.
  const boardD = createBoard(invalidCol);
  console.log(`Test D (Invalid Column) -> Result: ${isValidSudoku(boardD) ? "Correct ✓" : "Something's wrong"}`);

  // Test E: Complete but invalid 3x3 box
  const invalidBox = [...validSudokuValues];
  invalidBox[10] = 5; // R2C2 is 5, but R1C1 is 5. Box 1 is invalid.
  const boardE = createBoard(invalidBox);
  console.log(`Test E (Invalid 3x3 Box) -> Result: ${isValidSudoku(boardE) ? "Correct ✓" : "Something's wrong"}`);
}

runTests();
