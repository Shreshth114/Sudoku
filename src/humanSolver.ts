import type { BoardState } from './sudokuLogic';

export type SolverAction = 
  | { type: 'fill'; index: number; value: number }
  | { type: 'eliminate'; eliminations: { index: number; candidates: number[] }[] };

export type SolverStep = {
  title: string;
  description: string;
  action: SolverAction;
  highlights: {
    index: number;
    cells?: boolean;
    candidates?: number[];
    eliminatedCandidates?: number[];
  }[];
};

function getRowIndices(r: number) { return Array.from({ length: 9 }, (_, i) => r * 9 + i); }
function getColIndices(c: number) { return Array.from({ length: 9 }, (_, i) => i * 9 + c); }
function getBoxIndices(b: number) {
  const startRow = Math.floor(b / 3) * 3;
  const startCol = (b % 3) * 3;
  const indices = [];
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 3; j++) {
      indices.push((startRow + i) * 9 + (startCol + j));
    }
  }
  return indices;
}
function getBoxFromIndex(idx: number) {
  const r = Math.floor(idx / 9);
  const c = idx % 9;
  return Math.floor(r / 3) * 3 + Math.floor(c / 3);
}

export function generateSolveSteps(initialBoard: BoardState): SolverStep[] {
  const steps: SolverStep[] = [];
  
  // Clone board for simulation
  const board = initialBoard.map(c => ({
    value: c.value,
    candidates: c.value ? [] : [1,2,3,4,5,6,7,8,9]
  }));

  // Initial candidate elimination based on givens/filled
  let initialEliminations: { index: number, candidates: number[] }[] = [];
  for (let i = 0; i < 81; i++) {
    if (board[i].value) {
      const v = board[i].value!;
      const r = Math.floor(i / 9);
      const c = i % 9;
      const box = getBoxFromIndex(i);
      const peers = new Set([...getRowIndices(r), ...getColIndices(c), ...getBoxIndices(box)]);
      peers.forEach(p => {
        if (!board[p].value && board[p].candidates.includes(v)) {
          board[p].candidates = board[p].candidates.filter(x => x !== v);
          let existing = initialEliminations.find(e => e.index === p);
          if (existing) existing.candidates.push(v);
          else initialEliminations.push({ index: p, candidates: [v] });
        }
      });
    }
  }
  
  if (initialEliminations.length > 0) {
    steps.push({
      title: "Initial Candidates",
      description: "Eliminated candidates based on initially filled cells.",
      action: { type: 'eliminate', eliminations: initialEliminations },
      highlights: initialEliminations.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
    });
  }

  function getPeers(idx: number): number[] {
    const r = Math.floor(idx / 9);
    const c = idx % 9;
    const box = getBoxFromIndex(idx);
    return Array.from(new Set([...getRowIndices(r), ...getColIndices(c), ...getBoxIndices(box)]));
  }

  let changed = true;
  while (changed) {
    changed = false;

    // 1. Naked Single
    for (let i = 0; i < 81; i++) {
      if (!board[i].value && board[i].candidates.length === 1) {
        const v = board[i].candidates[0];
        
        // Find peers to eliminate 'v' from
        const peers = getPeers(i);
        const elims: { index: number, candidates: number[] }[] = [];
        peers.forEach(p => {
          if (!board[p].value && board[p].candidates.includes(v)) {
            elims.push({ index: p, candidates: [v] });
          }
        });

        steps.push({
          title: "Naked Single",
          description: `R${Math.floor(i/9)+1}C${(i%9)+1} can only be ${v}.`,
          action: { type: 'fill', index: i, value: v },
          highlights: [
            { index: i, cells: true, candidates: [v] },
            ...elims.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
          ]
        });

        // Apply
        board[i].value = v;
        board[i].candidates = [];
        elims.forEach(e => {
          board[e.index].candidates = board[e.index].candidates.filter(c => !e.candidates.includes(c));
        });
        
        changed = true;
        break;
      }
    }
    if (changed) continue;

    // 2. Hidden Single
    for (let unit = 0; unit < 9; unit++) {
      const units = [getRowIndices(unit), getColIndices(unit), getBoxIndices(unit)];
      const unitNames = [`Row ${unit+1}`, `Column ${unit+1}`, `Box ${unit+1}`];
      
      for (let u = 0; u < 3; u++) {
        const indices = units[u];
        const name = unitNames[u];
        
        for (let v = 1; v <= 9; v++) {
          const possibleCells = indices.filter(i => !board[i].value && board[i].candidates.includes(v));
          if (possibleCells.length === 1) {
            const idx = possibleCells[0];
            const peers = getPeers(idx);
            const elims: { index: number, candidates: number[] }[] = [];
            peers.forEach(p => {
              if (p !== idx && !board[p].value && board[p].candidates.includes(v)) {
                elims.push({ index: p, candidates: [v] });
              }
            });

            steps.push({
              title: "Hidden Single",
              description: `R${Math.floor(idx/9)+1}C${(idx%9)+1} is the only cell in ${name} that can be ${v}.`,
              action: { type: 'fill', index: idx, value: v },
              highlights: [
                { index: idx, cells: true, candidates: [v] },
                ...elims.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
              ]
            });

            // Apply
            board[idx].value = v;
            board[idx].candidates = [];
            elims.forEach(e => {
              board[e.index].candidates = board[e.index].candidates.filter(c => !e.candidates.includes(c));
            });
            
            changed = true;
            break;
          }
        }
        if (changed) break;
      }
      if (changed) break;
    }
    if (changed) continue;

    // 3. Naked Pair
    for (let unit = 0; unit < 9; unit++) {
      const units = [getRowIndices(unit), getColIndices(unit), getBoxIndices(unit)];
      const unitNames = [`Row ${unit+1}`, `Column ${unit+1}`, `Box ${unit+1}`];
      
      for (let u = 0; u < 3; u++) {
        const indices = units[u];
        const name = unitNames[u];
        
        const emptyCells = indices.filter(i => !board[i].value);
        for (let i = 0; i < emptyCells.length; i++) {
          for (let j = i + 1; j < emptyCells.length; j++) {
            const c1 = emptyCells[i];
            const c2 = emptyCells[j];
            const cand1 = board[c1].candidates;
            const cand2 = board[c2].candidates;
            
            if (cand1.length === 2 && cand2.length === 2 && cand1[0] === cand2[0] && cand1[1] === cand2[1]) {
              // We found a Naked Pair
              const pair = cand1;
              const elims: { index: number, candidates: number[] }[] = [];
              indices.forEach(p => {
                if (p !== c1 && p !== c2 && !board[p].value) {
                  const toEliminate = board[p].candidates.filter(c => pair.includes(c));
                  if (toEliminate.length > 0) {
                    elims.push({ index: p, candidates: toEliminate });
                  }
                }
              });

              if (elims.length > 0) {
                steps.push({
                  title: "Naked Pair",
                  description: `Cells R${Math.floor(c1/9)+1}C${(c1%9)+1} and R${Math.floor(c2/9)+1}C${(c2%9)+1} form a naked pair (${pair.join(',')}) in ${name}.`,
                  action: { type: 'eliminate', eliminations: elims },
                  highlights: [
                    { index: c1, cells: true, candidates: pair },
                    { index: c2, cells: true, candidates: pair },
                    ...elims.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
                  ]
                });

                // Apply
                elims.forEach(e => {
                  board[e.index].candidates = board[e.index].candidates.filter(c => !e.candidates.includes(c));
                });

                changed = true;
                break;
              }
            }
          }
          if (changed) break;
        }
        if (changed) break;
      }
      if (changed) break;
    }
    if (changed) continue;

    // 4. Hidden Pair
    for (let unit = 0; unit < 9; unit++) {
      const units = [getRowIndices(unit), getColIndices(unit), getBoxIndices(unit)];
      const unitNames = [`Row ${unit+1}`, `Column ${unit+1}`, `Box ${unit+1}`];
      
      for (let u = 0; u < 3; u++) {
        const indices = units[u];
        const name = unitNames[u];
        
        for (let v1 = 1; v1 <= 8; v1++) {
          for (let v2 = v1 + 1; v2 <= 9; v2++) {
            const cellsV1 = indices.filter(i => !board[i].value && board[i].candidates.includes(v1));
            const cellsV2 = indices.filter(i => !board[i].value && board[i].candidates.includes(v2));
            
            if (cellsV1.length === 2 && cellsV2.length === 2 && 
                cellsV1[0] === cellsV2[0] && cellsV1[1] === cellsV2[1]) {
              
              const c1 = cellsV1[0];
              const c2 = cellsV1[1];
              
              const elims: { index: number, candidates: number[] }[] = [];
              const toElimC1 = board[c1].candidates.filter(c => c !== v1 && c !== v2);
              if (toElimC1.length > 0) elims.push({ index: c1, candidates: toElimC1 });
              
              const toElimC2 = board[c2].candidates.filter(c => c !== v1 && c !== v2);
              if (toElimC2.length > 0) elims.push({ index: c2, candidates: toElimC2 });
              
              if (elims.length > 0) {
                steps.push({
                  title: "Hidden Pair",
                  description: `In ${name}, candidates ${v1} and ${v2} can only go in R${Math.floor(c1/9)+1}C${(c1%9)+1} and R${Math.floor(c2/9)+1}C${(c2%9)+1}.`,
                  action: { type: 'eliminate', eliminations: elims },
                  highlights: [
                    { index: c1, cells: true, candidates: [v1, v2] },
                    { index: c2, cells: true, candidates: [v1, v2] },
                    ...elims.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
                  ]
                });
                
                elims.forEach(e => {
                  board[e.index].candidates = board[e.index].candidates.filter(c => !e.candidates.includes(c));
                });
                changed = true;
                break;
              }
            }
          }
          if (changed) break;
        }
        if (changed) break;
      }
      if (changed) break;
    }
    if (changed) continue;

    // 5. Naked Triple
    for (let unit = 0; unit < 9; unit++) {
      const units = [getRowIndices(unit), getColIndices(unit), getBoxIndices(unit)];
      const unitNames = [`Row ${unit+1}`, `Column ${unit+1}`, `Box ${unit+1}`];
      
      for (let u = 0; u < 3; u++) {
        const indices = units[u];
        const name = unitNames[u];
        
        const emptyCells = indices.filter(i => !board[i].value && board[i].candidates.length > 0 && board[i].candidates.length <= 3);
        for (let i = 0; i < emptyCells.length; i++) {
          for (let j = i + 1; j < emptyCells.length; j++) {
            for (let k = j + 1; k < emptyCells.length; k++) {
              const c1 = emptyCells[i];
              const c2 = emptyCells[j];
              const c3 = emptyCells[k];
              
              const combined = new Set([...board[c1].candidates, ...board[c2].candidates, ...board[c3].candidates]);
              if (combined.size === 3) {
                const triple = Array.from(combined);
                const elims: { index: number, candidates: number[] }[] = [];
                
                indices.forEach(p => {
                  if (p !== c1 && p !== c2 && p !== c3 && !board[p].value) {
                    const toEliminate = board[p].candidates.filter(c => triple.includes(c));
                    if (toEliminate.length > 0) {
                      elims.push({ index: p, candidates: toEliminate });
                    }
                  }
                });

                if (elims.length > 0) {
                  steps.push({
                    title: "Naked Triple",
                    description: `Cells R${Math.floor(c1/9)+1}C${(c1%9)+1}, R${Math.floor(c2/9)+1}C${(c2%9)+1}, and R${Math.floor(c3/9)+1}C${(c3%9)+1} form a naked triple (${triple.join(',')}) in ${name}.`,
                    action: { type: 'eliminate', eliminations: elims },
                    highlights: [
                      { index: c1, cells: true, candidates: board[c1].candidates },
                      { index: c2, cells: true, candidates: board[c2].candidates },
                      { index: c3, cells: true, candidates: board[c3].candidates },
                      ...elims.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
                    ]
                  });

                  elims.forEach(e => {
                    board[e.index].candidates = board[e.index].candidates.filter(c => !e.candidates.includes(c));
                  });
                  changed = true;
                  break;
                }
              }
            }
            if (changed) break;
          }
          if (changed) break;
        }
        if (changed) break;
      }
      if (changed) break;
    }
    if (changed) continue;

    // 6. Hidden Triple
    for (let unit = 0; unit < 9; unit++) {
      const units = [getRowIndices(unit), getColIndices(unit), getBoxIndices(unit)];
      const unitNames = [`Row ${unit+1}`, `Column ${unit+1}`, `Box ${unit+1}`];
      
      for (let u = 0; u < 3; u++) {
        const indices = units[u];
        const name = unitNames[u];
        
        for (let v1 = 1; v1 <= 7; v1++) {
          for (let v2 = v1 + 1; v2 <= 8; v2++) {
            for (let v3 = v2 + 1; v3 <= 9; v3++) {
              const cellsV1 = indices.filter(i => !board[i].value && board[i].candidates.includes(v1));
              const cellsV2 = indices.filter(i => !board[i].value && board[i].candidates.includes(v2));
              const cellsV3 = indices.filter(i => !board[i].value && board[i].candidates.includes(v3));
              
              if (cellsV1.length > 0 && cellsV2.length > 0 && cellsV3.length > 0) {
                const combinedCells = Array.from(new Set([...cellsV1, ...cellsV2, ...cellsV3]));
                if (combinedCells.length === 3) {
                  const tripleVals = [v1, v2, v3];
                  const elims: { index: number, candidates: number[] }[] = [];
                  
                  combinedCells.forEach(c => {
                    const toElim = board[c].candidates.filter(cand => !tripleVals.includes(cand));
                    if (toElim.length > 0) {
                      elims.push({ index: c, candidates: toElim });
                    }
                  });
                  
                  if (elims.length > 0) {
                    steps.push({
                      title: "Hidden Triple",
                      description: `In ${name}, candidates ${v1}, ${v2}, and ${v3} are constrained to cells ${combinedCells.map(c => `R${Math.floor(c/9)+1}C${(c%9)+1}`).join(', ')}.`,
                      action: { type: 'eliminate', eliminations: elims },
                      highlights: [
                        ...combinedCells.map(c => ({ index: c, cells: true, candidates: board[c].candidates.filter(cand => tripleVals.includes(cand)) })),
                        ...elims.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
                      ]
                    });
                    
                    elims.forEach(e => {
                      board[e.index].candidates = board[e.index].candidates.filter(c => !e.candidates.includes(c));
                    });
                    changed = true;
                    break;
                  }
                }
              }
            }
            if (changed) break;
          }
          if (changed) break;
        }
        if (changed) break;
      }
      if (changed) break;
    }
    if (changed) continue;

    // 7. Pointing Pair / Triple
    for (let box = 0; box < 9; box++) {
      const indices = getBoxIndices(box);
      for (let v = 1; v <= 9; v++) {
        const cellsWithV = indices.filter(i => !board[i].value && board[i].candidates.includes(v));
        if (cellsWithV.length === 2 || cellsWithV.length === 3) {
          const rows = new Set(cellsWithV.map(i => Math.floor(i / 9)));
          const cols = new Set(cellsWithV.map(i => i % 9));
          
          if (rows.size === 1) {
            const r = rows.values().next().value!;
            const rowIndices = getRowIndices(r);
            const elims: { index: number, candidates: number[] }[] = [];
            
            rowIndices.forEach(p => {
              if (getBoxFromIndex(p) !== box && !board[p].value && board[p].candidates.includes(v)) {
                elims.push({ index: p, candidates: [v] });
              }
            });
            
            if (elims.length > 0) {
              steps.push({
                title: cellsWithV.length === 2 ? "Pointing Pair" : "Pointing Triple",
                description: `In Box ${box+1}, candidate ${v} only appears in Row ${r+1}. It can be eliminated from the rest of the row.`,
                action: { type: 'eliminate', eliminations: elims },
                highlights: [
                  ...cellsWithV.map(c => ({ index: c, cells: true, candidates: [v] })),
                  ...elims.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
                ]
              });
              elims.forEach(e => {
                board[e.index].candidates = board[e.index].candidates.filter(c => !e.candidates.includes(c));
              });
              changed = true;
              break;
            }
          } else if (cols.size === 1) {
            const c = cols.values().next().value!;
            const colIndices = getColIndices(c);
            const elims: { index: number, candidates: number[] }[] = [];
            
            colIndices.forEach(p => {
              if (getBoxFromIndex(p) !== box && !board[p].value && board[p].candidates.includes(v)) {
                elims.push({ index: p, candidates: [v] });
              }
            });
            
            if (elims.length > 0) {
              steps.push({
                title: cellsWithV.length === 2 ? "Pointing Pair" : "Pointing Triple",
                description: `In Box ${box+1}, candidate ${v} only appears in Column ${c+1}. It can be eliminated from the rest of the column.`,
                action: { type: 'eliminate', eliminations: elims },
                highlights: [
                  ...cellsWithV.map(ci => ({ index: ci, cells: true, candidates: [v] })),
                  ...elims.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
                ]
              });
              elims.forEach(e => {
                board[e.index].candidates = board[e.index].candidates.filter(cand => !e.candidates.includes(cand));
              });
              changed = true;
              break;
            }
          }
        }
      }
      if (changed) break;
    }
    if (changed) continue;

    // 8. Box-Line Reduction
    for (let unit = 0; unit < 9; unit++) {
      const units = [getRowIndices(unit), getColIndices(unit)];
      const unitNames = [`Row ${unit+1}`, `Column ${unit+1}`];
      
      for (let u = 0; u < 2; u++) {
        const indices = units[u];
        const name = unitNames[u];
        
        for (let v = 1; v <= 9; v++) {
          const cellsWithV = indices.filter(i => !board[i].value && board[i].candidates.includes(v));
          if (cellsWithV.length >= 2 && cellsWithV.length <= 3) {
            const boxes = new Set(cellsWithV.map(i => getBoxFromIndex(i)));
            if (boxes.size === 1) {
              const b = boxes.values().next().value!;
              const boxIndices = getBoxIndices(b);
              
              const elims: { index: number, candidates: number[] }[] = [];
              boxIndices.forEach(p => {
                if (!indices.includes(p) && !board[p].value && board[p].candidates.includes(v)) {
                  elims.push({ index: p, candidates: [v] });
                }
              });
              
              if (elims.length > 0) {
                steps.push({
                  title: "Box-Line Reduction",
                  description: `In ${name}, candidate ${v} only appears in Box ${b+1}. It can be eliminated from the rest of the box.`,
                  action: { type: 'eliminate', eliminations: elims },
                  highlights: [
                    ...cellsWithV.map(ci => ({ index: ci, cells: true, candidates: [v] })),
                    ...elims.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
                  ]
                });
                elims.forEach(e => {
                  board[e.index].candidates = board[e.index].candidates.filter(cand => !e.candidates.includes(cand));
                });
                changed = true;
                break;
              }
            }
          }
        }
        if (changed) break;
      }
      if (changed) break;
    }
    if (changed) continue;

    // 9. X-Wing
    for (let v = 1; v <= 9; v++) {
      // Rows
      const rowOccurrences: { row: number, cols: number[] }[] = [];
      for (let r = 0; r < 9; r++) {
        const cols = getRowIndices(r).filter(i => !board[i].value && board[i].candidates.includes(v)).map(i => i % 9);
        if (cols.length === 2) {
          rowOccurrences.push({ row: r, cols });
        }
      }
      
      for (let i = 0; i < rowOccurrences.length; i++) {
        for (let j = i + 1; j < rowOccurrences.length; j++) {
          const r1 = rowOccurrences[i];
          const r2 = rowOccurrences[j];
          if (r1.cols[0] === r2.cols[0] && r1.cols[1] === r2.cols[1]) {
            const c1 = r1.cols[0];
            const c2 = r1.cols[1];
            
            const elims: { index: number, candidates: number[] }[] = [];
            [c1, c2].forEach(c => {
              getColIndices(c).forEach(p => {
                const r = Math.floor(p / 9);
                if (r !== r1.row && r !== r2.row && !board[p].value && board[p].candidates.includes(v)) {
                  elims.push({ index: p, candidates: [v] });
                }
              });
            });
            
            if (elims.length > 0) {
              steps.push({
                title: "X-Wing",
                description: `Candidate ${v} forms an X-Wing in Rows ${r1.row+1} and ${r2.row+1} on Columns ${c1+1} and ${c2+1}.`,
                action: { type: 'eliminate', eliminations: elims },
                highlights: [
                  { index: r1.row * 9 + c1, cells: true, candidates: [v] },
                  { index: r1.row * 9 + c2, cells: true, candidates: [v] },
                  { index: r2.row * 9 + c1, cells: true, candidates: [v] },
                  { index: r2.row * 9 + c2, cells: true, candidates: [v] },
                  ...elims.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
                ]
              });
              elims.forEach(e => {
                board[e.index].candidates = board[e.index].candidates.filter(cand => !e.candidates.includes(cand));
              });
              changed = true;
              break;
            }
          }
        }
        if (changed) break;
      }
      if (changed) break;

      // Cols
      const colOccurrences: { col: number, rows: number[] }[] = [];
      for (let c = 0; c < 9; c++) {
        const rows = getColIndices(c).filter(i => !board[i].value && board[i].candidates.includes(v)).map(i => Math.floor(i / 9));
        if (rows.length === 2) {
          colOccurrences.push({ col: c, rows });
        }
      }
      
      for (let i = 0; i < colOccurrences.length; i++) {
        for (let j = i + 1; j < colOccurrences.length; j++) {
          const c1 = colOccurrences[i];
          const c2 = colOccurrences[j];
          if (c1.rows[0] === c2.rows[0] && c1.rows[1] === c2.rows[1]) {
            const r1 = c1.rows[0];
            const r2 = c1.rows[1];
            
            const elims: { index: number, candidates: number[] }[] = [];
            [r1, r2].forEach(r => {
              getRowIndices(r).forEach(p => {
                const c = p % 9;
                if (c !== c1.col && c !== c2.col && !board[p].value && board[p].candidates.includes(v)) {
                  elims.push({ index: p, candidates: [v] });
                }
              });
            });
            
            if (elims.length > 0) {
              steps.push({
                title: "X-Wing",
                description: `Candidate ${v} forms an X-Wing in Columns ${c1.col+1} and ${c2.col+1} on Rows ${r1+1} and ${r2+1}.`,
                action: { type: 'eliminate', eliminations: elims },
                highlights: [
                  { index: r1 * 9 + c1.col, cells: true, candidates: [v] },
                  { index: r1 * 9 + c2.col, cells: true, candidates: [v] },
                  { index: r2 * 9 + c1.col, cells: true, candidates: [v] },
                  { index: r2 * 9 + c2.col, cells: true, candidates: [v] },
                  ...elims.map(e => ({ index: e.index, eliminatedCandidates: e.candidates }))
                ]
              });
              elims.forEach(e => {
                board[e.index].candidates = board[e.index].candidates.filter(cand => !e.candidates.includes(cand));
              });
              changed = true;
              break;
            }
          }
        }
        if (changed) break;
      }
      if (changed) break;
    }
  }

  const isSolved = board.every(c => c.value !== null);
  if (isSolved) {
    steps.push({
      title: "Solved!",
      description: "The puzzle is now fully solved.",
      action: { type: 'eliminate', eliminations: [] },
      highlights: []
    });
  } else {
    steps.push({
      title: "No Logical Steps",
      description: "No supported logical technique found for this position.",
      action: { type: 'eliminate', eliminations: [] },
      highlights: []
    });
  }

  return steps;
}
