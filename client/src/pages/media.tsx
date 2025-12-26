import { useState } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { ImageIcon, Play, Trash2, MoreVertical, FileVideo, FileImage, Upload, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { FileUploader } from "@/components/FileUploader";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import type { Media } from "@shared/schema";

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

function MediaCard({ item, onDelete, canEdit }: { item: Media; onDelete: () => void; canEdit: boolean }) {
  const isVideo = item.mimeType.startsWith("video/");
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);
  const [imageError, setImageError] = useState(false);

  return (
    <>
      <Card className={`overflow-hidden group ${imageError ? 'border-destructive/50' : ''}`} data-testid={`card-media-${item.id}`}>
        <div className="aspect-video relative bg-muted overflow-hidden">
          {isVideo ? (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-muted to-muted-foreground/10">
              <div className="w-12 h-12 rounded-full bg-background/90 flex items-center justify-center shadow-lg">
                <Play className="w-5 h-5 ml-0.5" />
              </div>
              <div className="absolute bottom-2 left-2">
                <Badge variant="secondary" className="gap-1">
                  <FileVideo className="w-3 h-3" />
                  Video
                </Badge>
              </div>
            </div>
          ) : imageError ? (
            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-destructive/10 to-muted">
              <AlertTriangle className="w-10 h-10 text-destructive mb-2" />
              <span className="text-xs text-destructive font-medium">File Missing</span>
              <div className="absolute bottom-2 left-2">
                <Badge variant="destructive" className="gap-1">
                  <AlertTriangle className="w-3 h-3" />
                  Error
                </Badge>
              </div>
            </div>
          ) : (
            <>
              <img
                src={item.url}
                alt={item.filenameOriginal}
                className="w-full h-full object-cover transition-transform group-hover:scale-105"
                onError={() => setImageError(true)}
              />
              <div className="absolute bottom-2 left-2">
                <Badge variant="secondary" className="gap-1">
                  <FileImage className="w-3 h-3" />
                  Image
                </Badge>
              </div>
            </>
          )}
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
  canEdit,
  onUpload
}: { 
  media: Media[];
  isLoading: boolean;
  filter: "all" | "images" | "videos";
  onDeleteMedia: (id: number) => void;
  canEdit: boolean;
  onUpload?: React.ReactNode;
}) {
  const filteredMedia = media.filter((item) => {
    if (filter === "images") return item.mimeType.startsWith("image/");
    if (filter === "videos") return item.mimeType.startsWith("video/");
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
              ? "Upload images and videos to display on your screens."
              : `Try uploading some ${filter} or changing the filter.`}
          </p>
          {filter === "all" && canEdit && onUpload && (
            <div className="space-y-3">
              {onUpload}
              <p className="text-xs text-muted-foreground">
                Supported formats: JPG, PNG, MP4 (up to 100MB)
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
          canEdit={canEdit}
        />
      ))}
    </div>
  );
}

export default function MediaPage() {
  const { toast } = useToast();
  const { user } = useAuth();
  const [filter, setFilter] = useState<"all" | "images" | "videos">("all");
  
  // Allow admin, editor, and customer (org owner) to manage media
  const canEdit = user?.role === "admin" || user?.role === "editor" || user?.role === "customer";

  const { data: media, isLoading } = useQuery<Media[]>({
    queryKey: ["/api/media"],
  });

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

  const handleUploadComplete = (uploadedMedia: Media[]) => {
    queryClient.invalidateQueries({ queryKey: ["/api/media"] });
    toast({
      title: "Upload complete",
      description: `${uploadedMedia.length} file${uploadedMedia.length !== 1 ? 's' : ''} uploaded successfully.`,
    });
  };

  const imageCount = media?.filter(m => m.mimeType.startsWith("image/")).length ?? 0;
  const videoCount = media?.filter(m => m.mimeType.startsWith("video/")).length ?? 0;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between gap-4 flex-wrap">
        <div>
          <h1 className="text-2xl font-bold" data-testid="heading-media">Media Library</h1>
          <p className="text-muted-foreground mt-1">
            {canEdit ? "Upload and manage images and videos for your screens" : "View images and videos for your screens"}
          </p>
        </div>
        {canEdit && (
          <FileUploader
            maxNumberOfFiles={10}
            maxFileSize={104857600}
            allowedFileTypes={["image/png", "image/jpeg", "image/jpg", "video/mp4"]}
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
            All ({media?.length ?? 0})
          </TabsTrigger>
          <TabsTrigger value="images" data-testid="tab-images">
            Images ({imageCount})
          </TabsTrigger>
          <TabsTrigger value="videos" data-testid="tab-videos">
            Videos ({videoCount})
          </TabsTrigger>
        </TabsList>
        <TabsContent value={filter} className="mt-6">
          <MediaGrid
            media={media ?? []}
            isLoading={isLoading}
            filter={filter}
            onDeleteMedia={(id) => deleteMutation.mutate(id)}
            canEdit={canEdit}
            onUpload={
              <FileUploader
                maxNumberOfFiles={10}
                maxFileSize={104857600}
                allowedFileTypes={["image/png", "image/jpeg", "image/jpg", "video/mp4"]}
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
