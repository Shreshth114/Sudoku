import React from 'react';

interface NumberPadProps {
  onNumberClick: (num: number) => void;
  onDeleteClick: () => void;
  numberCounts: Record<number, number>;
}

export const NumberPad: React.FC<NumberPadProps> = ({ onNumberClick, onDeleteClick, numberCounts }) => {
  const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  return (
    <div className="numpad">
      {numbers.map(num => {
        const isCompleted = numberCounts[num] >= 9;
        return (
          <button
            key={num}
            className="numpad-btn"
            onClick={() => onNumberClick(num)}
            style={{ textDecoration: isCompleted ? 'line-through' : 'none', opacity: isCompleted ? 0.5 : 1 }}
          >
            {num}
          </button>
        );
      })}
      <button className="numpad-btn del" onClick={onDeleteClick}>
        DEL
      </button>
    </div>
  );
};
