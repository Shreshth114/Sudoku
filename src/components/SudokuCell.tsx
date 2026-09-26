import React from 'react';
import type { CellData } from '../sudokuLogic';

interface SudokuCellProps {
  index: number;
  data: CellData;
  isSelected: boolean;
  isIncorrect?: boolean;
  highlight?: { cells?: boolean, candidates?: number[], eliminatedCandidates?: number[] };
  onClick: () => void;
}

export const SudokuCell: React.FC<SudokuCellProps> = ({ index, data, isSelected, isIncorrect, highlight, onClick }) => {
  const col = index % 9;
  const row = Math.floor(index / 9);

  // Thicker borders for 3x3 boxes
  const classes = ['cell'];
  if (col === 2 || col === 5) classes.push('cell-right-thick');
  if (row === 2 || row === 5) classes.push('cell-bottom-thick');
  if (isSelected) classes.push('selected');
  if (highlight?.cells) classes.push('highlighted');

  return (
    <div className={classes.join(' ')} onClick={onClick}>
      <div className="cell-content-wrapper">
        {data.value !== null ? (
          <span 
            className={`cell-value ${data.isGiven ? 'given' : 'user'}`}
            style={isIncorrect ? { color: '#ef4444' } : {}}
          >
            {data.value}
          </span>
        ) : (
          <div className="cell-notes-grid">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => {
              const isNote = data.notes.includes(num);
              const isHighlightCand = highlight?.candidates?.includes(num);
              const isEliminatedCand = highlight?.eliminatedCandidates?.includes(num);
              
              let style: React.CSSProperties = {};
              if (isHighlightCand) style = { color: '#4ade80', fontWeight: 'bold' };
              if (isEliminatedCand) style = { color: '#ef4444', textDecoration: 'line-through' };

              return (
                <div key={num} className="note-item" style={style}>
                  {isNote || isEliminatedCand ? num : ''}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
