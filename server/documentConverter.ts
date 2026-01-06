import { promises as fs } from "fs";
import * as path from "path";
import { execSync, spawn, ChildProcess } from "child_process";
import { nanoid } from "nanoid";
import * as os from "os";

export interface ConversionResult {
  success: boolean;
  slides: {
    buffer: Buffer;
    index: number;
    filename: string;
  }[];
  slideCount: number;
  error?: string;
  stage?: string;
  timedOut?: boolean;
}

const MAX_PAGES = 50;
const MAX_FILE_SIZE = 100 * 1024 * 1024;
const PPTX_CONVERSION_TIMEOUT_MS = 60000; // 60 second hard timeout for PPTX

// Cache LibreOffice availability check
let libreOfficeAvailable: boolean | null = null;

export function isDocumentMimeType(mimeType: string): boolean {
  return [
    "application/pdf",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  ].includes(mimeType);
}

export function getDocumentType(mimeType: string): "pdf" | "ppt" | null {
  if (mimeType === "application/pdf") {
    return "pdf";
  }
  if (
    mimeType === "application/vnd.ms-powerpoint" ||
    mimeType === "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  ) {
    return "ppt";
  }
  return null;
}

async function convertPdfToImages(pdfPath: string): Promise<ConversionResult> {
  try {
    const { pdf } = await import("pdf-to-img");
    const slides: ConversionResult["slides"] = [];
    
    const document = await pdf(pdfPath, { scale: 2 });
    let index = 0;
    
    for await (const imageBuffer of document) {
      if (index >= MAX_PAGES) {
        console.log(`PDF conversion: Reached max page limit (${MAX_PAGES})`);
        break;
      }
      slides.push({
        buffer: imageBuffer as Buffer,
        index,
        filename: `slide-${String(index + 1).padStart(3, "0")}.png`,
      });
      index++;
    }
    
    return {
      success: true,
      slides,
      slideCount: slides.length,
    };
  } catch (error: any) {
    console.error("PDF conversion error:", error);
    return {
      success: false,
      slides: [],
      slideCount: 0,
      error: error.message || "Failed to convert PDF",
    };
  }
}

interface PptConversionResult {
  success: boolean;
  pdfPath?: string;
  error?: string;
  timedOut?: boolean;
}

async function convertPptToPdf(pptPath: string, outputDir: string): Promise<PptConversionResult> {
  return new Promise((resolve) => {
    console.log(`[PPTX-CONVERT] Starting LibreOffice conversion...`);
    console.log(`[PPTX-CONVERT] Input: ${pptPath}`);
    console.log(`[PPTX-CONVERT] Output dir: ${outputDir}`);
    console.log(`[PPTX-CONVERT] Timeout: ${PPTX_CONVERSION_TIMEOUT_MS}ms`);
    
    const startTime = Date.now();
    let killed = false;
    
    try {
      // Use spawn with timeout for better control
      const child = spawn('soffice', [
        '--headless',
        '--convert-to', 'pdf',
        '--outdir', outputDir,
        pptPath
      ], {
        timeout: PPTX_CONVERSION_TIMEOUT_MS,
        stdio: ['pipe', 'pipe', 'pipe']
      });
      
      let stdout = '';
      let stderr = '';
      
      child.stdout?.on('data', (data) => {
        stdout += data.toString();
      });
      
      child.stderr?.on('data', (data) => {
        stderr += data.toString();
        console.log(`[PPTX-CONVERT] stderr: ${data.toString()}`);
      });
      
      // Hard timeout - kill process if it exceeds limit
      const timeoutHandle = setTimeout(() => {
        console.log(`[PPTX-CONVERT] TIMEOUT: Killing process after ${PPTX_CONVERSION_TIMEOUT_MS}ms`);
        killed = true;
        child.kill('SIGKILL');
      }, PPTX_CONVERSION_TIMEOUT_MS);
      
      child.on('error', (error: any) => {
        clearTimeout(timeoutHandle);
        const duration = Date.now() - startTime;
        console.error(`[PPTX-CONVERT] Process error after ${duration}ms:`, error.message);
        resolve({ 
          success: false, 
          error: error.message || 'LibreOffice process failed to start',
          timedOut: false
        });
      });
      
      child.on('close', (code) => {
        clearTimeout(timeoutHandle);
        const duration = Date.now() - startTime;
        
        if (killed) {
          console.log(`[PPTX-CONVERT] Process killed due to timeout after ${duration}ms`);
          resolve({ 
            success: false, 
            error: `PowerPoint conversion timed out after ${PPTX_CONVERSION_TIMEOUT_MS / 1000} seconds`,
            timedOut: true
          });
          return;
        }
        
        console.log(`[PPTX-CONVERT] Process exited with code ${code} after ${duration}ms`);
        
        if (code !== 0) {
          console.error(`[PPTX-CONVERT] Non-zero exit code. stderr: ${stderr}`);
          resolve({ 
            success: false, 
            error: `LibreOffice exited with code ${code}: ${stderr || 'Unknown error'}`,
            timedOut: false
          });
          return;
        }
        
        const pptBasename = path.basename(pptPath, path.extname(pptPath));
        const pdfPath = path.join(outputDir, `${pptBasename}.pdf`);
        
        console.log(`[PPTX-CONVERT] Expected PDF path: ${pdfPath}`);
        resolve({ success: true, pdfPath });
      });
      
    } catch (error: any) {
      const duration = Date.now() - startTime;
      console.error(`[PPTX-CONVERT] Exception after ${duration}ms:`, error);
      resolve({ 
        success: false, 
        error: error.message || 'Failed to start LibreOffice conversion',
        timedOut: false
      });
    }
  });
}

async function convertPptToImages(pptPath: string): Promise<ConversionResult> {
  console.log(`[PPTX-CONVERT] convertPptToImages started for: ${pptPath}`);
  
  // Check LibreOffice availability first
  const loAvailable = await checkLibreOfficeAvailable();
  if (!loAvailable) {
    console.error(`[PPTX-CONVERT] PPTX_CONVERTER_NOT_AVAILABLE: LibreOffice is not installed`);
    return {
      success: false,
      slides: [],
      slideCount: 0,
      error: "PowerPoint conversion is not available. LibreOffice is not installed on this server. Please export your presentation as PDF and upload that instead.",
      stage: "conversion_started",
    };
  }
  
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ppt-convert-"));
  console.log(`[PPTX-CONVERT] Created temp directory: ${tempDir}`);
  
  try {
    const pptResult = await convertPptToPdf(pptPath, tempDir);
    
    if (!pptResult.success) {
      console.error(`[PPTX-CONVERT] PPT→PDF conversion failed: ${pptResult.error}`);
      return {
        success: false,
        slides: [],
        slideCount: 0,
        error: pptResult.error || "Failed to convert PowerPoint to PDF",
        timedOut: pptResult.timedOut,
        stage: pptResult.timedOut ? "timeout_triggered" : "conversion_failed",
      };
    }
    
    if (!pptResult.pdfPath) {
      console.error(`[PPTX-CONVERT] No PDF path returned from conversion`);
      return {
        success: false,
        slides: [],
        slideCount: 0,
        error: "PDF conversion produced no output path",
        stage: "conversion_failed",
      };
    }
    
    const pdfExists = await fs.access(pptResult.pdfPath).then(() => true).catch(() => false);
    if (!pdfExists) {
      console.error(`[PPTX-CONVERT] PDF file does not exist at: ${pptResult.pdfPath}`);
      return {
        success: false,
        slides: [],
        slideCount: 0,
        error: "PDF conversion produced no output file",
        stage: "conversion_failed",
      };
    }
    
    console.log(`[PPTX-CONVERT] PDF created successfully, converting to images...`);
    const result = await convertPdfToImages(pptResult.pdfPath);
    
    try {
      await fs.unlink(pptResult.pdfPath);
    } catch {}
    
    if (result.success) {
      result.stage = "conversion_completed";
    } else {
      result.stage = "conversion_failed";
    }
    
    return result;
  } finally {
    try {
      await fs.rm(tempDir, { recursive: true });
      console.log(`[PPTX-CONVERT] Cleaned up temp directory: ${tempDir}`);
    } catch {}
  }
}

export async function convertDocumentToImages(
  filePath: string,
  mimeType: string
): Promise<ConversionResult> {
  const docType = getDocumentType(mimeType);
  
  if (!docType) {
    return {
      success: false,
      slides: [],
      slideCount: 0,
      error: `Unsupported document type: ${mimeType}`,
    };
  }
  
  const stats = await fs.stat(filePath);
  if (stats.size > MAX_FILE_SIZE) {
    return {
      success: false,
      slides: [],
      slideCount: 0,
      error: `File too large. Maximum size is ${MAX_FILE_SIZE / 1024 / 1024}MB`,
    };
  }
  
  console.log(`Converting ${docType.toUpperCase()}: ${filePath}`);
  
  if (docType === "pdf") {
    return convertPdfToImages(filePath);
  } else {
    return convertPptToImages(filePath);
  }
}

export async function checkLibreOfficeAvailable(): Promise<boolean> {
  // Use cached result if available
  if (libreOfficeAvailable !== null) {
    return libreOfficeAvailable;
  }
  
  try {
    const output = execSync("soffice --version", { timeout: 10000 }).toString();
    console.log(`[PPTX-CONVERT] LibreOffice available: ${output.trim()}`);
    libreOfficeAvailable = true;
    return true;
  } catch (error: any) {
    console.error(`[PPTX-CONVERT] LibreOffice NOT available: ${error.message}`);
    libreOfficeAvailable = false;
    return false;
  }
}

// Export for testing/diagnostics
export function getConversionTimeoutMs(): number {
  return PPTX_CONVERSION_TIMEOUT_MS;
}
