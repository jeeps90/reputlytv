import { useState, useEffect, useRef, useCallback } from "react";
import { useParams } from "wouter";
import { Monitor, AlertCircle, Wifi, WifiOff } from "lucide-react";
import type { PlayerConfig, Media } from "@shared/schema";
import {
  saveConfigToCache,
  getConfigFromCache,
  prefetchMedia,
  getMediaFromCache,
  isOnline,
  onOnlineStatusChange,
  clearOldCache,
} from "@/lib/offlineStorage";

const POLL_INTERVAL = 60000;
const HEARTBEAT_INTERVAL = 30000;
const DEFAULT_IMAGE_DURATION = 10000; // Default 10 seconds if not specified

async function sendPlaybackEvent(
  screenToken: string, 
  mediaId: number | undefined,
  eventType: "start" | "complete" | "skip",
  durationSeconds?: number
) {
  try {
    await fetch("/api/analytics/playback", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        screenToken,
        mediaId,
        eventType,
        durationSeconds,
      }),
    });
  } catch (error) {
    console.warn("Failed to send playback event:", error);
  }
}

function OfflineMessage({ message }: { message: string }) {
  return (
    <div className="fixed inset-0 bg-black flex items-center justify-center">
      <div className="text-center text-white space-y-4 animate-pulse">
        <Monitor className="w-16 h-16 mx-auto opacity-50" />
        <p className="text-2xl font-light">{message}</p>
      </div>
    </div>
  );
}

function ErrorDisplay({ message }: { message: string }) {
  return (
    <div className="fixed inset-0 bg-black flex items-center justify-center">
      <div className="text-center text-white/70 space-y-4">
        <AlertCircle className="w-16 h-16 mx-auto text-red-500" />
        <p className="text-xl">{message}</p>
        <p className="text-sm text-white/50">Retrying automatically...</p>
      </div>
    </div>
  );
}

function LoadingDisplay() {
  return (
    <div className="fixed inset-0 bg-black flex items-center justify-center">
      <div className="text-center space-y-4">
        <div className="w-12 h-12 border-4 border-white/20 border-t-white rounded-full animate-spin mx-auto" />
        <p className="text-white/70">Loading content...</p>
      </div>
    </div>
  );
}

function OnlineIndicator({ online }: { online: boolean }) {
  return (
    <div 
      className={`fixed top-4 right-4 z-50 flex items-center gap-2 px-3 py-1.5 rounded-full text-xs font-medium transition-all duration-500 ${
        online 
          ? 'bg-green-500/20 text-green-400 opacity-0 hover:opacity-100' 
          : 'bg-yellow-500/30 text-yellow-400 opacity-100'
      }`}
    >
      {online ? (
        <>
          <Wifi className="w-3 h-3" />
          <span>Online</span>
        </>
      ) : (
        <>
          <WifiOff className="w-3 h-3" />
          <span>Offline Mode</span>
        </>
      )}
    </div>
  );
}

function VideoPlayer({ 
  media, 
  cachedUrl,
  onEnded,
  screenToken,
  onError,
}: { 
  media: Media & { orderIndex: number }; 
  cachedUrl?: string | null;
  onEnded: () => void;
  screenToken: string;
  onError: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const startTimeRef = useRef<number>(0);
  // Use proxy URL for videos to ensure CORS and proper headers for Fire TV WebView
  const url = cachedUrl || `/api/media-proxy/${media.id}`;
  const hasErrored = useRef(false);
  const hasStarted = useRef(false);

  useEffect(() => {
    hasErrored.current = false;
    hasStarted.current = false;
    const video = videoRef.current;
    if (!video) return;
    
    const tryPlay = () => {
      if (hasStarted.current || hasErrored.current) return;
      hasStarted.current = true;
      startTimeRef.current = Date.now();
      sendPlaybackEvent(screenToken, media.id, "start");
      console.log("Attempting to play video:", media.filenameOriginal);
      video.play().catch((err) => {
        if (err.name === 'AbortError') return;
        console.error("Video play error:", err);
        if (!hasErrored.current) {
          hasErrored.current = true;
          sendPlaybackEvent(screenToken, media.id, "skip");
          onError();
        }
      });
    };
    
    // Use multiple events for better Fire TV compatibility
    const handleLoadedData = () => {
      console.log("Video loadeddata event fired");
      tryPlay();
    };
    const handleCanPlay = () => {
      console.log("Video canplay event fired");
      tryPlay();
    };
    const handleCanPlayThrough = () => {
      console.log("Video canplaythrough event fired");
      tryPlay();
    };
    
    // Fallback: try to play after timeout if events don't fire
    const fallbackTimeout = setTimeout(() => {
      console.log("Fallback timeout - attempting play");
      if (video.readyState >= 2) { // HAVE_CURRENT_DATA
        tryPlay();
      }
    }, 3000);
    
    video.addEventListener('loadeddata', handleLoadedData);
    video.addEventListener('canplay', handleCanPlay);
    video.addEventListener('canplaythrough', handleCanPlayThrough);
    video.load();
    
    return () => {
      clearTimeout(fallbackTimeout);
      video.removeEventListener('loadeddata', handleLoadedData);
      video.removeEventListener('canplay', handleCanPlay);
      video.removeEventListener('canplaythrough', handleCanPlayThrough);
      // Fire TV WebView requires manual resource cleanup on unmount
      video.pause();
      video.removeAttribute('src');
      video.load();
    };
  }, [url, screenToken, media.id, onError]);

  const handleEnded = useCallback(() => {
    const durationSeconds = Math.round((Date.now() - startTimeRef.current) / 1000);
    sendPlaybackEvent(screenToken, media.id, "complete", durationSeconds);
    // Fire TV WebView requires manual resource cleanup after video ends
    const video = videoRef.current;
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
    onEnded();
  }, [screenToken, media.id, onEnded]);

  const handleError = useCallback((e: React.SyntheticEvent<HTMLVideoElement>) => {
    const video = e.currentTarget;
    const error = video.error;
    console.error("Video error for media:", media.id, media.filenameOriginal, error?.message, error?.code);
    
    // Fire TV WebView throws spurious error codes (null, 4) - ignore them
    if (!error || error.code === null || error.code === 4) {
      console.log("Ignoring Fire TV spurious error code:", error?.code);
      return;
    }
    
    if (!hasErrored.current) {
      hasErrored.current = true;
      // Fire TV WebView requires manual resource cleanup
      video.pause();
      video.removeAttribute('src');
      video.load();
      sendPlaybackEvent(screenToken, media.id, "skip");
      onError();
    }
  }, [screenToken, media.id, media.filenameOriginal, onError]);

  return (
    <video
      ref={videoRef}
      src={url}
      className="absolute inset-0 w-full h-full object-contain"
      style={{ backgroundColor: '#000000' }}
      width={1920}
      height={1080}
      autoPlay
      muted
      playsInline
      preload="auto"
      onEnded={handleEnded}
      onError={handleError}
      onLoadStart={() => console.log("Video loadstart:", media.filenameOriginal)}
      onLoadedMetadata={() => console.log("Video metadata loaded:", media.filenameOriginal)}
      onCanPlay={() => console.log("Video canplay:", media.filenameOriginal)}
      onPlaying={() => console.log("Video playing:", media.filenameOriginal)}
      onStalled={() => console.log("Video stalled:", media.filenameOriginal)}
      onWaiting={() => console.log("Video waiting:", media.filenameOriginal)}
      data-testid="player-video"
      // @ts-ignore - webkit attribute for Android WebView compatibility
      webkit-playsinline="true"
    />
  );
}

function ImagePlayer({ 
  media, 
  cachedUrl,
  onComplete,
  screenToken,
  onError,
  displayDuration,
}: { 
  media: Media & { orderIndex: number }; 
  cachedUrl?: string | null;
  onComplete: () => void;
  screenToken: string;
  onError: () => void;
  displayDuration?: number;
}) {
  const [loaded, setLoaded] = useState(false);
  const url = cachedUrl || media.url;
  const hasErrored = useRef(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  
  // Use per-media displayDuration (in seconds) or fall back to default
  const durationMs = (displayDuration && displayDuration > 0) 
    ? displayDuration * 1000 
    : DEFAULT_IMAGE_DURATION;

  useEffect(() => {
    setLoaded(false);
    hasErrored.current = false;
    sendPlaybackEvent(screenToken, media.id, "start");
    timerRef.current = setTimeout(() => {
      if (!hasErrored.current) {
        sendPlaybackEvent(screenToken, media.id, "complete", Math.round(durationMs / 1000));
        onComplete();
      }
    }, durationMs);
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
    };
  }, [url, onComplete, screenToken, media.id, durationMs]);

  const handleError = useCallback(() => {
    console.error("Image error for media:", media.id, media.filenameOriginal);
    if (!hasErrored.current) {
      hasErrored.current = true;
      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      sendPlaybackEvent(screenToken, media.id, "skip");
      onError();
    }
  }, [screenToken, media.id, media.filenameOriginal, onError]);

  return (
    <div className="absolute inset-0 bg-black">
      <img
        src={url}
        alt=""
        className={`w-full h-full object-cover transition-opacity duration-500 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
        onLoad={() => setLoaded(true)}
        onError={handleError}
        data-testid="player-image"
      />
    </div>
  );
}

export default function PlayerPage() {
  const { token } = useParams<{ token: string }>();
  const [config, setConfig] = useState<PlayerConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [online, setOnline] = useState(isOnline());
  const [cachedMediaUrls, setCachedMediaUrls] = useState<Record<string, string>>({});
  const configRef = useRef<string>("");

  useEffect(() => {
    const cleanup = onOnlineStatusChange(setOnline);
    clearOldCache();
    return cleanup;
  }, []);

  const sendHeartbeat = useCallback(async () => {
    if (!token || !online) return;
    try {
      await fetch(`/api/heartbeat/${token}`, { method: "POST" });
    } catch (error) {
      console.warn("Failed to send heartbeat:", error);
    }
  }, [token, online]);

  useEffect(() => {
    sendHeartbeat();
    const interval = setInterval(sendHeartbeat, HEARTBEAT_INTERVAL);
    return () => clearInterval(interval);
  }, [sendHeartbeat]);

  const loadCachedConfig = useCallback(async () => {
    if (!token) return;
    
    const cached = await getConfigFromCache(token);
    if (cached) {
      setConfig(cached as PlayerConfig);
      setIsLoading(false);
      
      const playlist = (cached as PlayerConfig).playlist;
      for (const item of playlist) {
        const cachedUrl = await getMediaFromCache(item.url);
        if (cachedUrl) {
          setCachedMediaUrls(prev => ({ ...prev, [item.url]: cachedUrl }));
        }
      }
    }
  }, [token]);

  const fetchConfig = useCallback(async () => {
    if (!token) return;
    
    if (!online) {
      await loadCachedConfig();
      return;
    }
    
    try {
      const response = await fetch(`/api/player-config/${token}`);
      
      if (!response.ok) {
        if (response.status === 404) {
          throw new Error("Screen not found");
        }
        throw new Error("Failed to load configuration");
      }
      
      const data: PlayerConfig = await response.json();
      const configString = JSON.stringify(data);
      
      if (configString !== configRef.current) {
        configRef.current = configString;
        setConfig(data);
        
        await saveConfigToCache(token, data);
        
        prefetchMedia(data.playlist.map(item => ({
          url: item.url,
          mimeType: item.mimeType,
        })));
        
        if (data.playlist.length > 0 && currentIndex >= data.playlist.length) {
          setCurrentIndex(0);
        }
      }
      
      setError(null);
      setIsLoading(false);
    } catch (err) {
      if (!config) {
        await loadCachedConfig();
      }
      
      if (!config) {
        setError(err instanceof Error ? err.message : "Unknown error");
      }
      setIsLoading(false);
    }
  }, [token, currentIndex, online, loadCachedConfig, config]);

  useEffect(() => {
    fetchConfig();
    const interval = setInterval(fetchConfig, POLL_INTERVAL);
    return () => clearInterval(interval);
  }, [fetchConfig]);

  const handleMediaComplete = useCallback(() => {
    if (config && config.playlist.length > 0) {
      setCurrentIndex((prev) => (prev + 1) % config.playlist.length);
    }
  }, [config]);

  // Error handler - skip to next media item when current one fails to load
  const handleMediaError = useCallback(() => {
    console.warn("Media failed to load, skipping to next item");
    if (config && config.playlist.length > 0) {
      setCurrentIndex((prev) => (prev + 1) % config.playlist.length);
    }
  }, [config]);

  if (isLoading) {
    return <LoadingDisplay />;
  }

  if (error && !config) {
    return <ErrorDisplay message={error} />;
  }

  if (!config) {
    return <OfflineMessage message="Loading..." />;
  }

  if (!config.screen.isActive) {
    return <OfflineMessage message="Screen is currently inactive" />;
  }

  if (config.subscriptionExpired) {
    return (
      <div className="fixed inset-0 bg-black flex items-center justify-center">
        <div className="text-center text-white space-y-4">
          <Monitor className="w-16 h-16 mx-auto opacity-50" />
          <p className="text-2xl font-light">Subscription Expired</p>
          <p className="text-white/60">Please renew your subscription to continue displaying content.</p>
          <p className="text-sm text-white/40">Visit your dashboard to manage your subscription.</p>
        </div>
      </div>
    );
  }

  if (!config.isScheduleActive && online) {
    return <OfflineMessage message="No scheduled content at the moment" />;
  }

  if (config.playlist.length === 0) {
    return <OfflineMessage message="No content available" />;
  }

  const sortedPlaylist = [...config.playlist].sort((a, b) => a.orderIndex - b.orderIndex);
  const currentMedia = sortedPlaylist[currentIndex % sortedPlaylist.length];

  if (!currentMedia) {
    return <OfflineMessage message="No content available" />;
  }

  const isVideo = currentMedia.mimeType.startsWith("video/");
  const cachedUrl = cachedMediaUrls[currentMedia.url];
  
  const rotation = config.screen.rotation ?? 0;
  const isPortrait = rotation === 90 || rotation === 270;
  
  const rotationStyles: React.CSSProperties = isPortrait ? {
    position: 'absolute' as const,
    width: '100vh',
    height: '100vw',
    top: '50%',
    left: '50%',
    transform: `translate(-50%, -50%) rotate(${rotation}deg)`,
    transformOrigin: 'center center',
  } : {
    position: 'absolute' as const,
    inset: 0,
    transform: rotation !== 0 ? `rotate(${rotation}deg)` : undefined,
    transformOrigin: 'center center',
  };

  return (
    <div className="fixed inset-0 bg-black overflow-hidden">
      <OnlineIndicator online={online} />
      <div style={rotationStyles} className="relative">
        {isVideo ? (
          <VideoPlayer 
            media={currentMedia} 
            cachedUrl={cachedUrl}
            onEnded={handleMediaComplete}
            screenToken={token!}
            onError={handleMediaError}
          />
        ) : (
          <ImagePlayer 
            media={currentMedia} 
            cachedUrl={cachedUrl}
            onComplete={handleMediaComplete}
            screenToken={token!}
            onError={handleMediaError}
            displayDuration={currentMedia.displayDuration}
          />
        )}
      </div>
    </div>
  );
}
