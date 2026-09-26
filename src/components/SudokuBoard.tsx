import React from 'react';
import type { BoardState } from '../sudokuLogic';
import { SudokuCell } from './SudokuCell';

interface SudokuBoardProps {
  board: BoardState;
  selectedIndex: number | null;
  onCellClick: (index: number) => void;
}

export const SudokuBoard: React.FC<SudokuBoardProps> = ({ board, selectedIndex, onCellClick }) => {
  return (
    <div className="board">
      {board.map((cell, idx) => (
        <SudokuCell
          key={idx}
          index={idx}
          data={cell}
          isSelected={selectedIndex === idx}
          onClick={() => onCellClick(idx)}
        />
      ))}
    </div>
  );
};
