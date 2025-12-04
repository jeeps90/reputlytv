import { useState, useRef, useCallback } from "react";
import type { ReactNode } from "react";
import { Upload, X, CheckCircle, AlertCircle, Loader2, FileVideo, FileImage, File } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import type { Media } from "@shared/schema";

interface FileUploaderProps {
  maxNumberOfFiles?: number;
  maxFileSize?: number;
  allowedFileTypes?: string[];
  onComplete?: (uploadedMedia: Media[]) => void;
  buttonClassName?: string;
  children: ReactNode;
}

interface FileItem {
  file: File;
  status: "pending" | "uploading" | "success" | "error";
  progress: number;
  error?: string;
  media?: Media;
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
  return File;
}

async function getUploadUrl(): Promise<{ uploadURL: string; objectPath: string }> {
  const response = await fetch("/api/objects/upload", {
    method: "POST",
    credentials: "include",
  });
  if (!response.ok) {
    throw new Error("Failed to get upload URL");
  }
  return response.json();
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

export function FileUploader({
  maxNumberOfFiles = 10,
  maxFileSize = 104857600,
  allowedFileTypes = ["image/png", "image/jpeg", "image/jpg", "video/mp4"],
  onComplete,
  buttonClassName,
  children,
}: FileUploaderProps) {
  const [showModal, setShowModal] = useState(false);
  const [files, setFiles] = useState<FileItem[]>([]);
  const [isUploading, setIsUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const acceptTypes = allowedFileTypes.join(",");

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selectedFiles = Array.from(e.target.files || []);
    const validFiles: FileItem[] = [];

    for (const file of selectedFiles) {
      if (files.length + validFiles.length >= maxNumberOfFiles) break;

      if (!allowedFileTypes.includes(file.type)) {
        continue;
      }

      if (file.size > maxFileSize) {
        continue;
      }

      validFiles.push({
        file,
        status: "pending",
        progress: 0,
      });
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

    for (let i = 0; i < files.length; i++) {
      const fileItem = files[i];
      if (fileItem.status === "success") continue;

      setFiles(prev => prev.map((f, idx) => 
        idx === i ? { ...f, status: "uploading" as const, progress: 0 } : f
      ));

      try {
        const { uploadURL, objectPath } = await getUploadUrl();

        await new Promise<void>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          
          xhr.upload.addEventListener("progress", (e) => {
            if (e.lengthComputable) {
              const progress = Math.round((e.loaded / e.total) * 100);
              setFiles(prev => prev.map((f, idx) => 
                idx === i ? { ...f, progress } : f
              ));
            }
          });

          xhr.addEventListener("load", () => {
            if (xhr.status >= 200 && xhr.status < 300) {
              resolve();
            } else {
              reject(new Error(`Upload failed with status ${xhr.status}`));
            }
          });

          xhr.addEventListener("error", () => {
            reject(new Error("Upload failed - network error"));
          });

          xhr.open("PUT", uploadURL);
          xhr.setRequestHeader("Content-Type", fileItem.file.type);
          xhr.send(fileItem.file);
        });

        const mediaResult = await confirmUpload({
          objectPath,
          filename: fileItem.file.name,
          mimeType: fileItem.file.type,
          size: fileItem.file.size,
        });

        setFiles(prev => prev.map((f, idx) => 
          idx === i ? { ...f, status: "success" as const, progress: 100, media: mediaResult } : f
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

    if (uploadedMedia.length > 0 && onComplete) {
      onComplete(uploadedMedia);
      setFiles([]);
      setShowModal(false);
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    const droppedFiles = Array.from(e.dataTransfer.files);
    const validFiles: FileItem[] = [];

    for (const file of droppedFiles) {
      if (files.length + validFiles.length >= maxNumberOfFiles) break;

      if (!allowedFileTypes.includes(file.type)) {
        continue;
      }

      if (file.size > maxFileSize) {
        continue;
      }

      validFiles.push({
        file,
        status: "pending",
        progress: 0,
      });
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
                Supported: MP4, PNG, JPG (max {formatBytes(maxFileSize)})
              </p>
            </div>

            {files.length > 0 && (
              <div className="space-y-2 max-h-60 overflow-auto">
                {files.map((item, index) => {
                  const FileIcon = getFileIcon(item.file.type);
                  return (
                    <div
                      key={index}
                      className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg"
                      data-testid={`file-item-${index}`}
                    >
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
                        {item.status === "uploading" && (
                          <Loader2 className="w-5 h-5 animate-spin text-primary" />
                        )}
                        {item.status === "success" && (
                          <CheckCircle className="w-5 h-5 text-primary" />
                        )}
                        {item.status === "error" && (
                          <AlertCircle className="w-5 h-5 text-destructive" />
                        )}
                      </div>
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
