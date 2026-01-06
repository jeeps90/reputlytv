import { useState, useEffect } from "react";
import { useQuery, useMutation } from "@tanstack/react-query";
import { useParams, Link } from "wouter";
import { 
  ArrowLeft, Monitor, Copy, ExternalLink, Plus, Trash2, 
  GripVertical, Clock, ChevronUp, ChevronDown, Play, Image as ImageIcon,
  Calendar, RotateCw, Settings, FileText, Loader2, Activity
} from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { useToast } from "@/hooks/use-toast";
import { queryClient, apiRequest } from "@/lib/queryClient";
import { useAuth } from "@/lib/auth";
import { getPlayerUrl } from "@/lib/playerUrl";
import type { ScreenWithMedia, Media, ScheduleRule, MediaSchedule, MediaWithSchedule, ScreenRotation } from "@shared/schema";
import { screenRotations } from "@shared/schema";

const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const shortDayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

const scheduleFormSchema = z.object({
  dayOfWeek: z.number().min(0).max(6),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid time format"),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid time format"),
});

const mediaScheduleFormSchema = z.object({
  daysOfWeek: z.array(z.number()).min(1, "Select at least one day"),
  startTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid time format"),
  endTime: z.string().regex(/^([01]\d|2[0-3]):([0-5]\d)$/, "Invalid time format"),
  isEnabled: z.boolean().default(true),
});

type ScheduleFormData = z.infer<typeof scheduleFormSchema>;
type MediaScheduleFormData = z.infer<typeof mediaScheduleFormSchema>;

const durationOptions = [
  { value: 5, label: "5s" },
  { value: 10, label: "10s" },
  { value: 15, label: "15s" },
  { value: 20, label: "20s" },
  { value: 30, label: "30s" },
  { value: 45, label: "45s" },
  { value: 60, label: "1m" },
  { value: 120, label: "2m" },
  { value: 300, label: "5m" },
];

function PlaylistItem({ 
  item, 
  screenId,
  index, 
  total, 
  onMoveUp, 
  onMoveDown, 
  onRemove,
  onSchedule,
  onDurationChange,
  isLoading,
  canEdit
}: { 
  item: MediaWithSchedule;
  screenId: number;
  index: number;
  total: number;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onRemove: () => void;
  onSchedule: () => void;
  onDurationChange: (duration: number) => void;
  isLoading: boolean;
  canEdit: boolean;
}) {
  const isVideo = item.mimeType.startsWith("video/");
  const isFirst = index === 0;
  const isLast = index === total - 1;
  const hasSchedule = item.schedules && item.schedules.length > 0;
  const enabledSchedules = item.schedules?.filter(s => s.isEnabled) || [];

  const formatDuration = (seconds: number) => {
    if (seconds >= 60) {
      return `${Math.floor(seconds / 60)}m${seconds % 60 > 0 ? ` ${seconds % 60}s` : ''}`;
    }
    return `${seconds}s`;
  };

  return (
    <div 
      className="flex items-center gap-3 p-3 bg-muted/50 rounded-lg group"
      data-testid={`playlist-item-${item.id}`}
    >
      <div className="text-muted-foreground cursor-grab">
        <GripVertical className="w-4 h-4" />
      </div>
      <div className="w-16 h-10 rounded overflow-hidden bg-muted flex-shrink-0">
        {isVideo ? (
          <div className="w-full h-full flex items-center justify-center bg-muted">
            <Play className="w-4 h-4 text-muted-foreground" />
          </div>
        ) : (
          <img
            src={item.url}
            alt={item.filenameOriginal}
            className="w-full h-full object-cover"
          />
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium truncate">{item.filenameOriginal}</p>
        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
          <Badge variant="outline" className="text-xs">
            {isVideo ? "Video" : "Image"}
          </Badge>
          <span className="text-xs text-muted-foreground">
            {(item.sizeBytes / (1024 * 1024)).toFixed(1)} MB
          </span>
          {!isVideo && (
            <Badge variant="secondary" className="text-xs gap-1">
              <Clock className="w-3 h-3" />
              {formatDuration(item.displayDuration)}
            </Badge>
          )}
          {hasSchedule && (
            <Badge 
              variant={enabledSchedules.length > 0 ? "default" : "secondary"} 
              className="text-xs gap-1"
            >
              <Calendar className="w-3 h-3" />
              {enabledSchedules.length > 0 
                ? `${enabledSchedules.length} schedule${enabledSchedules.length !== 1 ? 's' : ''}` 
                : 'Scheduled (disabled)'}
            </Badge>
          )}
        </div>
      </div>
      {canEdit && !isVideo && (
        <Select
          value={String(item.displayDuration)}
          onValueChange={(val) => onDurationChange(parseInt(val))}
          disabled={isLoading}
        >
          <SelectTrigger 
            className="w-20 h-8 text-xs"
            data-testid={`select-duration-${item.id}`}
          >
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {durationOptions.map(opt => (
              <SelectItem key={opt.value} value={String(opt.value)}>
                {opt.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
      {canEdit && (
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
          <Button
            variant="ghost"
            size="icon"
            onClick={onSchedule}
            disabled={isLoading}
            data-testid={`button-schedule-media-${item.id}`}
            title="Manage schedule"
          >
            <Calendar className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onMoveUp}
            disabled={isFirst || isLoading}
            data-testid={`button-move-up-${item.id}`}
          >
            <ChevronUp className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onMoveDown}
            disabled={isLast || isLoading}
            data-testid={`button-move-down-${item.id}`}
          >
            <ChevronDown className="w-4 h-4" />
          </Button>
          <Button
            variant="ghost"
            size="icon"
            onClick={onRemove}
            disabled={isLoading}
            className="text-destructive"
            data-testid={`button-remove-media-${item.id}`}
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        </div>
      )}
    </div>
  );
}

function ScheduleRuleItem({ 
  rule, 
  onDelete,
  canEdit
}: { 
  rule: ScheduleRule; 
  onDelete: () => void;
  canEdit: boolean;
}) {
  return (
    <div 
      className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
      data-testid={`schedule-rule-${rule.id}`}
    >
      <div className="flex items-center gap-4">
        <Badge variant="secondary" className="min-w-20 justify-center">
          {dayNames[rule.dayOfWeek]}
        </Badge>
        <span className="text-sm font-mono">
          {rule.startTime} - {rule.endTime}
        </span>
      </div>
      {canEdit && (
        <Button
          variant="ghost"
          size="icon"
          onClick={onDelete}
          className="text-destructive"
          data-testid={`button-delete-rule-${rule.id}`}
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      )}
    </div>
  );
}

function MediaScheduleDialog({
  screenId,
  media,
  open,
  onOpenChange
}: {
  screenId: number;
  media: MediaWithSchedule | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const [showAddForm, setShowAddForm] = useState(false);
  
  const mediaId = media?.id;

  const form = useForm<MediaScheduleFormData>({
    resolver: zodResolver(mediaScheduleFormSchema),
    defaultValues: {
      daysOfWeek: [1, 2, 3, 4, 5],
      startTime: "09:00",
      endTime: "17:00",
      isEnabled: true,
    },
  });

  useEffect(() => {
    if (media) {
      form.reset({
        daysOfWeek: [1, 2, 3, 4, 5],
        startTime: "09:00",
        endTime: "17:00",
        isEnabled: true,
      });
      setShowAddForm(false);
    }
  }, [mediaId, form]);

  const createMutation = useMutation({
    mutationFn: (data: MediaScheduleFormData) => {
      if (!mediaId) throw new Error("No media selected");
      return apiRequest("POST", `/api/screens/${screenId}/media/${mediaId}/schedules`, data);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens", screenId] });
      toast({
        title: "Schedule added",
        description: "The media schedule has been added successfully.",
      });
      form.reset();
      setShowAddForm(false);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add the schedule.",
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (scheduleId: number) => {
      if (!mediaId) throw new Error("No media selected");
      return apiRequest("DELETE", `/api/screens/${screenId}/media/${mediaId}/schedules/${scheduleId}`);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens", screenId] });
      toast({
        title: "Schedule deleted",
        description: "The schedule has been removed.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete the schedule.",
        variant: "destructive",
      });
    },
  });

  const toggleMutation = useMutation({
    mutationFn: ({ scheduleId, isEnabled }: { scheduleId: number; isEnabled: boolean }) => {
      if (!mediaId) throw new Error("No media selected");
      return apiRequest("PATCH", `/api/screens/${screenId}/media/${mediaId}/schedules/${scheduleId}`, { isEnabled });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens", screenId] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update the schedule.",
        variant: "destructive",
      });
    },
  });

  const handleClose = () => {
    setShowAddForm(false);
    form.reset();
    onOpenChange(false);
  };

  const toggleDay = (day: number, currentDays: number[]) => {
    if (currentDays.includes(day)) {
      return currentDays.filter(d => d !== day);
    }
    return [...currentDays, day].sort();
  };

  if (!media) return null;

  const schedules = media.schedules || [];

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Media Schedule</DialogTitle>
          <DialogDescription>
            Set time windows for when "{media.filenameOriginal}" should play.
            If no schedules are set, the media plays whenever the screen is active.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          {schedules.length === 0 && !showAddForm ? (
            <div className="text-center py-6 text-muted-foreground border-2 border-dashed rounded-lg">
              <Calendar className="w-10 h-10 mx-auto mb-3 opacity-50" />
              <p className="text-sm">No schedules set</p>
              <p className="text-xs mt-1">This media plays whenever the screen is active</p>
              <Button 
                variant="ghost" 
                size="sm" 
                onClick={() => setShowAddForm(true)}
                className="mt-2 text-primary"
                data-testid="button-add-first-media-schedule"
              >
                Add a schedule
              </Button>
            </div>
          ) : (
            <>
              {schedules.length > 0 && (
                <div className="space-y-2 max-h-48 overflow-auto">
                  {schedules.map((schedule) => (
                    <div 
                      key={schedule.id}
                      className="flex items-center justify-between p-3 bg-muted/50 rounded-lg"
                      data-testid={`media-schedule-${schedule.id}`}
                    >
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          {schedule.daysOfWeek.map(day => (
                            <Badge key={day} variant="secondary" className="text-xs">
                              {shortDayNames[day]}
                            </Badge>
                          ))}
                        </div>
                        <p className="text-sm font-mono mt-1">
                          {schedule.startTime} - {schedule.endTime}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Switch
                          checked={schedule.isEnabled}
                          onCheckedChange={(checked) => 
                            toggleMutation.mutate({ scheduleId: schedule.id, isEnabled: checked })
                          }
                          data-testid={`switch-schedule-${schedule.id}`}
                        />
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => deleteMutation.mutate(schedule.id)}
                          className="text-destructive"
                          data-testid={`button-delete-media-schedule-${schedule.id}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {showAddForm ? (
                <Form {...form}>
                  <form 
                    onSubmit={form.handleSubmit((data) => createMutation.mutate(data))} 
                    className="space-y-4 border rounded-lg p-4"
                  >
                    <FormField
                      control={form.control}
                      name="daysOfWeek"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">Days</FormLabel>
                          <div className="flex flex-wrap gap-2">
                            {dayNames.map((day, index) => (
                              <Button
                                key={index}
                                type="button"
                                variant={field.value.includes(index) ? "default" : "outline"}
                                size="sm"
                                onClick={() => field.onChange(toggleDay(index, field.value))}
                                data-testid={`button-day-${index}`}
                              >
                                {shortDayNames[index]}
                              </Button>
                            ))}
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <div className="grid grid-cols-2 gap-4">
                      <FormField
                        control={form.control}
                        name="startTime"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">Start Time</FormLabel>
                            <FormControl>
                              <Input type="time" data-testid="input-media-start-time" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="endTime"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">End Time</FormLabel>
                            <FormControl>
                              <Input type="time" data-testid="input-media-end-time" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </div>
                    <FormField
                      control={form.control}
                      name="isEnabled"
                      render={({ field }) => (
                        <FormItem className="flex items-center justify-between rounded-lg border p-3">
                          <div className="space-y-0.5">
                            <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">Enabled</FormLabel>
                          </div>
                          <FormControl>
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                              data-testid="switch-new-schedule-enabled"
                            />
                          </FormControl>
                        </FormItem>
                      )}
                    />
                    <div className="flex justify-end gap-2">
                      <Button 
                        type="button" 
                        variant="outline" 
                        size="sm"
                        onClick={() => {
                          setShowAddForm(false);
                          form.reset();
                        }}
                      >
                        Cancel
                      </Button>
                      <Button 
                        type="submit" 
                        size="sm"
                        disabled={createMutation.isPending}
                        data-testid="button-save-media-schedule"
                      >
                        {createMutation.isPending ? "Adding..." : "Add Schedule"}
                      </Button>
                    </div>
                  </form>
                </Form>
              ) : (
                <Button 
                  variant="outline" 
                  size="sm" 
                  onClick={() => setShowAddForm(true)}
                  className="w-full"
                  data-testid="button-add-media-schedule"
                >
                  <Plus className="w-4 h-4 mr-1" />
                  Add Schedule
                </Button>
              )}
            </>
          )}
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={handleClose} data-testid="button-close-media-schedule">
            Close
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddMediaDialog({ 
  screenId, 
  existingMediaIds,
  open, 
  onOpenChange 
}: { 
  screenId: number;
  existingMediaIds: number[];
  open: boolean; 
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  const [selectedMedia, setSelectedMedia] = useState<number[]>([]);

  const { data: allMedia, isLoading } = useQuery<Media[]>({
    queryKey: ["/api/media"],
    enabled: open,
  });

  const availableMedia = allMedia?.filter(m => !existingMediaIds.includes(m.id)) ?? [];

  const addMutation = useMutation({
    mutationFn: (mediaIds: number[]) =>
      apiRequest("POST", `/api/screens/${screenId}/media`, { mediaIds }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens", screenId] });
      toast({
        title: "Media added",
        description: "Media items have been added to the playlist.",
      });
      setSelectedMedia([]);
      onOpenChange(false);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add media to the playlist.",
        variant: "destructive",
      });
    },
  });

  const toggleMedia = (id: number) => {
    setSelectedMedia(prev => 
      prev.includes(id) ? prev.filter(m => m !== id) : [...prev, id]
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[80vh] flex flex-col">
        <DialogHeader>
          <DialogTitle>Add Media to Playlist</DialogTitle>
          <DialogDescription>
            Select media items to add to this screen's playlist.
          </DialogDescription>
        </DialogHeader>
        <div className="flex-1 overflow-auto py-4">
          {isLoading ? (
            <div className="grid grid-cols-3 gap-3">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <Skeleton key={i} className="aspect-video rounded-lg" />
              ))}
            </div>
          ) : availableMedia.length === 0 ? (
            <div className="text-center py-12 text-muted-foreground">
              <ImageIcon className="w-12 h-12 mx-auto mb-4 opacity-50" />
              <p>No available media to add</p>
              <Link href="/media">
                <Button variant="ghost" className="mt-2 text-primary">
                  Upload new media
                </Button>
              </Link>
            </div>
          ) : (
            <div className="grid grid-cols-3 gap-3">
              {availableMedia.map((item) => {
                const isSelected = selectedMedia.includes(item.id);
                const isVideo = item.mimeType.startsWith("video/");
                const isDocument = item.mediaType === "document";
                const isProcessing = isDocument && item.processingStatus !== "ready";
                const isDisabled = isProcessing;
                
                const getProcessingMessage = () => {
                  if (item.processingStatus === "pending") return "Document is queued for processing";
                  if (item.processingStatus === "processing") return "Document is still processing";
                  if (item.processingStatus === "failed") {
                    return item.processingError || "Document processing failed. Try exporting as PDF.";
                  }
                  return "";
                };
                
                const mediaContent = (
                  <div
                    key={item.id}
                    className={`relative aspect-video rounded-lg overflow-hidden border-2 transition-all ${
                      isDisabled 
                        ? 'cursor-not-allowed opacity-60 border-transparent' 
                        : 'cursor-pointer'
                    } ${
                      isSelected && !isDisabled ? 'border-primary ring-2 ring-primary/20' : 'border-transparent'
                    }`}
                    onClick={() => !isDisabled && toggleMedia(item.id)}
                    data-testid={`media-select-${item.id}`}
                  >
                    {isVideo ? (
                      <div className="w-full h-full flex items-center justify-center bg-muted">
                        <Play className="w-8 h-8 text-muted-foreground" />
                      </div>
                    ) : isDocument ? (
                      <div className="w-full h-full flex items-center justify-center bg-muted">
                        <FileText className="w-8 h-8 text-muted-foreground" />
                      </div>
                    ) : (
                      <img
                        src={item.url}
                        alt={item.filenameOriginal}
                        className="w-full h-full object-cover"
                      />
                    )}
                    <div className="absolute top-2 left-2">
                      <Checkbox
                        checked={isSelected && !isDisabled}
                        disabled={isDisabled}
                        className="bg-background/80"
                      />
                    </div>
                    {isProcessing && (
                      <div className="absolute top-2 right-2">
                        <Badge variant="secondary" className="text-xs gap-1">
                          <Loader2 className="w-3 h-3 animate-spin" />
                          {item.processingStatus === "failed" ? "Failed" : "Processing"}
                        </Badge>
                      </div>
                    )}
                    <div className="absolute bottom-0 left-0 right-0 bg-gradient-to-t from-black/60 to-transparent p-2">
                      <p className="text-xs text-white truncate">
                        {item.filenameOriginal}
                      </p>
                    </div>
                  </div>
                );
                
                if (isDisabled) {
                  return (
                    <Tooltip key={item.id}>
                      <TooltipTrigger asChild>
                        {mediaContent}
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>{getProcessingMessage()}</p>
                      </TooltipContent>
                    </Tooltip>
                  );
                }
                
                return mediaContent;
              })}
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button
            onClick={() => addMutation.mutate(selectedMedia)}
            disabled={selectedMedia.length === 0 || addMutation.isPending}
            data-testid="button-add-selected-media"
          >
            {addMutation.isPending ? "Adding..." : `Add ${selectedMedia.length} Item${selectedMedia.length !== 1 ? 's' : ''}`}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function AddScheduleDialog({ 
  screenId,
  open, 
  onOpenChange 
}: { 
  screenId: number;
  open: boolean; 
  onOpenChange: (open: boolean) => void;
}) {
  const { toast } = useToast();
  
  const form = useForm<ScheduleFormData>({
    resolver: zodResolver(scheduleFormSchema),
    defaultValues: {
      dayOfWeek: 1,
      startTime: "09:00",
      endTime: "17:00",
    },
  });

  const createMutation = useMutation({
    mutationFn: (data: ScheduleFormData) =>
      apiRequest("POST", `/api/screens/${screenId}/schedule`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens", screenId] });
      toast({
        title: "Schedule rule added",
        description: "The schedule rule has been added successfully.",
      });
      form.reset();
      onOpenChange(false);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to add the schedule rule.",
        variant: "destructive",
      });
    },
  });

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Add Schedule Rule</DialogTitle>
          <DialogDescription>
            Define when this screen should play content. If no rules exist, content plays 24/7.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form onSubmit={form.handleSubmit((data) => createMutation.mutate(data))} className="space-y-4">
            <FormField
              control={form.control}
              name="dayOfWeek"
              render={({ field }) => (
                <FormItem>
                  <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">Day of Week</FormLabel>
                  <Select
                    value={field.value.toString()}
                    onValueChange={(value) => field.onChange(parseInt(value))}
                  >
                    <FormControl>
                      <SelectTrigger data-testid="select-day-of-week">
                        <SelectValue placeholder="Select a day" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {dayNames.map((day, index) => (
                        <SelectItem key={index} value={index.toString()}>
                          {day}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="grid grid-cols-2 gap-4">
              <FormField
                control={form.control}
                name="startTime"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">Start Time</FormLabel>
                    <FormControl>
                      <Input type="time" data-testid="input-start-time" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="endTime"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel className="text-xs font-bold text-gray-500 uppercase tracking-widest">End Time</FormLabel>
                    <FormControl>
                      <Input type="time" data-testid="input-end-time" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createMutation.isPending} data-testid="button-add-schedule">
                {createMutation.isPending ? "Adding..." : "Add Rule"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export default function ScreenDetailPage() {
  const { id } = useParams<{ id: string }>();
  const screenId = parseInt(id);
  const { toast } = useToast();
  const { user } = useAuth();
  
  // Allow admin, editor, and customer (org owner) to manage screen details
  const canEdit = user?.role === "admin" || user?.role === "editor" || user?.role === "customer";
  
  const [showAddMediaDialog, setShowAddMediaDialog] = useState(false);
  const [showAddScheduleDialog, setShowAddScheduleDialog] = useState(false);
  const [ruleToDelete, setRuleToDelete] = useState<number | null>(null);
  const [mediaToSchedule, setMediaToSchedule] = useState<MediaWithSchedule | null>(null);

  const { data: screen, isLoading } = useQuery<ScreenWithMedia>({
    queryKey: ["/api/screens", screenId],
  });

  const playerUrl = screen ? getPlayerUrl(screen.token) : "";

  const copyPlayerUrl = () => {
    navigator.clipboard.writeText(playerUrl);
    toast({
      title: "Copied!",
      description: "Player URL copied to clipboard",
    });
  };

  const reorderMutation = useMutation({
    mutationFn: ({ mediaId, direction }: { mediaId: number; direction: "up" | "down" }) =>
      apiRequest("PATCH", `/api/screens/${screenId}/media/${mediaId}/reorder`, { direction }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens", screenId] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to reorder media.",
        variant: "destructive",
      });
    },
  });

  const removeMediaMutation = useMutation({
    mutationFn: (mediaId: number) =>
      apiRequest("DELETE", `/api/screens/${screenId}/media/${mediaId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens", screenId] });
      toast({
        title: "Media removed",
        description: "Media has been removed from the playlist.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to remove media.",
        variant: "destructive",
      });
    },
  });

  const updateDurationMutation = useMutation({
    mutationFn: ({ mediaId, duration }: { mediaId: number; duration: number }) =>
      apiRequest("PATCH", `/api/screens/${screenId}/media/${mediaId}/duration`, { duration }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens", screenId] });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update display duration.",
        variant: "destructive",
      });
    },
  });

  const deleteRuleMutation = useMutation({
    mutationFn: (ruleId: number) =>
      apiRequest("DELETE", `/api/screens/${screenId}/schedule/${ruleId}`),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens", screenId] });
      toast({
        title: "Rule deleted",
        description: "The schedule rule has been deleted.",
      });
      setRuleToDelete(null);
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to delete the rule.",
        variant: "destructive",
      });
    },
  });

  const updateRotationMutation = useMutation({
    mutationFn: (rotation: ScreenRotation) =>
      apiRequest("PATCH", `/api/screens/${screenId}`, { rotation }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens", screenId] });
      toast({
        title: "Settings updated",
        description: "Display rotation has been updated.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update display settings.",
        variant: "destructive",
      });
    },
  });

  const updateTickerMutation = useMutation({
    mutationFn: (data: { tickerEnabled?: boolean; tickerText?: string }) =>
      apiRequest("PATCH", `/api/screens/${screenId}`, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["/api/screens", screenId] });
      toast({
        title: "Ticker updated",
        description: "Ticker settings have been saved.",
      });
    },
    onError: () => {
      toast({
        title: "Error",
        description: "Failed to update ticker settings.",
        variant: "destructive",
      });
    },
  });

  const [tickerTextDraft, setTickerTextDraft] = useState("");

  useEffect(() => {
    if (screen?.tickerText !== undefined) {
      setTickerTextDraft(screen.tickerText || "");
    }
  }, [screen?.tickerText]);

  if (isLoading) {
    return (
      <div className="p-6 space-y-6">
        <div className="flex items-center gap-4">
          <Skeleton className="w-9 h-9 rounded-lg" />
          <div className="space-y-2">
            <Skeleton className="h-8 w-48" />
            <Skeleton className="h-4 w-32" />
          </div>
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-48 w-full" />
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-24" />
            </CardHeader>
            <CardContent>
              <Skeleton className="h-48 w-full" />
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!screen) {
    return (
      <div className="p-6">
        <Card className="p-12 text-center">
          <Monitor className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
          <h2 className="text-xl font-semibold mb-2">Screen not found</h2>
          <p className="text-muted-foreground mb-6">
            The screen you're looking for doesn't exist or has been deleted.
          </p>
          <Link href="/screens">
            <Button>Back to Screens</Button>
          </Link>
        </Card>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-start gap-4">
        <Link href="/screens">
          <Button variant="ghost" size="icon" data-testid="button-back">
            <ArrowLeft className="w-4 h-4" />
          </Button>
        </Link>
        <div className="flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-3xl font-black tracking-tight" data-testid="heading-screen-name">
              {screen.name}
            </h1>
            <Badge variant={screen.isActive ? "default" : "secondary"}>
              {screen.isActive ? "Active" : "Inactive"}
            </Badge>
          </div>
          {screen.description && (
            <p className="text-muted-foreground mt-1">{screen.description}</p>
          )}
        </div>
      </div>

      <Card className="shadow-lg">
        <CardHeader className="pb-3">
          <CardTitle className="text-xs font-bold text-gray-500 uppercase tracking-widest">Player URL</CardTitle>
          <CardDescription>
            Use this URL to display content on your screen
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex items-center gap-2">
            <Input
              value={playerUrl}
              readOnly
              className="font-mono text-sm"
              data-testid="input-player-url"
            />
            <Button variant="outline" size="icon" onClick={copyPlayerUrl} data-testid="button-copy-url">
              <Copy className="w-4 h-4" />
            </Button>
            <Button variant="outline" size="icon" asChild>
              <a href={playerUrl} target="_blank" rel="noopener noreferrer" data-testid="button-open-player">
                <ExternalLink className="w-4 h-4" />
              </a>
            </Button>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card className="shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-xs font-bold text-gray-500 uppercase tracking-widest">Playlist</CardTitle>
              <CardDescription>
                {screen.playlist.length} item{screen.playlist.length !== 1 ? 's' : ''} in rotation
              </CardDescription>
            </div>
            {canEdit && (
              <Button size="sm" onClick={() => setShowAddMediaDialog(true)} data-testid="button-add-media">
                <Plus className="w-4 h-4 mr-1" />
                Add Media
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {screen.playlist.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground border-2 border-dashed rounded-lg">
                <ImageIcon className="w-10 h-10 mx-auto mb-3 opacity-50" />
                <p className="text-sm">No media in playlist</p>
                {canEdit && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setShowAddMediaDialog(true)}
                    className="mt-1 text-primary"
                  >
                    Add media to get started
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {screen.playlist
                  .sort((a, b) => a.orderIndex - b.orderIndex)
                  .map((item, index) => (
                    <PlaylistItem
                      key={item.id}
                      item={item}
                      screenId={screenId}
                      index={index}
                      total={screen.playlist.length}
                      onMoveUp={() => reorderMutation.mutate({ mediaId: item.id, direction: "up" })}
                      onMoveDown={() => reorderMutation.mutate({ mediaId: item.id, direction: "down" })}
                      onRemove={() => removeMediaMutation.mutate(item.id)}
                      onSchedule={() => setMediaToSchedule(item)}
                      onDurationChange={(duration) => updateDurationMutation.mutate({ mediaId: item.id, duration })}
                      isLoading={reorderMutation.isPending || removeMediaMutation.isPending || updateDurationMutation.isPending}
                      canEdit={canEdit}
                    />
                  ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="shadow-lg">
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <div>
              <CardTitle className="text-xs font-bold text-gray-500 uppercase tracking-widest">Screen Schedule</CardTitle>
              <CardDescription>
                {screen.scheduleRules.length === 0 
                  ? "Content plays 24/7"
                  : `${screen.scheduleRules.length} rule${screen.scheduleRules.length !== 1 ? 's' : ''} active`
                }
              </CardDescription>
            </div>
            {canEdit && (
              <Button size="sm" onClick={() => setShowAddScheduleDialog(true)} data-testid="button-add-schedule">
                <Plus className="w-4 h-4 mr-1" />
                Add Rule
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {screen.scheduleRules.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground border-2 border-dashed rounded-lg">
                <Clock className="w-10 h-10 mx-auto mb-3 opacity-50" />
                <p className="text-sm">No schedule rules</p>
                <p className="text-xs mt-1">Content will play 24/7</p>
                {canEdit && (
                  <Button 
                    variant="ghost" 
                    size="sm" 
                    onClick={() => setShowAddScheduleDialog(true)}
                    className="mt-1 text-primary"
                  >
                    Add a schedule rule
                  </Button>
                )}
              </div>
            ) : (
              <div className="space-y-2">
                {screen.scheduleRules.map((rule) => (
                  <ScheduleRuleItem
                    key={rule.id}
                    rule={rule}
                    onDelete={() => setRuleToDelete(rule.id)}
                    canEdit={canEdit}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Settings className="w-5 h-5 text-muted-foreground" />
            <CardTitle className="text-xs font-bold text-gray-500 uppercase tracking-widest">Display Settings</CardTitle>
          </div>
          <CardDescription>
            Configure how content appears on this screen
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="space-y-0.5">
              <label className="text-xs font-bold text-gray-500 uppercase tracking-widest">Screen Rotation</label>
              <p className="text-xs text-muted-foreground">
                Rotate content for vertically mounted screens
              </p>
            </div>
            <Select
              value={String(screen.rotation ?? 0)}
              onValueChange={(value) => {
                if (canEdit) {
                  updateRotationMutation.mutate(parseInt(value) as ScreenRotation);
                }
              }}
              disabled={!canEdit || updateRotationMutation.isPending}
            >
              <SelectTrigger className="w-40" data-testid="select-rotation">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">
                  <div className="flex items-center gap-2">
                    <RotateCw className="w-4 h-4" style={{ transform: 'rotate(0deg)' }} />
                    <span>0° (Landscape)</span>
                  </div>
                </SelectItem>
                <SelectItem value="90">
                  <div className="flex items-center gap-2">
                    <RotateCw className="w-4 h-4" style={{ transform: 'rotate(90deg)' }} />
                    <span>90° (Portrait Right)</span>
                  </div>
                </SelectItem>
                <SelectItem value="180">
                  <div className="flex items-center gap-2">
                    <RotateCw className="w-4 h-4" style={{ transform: 'rotate(180deg)' }} />
                    <span>180° (Upside Down)</span>
                  </div>
                </SelectItem>
                <SelectItem value="270">
                  <div className="flex items-center gap-2">
                    <RotateCw className="w-4 h-4" style={{ transform: 'rotate(270deg)' }} />
                    <span>270° (Portrait Left)</span>
                  </div>
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="border-t pt-4">
            <div className="flex items-center justify-between mb-4">
              <div className="space-y-0.5">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-widest">Scrolling Ticker</label>
                <p className="text-xs text-muted-foreground">
                  Display a scrolling text message at the bottom of the screen
                </p>
              </div>
              <Switch
                checked={screen.tickerEnabled ?? false}
                onCheckedChange={(checked) => {
                  if (canEdit) {
                    updateTickerMutation.mutate({ tickerEnabled: checked });
                  }
                }}
                disabled={!canEdit || updateTickerMutation.isPending}
                data-testid="switch-ticker-enabled"
              />
            </div>

            {(screen.tickerEnabled ?? false) && (
              <div className="space-y-2">
                <label className="text-xs font-bold text-gray-500 uppercase tracking-widest">Ticker Message</label>
                <div className="flex gap-2">
                  <Input
                    value={tickerTextDraft}
                    onChange={(e) => setTickerTextDraft(e.target.value)}
                    placeholder="Enter your scrolling message..."
                    disabled={!canEdit || updateTickerMutation.isPending}
                    data-testid="input-ticker-text"
                    className="flex-1"
                  />
                  <Button
                    size="sm"
                    onClick={() => {
                      if (tickerTextDraft !== (screen.tickerText || "")) {
                        updateTickerMutation.mutate({ tickerText: tickerTextDraft });
                      }
                    }}
                    disabled={!canEdit || updateTickerMutation.isPending || tickerTextDraft === (screen.tickerText || "")}
                    data-testid="button-save-ticker"
                  >
                    {updateTickerMutation.isPending ? "Saving..." : "Save"}
                  </Button>
                </div>
                <p className="text-xs text-muted-foreground">
                  This message will scroll across the bottom of the player display
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>

      <Card className="shadow-lg">
        <CardHeader>
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-muted-foreground" />
            <CardTitle className="text-xs font-bold text-gray-500 uppercase tracking-widest">Device Diagnostics</CardTitle>
          </div>
          <CardDescription>
            View device logs, health status, and troubleshoot issues
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link href={`/screens/${screenId}/diagnostics`}>
            <Button variant="outline" data-testid="button-view-diagnostics">
              <Activity className="w-4 h-4 mr-2" />
              View Diagnostics
            </Button>
          </Link>
        </CardContent>
      </Card>

      <AddMediaDialog
        screenId={screenId}
        existingMediaIds={screen.playlist.map(p => p.id)}
        open={showAddMediaDialog}
        onOpenChange={setShowAddMediaDialog}
      />

      <AddScheduleDialog
        screenId={screenId}
        open={showAddScheduleDialog}
        onOpenChange={setShowAddScheduleDialog}
      />

      <MediaScheduleDialog
        screenId={screenId}
        media={mediaToSchedule}
        open={mediaToSchedule !== null}
        onOpenChange={(open) => !open && setMediaToSchedule(null)}
      />

      <AlertDialog open={ruleToDelete !== null} onOpenChange={() => setRuleToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Schedule Rule</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete this schedule rule? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => ruleToDelete && deleteRuleMutation.mutate(ruleToDelete)}
              className="bg-destructive text-destructive-foreground"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
