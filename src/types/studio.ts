export type CameraMaskShape = 'circle' | 'rounded' | 'polygon' | 'star';
export type CameraAspectRatio = '1:1' | '16:9' | '4:3';
export type OutputFormat = 'webm' | 'mp4' | 'mkv';
export type ResolutionPreset = '1080p' | '720p' | 'source';
export type RecordingStatus = 'idle' | 'countdown' | 'recording' | 'paused';
export type SidebarTab = 'sources' | 'camera' | 'audio' | 'subtitles' | 'export';

export type SubtitleEngine = 'webspeech' | 'whisper';
export type SubtitleFontFamily =
  | 'Plus Jakarta Sans'
  | 'Montserrat'
  | 'Bebas Neue'
  | 'Oswald'
  | 'Playfair Display'
  | 'JetBrains Mono'
  | 'DM Sans';
export type SubtitlePositionPreset = 'bottom' | 'center' | 'top';
export type SubtitleAlign = 'left' | 'center' | 'right';
export type SubtitleAnimation =
  | 'none'
  | 'fade'
  | 'pop'
  | 'slide-up'
  | 'typewriter'
  | 'karaoke';
export type SubtitleHighlightMode = 'none' | 'box' | 'pill' | 'word';

export interface SubtitleCue {
  id: string;
  startSec: number;
  endSec: number;
  text: string;
}

export interface SubtitleStyle {
  enabled: boolean;
  engine: SubtitleEngine;
  language: string;
  positionPreset: SubtitlePositionPreset;
  /** Horizontal center 10..90 % */
  posX: number;
  /** Vertical anchor 8..92 % */
  posY: number;
  maxWidthPct: number;
  align: SubtitleAlign;
  /** Base font size at 1080p height (18..84) */
  fontSize: number;
  fontFamily: SubtitleFontFamily;
  fontWeight: 500 | 700 | 900;
  italic: boolean;
  uppercase: boolean;
  textColor: string;
  gradientEnabled: boolean;
  gradientFrom: string;
  gradientTo: string;
  gradientAngle: number;
  outlineEnabled: boolean;
  outlineColor: string;
  outlineWidth: number;
  shadowEnabled: boolean;
  shadowColor: string;
  shadowBlur: number;
  shadowOffsetY: number;
  effect3dEnabled: boolean;
  effect3dDepth: number;
  effect3dColor: string;
  highlightMode: SubtitleHighlightMode;
  highlightColor: string;
  highlightOpacity: number;
  animation: SubtitleAnimation;
}

export interface CropRegion {
  enabled: boolean;
  editing: boolean;
  /** Normalized 0..1 coordinates relative to raw screen video dimensions */
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface CameraConfig {
  enabled: boolean;
  deviceId: string;
  /** Normalized 0..1 center position on canvas */
  x: number;
  y: number;
  /** Width as percentage of canvas width (10..65) */
  sizePct: number;
  shape: CameraMaskShape;
  aspectRatio: CameraAspectRatio;
  /** Corner radius 0..50 (%) for rounded rect */
  borderRadius: number;
  /** Polygon sides 3..10 */
  sides: number;
  /** Rotation in degrees 0..360 */
  rotation: number;
  /** Opacity 0..100 */
  opacity: number;
  mirrored: boolean;
  borderEnabled: boolean;
  borderColor: string;
  borderWidth: number;
}

export interface AudioConfig {
  micEnabled: boolean;
  micDeviceId: string;
  micMuted: boolean;
  /** 0..1.5 */
  micVolume: number;
  systemMuted: boolean;
  /** 0..1.5 */
  systemVolume: number;
}

export interface AudioLevels {
  mic: number;
  system: number;
  master: number;
}

export interface StudioNotice {
  id: string;
  type: 'error' | 'warning' | 'info';
  title: string;
  message: string;
}

export interface RecordedTake {
  id: string;
  name: string;
  createdAt: number;
  durationSec: number;
  blob: Blob;
  url: string;
  mimeType: string;
  recordedFormat: OutputFormat;
  requestedFormat: OutputFormat;
  width: number;
  height: number;
  fps: number;
  hasAudio: boolean;
  subtitles: SubtitleCue[];
  subtitleStyle: SubtitleStyle;
}

export interface FormatSupportInfo {
  format: OutputFormat;
  label: string;
  extension: string;
  nativeSupported: boolean;
  nativeMimeType: string | null;
  canTranscodeFallback: boolean;
  description: string;
}
