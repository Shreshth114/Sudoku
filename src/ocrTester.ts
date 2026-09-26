import Tesseract from 'tesseract.js';

export interface OCRTestResult {
  configName: string;
  text: string;
  confidence: number;
}

function upscaleImage(dataUrl: string, scale: number): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = img.width * scale;
      canvas.height = img.height * scale;
      const ctx = canvas.getContext('2d')!;
      // Use high-quality/nearest-neighbor scaling based on preference
      ctx.imageSmoothingEnabled = false; // Nearest neighbor for crisp edges
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      resolve(canvas.toDataURL('image/jpeg'));
    };
    img.src = dataUrl;
  });
}

export async function runOcrTest(dataUrl: string, onProgress: (msg: string) => void): Promise<OCRTestResult[]> {
  const results: OCRTestResult[] = [];
  
  onProgress("Starting OCR experiments...");
  
  const worker = await Tesseract.createWorker('eng');

  // Test A: PSM 10 + Whitelist (1x)
  await worker.setParameters({ tessedit_char_whitelist: '123456789', tessedit_pageseg_mode: Tesseract.PSM.SINGLE_CHAR });
  const resA = await worker.recognize(dataUrl);
  results.push({ configName: 'PSM 10 + Whitelist (1x)', text: resA.data.text.trim(), confidence: resA.data.confidence || 0 });

  // Test B: PSM 10 No Whitelist (1x)
  await worker.setParameters({ tessedit_char_whitelist: '', tessedit_pageseg_mode: Tesseract.PSM.SINGLE_CHAR });
  const resB = await worker.recognize(dataUrl);
  results.push({ configName: 'PSM 10 No Whitelist (1x)', text: resB.data.text.trim(), confidence: resB.data.confidence || 0 });

  // Test C: PSM 8 + Whitelist (1x)
  await worker.setParameters({ tessedit_char_whitelist: '123456789', tessedit_pageseg_mode: Tesseract.PSM.SINGLE_WORD });
  const resC = await worker.recognize(dataUrl);
  results.push({ configName: 'PSM 8 + Whitelist (1x)', text: resC.data.text.trim(), confidence: resC.data.confidence || 0 });

  // Test D: PSM 13 + Whitelist (1x)
  await worker.setParameters({ tessedit_char_whitelist: '123456789', tessedit_pageseg_mode: Tesseract.PSM.RAW_LINE });
  const resD = await worker.recognize(dataUrl);
  results.push({ configName: 'PSM 13 + Whitelist (1x)', text: resD.data.text.trim(), confidence: resD.data.confidence || 0 });

  // Scaling Tests
  onProgress("Upscaling image 2x...");
  const dataUrl2x = await upscaleImage(dataUrl, 2);
  await worker.setParameters({ tessedit_char_whitelist: '123456789', tessedit_pageseg_mode: Tesseract.PSM.SINGLE_CHAR });
  const res2x = await worker.recognize(dataUrl2x);
  results.push({ configName: 'PSM 10 + Whitelist (2x Scale)', text: res2x.data.text.trim(), confidence: res2x.data.confidence || 0 });

  onProgress("Upscaling image 4x...");
  const dataUrl4x = await upscaleImage(dataUrl, 4);
  const res4x = await worker.recognize(dataUrl4x);
  results.push({ configName: 'PSM 10 + Whitelist (4x Scale)', text: res4x.data.text.trim(), confidence: res4x.data.confidence || 0 });

  await worker.terminate();
  onProgress("");
  return results;
}
