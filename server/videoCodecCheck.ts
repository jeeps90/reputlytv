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
  
  // Check for High 10 or High 4:2:2 profiles which can cause issues
  if (info.profile) {
    const problematicProfiles = ["High 10", "High 4:2:2", "High 4:4:4"];
    if (problematicProfiles.some(p => info.profile?.includes(p))) {
      reasons.push(`H.264 profile '${info.profile}' may not play in all browsers`);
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
  const args = [
    "-i", inputPath,
    "-c:v", "libx264",
    "-profile:v", "main",
    "-level", "4.0",
    "-pix_fmt", "yuv420p",
    "-c:a", "aac",
    "-b:a", "128k",
    "-movflags", "+faststart",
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
