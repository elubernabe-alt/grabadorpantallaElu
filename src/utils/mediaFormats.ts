import { Muxer, ArrayBufferTarget } from 'mp4-muxer';
import {
  FormatSupportInfo,
  OutputFormat,
  SubtitleCue,
  SubtitleStyle,
} from '../types/studio';
import { renderSubtitlesOnCanvas } from './subtitleRenderer';

const MIME_CANDIDATES: Record<OutputFormat, string[]> = {
  webm: [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=h264,opus',
    'video/webm',
  ],
  mp4: [
    'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
    'video/mp4;codecs=avc1.4D401E,mp4a.40.2',
    'video/mp4;codecs=avc1,mp4a',
    'video/mp4;codecs=h264,aac',
    'video/mp4',
  ],
  mkv: [
    'video/x-matroska;codecs=avc1,opus',
    'video/x-matroska;codecs=vp9,opus',
    'video/x-matroska;codecs=vp8,opus',
    'video/x-matroska',
  ],
};

export function isWebCodecsMp4Supported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'VideoEncoder' in window &&
    'VideoFrame' in window &&
    typeof Muxer === 'function'
  );
}

export function getSupportedMimeType(format: OutputFormat): string | null {
  if (typeof MediaRecorder === 'undefined' || typeof MediaRecorder.isTypeSupported !== 'function') {
    return null;
  }
  for (const candidate of MIME_CANDIDATES[format]) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }
  return null;
}

export function getFormatSupportMatrix(): Record<OutputFormat, FormatSupportInfo> {
  const webmMime = getSupportedMimeType('webm');
  const mp4Mime = getSupportedMimeType('mp4');
  const mkvMime = getSupportedMimeType('mkv');
  const canTranscodeMp4 = isWebCodecsMp4Supported();

  return {
    webm: {
      format: 'webm',
      label: 'WebM (VP9 / VP8)',
      extension: 'webm',
      nativeSupported: Boolean(webmMime),
      nativeMimeType: webmMime,
      canTranscodeFallback: false,
      description: webmMime
        ? 'Soporte nativo directo en tu navegador. Alta calidad y baja sobrecarga.'
        : 'Contenedor web estándar compatible.',
    },
    mp4: {
      format: 'mp4',
      label: 'MP4 (H.264 / AAC)',
      extension: 'mp4',
      nativeSupported: Boolean(mp4Mime),
      nativeMimeType: mp4Mime,
      canTranscodeFallback: canTranscodeMp4,
      description: mp4Mime
        ? 'Soporte nativo directo en MediaRecorder.'
        : canTranscodeMp4
          ? 'Se grabará en WebM y se convertirá a MP4 en tu navegador usando WebCodecs.'
          : 'Sin soporte nativo MP4; se exportará automáticamente en formato compatible sin errores.',
    },
    mkv: {
      format: 'mkv',
      label: 'MKV (Matroska)',
      extension: 'mkv',
      nativeSupported: Boolean(mkvMime),
      nativeMimeType: mkvMime,
      canTranscodeFallback: false,
      description: mkvMime
        ? 'Soporte nativo directo en tu navegador.'
        : 'Este navegador no soporta MKV nativamente; usará WebM compatible como respaldo.',
    },
  };
}

/**
 * Resolves the best MediaRecorder mimeType and actual container format
 * for a requested format, guaranteeing a valid supported fallback.
 */
export function resolveRecordingConfig(requestedFormat: OutputFormat): {
  mimeType: string;
  actualFormat: OutputFormat;
  fallbackNotice: string | null;
} {
  const native = getSupportedMimeType(requestedFormat);
  if (native) {
    return {
      mimeType: native,
      actualFormat: requestedFormat,
      fallbackNotice: null,
    };
  }

  // Fallback chain: WebM -> MP4 -> MKV -> browser default
  const fallbackOrder: OutputFormat[] = ['webm', 'mp4', 'mkv'];
  for (const candidate of fallbackOrder) {
    const mime = getSupportedMimeType(candidate);
    if (mime) {
      const reason =
        requestedFormat === 'mp4' && isWebCodecsMp4Supported()
          ? 'Tu navegador no graba MP4 directo en MediaRecorder; se captura en WebM para convertirlo a MP4 al exportar.'
          : `Tu navegador no soporta grabación nativa en ${requestedFormat.toUpperCase()}. Se grabará en ${candidate.toUpperCase()} compatible para asegurar la descarga.`;
      return {
        mimeType: mime,
        actualFormat: candidate,
        fallbackNotice: reason,
      };
    }
  }

  return {
    mimeType: '',
    actualFormat: 'webm',
    fallbackNotice:
      'Usando el códec predeterminado del navegador para garantizar una grabación estable.',
  };
}

export interface ExportResult {
  blob: Blob;
  filename: string;
  actualFormat: OutputFormat;
  notice: string | null;
}

export interface SubtitleBurnInOptions {
  cues: SubtitleCue[];
  style: SubtitleStyle;
}

/**
 * Transcodes a recorded WebM/video Blob into an MP4 Blob client-side using
 * an offscreen video decoder + WebCodecs VideoEncoder + AudioEncoder + mp4-muxer,
 * optionally burning in edited subtitles frame-accurately.
 */
export async function transcodeBlobToMp4(
  sourceBlob: Blob,
  targetWidth: number,
  targetHeight: number,
  fps: number,
  hasAudio: boolean,
  onProgress?: (pct: number) => void,
  subtitleBurnIn?: SubtitleBurnInOptions | null
): Promise<Blob> {
  if (!isWebCodecsMp4Supported()) {
    throw new Error('WebCodecs no está disponible en este navegador.');
  }

  // Ensure even dimensions for H.264
  const width = targetWidth % 2 === 0 ? targetWidth : targetWidth - 1;
  const height = targetHeight % 2 === 0 ? targetHeight : targetHeight - 1;

  // Check VideoEncoder support for H.264 baseline/main
  const avcCodecs = ['avc1.42001f', 'avc1.4d002a', 'avc1.640028', 'avc1.42E01E'];
  let chosenVideoCodec: string | null = null;
  for (const codec of avcCodecs) {
    const support = await VideoEncoder.isConfigSupported({
      codec,
      width,
      height,
      bitrate: 4_000_000,
      framerate: fps,
    });
    if (support.supported) {
      chosenVideoCodec = codec;
      break;
    }
  }

  if (!chosenVideoCodec) {
    throw new Error('Codificador H.264 no disponible en WebCodecs.');
  }

  // Prepare video element from source blob
  const videoUrl = URL.createObjectURL(sourceBlob);
  const video = document.createElement('video');
  video.src = videoUrl;
  video.muted = true;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('No se pudo cargar el video grabado para convertir.'));
    });

    // Resolve finite duration (Chrome MediaRecorder WebM blobs sometimes report Infinity initially)
    if (!Number.isFinite(video.duration) || video.duration === 0) {
      video.currentTime = 1e6;
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
      });
      video.currentTime = 0;
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
      });
    }

    const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;

    // Decode audio if present and AudioEncoder is available
    let decodedAudio: AudioBuffer | null = null;
    let canEncodeAudio = false;
    if (hasAudio && 'AudioEncoder' in window && 'AudioData' in window) {
      try {
        const audioCtx = new AudioContext();
        const arrayBuf = await sourceBlob.arrayBuffer();
        decodedAudio = await audioCtx.decodeAudioData(arrayBuf);
        const audioSupport = await AudioEncoder.isConfigSupported({
          codec: 'mp4a.40.2',
          sampleRate: decodedAudio.sampleRate,
          numberOfChannels: Math.min(2, decodedAudio.numberOfChannels),
          bitrate: 128_000,
        });
        canEncodeAudio = Boolean(audioSupport.supported);
        await audioCtx.close();
      } catch {
        decodedAudio = null;
        canEncodeAudio = false;
      }
    }

    const muxer = new Muxer({
      target: new ArrayBufferTarget(),
      video: {
        codec: 'avc',
        width,
        height,
      },
      audio:
        canEncodeAudio && decodedAudio
          ? {
              codec: 'aac',
              numberOfChannels: Math.min(2, decodedAudio.numberOfChannels),
              sampleRate: decodedAudio.sampleRate,
            }
          : undefined,
      fastStart: 'in-memory',
    });

    const videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        throw err;
      },
    });

    videoEncoder.configure({
      codec: chosenVideoCodec,
      width,
      height,
      bitrate: 4_500_000,
      framerate: fps,
    });

    let audioEncoder: AudioEncoder | null = null;
    if (canEncodeAudio && decodedAudio) {
      const channels = Math.min(2, decodedAudio.numberOfChannels);
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => {
          throw err;
        },
      });
      audioEncoder.configure({
        codec: 'mp4a.40.2',
        sampleRate: decodedAudio.sampleRate,
        numberOfChannels: channels,
        bitrate: 128_000,
      });

      // Encode decoded PCM audio in chunks
      const sampleRate = decodedAudio.sampleRate;
      const totalSamples = decodedAudio.length;
      const chunkFrames = 1024 * 8;
      for (let offset = 0; offset < totalSamples; offset += chunkFrames) {
        const frames = Math.min(chunkFrames, totalSamples - offset);
        const planar = new Float32Array(frames * channels);
        for (let ch = 0; ch < channels; ch++) {
          const chData = decodedAudio.getChannelData(ch);
          planar.set(chData.subarray(offset, offset + frames), ch * frames);
        }
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: frames,
          numberOfChannels: channels,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: planar,
        });
        audioEncoder.encode(audioData);
        audioData.close();
      }
      await audioEncoder.flush();
      audioEncoder.close();
    }

    // Step through frames cleanly using an offscreen canvas
    const offscreen = document.createElement('canvas');
    offscreen.width = width;
    offscreen.height = height;
    const offCtx = offscreen.getContext('2d');
    if (!offCtx) throw new Error('No se pudo inicializar el contexto de conversión.');

    const frameInterval = 1 / fps;
    const totalFrames = Math.max(1, Math.ceil(durationSec * fps));

    for (let frameIdx = 0; frameIdx < totalFrames; frameIdx++) {
      const t = Math.min(durationSec - 0.001, frameIdx * frameInterval);
      video.currentTime = t;
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
      });

      offCtx.drawImage(video, 0, 0, width, height);
      if (subtitleBurnIn && subtitleBurnIn.cues.length > 0) {
        renderSubtitlesOnCanvas(
          offCtx,
          width,
          height,
          t,
          subtitleBurnIn.cues,
          subtitleBurnIn.style
        );
      }

      const vf = new VideoFrame(offscreen, {
        timestamp: Math.round(frameIdx * frameInterval * 1_000_000),
        duration: Math.round(frameInterval * 1_000_000),
      });
      videoEncoder.encode(vf, { keyFrame: frameIdx % (fps * 2) === 0 });
      vf.close();

      if (onProgress && frameIdx % 3 === 0) {
        onProgress(Math.min(95, Math.round(((frameIdx + 1) / totalFrames) * 95)));
      }
    }

    await videoEncoder.flush();
    videoEncoder.close();
    muxer.finalize();

    const buffer = (muxer.target as ArrayBufferTarget).buffer;
    onProgress?.(100);
    return new Blob([buffer], { type: 'video/mp4' });
  } finally {
    URL.revokeObjectURL(videoUrl);
  }
}

/**
 * Burns subtitles into a recorded video using an offscreen Canvas + silent Web Audio
 * routing + MediaRecorder (used for WebM / MKV or browsers without WebCodecs MP4).
 */
export async function exportBurnedSubtitlesViaRecorder(
  sourceBlob: Blob,
  requestedFormat: OutputFormat,
  targetWidth: number,
  targetHeight: number,
  fps: number,
  hasAudio: boolean,
  subtitleBurnIn: SubtitleBurnInOptions,
  onProgress?: (pct: number) => void
): Promise<{ blob: Blob; actualFormat: OutputFormat; fallbackNotice: string | null }> {
  const width = targetWidth % 2 === 0 ? targetWidth : targetWidth - 1;
  const height = targetHeight % 2 === 0 ? targetHeight : targetHeight - 1;

  const videoUrl = URL.createObjectURL(sourceBlob);
  const video = document.createElement('video');
  video.src = videoUrl;
  video.playsInline = true;
  video.crossOrigin = 'anonymous';
  video.muted = false;

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const offCtx = offscreen.getContext('2d', { alpha: false });
  if (!offCtx) {
    URL.revokeObjectURL(videoUrl);
    throw new Error('No se pudo inicializar el lienzo de exportación.');
  }

  let audioCtx: AudioContext | null = null;
  let rafId = 0;

  try {
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => resolve();
      video.onerror = () => reject(new Error('No se pudo cargar el video para incrustar subtítulos.'));
    });

    if (!Number.isFinite(video.duration) || video.duration === 0) {
      video.currentTime = 1e6;
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
      });
      video.currentTime = 0;
      await new Promise<void>((resolve) => {
        const onSeeked = () => {
          video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        video.addEventListener('seeked', onSeeked);
      });
    }

    const durationSec = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 1;

    const canvasStream = offscreen.captureStream(fps);
    const tracks: MediaStreamTrack[] = [...canvasStream.getVideoTracks()];

    if (hasAudio) {
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        audioCtx = new AudioCtx();
        const source = audioCtx.createMediaElementSource(video);
        const dest = audioCtx.createMediaStreamDestination();
        source.connect(dest); // Routed silently without connecting to speakers
        tracks.push(...dest.stream.getAudioTracks());
      } catch {
        // Proceed with video-only if audio routing fails
      }
    }

    const combinedStream = new MediaStream(tracks);
    const { mimeType, actualFormat, fallbackNotice } = resolveRecordingConfig(requestedFormat);
    const recorder = mimeType
      ? new MediaRecorder(combinedStream, {
          mimeType,
          videoBitsPerSecond: 5_000_000,
          audioBitsPerSecond: 128_000,
        })
      : new MediaRecorder(combinedStream);

    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) chunks.push(e.data);
    };

    const donePromise = new Promise<Blob>((resolve) => {
      recorder.onstop = () => {
        resolve(new Blob(chunks, { type: recorder.mimeType || mimeType || 'video/webm' }));
      };
    });

    const drawTick = () => {
      offCtx.drawImage(video, 0, 0, width, height);
      if (subtitleBurnIn.cues.length > 0) {
        renderSubtitlesOnCanvas(
          offCtx,
          width,
          height,
          video.currentTime,
          subtitleBurnIn.cues,
          subtitleBurnIn.style
        );
      }
      onProgress?.(Math.min(98, Math.round((video.currentTime / durationSec) * 98)));
      if (!video.paused && !video.ended) {
        rafId = requestAnimationFrame(drawTick);
      }
    };

    video.currentTime = 0;
    recorder.start(250);
    await video.play();
    rafId = requestAnimationFrame(drawTick);

    await new Promise<void>((resolve) => {
      video.onended = () => resolve();
    });

    cancelAnimationFrame(rafId);
    // Render final frame cleanly
    offCtx.drawImage(video, 0, 0, width, height);
    if (subtitleBurnIn.cues.length > 0) {
      renderSubtitlesOnCanvas(
        offCtx,
        width,
        height,
        durationSec,
        subtitleBurnIn.cues,
        subtitleBurnIn.style
      );
    }

    recorder.stop();
    const outBlob = await donePromise;
    canvasStream.getTracks().forEach((t) => t.stop());
    onProgress?.(100);

    return {
      blob: outBlob,
      actualFormat,
      fallbackNotice,
    };
  } finally {
    cancelAnimationFrame(rafId);
    if (audioCtx && audioCtx.state !== 'closed') {
      void audioCtx.close();
    }
    URL.revokeObjectURL(videoUrl);
  }
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  setTimeout(() => {
    document.body.removeChild(anchor);
    URL.revokeObjectURL(url);
  }, 1500);
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  const mb = kb / 1024;
  if (mb < 1024) return `${mb.toFixed(2)} MB`;
  return `${(mb / 1024).toFixed(2)} GB`;
}

export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  const mm = String(mins).padStart(2, '0');
  const ss = String(secs).padStart(2, '0');
  if (hrs > 0) {
    return `${String(hrs).padStart(2, '0')}:${mm}:${ss}`;
  }
  return `${mm}:${ss}`;
}
