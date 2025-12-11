import { execFile, spawn } from "child_process";
import { promisify } from "util";

const execFileAsync = promisify(execFile);

export interface VideoCodecInfo {
  videoCodec: string | null;
  pixelFormat: string | null;
  profile: string | null;
  audioCodec: string | null;
  width: number | null;
  height: number | null;
  duration: number | null;
}

export interface CodecCheckResult {
  compatible: boolean;
  info: VideoCodecInfo;
  reason?: string;
}

export async function getVideoCodecInfo(filePath: string): Promise<VideoCodecInfo> {
  try {
    const { stdout } = await execFileAsync("ffprobe", [
      "-v", "quiet",
      "-print_format", "json",
      "-show_streams",
      "-show_format",
      filePath
    ]);
    
    const json = JSON.parse(stdout);
    const videoStream = json.streams?.find((s: any) => s.codec_type === "video");
    const audioStream = json.streams?.find((s: any) => s.codec_type === "audio");
    
    return {
      videoCodec: videoStream?.codec_name || null,
      pixelFormat: videoStream?.pix_fmt || null,
      profile: videoStream?.profile || null,
      audioCodec: audioStream?.codec_name || null,
      width: videoStream?.width || null,
      height: videoStream?.height || null,
      duration: json.format?.duration ? parseFloat(json.format.duration) : null,
    };
  } catch (error) {
    console.error("Error getting video codec info:", error);
    throw new Error("Failed to analyze video file");
  }
}

export function isBrowserCompatible(info: VideoCodecInfo): CodecCheckResult {
  const compatibleVideoCodecs = ["h264"];
  const compatiblePixelFormats = ["yuv420p"];
  const compatibleAudioCodecs = ["aac", null]; // null = no audio is OK
  
  const reasons: string[] = [];
  
  if (!info.videoCodec) {
    reasons.push("No video stream found");
  } else if (!compatibleVideoCodecs.includes(info.videoCodec.toLowerCase())) {
    reasons.push(`Video codec '${info.videoCodec}' not supported (need H.264)`);
  }
  
  if (info.pixelFormat && !compatiblePixelFormats.includes(info.pixelFormat)) {
    reasons.push(`Pixel format '${info.pixelFormat}' not supported (need yuv420p)`);
  }
  
  if (info.audioCodec && !compatibleAudioCodecs.includes(info.audioCodec.toLowerCase())) {
    reasons.push(`Audio codec '${info.audioCodec}' may cause issues (AAC recommended)`);
  }
  
  // Check for High profile variants which can cause issues in browsers
  // Only Baseline and Main profiles are widely supported for web playback
  if (info.profile) {
    const safeProfiles = ["Baseline", "Main", "Constrained Baseline"];
    const profileLower = info.profile.toLowerCase();
    const isSafe = safeProfiles.some(p => profileLower.includes(p.toLowerCase()));
    if (!isSafe) {
      reasons.push(`H.264 profile '${info.profile}' may not play in all browsers (Baseline or Main profile recommended)`);
    }
  }
  
  return {
    compatible: reasons.length === 0,
    info,
    reason: reasons.length > 0 ? reasons.join("; ") : undefined,
  };
}

export async function convertVideoForBrowser(
  inputPath: string,
  outputPath: string
): Promise<void> {
  // Fire TV WebView compatible settings - stricter than Chrome
  // Uses baseline profile, level 3.1, max 720p, 30fps, bitrate limits
  // Scale filter: limit to 720p on the SMALLER dimension while keeping aspect ratio
  // For landscape: max width 1280, for portrait: max height 720
  const scaleFilter = "scale='min(1280,iw)':'min(720,ih)':force_original_aspect_ratio=decrease";
  const args = [
    "-i", inputPath,
    "-vf", `${scaleFilter},fps=30`,  // Max 720p either dimension, force 30fps
    "-c:v", "libx264",
    "-preset", "veryfast",
    "-profile:v", "baseline",  // Baseline for max compatibility
    "-level", "3.1",           // Level 3.1 for Fire TV
    "-pix_fmt", "yuv420p",
    "-maxrate", "3000k",       // Bitrate limit for streaming
    "-bufsize", "6000k",
    "-c:a", "aac",
    "-b:a", "128k",
    "-movflags", "+faststart", // Fast web streaming start
    "-y",
    outputPath
  ];
  
  return new Promise((resolve, reject) => {
    const process = spawn("ffmpeg", args);
    let stderr = "";
    
    process.stderr.on("data", (data) => {
      stderr += data.toString();
    });
    
    process.on("close", (code) => {
      if (code === 0) {
        resolve();
      } else {
        console.error("FFmpeg stderr:", stderr);
        reject(new Error(`Video conversion failed with exit code ${code}`));
      }
    });
    
    process.on("error", (error) => {
      reject(new Error(`Failed to start ffmpeg: ${error.message}`));
    });
  });
}

export async function checkVideoCompatibility(filePath: string): Promise<CodecCheckResult> {
  const info = await getVideoCodecInfo(filePath);
  return isBrowserCompatible(info);
}
