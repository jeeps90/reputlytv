import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ImageIcon, Play, Trash2, MoreVertical, FileVideo, FileImage, Upload, AlertTriangle, FileText, Presentation, Clock, Loader2, RefreshCw, Layers, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { FileUploader } from "@/components/FileUploader";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import type { Media } from "@shared/schema";

type MediaWithFirstSlide = Media & { firstSlideUrl?: string | null };

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const k = 1024;
  const sizes = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + " " + sizes[i];
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function getMediaTypeInfo(item: Media): { icon: typeof FileImage; label: string; isPdf: boolean; isPpt: boolean } {
  if (item.mimeType.startsWith("video/")) {
    return { icon: FileVideo, label: "Video", isPdf: false, isPpt: false };
  }
  if (item.mimeType === "application/pdf") {
    return { icon: FileText, label: "PDF", isPdf: true, isPpt: false };
  }
  if (item.mimeType === "application/vnd.ms-powerpoint" || 
      item.mimeType === "application/vnd.openxmlformats-officedocument.presentationml.presentation") {
    return { icon: Presentation, label: "PPT", isPdf: false, isPpt: true };
  }
  return { icon: FileImage, label: "Image", isPdf: false, isPpt: false };
}

function isDocumentType(mimeType: string): boolean {
  return mimeType === "application/pdf" || 
         mimeType === "application/vnd.ms-powerpoint" || 
         mimeType === "application/vnd.openxmlformats-officedocument.presentationml.presentation";
}

function MediaCard({ 
  item, 
  onDelete, 
  onProcess, 
  onUpdateSlideDuration,
  isProcessing,
  isSaving,
  canEdit 
}: { 
  item: MediaWithFirstSlide; 
  onDelete: () => void; 
  onProcess?: () => void;
  onUpdateSlideDuration?: (duration: number) => void;
  isProcessing?: boolean;
  isSaving?: boolean;
  canEdit: boolean;
}) {
  const isVideo = item.mimeType.startsWith("video/");
  const isDocument = isDocumentType(item.mimeType);
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [thumbnailError, setThumbnailError] = useState(false);
  const [slideDuration, setSlideDuration] = useState(item.slideDuration || 5);
  const [durationChanged, setDurationChanged] = useState(false);
  
  const mediaTypeInfo = getMediaTypeInfo(item);
  const TypeIcon = mediaTypeInfo.icon;
  
  const processingStatus = item.processingStatus || "ready";
  const isPending = isDocument && processingStatus === "pending";
  const isProcessingDoc = isDocument && processingStatus === "processing";
  const isFailed = isDocument && processingStatus === "failed";
  const isReady = !isDocument || processingStatus === "ready";
  
  const countLabel = mediaTypeInfo.isPdf ? "pages" : "slides";

  const handleDurationChange = (value: string) => {
    const num = parseInt(value) || 5;
    const clamped = Math.min(300, Math.max(5, num));
    setSlideDuration(clamped);
    setDurationChanged(clamped !== (item.slideDuration || 5));
  };

  const handleSaveDuration = () => {
    if (onUpdateSlideDuration && durationChanged) {
      onUpdateSlideDuration(slideDuration);
      setDurationChanged(false);
    }
  };

  const renderMediaPreview = () => {
    if (isVideo) {
      return (
        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-muted to-muted-foreground/10">
          <div className="w-12 h-12 rounded-full bg-background/90 flex items-center justify-center shadow-lg">
            <Play className="w-5 h-5 ml-0.5" />
          </div>
        </div>
      );
    }
    
    if (isDocument) {
      if (isReady && item.firstSlideUrl && !thumbnailError) {
        return (
          <img
            src={item.firstSlideUrl}
            alt={`${item.filenameOriginal} preview`}
            className="w-full h-full object-cover transition-transform group-hover:scale-105"
            onError={() => setThumbnailError(true)}
          />
        );
      }
      
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-muted to-muted-foreground/10">
          <TypeIcon className="w-12 h-12 text-muted-foreground mb-2" />
          {isPending && (
            <div className="flex items-center gap-1 text-xs text-amber-600 dark:text-amber-400">
              <Clock className="w-3 h-3" />
              <span>Awaiting processing</span>
            </div>
          )}
          {isProcessingDoc && (
            <div className="flex items-center gap-1 text-xs text-blue-600 dark:text-blue-400">
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>Converting...</span>
            </div>
          )}
          {isFailed && (
            <div className="flex flex-col items-center gap-1 text-xs text-destructive px-4 text-center">
              <AlertTriangle className="w-5 h-5" />
              <span className="font-medium">Conversion failed</span>
              <span className="text-muted-foreground">
                {item.processingError || "Please try exporting as PDF and upload that instead."}
              </span>
            </div>
          )}
          {isReady && item.slideCount && item.slideCount > 0 && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Layers className="w-3 h-3" />
              <span>{mediaTypeInfo.label} · {item.slideCount} {countLabel}</span>
            </div>
          )}
        </div>
      );
    }
    
    if (imageError) {
      return (
        <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-destructive/10 to-muted">
          <AlertTriangle className="w-10 h-10 text-destructive mb-2" />
          <span className="text-xs text-destructive font-medium">File Missing</span>
        </div>
      );
    }
    
    return (
      <img
        src={item.url}
        alt={item.filenameOriginal}
        className="w-full h-full object-cover transition-transform group-hover:scale-105"
        onError={() => setImageError(true)}
      />
    );
  };

  const renderTypeBadge = () => {
    if (imageError) {
      return (
        <Badge variant="destructive" className="gap-1">
          <AlertTriangle className="w-3 h-3" />
          Error
        </Badge>
      );
    }
    
    if (isFailed) {
      return (
        <Badge variant="destructive" className="gap-1">
          <AlertTriangle className="w-3 h-3" />
          Failed
        </Badge>
      );
    }
    
    if (isPending) {
      return (
        <Badge variant="outline" className="gap-1 bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/30">
          <Clock className="w-3 h-3" />
          Pending
        </Badge>
      );
    }
    
    if (isProcessingDoc) {
      return (
        <Badge variant="outline" className="gap-1 bg-blue-500/10 text-blue-600 dark:text-blue-400 border-blue-500/30">
          <Loader2 className="w-3 h-3 animate-spin" />
          Processing
        </Badge>
      );
    }
    
    if (isDocument && isReady && item.slideCount && item.slideCount > 0) {
      return (
        <Badge variant="secondary" className="gap-1">
          <TypeIcon className="w-3 h-3" />
          {mediaTypeInfo.label} · {item.slideCount} {countLabel}
        </Badge>
      );
    }
    
    return (
      <Badge variant="secondary" className="gap-1">
        <TypeIcon className="w-3 h-3" />
        {mediaTypeInfo.label}
      </Badge>
    );
  };

  return (
    <>
      <Card className={`overflow-hidden group ${imageError || isFailed ? 'border-destructive/50' : ''}`} data-testid={`card-media-${item.id}`}>
        <div className="aspect-video relative bg-muted overflow-hidden">
          {renderMediaPreview()}
          <div className="absolute bottom-2 left-2 flex items-center gap-1">
            {renderTypeBadge()}
          </div>
          <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="secondary"
                  size="icon"
                  className="bg-background/80 backdrop-blur-sm"
                  data-testid={`button-media-menu-${item.id}`}
                >
                  <MoreVertical className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem asChild>
                  <a href={item.url} target="_blank" rel="noopener noreferrer">
                    View Full Size
                  </a>
                </DropdownMenuItem>
                {canEdit && (
                  <DropdownMenuItem
                    className="text-destructive"
                    onClick={() => setShowDeleteDialog(true)}
                  >
                    <Trash2 className="w-4 h-4 mr-2" />
                    Delete
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>
        <CardContent className="p-3">
          <p 
            className="text-sm font-medium truncate" 
            title={item.filenameOriginal}
            data-testid={`text-media-name-${item.id}`}
          >
            {item.filenameOriginal}
          </p>
          <div className="flex items-center gap-2 mt-1 text-xs text-muted-foreground">
            <span>{formatBytes(item.sizeBytes)}</span>
            <span className="w-1 h-1 rounded-full bg-muted-foreground" />
            <span>{formatDate(item.createdAt?.toString() || new Date().toISOString())}</span>
          </div>
          {canEdit && (isPending || isFailed) && onProcess && (
            <Button
              size="sm"
              variant={isFailed ? "destructive" : "default"}
              className="w-full mt-2"
              onClick={onProcess}
              disabled={isProcessing}
              data-testid={`button-process-${item.id}`}
            >
              {isProcessing ? (
                <>
                  <Loader2 className="w-3 h-3 mr-1 animate-spin" />
                  Processing...
                </>
              ) : isFailed ? (
                <>
                  <RefreshCw className="w-3 h-3 mr-1" />
                  Retry
                </>
              ) : (
                <>
                  <RefreshCw className="w-3 h-3 mr-1" />
                  Process
                </>
              )}
            </Button>
          )}
          {canEdit && isDocument && isReady && item.slideCount && item.slideCount > 0 && (
            <div className="mt-3 pt-3 border-t">
              <Label htmlFor={`slide-duration-${item.id}`} className="text-xs text-muted-foreground">
                Slide Duration (5-300 seconds)
              </Label>
              <div className="flex items-center gap-2 mt-1">
                <Input
                  id={`slide-duration-${item.id}`}
                  type="number"
                  min={5}
                  max={300}
                  value={slideDuration}
                  onChange={(e) => handleDurationChange(e.target.value)}
                  className="h-8 text-sm"
                  data-testid={`input-slide-duration-${item.id}`}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={handleSaveDuration}
                  disabled={!durationChanged || isSaving}
                  data-testid={`button-save-duration-${item.id}`}
                >
                  {isSaving ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Save className="w-3 h-3" />
                  )}
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Media</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete "{item.filenameOriginal}"? This will also remove it from any screen playlists.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={onDelete}
              className="bg-destructive text-destructive-foreground"
              data-testid="button-confirm-delete-media"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function MediaGrid({ 
  media, 
  isLoading, 
  filter,
  onDeleteMedia,
  onProcessMedia,
  onUpdateSlideDuration,
  processingIds,
  savingIds,
  canEdit,
  onUpload
}: { 
  media: MediaWithFirstSlide[];
  isLoading: boolean;
  filter: "all" | "images" | "videos" | "documents";
  onDeleteMedia: (id: number) => void;
  onProcessMedia: (id: number) => void;
  onUpdateSlideDuration: (id: number, duration: number) => void;
  processingIds: Set<number>;
  savingIds: Set<number>;
  canEdit: boolean;
  onUpload?: React.ReactNode;
}) {
  const filteredMedia = media.filter((item) => {
    if (filter === "images") return item.mimeType.startsWith("image/");
    if (filter === "videos") return item.mimeType.startsWith("video/");
    if (filter === "documents") return isDocumentType(item.mimeType);
    return true;
  });

  if (isLoading) {
    return (
      <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {[1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
          <Card key={i} className="overflow-hidden">
            <Skeleton className="aspect-video" />
            <CardContent className="p-3 space-y-2">
              <Skeleton className="h-4 w-3/4" />
              <Skeleton className="h-3 w-1/2" />
            </CardContent>
          </Card>
        ))}
      </div>
    );
  }

  if (filteredMedia.length === 0) {
    return (
      <Card className="p-12">
        <div className="text-center">
          <ImageIcon className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-2">
            {filter === "all" ? "No media yet" : `No ${filter} found`}
          </h2>
          <p className="text-muted-foreground mb-6 max-w-md mx-auto">
            {filter === "all"
              ? "Upload images, videos, and documents to display on your screens."
              : `Try uploading some ${filter} or changing the filter.`}
          </p>
          {filter === "all" && canEdit && onUpload && (
            <div className="space-y-3">
              {onUpload}
              <p className="text-xs text-muted-foreground">
                Supported formats: JPG, PNG, MP4, PDF, PPT, PPTX (up to 100MB)
              </p>
            </div>
          )}
        </div>
      </Card>
    );
  }

  return (
    <div className="grid gap-4 grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
      {filteredMedia.map((item) => (
        <MediaCard
          key={item.id}
          item={item}
          onDelete={() => onDeleteMedia(item.id)}
          onProcess={() => onProcessMedia(item.id)}
          onUpdateSlideDuration={(duration) => onUpdateSlideDuration(item.id, duration)}
          isProcessing={processingIds.has(item.id)}
          isSaving={savingIds.has(item.id)}
          canEdit={canEdit}
        />
      ))}
    </div>
  );
}

export default function MediaPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [filter, setFilter] = useState<"all" | "images" | "videos" | "documents">("all");
  const [processingIds, setProcessingIds] = useState<Set<number>>(new Set());
  const [savingIds, setSavingIds] = useState<Set<number>>(new Set());
  
  // Allow admin, editor, and customer (org owner) to manage media
  const canEdit = user?.role === "admin" || user?.role === "editor" || user?.role === "customer";

  // Check if any documents are still processing to enable polling
  const hasProcessingDocs = (rawMedia?: MediaWithFirstSlide[]) => 
    rawMedia?.some(m => m.mediaType === "document" && m.processingStatus === "processing");

  const { data: rawMedia, isLoading } = useQuery<MediaWithFirstSlide[]>({
    queryKey: ["/api/media"],
    refetchInterval: (query) => hasProcessingDocs(query.state.data) ? 3000 : false,
  });

  // Filter out child slides - only show parent documents
  const media = rawMedia?.filter(m => !m.parentMediaId) ?? [];

  const deleteMutation = useMutation({
    mutationFn: (id: number) => apiRequest("DELETE", `/api/media/${id}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/media"] });
      toast({
        title: "Media deleted",
        description: "The media file has been deleted successfully.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete the media file.",
        variant: "destructive",
      });
    },
  });

  const processMutation = useMutation({
    mutationFn: (id: number) => apiRequest("POST", `/api/media/${id}/process`),
    onMutate: (id) => {
      setProcessingIds(prev => new Set(prev).add(id));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/media"] });
      toast({
        title: "Processing started",
        description: "The document is being converted to slides.",
      });
    },
    onError: (error, id) => {
      setProcessingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      toast({
        title: "Error",
        description: "Failed to start document processing.",
        variant: "destructive",
      });
    },
    onSettled: (_, __, id) => {
      setProcessingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    },
  });

  const slideDurationMutation = useMutation({
    mutationFn: ({ id, slideDuration }: { id: number; slideDuration: number }) => 
      apiRequest("PATCH", `/api/media/${id}`, { slideDuration }),
    onMutate: ({ id }) => {
      setSavingIds(prev => new Set(prev).add(id));
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/media"] });
      toast({
        title: "Duration saved",
        description: "Slide duration has been updated.",
      });
    },
    onError: (error, { id }) => {
      setSavingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
      toast({
        title: "Error",
        description: "Failed to update slide duration.",
        variant: "destructive",
      });
    },
    onSettled: (_, __, { id }) => {
      setSavingIds(prev => {
        const next = new Set(prev);
        next.delete(id);
        return next;
      });
    },
  });

  const handleUploadComplete = (uploadedMedia: Media[]) => {
    queryClient.invalidateQueries({ queryKey: ["/api/media"] });
    toast({
      title: "Upload complete",
      description: `${uploadedMedia.length} file${uploadedMedia.length !== 1 ? 's' : ''} uploaded successfully.`,
    });
  };

  const imageCount = media.filter(m => m.mimeType.startsWith("image/")).length;
  const videoCount = media.filter(m => m.mimeType.startsWith("video/")).length;
  const documentCount = media.filter(m => isDocumentType(m.mimeType)).length;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="heading-media">Media Library</h1>
          <p className="text-muted-foreground mt-1">
            {canEdit ? "Upload and manage images, videos, and documents for your screens" : "View images, videos, and documents for your screens"}
          </p>
        </div>
        {canEdit && (
          <FileUploader
            maxNumberOfFiles={10}
            maxFileSize={104857600}
            onComplete={handleUploadComplete}
          >
            <Upload className="w-4 h-4 mr-2" />
            Upload Media
          </FileUploader>
        )}
      </div>

      <Tabs value={filter} onValueChange={(v) => setFilter(v as typeof filter)}>
        <TabsList>
          <TabsTrigger value="all" data-testid="tab-all">
            All ({media.length})
          </TabsTrigger>
          <TabsTrigger value="images" data-testid="tab-images">
            Images ({imageCount})
          </TabsTrigger>
          <TabsTrigger value="videos" data-testid="tab-videos">
            Videos ({videoCount})
          </TabsTrigger>
          <TabsTrigger value="documents" data-testid="tab-documents">
            Documents ({documentCount})
          </TabsTrigger>
        </TabsList>
        <TabsContent value={filter} className="mt-6">
          <MediaGrid
            media={media}
            isLoading={isLoading}
            filter={filter}
            onDeleteMedia={(id) => deleteMutation.mutate(id)}
            onProcessMedia={(id) => processMutation.mutate(id)}
            onUpdateSlideDuration={(id, duration) => slideDurationMutation.mutate({ id, slideDuration: duration })}
            processingIds={processingIds}
            savingIds={savingIds}
            canEdit={canEdit}
            onUpload={
              <FileUploader
                maxNumberOfFiles={10}
                maxFileSize={104857600}
                onComplete={handleUploadComplete}
              >
                <Upload className="w-4 h-4 mr-2" />
                Upload Media
              </FileUploader>
            }
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
