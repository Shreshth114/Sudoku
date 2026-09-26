import Tesseract from 'tesseract.js';

export interface SmokeTestResult {
  name: string;
  expected: string;
  rawText: string;
  rawConfidence: number;
  dataUrlUsed: string;
  darkPixelCount: number;
  width: number;
  height: number;
  error?: string;
}

// Inspect the image data URL to see if it actually has black pixels
function analyzeDataUrl(dataUrl: string): Promise<{ width: number, height: number, darkPixelCount: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const data = ctx.getImageData(0, 0, img.width, img.height).data;
      
      let darkPixels = 0;
      for (let i = 0; i < data.length; i += 4) {
        const avg = (data[i] + data[i+1] + data[i+2]) / 3;
        if (avg < 100) darkPixels++; // Dark pixel threshold
      }
      
      resolve({ width: img.width, height: img.height, darkPixelCount: darkPixels });
    };
    img.src = dataUrl;
  });
}

function generateSyntheticDigit(digit: string): string {
  const canvas = document.createElement('canvas');
  canvas.width = 100;
  canvas.height = 100;
  const ctx = canvas.getContext('2d')!;
  
  ctx.fillStyle = 'white';
  ctx.fillRect(0, 0, 100, 100);
  
  ctx.fillStyle = 'black';
  ctx.font = '80px Arial';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(digit, 50, 50);
  
  return canvas.toDataURL('image/png');
}

export async function runSmokeTests(
  r2c3DataUrl: string, 
  onProgress: (msg: string) => void
): Promise<SmokeTestResult[]> {
  const results: SmokeTestResult[] = [];
  
  try {
    onProgress("Initializing fresh Tesseract worker...");
    // DO NOT load parameters yet. Bare minimum worker initialization.
    const worker = await Tesseract.createWorker('eng');
    
    // Test 1: Synthetic 7
    onProgress("Testing Synthetic 7...");
    const synth7 = generateSyntheticDigit("7");
    const synthInfo = await analyzeDataUrl(synth7);
    const synthRes = await worker.recognize(synth7);
    results.push({
      name: "Generated Synthetic 7",
      expected: "7",
      rawText: synthRes.data.text.trim(),
      rawConfidence: synthRes.data.confidence || 0,
      dataUrlUsed: synth7,
      ...synthInfo
    });

    // Test 2: Synthetic 3
    onProgress("Testing Synthetic 3...");
    const synth3 = generateSyntheticDigit("3");
    const synth3Info = await analyzeDataUrl(synth3);
    const synth3Res = await worker.recognize(synth3);
    results.push({
      name: "Generated Synthetic 3",
      expected: "3",
      rawText: synth3Res.data.text.trim(),
      rawConfidence: synth3Res.data.confidence || 0,
      dataUrlUsed: synth3,
      ...synth3Info
    });

    // Test 3: R2C3 Sudoku Cell
    if (r2c3DataUrl) {
      onProgress("Testing R2C3...");
      const r2c3Info = await analyzeDataUrl(r2c3DataUrl);
      const r2c3Res = await worker.recognize(r2c3DataUrl);
      results.push({
        name: "R2C3 Sudoku 7 (Default Config)",
        expected: "7",
        rawText: r2c3Res.data.text.trim(),
        rawConfidence: r2c3Res.data.confidence || 0,
        dataUrlUsed: r2c3DataUrl,
        ...r2c3Info
      });
      
      // Test 4: R2C3 Sudoku Cell with PSM 10
      onProgress("Testing R2C3 with PSM 10...");
      await worker.setParameters({ tessedit_pageseg_mode: Tesseract.PSM.SINGLE_CHAR });
      const psm10Res = await worker.recognize(r2c3DataUrl);
      results.push({
        name: "R2C3 Sudoku 7 (PSM 10)",
        expected: "7",
        rawText: psm10Res.data.text.trim(),
        rawConfidence: psm10Res.data.confidence || 0,
        dataUrlUsed: r2c3DataUrl,
        ...r2c3Info
      });
    }

    await worker.terminate();
    onProgress("");
  } catch (err: any) {
    onProgress(`Error: ${err.message}`);
  }

  return results;
}
