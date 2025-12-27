import { promises as fs } from "fs";
import * as path from "path";
import { execSync, spawn } from "child_process";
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
}

const MAX_PAGES = 50;
const MAX_FILE_SIZE = 100 * 1024 * 1024;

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

async function convertPptToPdf(pptPath: string, outputDir: string): Promise<string | null> {
  return new Promise((resolve) => {
    try {
      const command = `soffice --headless --convert-to pdf --outdir "${outputDir}" "${pptPath}"`;
      execSync(command, { timeout: 120000 });
      
      const pptBasename = path.basename(pptPath, path.extname(pptPath));
      const pdfPath = path.join(outputDir, `${pptBasename}.pdf`);
      
      resolve(pdfPath);
    } catch (error: any) {
      console.error("LibreOffice conversion error:", error);
      resolve(null);
    }
  });
}

async function convertPptToImages(pptPath: string): Promise<ConversionResult> {
  const tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "ppt-convert-"));
  
  try {
    const pdfPath = await convertPptToPdf(pptPath, tempDir);
    
    if (!pdfPath) {
      return {
        success: false,
        slides: [],
        slideCount: 0,
        error: "Failed to convert PowerPoint to PDF using LibreOffice",
      };
    }
    
    const pdfExists = await fs.access(pdfPath).then(() => true).catch(() => false);
    if (!pdfExists) {
      return {
        success: false,
        slides: [],
        slideCount: 0,
        error: "PDF conversion produced no output",
      };
    }
    
    const result = await convertPdfToImages(pdfPath);
    
    try {
      await fs.unlink(pdfPath);
    } catch {}
    
    return result;
  } finally {
    try {
      await fs.rm(tempDir, { recursive: true });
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
  try {
    execSync("soffice --version", { timeout: 10000 });
    return true;
  } catch {
    return false;
  }
}
