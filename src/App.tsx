import React, { useState, useEffect, useRef, useCallback } from 'react';
import './App.css';
import { getEmptyBoard, isValidSudoku, solveSudoku } from './sudokuLogic';
import type { BoardState } from './sudokuLogic';
import { generateSolveSteps } from './humanSolver';
import type { SolverStep } from './humanSolver';
import { parseSudokuImage } from './imageParser';
import { runOcrTest } from './ocrTester';
import type { OCRTestResult } from './ocrTester';
import { runSmokeTests } from './ocrSmokeTest';
import type { SmokeTestResult } from './ocrSmokeTest';
import { SudokuBoard } from './components/SudokuBoard';
import { NumberPad } from './components/NumberPad';
import ReactCrop, { type Crop, type PixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';

type InputMode = 'fill' | 'notes';

function getCroppedImg(image: HTMLImageElement, crop: PixelCrop): string {
  const canvas = document.createElement('canvas');
  const scaleX = image.naturalWidth / image.width;
  const scaleY = image.naturalHeight / image.height;
  
  // Create a canvas with the crop dimensions
  canvas.width = crop.width * scaleX;
  canvas.height = crop.height * scaleY;
  
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.drawImage(
      image,
      crop.x * scaleX,
      crop.y * scaleY,
      crop.width * scaleX,
      crop.height * scaleY,
      0,
      0,
      canvas.width,
      canvas.height
    );
  }
  return canvas.toDataURL('image/jpeg');
}

function App() {
  const savedState = React.useMemo(() => {
    try {
      const data = localStorage.getItem('sudoku-save');
      if (data) {
        const parsed = JSON.parse(data);
        const isCompleted = parsed.board && parsed.board.every((c: any) => c.value !== null) && parsed.solutionBoard && parsed.board.every((c: any, i: number) => c.value === parsed.solutionBoard[i]);
        if (!isCompleted && parsed.initialBoard && parsed.board) {
          return parsed;
        }
      }
    } catch(e) {}
    return null;
  }, []);

  const [board, setBoard] = useState<BoardState>(savedState?.board || getEmptyBoard());
  const [initialBoard, setInitialBoard] = useState<BoardState>(savedState?.initialBoard || getEmptyBoard());
  const [solutionBoard, setSolutionBoard] = useState<number[] | null>(savedState?.solutionBoard || null);
  const [history, setHistory] = useState<BoardState[]>(savedState?.history || []);
  const [redoHistory, setRedoHistory] = useState<BoardState[]>(savedState?.redoHistory || []);
  const [selectedIndex, setSelectedIndex] = useState<number | null>(null);
  const [mode, setMode] = useState<InputMode>('fill');
  
  const [solverMode, setSolverMode] = useState<boolean>(false);
  const [solverSteps, setSolverSteps] = useState<SolverStep[]>([]);
  const [currentStepIndex, setCurrentStepIndex] = useState<number>(-1);

  const [puzzleImage, setPuzzleImage] = useState<string | null>(null);
  const [showImage, setShowImage] = useState<boolean>(false);
  const [status, setStatus] = useState<{ text: string; type: 'success' | 'error' | '' }>({ text: '', type: '' });
  
  const [timer, setTimer] = useState<number>(savedState?.timer || 0);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(savedState?.isTimerRunning || false);
  const [mistakeCount, setMistakeCount] = useState<number>(savedState?.mistakeCount || 0);

  useEffect(() => {
    if (!solutionBoard) {
      localStorage.removeItem('sudoku-save');
      return;
    }
    const stateToSave = {
      board,
      initialBoard,
      solutionBoard,
      history,
      redoHistory,
      timer,
      isTimerRunning,
      mistakeCount
    };
    localStorage.setItem('sudoku-save', JSON.stringify(stateToSave));
  }, [board, initialBoard, solutionBoard, history, redoHistory, timer, isTimerRunning, mistakeCount]);

  // Crop State
  const [imgSrc, setImgSrc] = useState<string>('');
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [isCropping, setIsCropping] = useState<boolean>(false);
  const imgRef = useRef<HTMLImageElement>(null);

  // Debug State
  const [debugLogs, setDebugLogs] = useState<any[]>([]);
  const [geometryDataUrl, setGeometryDataUrl] = useState<string>('');
  const [ocrTests, setOcrTests] = useState<Record<number, OCRTestResult[]>>({});
  const [smokeTests, setSmokeTests] = useState<SmokeTestResult[]>([]);
  const [manualImportText, setManualImportText] = useState<string>('');
  const isDebugMode = typeof window !== 'undefined' && window.location.search.includes('debug=true');

  const fileInputRef = useRef<HTMLInputElement>(null);

  const filledCount = board.filter(cell => cell.value !== null).length;
  const isBoardFull = filledCount === 81;

  const numberCounts = React.useMemo(() => {
    const counts: Record<number, number> = {};
    for (let i = 1; i <= 9; i++) counts[i] = 0;
    board.forEach(cell => {
      if (cell.value !== null) {
        counts[cell.value]++;
      }
    });
    return counts;
  }, [board]);

  const handleNumberInput = useCallback((num: number) => {
    if (selectedIndex === null) return;
    const cell = board[selectedIndex];
    if (cell.isGiven) return;

    if (mode === 'fill' && cell.value === num) return; // No change

    setHistory(prev => [...prev, board.map(c => ({ ...c, notes: [...c.notes] }))]);
    setRedoHistory([]);

    setBoard(prev => {
      const newBoard = [...prev];
      const currentCell = { ...newBoard[selectedIndex] };

      if (mode === 'fill') {
        currentCell.value = num;
        currentCell.notes = [];
        if (solutionBoard && num !== solutionBoard[selectedIndex]) {
          setMistakeCount(m => m + 1);
        }
      } else {
        if (currentCell.value !== null) return prev;
        
        if (currentCell.notes.includes(num)) {
          currentCell.notes = currentCell.notes.filter(n => n !== num);
        } else {
          currentCell.notes = [...currentCell.notes, num].sort();
        }
      }

      newBoard[selectedIndex] = currentCell;
      return newBoard;
    });
  }, [selectedIndex, board, mode]);

  const handleDelete = useCallback(() => {
    if (selectedIndex === null) return;
    const cell = board[selectedIndex];
    if (cell.isGiven || (cell.value === null && cell.notes.length === 0)) return;

    setHistory(prev => [...prev, board.map(c => ({ ...c, notes: [...c.notes] }))]);
    setRedoHistory([]);

    setBoard(prev => {
      const newBoard = [...prev];
      newBoard[selectedIndex] = {
        ...newBoard[selectedIndex],
        value: null,
        notes: [],
      };
      return newBoard;
    });
  }, [selectedIndex, board]);

  const handleUndo = useCallback(() => {
    if (history.length === 0) return;
    setHistory(prev => {
      const newHistory = [...prev];
      const lastState = newHistory.pop();
      if (lastState) {
        setRedoHistory(r => [board.map(c => ({ ...c, notes: [...c.notes] })), ...r]);
        setBoard(lastState);
      }
      return newHistory;
    });
  }, [history, board]);

  const handleRedo = useCallback(() => {
    if (redoHistory.length === 0) return;
    setRedoHistory(prev => {
      const newRedo = [...prev];
      const nextState = newRedo.shift();
      if (nextState) {
        setHistory(h => [...h, board.map(c => ({ ...c, notes: [...c.notes] }))]);
        setBoard(nextState);
      }
      return newRedo;
    });
  }, [redoHistory, board]);

  const handleKeyDown = useCallback((e: KeyboardEvent) => {
    if (isCropping) return;

    if (e.key >= '1' && e.key <= '9') {
      handleNumberInput(parseInt(e.key, 10));
    } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key.toLowerCase() === 'd') {
      handleDelete();
    } else if (e.key.toLowerCase() === 'n') {
      setMode(m => m === 'fill' ? 'notes' : 'fill');
    } else if (selectedIndex !== null) {
      let newIndex = selectedIndex;
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
        e.preventDefault();
        if (e.key === 'ArrowUp' && selectedIndex >= 9) newIndex -= 9;
        else if (e.key === 'ArrowDown' && selectedIndex <= 71) newIndex += 9;
        else if (e.key === 'ArrowLeft' && selectedIndex % 9 !== 0) newIndex -= 1;
        else if (e.key === 'ArrowRight' && selectedIndex % 9 !== 8) newIndex += 1;
      }

      if (newIndex !== selectedIndex && newIndex >= 0 && newIndex < 81) {
        setSelectedIndex(newIndex);
      }
    }
  }, [handleNumberInput, handleDelete, selectedIndex, isCropping]);

  useEffect(() => {
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [handleKeyDown]);

  useEffect(() => {
    let interval: number | undefined;
    if (isTimerRunning && !isBoardFull) {
      interval = window.setInterval(() => {
        setTimer(t => t + 1);
      }, 1000);
    }
    return () => clearInterval(interval);
  }, [isTimerRunning, isBoardFull]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleFile = (file: File) => {
    if (!file.type.startsWith('image/')) {
      setStatus({ text: "Please upload a valid image file.", type: 'error' });
      return;
    }

    const imageUrl = URL.createObjectURL(file);
    setImgSrc(imageUrl);
    setIsCropping(true);
    setStatus({ text: "Crop the image tightly around the 9x9 grid, then click Parse.", type: '' });
  };

  const handleParseCrop = async () => {
    if (!imgRef.current || !completedCrop || completedCrop.width === 0 || completedCrop.height === 0) {
      setStatus({ text: "Please make a valid selection first.", type: 'error' });
      return;
    }

    setIsCropping(false);
    setStatus({ text: "Parsing image...", type: '' });

    const croppedImageUrl = getCroppedImg(imgRef.current, completedCrop);
    
    const result = await parseSudokuImage(
      croppedImageUrl, 
      (msg) => setStatus({ text: msg, type: '' })
    );
    
    if (result.debugLogs) {
      setDebugLogs(result.debugLogs);
      if (result.boardGeometryDataUrl) {
        setGeometryDataUrl(result.boardGeometryDataUrl);
      }
      console.log("[Sudoku OCR Debug]", result.debugLogs);
    }
    
    // OCR disabled for board population to prevent corruption
    setPuzzleImage(croppedImageUrl); // Use the clean cropped image as reference
    setShowImage(false); // Hide by default until user clicks 'View Puzzle Image'
    setSelectedIndex(null);
    setStatus({ text: `Image uploaded successfully. (Auto-detection is temporarily disabled)`, type: 'success' });
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFile(e.dataTransfer.files[0]);
    }
  };

  const handleUploadClick = () => {
    fileInputRef.current?.click();
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      handleFile(e.target.files[0]);
    }
  };

  const handleCheck = () => {
    if (isValidSudoku(board)) {
      setStatus({ text: "Correct ✓", type: 'success' });
    } else {
      setStatus({ text: "Something's wrong", type: 'error' });
    }
  };

  const handleReset = () => {
    setBoard(initialBoard.map(cell => ({ ...cell, notes: [...cell.notes] })));
    setHistory([]);
    setRedoHistory([]);
    setSolverMode(false);
    setStatus({ text: "", type: '' });
    setTimer(0);
    setMistakeCount(0);
    setIsTimerRunning(false);
  };

  const importSudokuArray = () => {
    try {
      let parsed = JSON.parse(manualImportText);
      if (!Array.isArray(parsed)) throw new Error("Input must be an array.");

      // Check if it's a 2D 9x9 array
      if (parsed.length === 9 && Array.isArray(parsed[0])) {
        const is9x9 = parsed.every(row => Array.isArray(row) && row.length === 9);
        if (!is9x9) {
          throw new Error("If using a 2D array, it must be exactly 9 rows by 9 columns.");
        }
        parsed = parsed.flat();
      }

      if (parsed.length !== 81) throw new Error("Expected exactly 81 integers or a 9x9 nested array.");
      
      const newBoard = getEmptyBoard();
      let givenCount = 0;

      for (let i = 0; i < parsed.length; i++) {
        const val = parsed[i];
        if (typeof val !== 'number' || !Number.isInteger(val) || val < 0 || val > 9) {
          throw new Error("Every element must be an integer from 0 to 9.");
        }
        if (val > 0) {
          newBoard[i].value = val;
          newBoard[i].isGiven = true;
          givenCount++;
        }
      }

      // Solve it internally
      const solution = solveSudoku(parsed);
      if (!solution) {
        throw new Error("This puzzle has no valid solution.");
      }

      setSolutionBoard(solution);
      setBoard(newBoard);
      setInitialBoard(newBoard);
      setHistory([]);
      setRedoHistory([]);
      setSolverMode(false);
      setSelectedIndex(null);
      setTimer(0);
      setIsTimerRunning(false);
      setMistakeCount(0);
      setStatus({ text: `Imported successfully! ${givenCount} givens locked ✓`, type: 'success' });
    } catch (e: any) {
      alert(`Invalid puzzle array.\nError: ${e.message}`);
    }
  };

  const copyPuzzleArray = () => {
    const arr = board.map(cell => cell.value || 0);
    navigator.clipboard.writeText(JSON.stringify(arr));
    setStatus({ text: "Puzzle array copied to clipboard!", type: 'success' });
  };

  return (
    <div className="app-container" onDragOver={e => e.preventDefault()} onDrop={handleDrop}>
      <header className="header">
        <h1>Sudoku</h1>
        <div className="header-stats" style={{ display: 'flex', alignItems: 'center', gap: '20px' }}>
          <div className="timer-container" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div className="timer" style={{ fontSize: '1.2rem', fontFamily: 'monospace', fontWeight: 'bold' }}>
              {formatTime(timer)}
            </div>
            <button 
              style={{ padding: '4px 10px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}
              onClick={() => setIsTimerRunning(!isTimerRunning)}
            >
              {isTimerRunning ? 'Pause' : (timer === 0 ? 'Start' : 'Resume')}
            </button>
            <button 
              style={{ padding: '4px 10px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}
              onClick={() => { setTimer(0); setIsTimerRunning(false); }}
            >
              Reset Timer
            </button>
            <div className="mistakes" style={{ fontSize: '1rem', color: mistakeCount > 0 ? '#ef4444' : '#aaa', marginLeft: '10px' }}>
              Mistakes: {mistakeCount}
            </div>
          </div>
          <div className="progress">{filledCount} / 81</div>
        </div>
      </header>

      {!isCropping && (
        <div className="upload-area" onClick={handleUploadClick}>
          <div className="upload-text">Click or drag an image to upload puzzle</div>
          <input 
            type="file" 
            ref={fileInputRef} 
            className="hidden-input" 
            accept="image/jpeg, image/png, image/webp"
            onChange={handleFileInputChange}
          />
        </div>
      )}

      {(status.text || puzzleImage) && (
        <div className="status-message">
          <span className={`status-text ${status.type}`}>{status.text}</span>
          {!isCropping && puzzleImage && (
            <button className="view-image-btn" onClick={() => setShowImage(!showImage)}>
              {showImage ? 'Hide Puzzle Image' : 'View Puzzle Image'}
            </button>
          )}
        </div>
      )}

      {isCropping && imgSrc ? (
        <div className="crop-container" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '16px', marginBottom: '20px' }}>
          <ReactCrop
            crop={crop}
            onChange={(c) => setCrop(c)}
            onComplete={(c) => setCompletedCrop(c)}
            aspect={1}
            className="react-crop-wrapper"
          >
            <img ref={imgRef} src={imgSrc} alt="Crop preview" style={{ maxHeight: '60vh', objectFit: 'contain' }} />
          </ReactCrop>
          <div className="action-buttons" style={{ width: '100%' }}>
            <button className="action-btn" onClick={() => setIsCropping(false)}>Cancel</button>
            <button className="action-btn check-btn" onClick={handleParseCrop}>Parse Selection</button>
          </div>
        </div>
      ) : (
        <>
          {showImage && puzzleImage && (
            <div className="reference-image-container">
              <img src={puzzleImage} alt="Uploaded puzzle crop" className="reference-image" />
            </div>
          )}

          <SudokuBoard 
            board={board} 
            selectedIndex={selectedIndex} 
            solutionBoard={solutionBoard}
            stepHighlights={solverMode && currentStepIndex >= 0 ? solverSteps[currentStepIndex].highlights : undefined}
            onCellClick={setSelectedIndex} 
          />

          <div className="controls">
            <div className="mode-toggle">
              <button 
                className={`mode-btn ${mode === 'fill' ? 'active' : ''}`}
                onClick={() => setMode('fill')}
              >
                Fill
              </button>
              <button 
                className={`mode-btn ${mode === 'notes' ? 'active' : ''}`}
                onClick={() => setMode('notes')}
              >
                Notes
              </button>
            </div>

            <NumberPad 
              onNumberClick={handleNumberInput} 
              onDeleteClick={handleDelete} 
              numberCounts={numberCounts}
            />

            <div className="action-buttons">
              <button className="action-btn" onClick={handleUndo} disabled={history.length === 0}>
                Undo
              </button>
              <button className="action-btn" onClick={handleRedo} disabled={redoHistory.length === 0}>
                Redo
              </button>
              <button className="action-btn" onClick={handleReset}>
                Reset
              </button>
              <button 
                className="action-btn check-btn" 
                disabled={!isBoardFull}
                onClick={handleCheck}
              >
                Check
              </button>
            </div>
            
            {solutionBoard && (
              <div style={{ marginTop: '20px', display: 'flex', gap: '10px' }}>
                <button 
                  className="action-btn" 
                  style={{ width: '100%', background: solverMode ? '#333' : '#4ade80', color: solverMode ? '#fff' : '#000', fontWeight: 'bold' }}
                  onClick={() => {
                    if (solverMode) {
                      setSolverMode(false);
                      setBoard(initialBoard.map(c => ({ ...c, notes: [...c.notes] })));
                      setCurrentStepIndex(-1);
                    } else {
                      const steps = generateSolveSteps(initialBoard);
                      if (steps.length === 0) {
                        alert("No logical steps found for this puzzle.");
                        return;
                      }
                      setSolverSteps(steps);
                      setSolverMode(true);
                      setCurrentStepIndex(-1);
                      setBoard(initialBoard.map(c => ({ ...c, notes: c.value ? [] : [1,2,3,4,5,6,7,8,9] })));
                    }
                  }}
                >
                  {solverMode ? 'Exit Solver Mode' : 'How to Solve'}
                </button>
              </div>
            )}
            
            {solverMode && (
              <div style={{ marginTop: '15px', background: '#1a1a1d', padding: '15px', borderRadius: '8px', border: '1px solid #333' }}>
                <h4 style={{ color: '#4ade80', margin: '0 0 10px 0' }}>
                  {currentStepIndex >= 0 ? solverSteps[currentStepIndex].title : "Solver Ready"}
                </h4>
                <p style={{ color: '#ccc', margin: '0 0 15px 0', fontSize: '0.9rem' }}>
                  {currentStepIndex >= 0 ? solverSteps[currentStepIndex].description : "Click Next to step through logical deductions."}
                </p>
                <div style={{ display: 'flex', gap: '10px' }}>
                  <button 
                    className="action-btn" 
                    disabled={currentStepIndex < 0}
                    onClick={() => {
                      const prevIdx = currentStepIndex - 1;
                      const b = initialBoard.map(c => ({ ...c, notes: c.value ? [] : [1,2,3,4,5,6,7,8,9] }));
                      for (let i = 0; i <= prevIdx; i++) {
                        const act = solverSteps[i].action;
                        if (act.type === 'fill') {
                          b[act.index].value = act.value;
                          b[act.index].notes = [];
                        } else if (act.type === 'eliminate') {
                          act.eliminations.forEach(e => {
                            b[e.index].notes = b[e.index].notes.filter(n => !e.candidates.includes(n));
                          });
                        }
                      }
                      setBoard(b);
                      setCurrentStepIndex(prevIdx);
                    }}
                  >
                    Previous
                  </button>
                  <button 
                    className="action-btn check-btn" 
                    disabled={currentStepIndex >= solverSteps.length - 1}
                    onClick={() => {
                      const nextIdx = currentStepIndex + 1;
                      const act = solverSteps[nextIdx].action;
                      setBoard(prev => {
                        const newBoard = prev.map(c => ({ ...c, notes: [...c.notes] }));
                        if (act.type === 'fill') {
                          newBoard[act.index].value = act.value;
                          newBoard[act.index].notes = [];
                        } else if (act.type === 'eliminate') {
                          act.eliminations.forEach(e => {
                            newBoard[e.index].notes = newBoard[e.index].notes.filter(n => !e.candidates.includes(n));
                          });
                        }
                        return newBoard;
                      });
                      setCurrentStepIndex(nextIdx);
                    }}
                  >
                    Next
                  </button>
                </div>
              </div>
            )}
          </div>
        </>
      )}

      <div style={{ marginTop: '40px', background: '#111', padding: '20px', borderRadius: '8px', color: '#ccc', width: '100%' }}>
        <h4 style={{ color: '#fff', margin: '0 0 10px 0' }}>Manual Puzzle Import</h4>
        <div style={{ fontSize: '0.9rem', color: '#888', marginBottom: '10px' }}>
          0 = empty • 1–9 = given (Accepts 9×9 nested or 81-number flat array)
        </div>
        <textarea
          style={{ width: '100%', height: '100px', background: '#000', color: '#fff', padding: '10px', border: '1px solid #444', borderRadius: '4px', fontFamily: 'monospace', marginBottom: '10px' }}
          placeholder="Paste a 9×9 Sudoku array here...&#10;Example:&#10;[&#10;  [0,0,7,3,0,0,0,6,0],&#10;  [3,8,4,0,1,0,0,0,0],&#10;  ...&#10;]"
          value={manualImportText}
          onChange={(e) => setManualImportText(e.target.value)}
        />
        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            style={{ padding: '8px 16px', background: '#4ade80', color: '#000', border: 'none', borderRadius: '4px', cursor: 'pointer', fontWeight: 'bold' }}
            onClick={importSudokuArray}
          >
            Import & Lock Puzzle
          </button>
          <button
            style={{ padding: '8px 16px', background: '#333', color: '#fff', border: '1px solid #555', borderRadius: '4px', cursor: 'pointer' }}
            onClick={copyPuzzleArray}
          >
            Copy Current Puzzle Array
          </button>
        </div>
      </div>

      {isDebugMode && debugLogs.length > 0 && (
        <div style={{ marginTop: '20px', background: '#111', padding: '20px', borderRadius: '8px', color: '#ccc', width: '100%', overflowX: 'auto' }}>
          <h3 style={{ color: '#fff', borderBottom: '1px solid #333', paddingBottom: '10px' }}>Developer Visual Diagnostics</h3>
          
          <div style={{ marginBottom: '20px', fontSize: '1.2rem', color: '#4ade80' }}>
            {(() => {
              const GROUND_TRUTH = [
                0, 0, 0, 0, 0, 0, 0, 0, 0,
                0, 0, 7, 3, 0, 0, 0, 6, 0,
                3, 8, 4, 0, 1, 0, 0, 0, 0,
                0, 6, 0, 9, 0, 4, 8, 0, 0,
                8, 4, 0, 0, 2, 0, 0, 7, 3,
                0, 0, 5, 7, 0, 1, 0, 4, 0,
                0, 0, 0, 0, 7, 0, 2, 3, 9,
                0, 9, 0, 0, 0, 2, 4, 0, 0,
                0, 0, 0, 0, 0, 0, 0, 0, 0,
              ];
              let correct = 0, incorrect = 0, missed = 0, totalExpected = 27;
              debugLogs.forEach(log => {
                const idx = log.row * 9 + log.col;
                const expected = GROUND_TRUTH[idx];
                const detected = log.digit || 0;
                if (expected > 0 && detected === expected) correct++;
                else if (expected > 0 && detected === 0) missed++;
                else if (detected > 0 && detected !== expected) incorrect++;
              });
              return (
                <div>
                  <strong>OCR Accuracy Diagnostic:</strong>
                  <div style={{ fontSize: '1rem', marginTop: '10px', color: '#aaa' }}>
                    <div>Expected Givens: {totalExpected}</div>
                    <div style={{ color: '#4ade80' }}>Correct: {correct}</div>
                    <div style={{ color: '#f87171' }}>Incorrect: {incorrect}</div>
                    <div style={{ color: '#fbbf24' }}>Missed: {missed}</div>
                  </div>
                </div>
              );
            })()}
          </div>
          
          <div style={{ marginBottom: '20px' }}>
            <h4 style={{ color: '#aaa', borderBottom: '1px solid #444', paddingBottom: '5px' }}>Board Geometry Validation</h4>
            <p style={{ color: '#888', fontSize: '0.9rem' }}>Verify that the red mathematical grid perfectly aligns with the Sudoku lines, and no digits cross the red lines.</p>
            {geometryDataUrl && (
              <img src={geometryDataUrl} alt="geometry overlay" style={{ border: '2px solid #555', maxWidth: '100%', height: 'auto' }} />
            )}
          </div>

          <div style={{ marginBottom: '30px', background: '#222', padding: '15px', borderRadius: '8px' }}>
            <h4 style={{ color: '#fff', margin: '0 0 10px 0' }}>Tesseract Smoke Test</h4>
            <button
              style={{ padding: '8px 16px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', marginBottom: '15px' }}
              onClick={async () => {
                const r2c3Log = debugLogs.find(l => l.row === 1 && l.col === 2);
                if (r2c3Log && r2c3Log.isolatedDataUrl) {
                  const results = await runSmokeTests(r2c3Log.isolatedDataUrl, (msg) => setStatus({ text: msg, type: '' }));
                  setSmokeTests(results);
                } else {
                  alert("Please Parse an image first so R2C3 is extracted.");
                }
              }}
            >
              RUN SMOKE TEST
            </button>
            
            {smokeTests.length > 0 && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '15px' }}>
                {smokeTests.map((t, idx) => (
                  <div key={idx} style={{ background: '#111', padding: '15px', borderRadius: '4px', border: '1px solid #444' }}>
                    <div style={{ fontWeight: 'bold', color: '#4ade80', marginBottom: '10px' }}>{t.name}</div>
                    <div style={{ display: 'flex', gap: '20px' }}>
                      <img src={t.dataUrlUsed} alt={t.name} style={{ border: '1px solid #666', background: '#fff' }} />
                      <div style={{ fontSize: '0.9rem', color: '#aaa' }}>
                        <div><strong>Image Width:</strong> {t.width}px</div>
                        <div><strong>Image Height:</strong> {t.height}px</div>
                        <div><strong>Dark Pixels:</strong> {t.darkPixelCount}</div>
                        <div style={{ color: t.darkPixelCount > 0 ? '#4ade80' : '#f87171' }}>
                          Canvas Empty Check: {t.darkPixelCount > 0 ? 'VALID (Contains foreground)' : 'INVALID (Blank canvas)'}
                        </div>
                      </div>
                      <div style={{ borderLeft: '1px solid #444', paddingLeft: '20px', marginLeft: 'auto', minWidth: '150px' }}>
                        <div style={{ fontSize: '0.8rem', color: '#888' }}>RAW RESULT</div>
                        <div style={{ fontSize: '1.5rem', fontWeight: 'bold', color: '#fff' }}>"{t.rawText}"</div>
                        <div>Conf: {t.rawConfidence.toFixed(2)}</div>
                        <div style={{ color: t.rawText === t.expected ? '#4ade80' : '#f87171', marginTop: '5px' }}>
                          Expected: {t.expected}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {debugLogs.map((log, i) => {
              const GROUND_TRUTH = [
                0, 0, 0, 0, 0, 0, 0, 0, 0,
                0, 0, 7, 3, 0, 0, 0, 6, 0,
                3, 8, 4, 0, 1, 0, 0, 0, 0,
                0, 6, 0, 9, 0, 4, 8, 0, 0,
                8, 4, 0, 0, 2, 0, 0, 7, 3,
                0, 0, 5, 7, 0, 1, 0, 4, 0,
                0, 0, 0, 0, 7, 0, 2, 3, 9,
                0, 9, 0, 0, 0, 2, 4, 0, 0,
                0, 0, 0, 0, 0, 0, 0, 0, 0,
              ];
              const expected = GROUND_TRUTH[log.row * 9 + log.col];
              const detected = log.digit || 0;
              let bg = '#1a1a1d';
              if (expected > 0 && detected !== expected) bg = '#3f1111'; // wrong or missed
              if (expected === 0 && detected > 0) bg = '#3f1111'; // hallucinated
              
              return (
                <div key={i} style={{ background: bg, padding: '15px', borderRadius: '8px', border: '1px solid #333' }}>
                  <div style={{ marginBottom: '10px', fontSize: '1.1rem' }}>
                    <strong>R{log.row + 1}C{log.col + 1}</strong> | Status: {log.status} | 
                    <span style={{ marginLeft: '10px', color: expected === detected ? '#4ade80' : '#f87171' }}>
                      Expected: {expected === 0 ? 'empty' : expected} | Detected: {detected === 0 ? 'empty' : detected}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '0.8rem', color: '#888', marginBottom: '4px' }}>Original</div>
                      {log.originalDataUrl ? <img src={log.originalDataUrl} alt="original" style={{ border: '1px solid #555' }} /> : 'N/A'}
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '0.8rem', color: '#888', marginBottom: '4px' }}>Margin Crop (20%)</div>
                      {log.croppedDataUrl ? <img src={log.croppedDataUrl} alt="crop" style={{ border: '1px solid #555' }} /> : 'N/A'}
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '0.8rem', color: '#888', marginBottom: '4px' }}>Simple Threshold</div>
                      {log.thresholdDataUrl ? <img src={log.thresholdDataUrl} alt="threshold" style={{ border: '1px solid #555' }} /> : 'N/A'}
                    </div>
                    <div style={{ textAlign: 'center' }}>
                      <div style={{ fontSize: '0.8rem', color: '#888', marginBottom: '4px' }}>Digit (sent to OCR)</div>
                      {log.isolatedDataUrl ? <img src={log.isolatedDataUrl} alt="isolated" style={{ border: '1px solid #555', background: 'white' }} /> : 'N/A'}
                    </div>
                    
                    <div style={{ borderLeft: '1px solid #444', paddingLeft: '20px', marginLeft: 'auto' }}>
                      <div style={{ fontSize: '0.8rem', color: '#888', marginBottom: '4px' }}>OCR Result</div>
                      <div style={{ fontSize: '1.5rem', fontWeight: 'bold' }}>"{log.text || ''}"</div>
                      <div style={{ fontSize: '0.9rem', color: '#aaa' }}>Conf: {log.confidence?.toFixed(1) || 'N/A'}</div>
                      
                      {log.isolatedDataUrl && expected > 0 && (
                        <div style={{ marginTop: '10px' }}>
                          <button 
                            style={{ padding: '4px 8px', background: '#3b82f6', color: 'white', border: 'none', borderRadius: '4px', cursor: 'pointer', fontSize: '0.8rem' }}
                            onClick={async () => {
                              const results = await runOcrTest(log.isolatedDataUrl, (msg) => setStatus({ text: msg, type: '' }));
                              setOcrTests(prev => ({ ...prev, [log.row * 9 + log.col]: results }));
                            }}
                          >
                            Run OCR Experiments
                          </button>
                        </div>
                      )}
                    </div>
                  </div>

                  {ocrTests[log.row * 9 + log.col] && (
                    <div style={{ marginTop: '15px', padding: '10px', background: '#000', border: '1px dashed #555', borderRadius: '4px' }}>
                      <h5 style={{ margin: '0 0 10px 0', color: '#fff' }}>OCR Experiments Result:</h5>
                      <table style={{ width: '100%', fontSize: '0.9rem', textAlign: 'left', borderCollapse: 'collapse' }}>
                        <thead>
                          <tr style={{ color: '#aaa', borderBottom: '1px solid #333' }}>
                            <th style={{ padding: '4px' }}>Configuration</th>
                            <th style={{ padding: '4px' }}>Raw Text</th>
                            <th style={{ padding: '4px' }}>Confidence</th>
                          </tr>
                        </thead>
                        <tbody>
                          {ocrTests[log.row * 9 + log.col].map((test, tidx) => (
                            <tr key={tidx} style={{ borderBottom: '1px solid #222' }}>
                              <td style={{ padding: '4px' }}>{test.configName}</td>
                              <td style={{ padding: '4px', color: test.text === String(expected) ? '#4ade80' : '#f87171', fontWeight: 'bold' }}>"{test.text}"</td>
                              <td style={{ padding: '4px' }}>{test.confidence.toFixed(1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
