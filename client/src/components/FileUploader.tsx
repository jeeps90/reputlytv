import { useState, useRef, useCallback } from "react";
import type { ReactNode } from "react";
import { Upload, X, CheckCircle, AlertCircle, Loader2, FileVideo, FileImage, File, RefreshCw, AlertTriangle, FileText, Presentation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import type { Media } from "@shared/schema";

interface FileUploaderProps {
  maxNumberOfFiles?: number;
  maxFileSize?: number;
  allowedFileTypes?: string[];
  onComplete?: (uploadedMedia: Media[]) => void;
  buttonClassName?: string;
  children: ReactNode;
}

interface CodecCheckResult {
  compatible: boolean;
  info: {
    videoCodec: string | null;
    pixelFormat: string | null;
    profile: string | null;
    audioCodec: string | null;
  };
  reason?: string;
}

interface FileItem {
  file: File;
  status: "pending" | "uploading" | "success" | "checking" | "converting" | "needs_conversion" | "error";
  progress: number;
  error?: string;
  media?: Media;
  objectPath?: string;
  codecIssue?: string;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function getFileIcon(mimeType: string) {
  if (mimeType.startsWith("video/")) return FileVideo;
  if (mimeType.startsWith("image/")) return FileImage;
  if (mimeType === "application/pdf") return FileText;
  if (mimeType === "application/vnd.ms-powerpoint" || 
      mimeType === "application/vnd.openxmlformats-officedocument.presentationml.presentation") return Presentation;
  return File;
}

async function serverUpload(file: File, onProgress?: (progress: number) => void): Promise<Media> {
  return new Promise((resolve, reject) => {
    const formData = new FormData();
    formData.append("file", file);

    const xhr = new XMLHttpRequest();
    
    xhr.upload.addEventListener("progress", (e) => {
      if (e.lengthComputable && onProgress) {
        const progress = Math.round((e.loaded / e.total) * 100);
        onProgress(progress);
      }
    });

    xhr.addEventListener("load", () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const media = JSON.parse(xhr.responseText);
          resolve(media);
        } catch {
          reject(new Error("Invalid response from server"));
        }
      } else {
        try {
          const error = JSON.parse(xhr.responseText);
          reject(new Error(error.message || `Upload failed with status ${xhr.status}`));
        } catch {
          reject(new Error(`Upload failed with status ${xhr.status}`));
        }
      }
    });

    xhr.addEventListener("error", () => {
      reject(new Error("Upload failed - network error"));
    });

    xhr.open("POST", "/api/media/upload");
    xhr.withCredentials = true;
    xhr.send(formData);
  });
}

const CHUNK_SIZE = 8 * 1024 * 1024; // 8MB chunks

async function uploadFileToServer(file: File, onProgress?: (progress: number) => void): Promise<Media> {
  const effectiveMimeType = getEffectiveMimeType(file);

  if (file.size <= CHUNK_SIZE) {
    return serverUpload(file, onProgress);
  }

  try {
    const initRes = await fetch("/api/media/upload-init", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({ filename: file.name, contentType: effectiveMimeType }),
    });
    if (!initRes.ok) {
      const err = await initRes.json().catch(() => ({}));
      throw new Error(err.message || `Init failed: ${initRes.status}`);
    }
    const { uploadId, objectKey } = await initRes.json();

    const totalChunks = Math.ceil(file.size / CHUNK_SIZE);
    const parts: Array<{ etag: string; partNumber: number }> = [];

    for (let i = 0; i < totalChunks; i++) {
      const start = i * CHUNK_SIZE;
      const end = Math.min(start + CHUNK_SIZE, file.size);
      const chunk = file.slice(start, end);
      const chunkBuffer = await chunk.arrayBuffer();

      const chunkRes = await fetch("/api/media/upload-chunk", {
        method: "POST",
        headers: {
          "Content-Type": "application/octet-stream",
          "x-upload-id": uploadId,
          "x-object-key": objectKey,
          "x-part-number": String(i + 1),
        },
        credentials: "include",
        body: chunkBuffer,
      });

      if (!chunkRes.ok) {
        throw new Error(`Chunk ${i + 1} upload failed: ${chunkRes.status}`);
      }

      const partResult = await chunkRes.json();
      parts.push(partResult);

      if (onProgress) {
        onProgress(Math.round(((i + 1) / totalChunks) * 95));
      }
    }

    const completeRes = await fetch("/api/media/upload-complete", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify({
        uploadId,
        objectKey,
        parts,
        filename: file.name,
        mimeType: effectiveMimeType,
        size: file.size,
      }),
    });

    if (!completeRes.ok) {
      throw new Error("Failed to complete chunked upload");
    }

    if (onProgress) onProgress(100);
    return await completeRes.json();
  } catch (chunkedError) {
    console.warn("Chunked upload failed, trying direct upload:", chunkedError);
    return serverUpload(file, onProgress);
  }
}

async function confirmUpload(data: {
  objectPath: string;
  filename: string;
  mimeType: string;
  size: number;
}): Promise<Media> {
  const response = await fetch("/api/media/confirm", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify(data),
  });
  if (!response.ok) {
    throw new Error("Failed to confirm upload");
  }
  return response.json();
}

async function checkVideoCodec(objectPath: string): Promise<CodecCheckResult> {
  const response = await fetch("/api/media/check-codec", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ objectPath }),
  });
  if (!response.ok) {
    throw new Error("Failed to check video codec");
  }
  return response.json();
}

async function convertVideo(objectPath: string, filename: string): Promise<Media> {
  const response = await fetch("/api/media/convert", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "include",
    body: JSON.stringify({ objectPath, filename }),
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || "Failed to convert video");
  }
  const result = await response.json();
  return result.media;
}

async function processDocument(mediaId: number): Promise<void> {
  const response = await fetch(`/api/media/${mediaId}/process`, {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) {
    const error = await response.json();
    throw new Error(error.message || "Failed to process document");
  }
}

function isDocumentType(mimeType: string): boolean {
  return mimeType === "application/pdf" || 
         mimeType === "application/vnd.ms-powerpoint" || 
         mimeType === "application/vnd.openxmlformats-officedocument.presentationml.presentation";
}

// File extension to MIME type mapping for validation
const extensionToMimeType: Record<string, string> = {
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.ppt': 'application/vnd.ms-powerpoint',
  '.pptx': 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
};

function getFileExtension(filename: string): string {
  const lastDot = filename.lastIndexOf('.');
  return lastDot >= 0 ? filename.slice(lastDot).toLowerCase() : '';
}

function isAllowedFile(file: File, allowedMimeTypes: string[]): boolean {
  // First check by MIME type
  if (allowedMimeTypes.includes(file.type)) {
    return true;
  }
  // Fallback: check by file extension (browsers sometimes report wrong MIME types)
  const ext = getFileExtension(file.name);
  const expectedMime = extensionToMimeType[ext];
  if (expectedMime && allowedMimeTypes.includes(expectedMime)) {
    return true;
  }
  return false;
}

function getEffectiveMimeType(file: File): string {
  // If browser detected a valid MIME type, use it
  if (file.type && file.type !== 'application/octet-stream') {
    return file.type;
  }
  // Otherwise, infer from extension
  const ext = getFileExtension(file.name);
  return extensionToMimeType[ext] || file.type || 'application/octet-stream';
}

export function FileUploader({
  maxNumberOfFiles = 10,
  maxFileSize = 104857600,
  allowedFileTypes = [
    "image/png", 
    "image/jpeg", 
    "image/jpg", 
    "video/mp4",
    "application/pdf",
    "application/vnd.ms-powerpoint",
    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  ],
  onComplete,
  buttonClassName,
  children,
}: FileUploaderProps) {
  const [showModal, setShowModal] = useState(false);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Include both MIME types and file extensions for better browser support
  const acceptTypes = [
    ...allowedFileTypes,
    ".png", ".jpg", ".jpeg", ".mp4", ".pdf", ".ppt", ".pptx"
  ].join(",");

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    const validFiles: FileItem[] = [];
    const rejectedFiles: string[] = [];
    setFileError(null);

    for (const file of selectedFiles) {
      if (files.length + validFiles.length >= maxNumberOfFiles) {
        rejectedFiles.push(`${file.name}: Maximum ${maxNumberOfFiles} files allowed`);
        continue;
      }

      if (!isAllowedFile(file, allowedFileTypes)) {
        const ext = getFileExtension(file.name);
        rejectedFiles.push(`${file.name}: File type "${ext || file.type || 'unknown'}" is not supported`);
        continue;
      }

      if (file.size > maxFileSize) {
        rejectedFiles.push(`${file.name}: File too large (max ${formatBytes(maxFileSize)})`);
        continue;
      }

      validFiles.push({
        file,
        status: "pending",
        progress: 0,
      });
    }

    if (rejectedFiles.length > 0) {
      setFileError(rejectedFiles.join(". "));
    }

    setFiles(prev => [...prev, ...validFiles]);
    if (inputRef.current) {
      inputRef.current.value = "";
    }
  };

  const removeFile = (index: number) => {
    setFiles(prev => prev.filter((_, i) => i !== index));
  };

  const uploadFiles = async () => {
    if (files.length === 0 || isUploading) return;

    setIsUploading(true);
    const uploadedMedia: Media[] = [];
    let hasCodecIssues = false;

    for (let i = 0; i < files.length; i++) {
      const fileItem = files[i];
      if (fileItem.status === "success" || fileItem.status === "needs_conversion") continue;

      setFiles(prev => prev.map((f, idx) => 
        idx === i ? { ...f, status: "uploading" as const, progress: 0 } : f
      ));

      try {
        // Use server-side upload to bypass CORS issues with cloud storage
        const mediaResult = await uploadFileToServer(fileItem.file, (progress) => {
          setFiles(prev => prev.map((f, idx) => 
            idx === i ? { ...f, progress } : f
          ));
        });

        const objectPath = mediaResult.objectPath || "";

        // For video files, check codec compatibility
        if (fileItem.file.type.startsWith("video/") && objectPath) {
          setFiles(prev => prev.map((f, idx) => 
            idx === i ? { ...f, status: "checking" as const, progress: 100, objectPath } : f
          ));

          try {
            const codecResult = await checkVideoCodec(objectPath);
            
            if (!codecResult.compatible) {
              hasCodecIssues = true;
              setFiles(prev => prev.map((f, idx) => 
                idx === i ? { 
                  ...f, 
                  status: "needs_conversion" as const, 
                  objectPath,
                  media: mediaResult,
                  codecIssue: codecResult.reason || "Video codec not compatible with web browsers"
                } : f
              ));
              continue;
            }
          } catch (codecError) {
            console.warn("Codec check failed, proceeding with upload:", codecError);
          }
        }

        // Auto-trigger processing for documents (PDF/PPT)
        if (isDocumentType(fileItem.file.type) && mediaResult.id) {
          try {
            await processDocument(mediaResult.id);
          } catch (processError) {
            console.warn("Auto-processing failed, document will need manual processing:", processError);
          }
        }

        setFiles(prev => prev.map((f, idx) => 
          idx === i ? { ...f, status: "success" as const, progress: 100, media: mediaResult, objectPath } : f
        ));
        uploadedMedia.push(mediaResult);

      } catch (error) {
        setFiles(prev => prev.map((f, idx) => 
          idx === i ? { 
            ...f, 
            status: "error" as const, 
            progress: 0,
            error: error instanceof Error ? error.message : "Upload failed" 
          } : f
        ));
      }
    }

    setIsUploading(false);

    // Only complete if no codec issues and we have uploads
    if (!hasCodecIssues && uploadedMedia.length > 0 && onComplete) {
      onComplete(uploadedMedia);
      setFiles([]);
      setShowModal(false);
    }
  };

  const handleConvertVideo = async (index: number) => {
    const fileItem = files[index];
    if (!fileItem.objectPath) return;

    setFiles(prev => prev.map((f, idx) => 
      idx === index ? { ...f, status: "converting" as const } : f
    ));

    try {
      // Convert video - the server now creates the media record and returns it
      const mediaResult = await convertVideo(fileItem.objectPath, fileItem.file.name);

      setFiles(prev => prev.map((f, idx) => 
        idx === index ? { ...f, status: "success" as const, media: mediaResult, codecIssue: undefined } : f
      ));

      // Check if all files are now complete
      const updatedFiles = files.map((f, idx) => 
        idx === index ? { ...f, status: "success" as const, media: mediaResult } : f
      );
      const allComplete = updatedFiles.every(f => f.status === "success" || f.status === "error");
      const successfulMedia = updatedFiles.filter(f => f.status === "success" && f.media).map(f => f.media!);
      
      if (allComplete && successfulMedia.length > 0 && onComplete) {
        onComplete(successfulMedia);
        setFiles([]);
        setShowModal(false);
      }
    } catch (error) {
      setFiles(prev => prev.map((f, idx) => 
        idx === index ? { 
          ...f, 
          status: "error" as const, 
          error: error instanceof Error ? error.message : "Conversion failed" 
        } : f
      ));
    }
  };

  const handleSkipConversion = async (index: number) => {
    const fileItem = files[index];
    if (!fileItem.objectPath) return;

    try {
      // Confirm the upload anyway
      const mediaResult = await confirmUpload({
        objectPath: fileItem.objectPath,
        filename: fileItem.file.name,
        mimeType: fileItem.file.type,
        size: fileItem.file.size,
      });

      setFiles(prev => prev.map((f, idx) => 
        idx === index ? { ...f, status: "success" as const, media: mediaResult, codecIssue: undefined } : f
      ));

      // Check if all files are now complete
      const updatedFiles = files.map((f, idx) => 
        idx === index ? { ...f, status: "success" as const, media: mediaResult } : f
      );
      const allComplete = updatedFiles.every(f => f.status === "success" || f.status === "error");
      const successfulMedia = updatedFiles.filter(f => f.status === "success" && f.media).map(f => f.media!);
      
      if (allComplete && successfulMedia.length > 0 && onComplete) {
        onComplete(successfulMedia);
        setFiles([]);
        setShowModal(false);
      }
    } catch (error) {
      setFiles(prev => prev.map((f, idx) => 
        idx === index ? { 
          ...f, 
          status: "error" as const, 
          error: error instanceof Error ? error.message : "Upload failed" 
        } : f
      ));
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const droppedFiles = Array.from(e.dataTransfer.files);
    const validFiles: FileItem[] = [];
    const rejectedFiles: string[] = [];

    for (const file of droppedFiles) {
      if (files.length + validFiles.length >= maxNumberOfFiles) {
        rejectedFiles.push(`${file.name}: Maximum ${maxNumberOfFiles} files allowed`);
        continue;
      }

      if (!isAllowedFile(file, allowedFileTypes)) {
        const ext = getFileExtension(file.name);
        rejectedFiles.push(`${file.name}: File type "${ext || file.type || 'unknown'}" is not supported`);
        continue;
      }

      if (file.size > maxFileSize) {
        rejectedFiles.push(`${file.name}: File too large (max ${formatBytes(maxFileSize)})`);
        continue;
      }

      validFiles.push({
        file,
        status: "pending",
        progress: 0,
      });
    }

    if (rejectedFiles.length > 0) {
      setFileError(rejectedFiles.join(". "));
    } else {
      setFileError(null);
    }

    setFiles(prev => [...prev, ...validFiles]);
  }, [files.length, maxNumberOfFiles, allowedFileTypes, maxFileSize]);

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const pendingCount = files.filter(f => f.status === "pending").length;

  return (
    <>
      <Button 
        onClick={() => setShowModal(true)} 
        className={buttonClassName}
        data-testid="button-upload-trigger"
      >
        {children}
      </Button>

      <Dialog open={showModal} onOpenChange={(open) => {
        if (!isUploading) {
          setShowModal(open);
          if (!open) setFiles([]);
        }
      }}>
        <DialogContent className="max-w-xl">
          <DialogHeader>
            <DialogTitle>Upload Media</DialogTitle>
            <DialogDescription>
              Upload images and videos to your media library for use on screens.
            </DialogDescription>
          </DialogHeader>
          
          <div className="space-y-4 py-4">
            <div
              className="border-2 border-dashed rounded-lg p-8 text-center cursor-pointer transition-colors hover:border-primary hover:bg-accent/50"
              onDrop={handleDrop}
              onDragOver={handleDragOver}
              onClick={() => inputRef.current?.click()}
              data-testid="dropzone"
            >
              <input
                ref={inputRef}
                type="file"
                multiple
                accept={acceptTypes}
                onChange={handleFileSelect}
                className="hidden"
                data-testid="input-file"
              />
              <Upload className="w-10 h-10 mx-auto mb-4 text-muted-foreground" />
              <p className="text-sm font-medium">
                Drop files here or click to browse
              </p>
              <p className="text-xs text-muted-foreground mt-2">
                Supported: MP4, PNG, JPG, PDF, PPT, PPTX (max {formatBytes(maxFileSize)})
              </p>
            </div>

            {fileError && (
              <Alert variant="destructive" data-testid="alert-file-error">
                <AlertCircle className="h-4 w-4" />
                <AlertTitle>File not accepted</AlertTitle>
                <AlertDescription className="text-sm">{fileError}</AlertDescription>
              </Alert>
            )}

            {files.length > 0 && (
              <div className="space-y-2 max-h-80 overflow-auto">
                {files.map((item, index) => {
                  const FileIcon = getFileIcon(item.file.type);
                  const isNeedsConversion = item.status === "needs_conversion";
                  const isConverting = item.status === "converting";
                  const isChecking = item.status === "checking";
                  
                  return (
                    <div
                      key={index}
                      className={`p-3 rounded-lg ${isNeedsConversion ? 'bg-amber-500/10 border border-amber-500/30' : 'bg-muted/50'}`}
                      data-testid={`file-item-${index}`}
                    >
                      <div className="flex items-center gap-3">
                        <FileIcon className="w-8 h-8 text-muted-foreground flex-shrink-0" />
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">{item.file.name}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatBytes(item.file.size)}
                          </p>
                          {item.status === "uploading" && (
                            <Progress value={item.progress} className="h-1 mt-2" />
                          )}
                          {item.status === "error" && (
                            <p className="text-xs text-destructive mt-1">{item.error}</p>
                          )}
                          {isChecking && (
                            <p className="text-xs text-muted-foreground mt-1">Checking video compatibility...</p>
                          )}
                          {isConverting && (
                            <p className="text-xs text-muted-foreground mt-1">Converting video (this may take a minute)...</p>
                          )}
                        </div>
                        <div className="flex-shrink-0">
                          {item.status === "pending" && (
                            <Button
                              variant="ghost"
                              size="icon"
                              onClick={(e) => {
                                e.stopPropagation();
                                removeFile(index);
                              }}
                              data-testid={`button-remove-file-${index}`}
                            >
                              <X className="w-4 h-4" />
                            </Button>
                          )}
                          {(item.status === "uploading" || isChecking) && (
                            <Loader2 className="w-5 h-5 animate-spin text-primary" />
                          )}
                          {isConverting && (
                            <RefreshCw className="w-5 h-5 animate-spin text-amber-500" />
                          )}
                          {item.status === "success" && (
                            <CheckCircle className="w-5 h-5 text-primary" />
                          )}
                          {item.status === "error" && (
                            <AlertCircle className="w-5 h-5 text-destructive" />
                          )}
                          {isNeedsConversion && (
                            <AlertTriangle className="w-5 h-5 text-amber-500" />
                          )}
                        </div>
                      </div>
                      
                      {isNeedsConversion && (
                        <div className="mt-3 pt-3 border-t border-amber-500/20">
                          <p className="text-xs text-amber-600 dark:text-amber-400 mb-2">
                            {item.codecIssue}
                          </p>
                          <div className="flex gap-2">
                            <Button
                              size="sm"
                              variant="default"
                              onClick={() => handleConvertVideo(index)}
                              data-testid={`button-convert-${index}`}
                            >
                              <RefreshCw className="w-3 h-3 mr-1" />
                              Auto Convert
                            </Button>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => handleSkipConversion(index)}
                              data-testid={`button-skip-convert-${index}`}
                            >
                              Skip (may not play)
                            </Button>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                if (!isUploading) {
                  setShowModal(false);
                  setFiles([]);
                }
              }}
              disabled={isUploading}
              data-testid="button-upload-cancel"
            >
              Cancel
            </Button>
            <Button
              onClick={uploadFiles}
              disabled={pendingCount === 0 || isUploading}
              data-testid="button-upload"
            >
              {isUploading ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Uploading...
                </>
              ) : (
                `Upload ${pendingCount} file${pendingCount !== 1 ? 's' : ''}`
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
