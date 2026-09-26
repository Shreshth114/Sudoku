import React from 'react';
import type { BoardState } from '../sudokuLogic';
import { SudokuCell } from './SudokuCell';

interface SudokuBoardProps {
  board: BoardState;
  selectedIndex: number | null;
  solutionBoard: number[] | null;
  stepHighlights?: { index: number; cells?: boolean; candidates?: number[]; eliminatedCandidates?: number[] }[];
  onCellClick: (index: number) => void;
}

export const SudokuBoard: React.FC<SudokuBoardProps> = ({ board, selectedIndex, solutionBoard, stepHighlights, onCellClick }) => {
  return (
    <div className="board">
      {board.map((cell, idx) => {
        const isIncorrect = !!(
          solutionBoard && 
          cell.value !== null && 
          !cell.isGiven && 
          cell.value !== solutionBoard[idx]
        );
        const cellHighlight = stepHighlights?.find(h => h.index === idx);
        return (
          <SudokuCell
            key={idx}
            index={idx}
            data={cell}
            isSelected={selectedIndex === idx}
            isIncorrect={isIncorrect}
            highlight={cellHighlight}
            onClick={() => onCellClick(idx)}
          />
        );
      })}
    </div>
  );
};
