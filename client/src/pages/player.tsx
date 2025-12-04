import { useState, useEffect, useRef, useCallback } from "react";
import { useParams } from "wouter";
import { Monitor, AlertCircle } from "lucide-react";
import type { PlayerConfig, Media } from "@shared/schema";

const POLL_INTERVAL = 60000;
const IMAGE_DURATION = 8000;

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

function VideoPlayer({ 
  media, 
  onEnded 
}: { 
  media: Media & { orderIndex: number }; 
  onEnded: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (video) {
      video.play().catch(console.error);
    }
  }, [media.url]);

  return (
    <video
      ref={videoRef}
      src={media.url}
      className="fixed inset-0 w-full h-full object-cover"
      autoPlay
      muted
      playsInline
      onEnded={onEnded}
      data-testid="player-video"
    />
  );
}

function ImagePlayer({ 
  media, 
  onComplete 
}: { 
  media: Media & { orderIndex: number }; 
  onComplete: () => void;
}) {
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setLoaded(false);
    const timer = setTimeout(onComplete, IMAGE_DURATION);
    return () => clearTimeout(timer);
  }, [media.url, onComplete]);

  return (
    <div className="fixed inset-0 bg-black">
      <img
        src={media.url}
        alt=""
        className={`w-full h-full object-cover transition-opacity duration-500 ${
          loaded ? 'opacity-100' : 'opacity-0'
        }`}
        onLoad={() => setLoaded(true)}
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
  const configRef = useRef<string>("");

  const fetchConfig = useCallback(async () => {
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
        
        if (data.playlist.length > 0 && currentIndex >= data.playlist.length) {
          setCurrentIndex(0);
        }
      }
      
      setError(null);
      setIsLoading(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unknown error");
      setIsLoading(false);
    }
  }, [token, currentIndex]);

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

  if (isLoading) {
    return <LoadingDisplay />;
  }

  if (error) {
    return <ErrorDisplay message={error} />;
  }

  if (!config) {
    return <OfflineMessage message="Loading..." />;
  }

  if (!config.screen.isActive) {
    return <OfflineMessage message="Screen is currently inactive" />;
  }

  if (!config.isScheduleActive) {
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

  return (
    <div className="fixed inset-0 bg-black overflow-hidden">
      {isVideo ? (
        <VideoPlayer media={currentMedia} onEnded={handleMediaComplete} />
      ) : (
        <ImagePlayer media={currentMedia} onComplete={handleMediaComplete} />
      )}
    </div>
  );
}
