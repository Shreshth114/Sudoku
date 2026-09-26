import React from 'react';
import type { CellData } from '../sudokuLogic';

interface SudokuCellProps {
  index: number;
  data: CellData;
  isSelected: boolean;
  onClick: () => void;
}

export const SudokuCell: React.FC<SudokuCellProps> = ({ index, data, isSelected, onClick }) => {
  const col = index % 9;
  const row = Math.floor(index / 9);

  // Thicker borders for 3x3 boxes
  const classes = ['cell'];
  if (col === 2 || col === 5) classes.push('cell-right-thick');
  if (row === 2 || row === 5) classes.push('cell-bottom-thick');
  if (isSelected) classes.push('selected');

  return (
    <div className={classes.join(' ')} onClick={onClick}>
      <div className="cell-content-wrapper">
        {data.value !== null ? (
          <span className={`cell-value ${data.isGiven ? 'given' : 'user'}`}>
            {data.value}
          </span>
        ) : (
          <div className="cell-notes-grid">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <div key={num} className="note-item">
                {data.notes.includes(num) ? num : ''}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
