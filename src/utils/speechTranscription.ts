import { SubtitleCue } from '../types/studio';

interface SpeechRecognitionAlternativeLike {
  transcript: string;
  confidence: number;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  maxAlternatives: number;
  onresult: ((e: SpeechRecognitionEventLike) => void) | null;
  onerror: ((e: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return win.SpeechRecognition || win.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return Boolean(getSpeechRecognitionCtor());
}

export interface LiveDictationCallbacks {
  language: string;
  getElapsedSec: () => number;
  isPaused: () => boolean;
  onInterim: (text: string, startedAtSec: number) => void;
  onFinalCue: (cue: SubtitleCue) => void;
  onError: (friendlyMessage: string) => void;
}

export class LiveSpeechDictation {
  private recognition: SpeechRecognitionLike | null = null;
  private active = false;
  private phraseStartSec: number | null = null;
  private callbacks: LiveDictationCallbacks;

  constructor(callbacks: LiveDictationCallbacks) {
    this.callbacks = callbacks;
  }

  public start(): boolean {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) {
      this.callbacks.onError(
        'El dictado en vivo (Web Speech API) no está disponible en este navegador. Puedes usar Whisper local al terminar la grabación.'
      );
      return false;
    }

    this.active = true;
    this.phraseStartSec = null;
    this.spawnRecognition(Ctor);
    return true;
  }

  private spawnRecognition(Ctor: SpeechRecognitionCtor): void {
    if (!this.active) return;

    const rec = new Ctor();
    rec.continuous = true;
    rec.interimResults = true;
    rec.lang = this.callbacks.language || 'es-ES';
    rec.maxAlternatives = 1;

    rec.onresult = (event) => {
      if (!this.active || this.callbacks.isPaused()) return;

      const nowSec = this.callbacks.getElapsedSec();
      if (this.phraseStartSec === null) {
        this.phraseStartSec = Math.max(0, nowSec - 0.35);
      }

      let interimBuffer = '';

      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        const transcript = result[0]?.transcript?.trim() || '';
        if (!transcript) continue;

        if (result.isFinal) {
          const start = this.phraseStartSec ?? Math.max(0, nowSec - 1.5);
          const end = Math.max(start + 0.8, nowSec);
          this.emitSplitCues(transcript, start, end);
          this.phraseStartSec = null;
          this.callbacks.onInterim('', nowSec);
        } else {
          interimBuffer += (interimBuffer ? ' ' : '') + transcript;
        }
      }

      if (interimBuffer) {
        this.callbacks.onInterim(interimBuffer, this.phraseStartSec ?? nowSec);
      }
    };

    rec.onerror = (event) => {
      if (!this.active) return;
      if (event.error === 'no-speech' || event.error === 'aborted') {
        return;
      }
      if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
        this.active = false;
        this.callbacks.onError(
          'El navegador bloqueó el dictado por voz. Puedes transcribir el audio al finalizar usando Whisper local en el navegador.'
        );
      } else if (event.error === 'network') {
        this.active = false;
        this.callbacks.onError(
          'El motor de dictado en vivo del navegador no pudo conectarse. Al detener la grabación podrás transcribir usando Whisper local.'
        );
      }
    };

    rec.onend = () => {
      if (this.active) {
        setTimeout(() => {
          if (this.active) {
            try {
              this.spawnRecognition(Ctor);
            } catch {
              this.active = false;
            }
          }
        }, 120);
      }
    };

    this.recognition = rec;
    try {
      rec.start();
    } catch {
      // Ignore duplicate start race
    }
  }

  private emitSplitCues(text: string, startSec: number, endSec: number): void {
    const words = text.split(/\s+/).filter(Boolean);
    if (words.length <= 10) {
      this.callbacks.onFinalCue({
        id: `cue-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        startSec: Number(startSec.toFixed(2)),
        endSec: Number(endSec.toFixed(2)),
        text,
      });
      return;
    }

    // Split long sentences into readable ~8-word chunks proportionally
    const chunkSize = 8;
    const totalChunks = Math.ceil(words.length / chunkSize);
    const totalDuration = Math.max(1, endSec - startSec);

    for (let i = 0; i < totalChunks; i++) {
      const slice = words.slice(i * chunkSize, (i + 1) * chunkSize).join(' ');
      const cStart = startSec + (i / totalChunks) * totalDuration;
      const cEnd = startSec + ((i + 1) / totalChunks) * totalDuration;
      this.callbacks.onFinalCue({
        id: `cue-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 6)}`,
        startSec: Number(cStart.toFixed(2)),
        endSec: Number(cEnd.toFixed(2)),
        text: slice,
      });
    }
  }

  public stop(): void {
    this.active = false;
    try {
      this.recognition?.stop();
    } catch {
      // Ignore
    }
    this.recognition = null;
    this.phraseStartSec = null;
  }
}

export interface WhisperProgressInfo {
  stage: 'loading-model' | 'decoding-audio' | 'transcribing';
  progressPct: number;
  message: string;
}

const WHISPER_LANG_MAP: Record<string, string> = {
  'es-ES': 'spanish',
  'es-MX': 'spanish',
  'es-AR': 'spanish',
  'en-US': 'english',
  'pt-BR': 'portuguese',
  'fr-FR': 'french',
};

// Cache the loaded pipeline across invocations in the same session
// eslint-disable-next-line @typescript-eslint/no-explicit-any
let cachedWhisperPipeline: any = null;

/**
 * Decodes an audio/video Blob and resamples it to 16kHz mono Float32Array for Whisper.
 */
async function decodeBlobTo16kMono(blob: Blob): Promise<Float32Array> {
  const arrayBuffer = await blob.arrayBuffer();
  const audioCtx = new AudioContext();
  try {
    const decoded = await audioCtx.decodeAudioData(arrayBuffer);
    const targetRate = 16000;
    const targetLength = Math.max(1, Math.ceil(decoded.duration * targetRate));
    const offline = new OfflineAudioContext(1, targetLength, targetRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);
    const rendered = await offline.startRendering();
    return rendered.getChannelData(0);
  } finally {
    await audioCtx.close();
  }
}

/**
 * Runs Whisper Tiny directly inside the browser (WebAssembly/WebGPU via @huggingface/transformers)
 * without requiring any external API keys.
 */
export async function transcribeBlobWithLocalWhisper(
  blob: Blob,
  languageCode: string,
  onProgress?: (info: WhisperProgressInfo) => void
): Promise<SubtitleCue[]> {
  onProgress?.({
    stage: 'decoding-audio',
    progressPct: 10,
    message: 'Extrayendo y preparando pista de audio a 16 kHz...',
  });

  const audioData = await decodeBlobTo16kMono(blob);

  onProgress?.({
    stage: 'loading-model',
    progressPct: 20,
    message: 'Cargando modelo Whisper local en tu navegador (solo la primera vez)...',
  });

  const transformers = await import('@huggingface/transformers');
  transformers.env.allowLocalModels = false;

  if (!cachedWhisperPipeline) {
    cachedWhisperPipeline = await transformers.pipeline(
      'automatic-speech-recognition',
      'Xenova/whisper-tiny',
      {
        dtype: 'q8',
        progress_callback: (ev: { status?: string; progress?: number; file?: string }) => {
          if (ev.status === 'progress' && typeof ev.progress === 'number') {
            const pct = Math.min(75, 20 + Math.round(ev.progress * 0.55));
            onProgress?.({
              stage: 'loading-model',
              progressPct: pct,
              message: `Descargando modelo local (${Math.round(ev.progress)}%)...`,
            });
          }
        },
      }
    );
  }

  onProgress?.({
    stage: 'transcribing',
    progressPct: 80,
    message: 'Transcribiendo voz localmente en tu navegador...',
  });

  const whisperLang = WHISPER_LANG_MAP[languageCode] || 'spanish';
  const result = (await cachedWhisperPipeline(audioData, {
    language: whisperLang,
    task: 'transcribe',
    chunk_length_s: 30,
    stride_length_s: 5,
    return_timestamps: true,
  })) as {
    text?: string;
    chunks?: Array<{ text: string; timestamp: [number, number | null] }>;
  };

  onProgress?.({
    stage: 'transcribing',
    progressPct: 100,
    message: 'Transcripción completada.',
  });

  const chunks = result.chunks || [];
  if (chunks.length > 0) {
    return chunks
      .map((c, idx) => {
        const start = c.timestamp?.[0] ?? idx * 2;
        const end = c.timestamp?.[1] ?? start + 2.5;
        return {
          id: `wh-${Date.now()}-${idx}`,
          startSec: Number(Math.max(0, start).toFixed(2)),
          endSec: Number(Math.max(start + 0.6, end).toFixed(2)),
          text: (c.text || '').trim(),
        };
      })
      .filter((c) => c.text.length > 0);
  }

  if (result.text && result.text.trim()) {
    return [
      {
        id: `wh-${Date.now()}-0`,
        startSec: 0,
        endSec: Math.max(2, Number((audioData.length / 16000).toFixed(2))),
        text: result.text.trim(),
      },
    ];
  }

  return [];
}
