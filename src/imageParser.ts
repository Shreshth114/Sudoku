import Tesseract from 'tesseract.js';

export interface CellDebugInfo {
  row: number;
  col: number;
  status: string;
  text?: string;
  digit?: number;
  confidence?: number;
  originalDataUrl?: string;
  croppedDataUrl?: string;
  thresholdDataUrl?: string;
  isolatedDataUrl?: string;
}

export interface OCRResult {
  board: number[] | null;
  debugLogs: CellDebugInfo[];
  boardGeometryDataUrl?: string;
  error?: string;
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'Anonymous';
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = url;
  });
}

function preprocessCell(
  ctx: CanvasRenderingContext2D, 
  x: number, y: number, w: number, h: number
): { dataUrl: string, empty: boolean, debug: Partial<CellDebugInfo> } {
  
  const debug: Partial<CellDebugInfo> = {};

  // 1. ORIGINAL CELL
  const originalCanvas = document.createElement('canvas');
  originalCanvas.width = w;
  originalCanvas.height = h;
  const oCtx = originalCanvas.getContext('2d')!;
  oCtx.drawImage(ctx.canvas, x, y, w, h, 0, 0, w, h);
  debug.originalDataUrl = originalCanvas.toDataURL('image/jpeg');

  // 2. AGGRESSIVE BORDER REMOVAL (Crop inner 20%)
  // 20% margin ensures thick grid lines and slight crop misalignments are completely excluded.
  const marginX = Math.floor(w * 0.20);
  const marginY = Math.floor(h * 0.20);
  const cropW = w - marginX * 2;
  const cropH = h - marginY * 2;
  
  const cropCanvas = document.createElement('canvas');
  cropCanvas.width = cropW;
  cropCanvas.height = cropH;
  const cCtx = cropCanvas.getContext('2d')!;
  cCtx.fillStyle = 'white';
  cCtx.fillRect(0, 0, cropW, cropH);
  cCtx.drawImage(originalCanvas, marginX, marginY, cropW, cropH, 0, 0, cropW, cropH);
  debug.croppedDataUrl = cropCanvas.toDataURL('image/jpeg');

  // 3. GRAYSCALE & SIMPLE THRESHOLD
  const imageData = cCtx.getImageData(0, 0, cropW, cropH);
  const data = imageData.data;
  
  let min = 255, max = 0;
  const grays = new Uint8ClampedArray(cropW * cropH);
  
  for (let i = 0; i < data.length; i += 4) {
    const g = data[i]*0.299 + data[i+1]*0.587 + data[i+2]*0.114;
    grays[i/4] = g;
    if (g < min) min = g;
    if (g > max) max = g;
  }

  // Adaptive threshold based on Min/Max
  const threshold = (min + max) / 2;
  
  let blackCount = 0;
  for (let i = 0; i < grays.length; i++) {
    const isBlack = grays[i] < threshold;
    const v = isBlack ? 0 : 255;
    data[i*4] = data[i*4+1] = data[i*4+2] = v;
    data[i*4+3] = 255;
    if (isBlack) blackCount++;
  }
  
  cCtx.putImageData(imageData, 0, 0);
  debug.thresholdDataUrl = cropCanvas.toDataURL('image/jpeg');
  debug.isolatedDataUrl = cropCanvas.toDataURL('image/jpeg'); // No bounding box pad for now

  // Simple empty detection: if very little black ink
  const empty = blackCount < (cropW * cropH) * 0.02;

  return { dataUrl: cropCanvas.toDataURL('image/jpeg'), empty, debug };
}

export async function parseSudokuImage(
  imageUrl: string, 
  updateProgress: (msg: string) => void
): Promise<OCRResult> {
  const debugLogs: CellDebugInfo[] = [];
  
  try {
    updateProgress("Initializing simplified OCR pipeline...");
    const worker = await Tesseract.createWorker('eng');
    
    await worker.setParameters({
      tessedit_char_whitelist: '123456789',
      tessedit_pageseg_mode: Tesseract.PSM.SINGLE_CHAR,
    });

    const image = await loadImage(imageUrl);
    
    const boardCanvas = document.createElement('canvas');
    boardCanvas.width = image.width;
    boardCanvas.height = image.height;
    const boardCtx = boardCanvas.getContext('2d')!;
    boardCtx.drawImage(image, 0, 0);

    const board = Array(81).fill(0);
    const cellW = image.width / 9;
    const cellH = image.height / 9;

    let processedCount = 0;
    
    // Draw geometry overlay
    const geoCanvas = document.createElement('canvas');
    geoCanvas.width = image.width;
    geoCanvas.height = image.height;
    const geoCtx = geoCanvas.getContext('2d')!;
    geoCtx.drawImage(image, 0, 0);
    geoCtx.strokeStyle = 'red';
    geoCtx.lineWidth = 2;
    for (let i = 0; i <= 9; i++) {
      geoCtx.beginPath();
      geoCtx.moveTo(0, i * cellH);
      geoCtx.lineTo(image.width, i * cellH);
      geoCtx.stroke();
      geoCtx.beginPath();
      geoCtx.moveTo(i * cellW, 0);
      geoCtx.lineTo(i * cellW, image.height);
      geoCtx.stroke();
    }
    const boardGeometryDataUrl = geoCanvas.toDataURL('image/jpeg');

    for (let row = 0; row < 9; row++) {
      for (let col = 0; col < 9; col++) {
        updateProgress(`Processing cell ${processedCount + 1}/81...`);
        
        const x = Math.floor(col * cellW);
        const y = Math.floor(row * cellH);
        const w = Math.floor(cellW);
        const h = Math.floor(cellH);
        
        const { dataUrl, empty, debug } = preprocessCell(boardCtx, x, y, w, h);
        const idx = row * 9 + col;
        
        let cellInfo: CellDebugInfo = {
          row, col,
          status: empty ? 'EMPTY' : 'SENT_TO_OCR',
          ...debug
        };

        if (!empty) {
          const { data } = await worker.recognize(dataUrl);
          const text = data.text.trim();
          let confidence = data.confidence || 0;
          
          let digit = 0;
          // Temporarily removing strict ambiguity rejection to see raw output
          const match = text.match(/[1-9]/);
          if (match) {
            digit = parseInt(match[0], 10);
          }
          
          board[idx] = digit;
          cellInfo.digit = digit;
          cellInfo.text = text;
          cellInfo.confidence = confidence;
          cellInfo.status = digit > 0 ? 'DETECTED' : 'OCR_FAILED';
        }

        debugLogs.push(cellInfo);
        processedCount++;
      }
    }

    await worker.terminate();

    // No validation for debugging
    return { board, debugLogs, boardGeometryDataUrl };
  } catch (error) {
    console.error("OCR failed", error);
    return { board: null, debugLogs: [], error: String(error) };
  }
}
