import React from 'react';

interface NumberPadProps {
  onNumberClick: (num: number) => void;
  onDeleteClick: () => void;
}

export const NumberPad: React.FC<NumberPadProps> = ({ onNumberClick, onDeleteClick }) => {
  const numbers = [1, 2, 3, 4, 5, 6, 7, 8, 9];

  return (
    <div className="numpad">
      {numbers.map(num => (
        <button
          key={num}
          className="numpad-btn"
          onClick={() => onNumberClick(num)}
        >
          {num}
        </button>
      ))}
      <button className="numpad-btn del" onClick={onDeleteClick}>
        DEL
      </button>
    </div>
  );
};
