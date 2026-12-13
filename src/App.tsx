import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CameraOff,
  Crop,
  Info,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Pause,
  Play,
  Square,
  Subtitles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { CanvasStage } from './components/CanvasStage';
import { RecordingPreviewModal } from './components/RecordingPreviewModal';
import { StudioSidebar } from './components/StudioSidebar';
import {
  AudioConfig,
  AudioLevels,
  CameraConfig,
  CropRegion,
  OutputFormat,
  RecordedTake,
  RecordingStatus,
  ResolutionPreset,
  SidebarTab,
  StudioNotice,
  SubtitleCue,
  SubtitleStyle,
} from './types/studio';
import { RealtimeAudioMixer } from './utils/audioMixer';
import {
  formatDuration,
  getFormatSupportMatrix,
  resolveRecordingConfig,
} from './utils/mediaFormats';
import { LiveSpeechDictation } from './utils/speechTranscription';
import { DEFAULT_SUBTITLE_STYLE, LiveSubtitleOverride } from './utils/subtitleRenderer';

function parseMediaError(err: unknown, context: 'screen' | 'camera' | 'mic'): StudioNotice {
  const domErr = err as { name?: string; message?: string };
  const name = domErr?.name ?? '';

  if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
    if (context === 'screen') {
      return {
        id: `${Date.now()}`,
        type: 'info',
        title: 'Captura de pantalla cancelada',
        message:
          'No se seleccionó ninguna pantalla o se denegó el permiso. Puedes intentarlo de nuevo cuando estés listo.',
      };
    }
    return {
      id: `${Date.now()}`,
      type: 'error',
      title: `Permiso de ${context === 'camera' ? 'cámara' : 'micrófono'} denegado`,
      message:
        'Habilita el permiso en el icono del candado o cámara de la barra de direcciones del navegador y vuelve a intentarlo.',
    };
  }

  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
    return {
      id: `${Date.now()}`,
      type: 'error',
      title: `No se encontró ${context === 'camera' ? 'ninguna cámara' : 'ningún micrófono'}`,
      message:
        'Verifica que el dispositivo esté conectado correctamente y actualiza la lista de dispositivos.',
    };
  }

  if (name === 'NotReadableError' || name === 'TrackStartError') {
    return {
      id: `${Date.now()}`,
      type: 'error',
      title: 'Dispositivo ocupado',
      message: `Otro programa o pestaña está usando tu ${
        context === 'camera' ? 'cámara' : 'micrófono'
      } en este momento.`,
    };
  }

  return {
    id: `${Date.now()}`,
    type: 'error',
    title: 'Error al acceder al dispositivo',
    message: domErr?.message || 'Ocurrió un problema inesperado al iniciar la captura.',
  };
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const screenVideoRef = useRef<HTMLVideoElement | null>(null);
  const cameraVideoRef = useRef<HTMLVideoElement | null>(null);

  const screenStreamRef = useRef<MediaStream | null>(null);
  const cameraStreamRef = useRef<MediaStream | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const mixerRef = useRef<RealtimeAudioMixer | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const countdownTimerRef = useRef<number | null>(null);
  const recordingTimerRef = useRef<number | null>(null);
  const elapsedMsRef = useRef<number>(0);
  const lastTickRef = useRef<number>(0);

  const [activeTab, setActiveTab] = useState<SidebarTab>('sources');
  const [notices, setNotices] = useState<StudioNotice[]>([]);

  // Media source states
  const [hasScreen, setHasScreen] = useState(false);
  const [hasSystemAudio, setHasSystemAudio] = useState(false);
  const [screenDimensions, setScreenDimensions] = useState({ width: 1920, height: 1080 });
  const [hasCamera, setHasCamera] = useState(false);

  // Enumerated devices
  const [videoDevices, setVideoDevices] = useState<MediaDeviceInfo[]>([]);
  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);

  // Studio configuration
  const [resolution, setResolution] = useState<ResolutionPreset>('1080p');
  const [fps, setFps] = useState<30 | 60>(30);
  const [outputFormat, setOutputFormat] = useState<OutputFormat>('webm');
  const [countdownEnabled, setCountdownEnabled] = useState(true);
  const [countdownValue, setCountdownValue] = useState(3);

  const [crop, setCrop] = useState<CropRegion>({
    enabled: false,
    editing: false,
    x: 0.1,
    y: 0.1,
    width: 0.8,
    height: 0.8,
  });

  const [camera, setCamera] = useState<CameraConfig>({
    enabled: true,
    deviceId: '',
    x: 0.85,
    y: 0.8,
    sizePct: 22,
    shape: 'circle',
    aspectRatio: '1:1',
    borderRadius: 16,
    sides: 6,
    rotation: 0,
    opacity: 100,
    mirrored: true,
    borderEnabled: true,
    borderColor: '#FFFFFF',
    borderWidth: 3,
  });

  const [audio, setAudio] = useState<AudioConfig>({
    micEnabled: false,
    micDeviceId: '',
    micMuted: false,
    micVolume: 1,
    systemMuted: false,
    systemVolume: 1,
  });

  const [audioLevels, setAudioLevels] = useState<AudioLevels>({
    mic: 0,
    system: 0,
    master: 0,
  });

  // Subtitles & live dictation state
  const [subtitleStyle, setSubtitleStyle] = useState<SubtitleStyle>(DEFAULT_SUBTITLE_STYLE);
  const [subtitleCues, setSubtitleCues] = useState<SubtitleCue[]>([]);
  const [liveInterimSubtitle, setLiveInterimSubtitle] = useState<LiveSubtitleOverride | null>(null);
  const subtitleCuesRef = useRef<SubtitleCue[]>([]);
  const dictationRef = useRef<LiveSpeechDictation | null>(null);
  const subtitleStyleRef = useRef<SubtitleStyle>(subtitleStyle);
  subtitleStyleRef.current = subtitleStyle;

  // Recording & takes state
  const [recordingStatus, setRecordingStatus] = useState<RecordingStatus>('idle');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [takes, setTakes] = useState<RecordedTake[]>([]);
  const [activePreviewTakeId, setActivePreviewTakeId] = useState<string | null>(null);

  const activePreviewTake = useMemo(
    () => takes.find((t) => t.id === activePreviewTakeId) ?? null,
    [takes, activePreviewTakeId]
  );

  const formatMatrix = useMemo(() => getFormatSupportMatrix(), []);

  const pushNotice = useCallback((notice: Omit<StudioNotice, 'id'>) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setNotices((prev) => [...prev.slice(-2), { ...notice, id }]);
  }, []);

  const dismissNotice = useCallback((id: string) => {
    setNotices((prev) => prev.filter((n) => n.id !== id));
  }, []);

  // Compute canvas dimensions based on preset & crop aspect
  const canvasDimensions = useMemo(() => {
    let sourceW = screenDimensions.width || 1920;
    let sourceH = screenDimensions.height || 1080;

    if (hasScreen && crop.enabled && !crop.editing) {
      sourceW = Math.max(120, Math.round(crop.width * sourceW));
      sourceH = Math.max(120, Math.round(crop.height * sourceH));
    }

    const ensureEven = (n: number) => (n % 2 === 0 ? n : n - 1);

    if (resolution === 'source') {
      return {
        width: ensureEven(Math.max(320, sourceW)),
        height: ensureEven(Math.max(240, sourceH)),
      };
    }

    const targetHeight = resolution === '1080p' ? 1080 : 720;
    const aspect = sourceW / sourceH;
    let width = Math.round(targetHeight * aspect);
    let height = targetHeight;

    // Cap extreme ultrawide dimensions safely
    if (width > 2560) {
      width = 2560;
      height = Math.round(2560 / aspect);
    }

    return {
      width: ensureEven(Math.max(320, width)),
      height: ensureEven(Math.max(240, height)),
    };
  }, [resolution, screenDimensions, hasScreen, crop.enabled, crop.editing, crop.width, crop.height]);

  // Enumerate connected media devices
  const refreshDevices = useCallback(async () => {
    if (!navigator.mediaDevices?.enumerateDevices) return;
    try {
      const list = await navigator.mediaDevices.enumerateDevices();
      const vids = list.filter((d) => d.kind === 'videoinput');
      const auds = list.filter((d) => d.kind === 'audioinput');
      setVideoDevices(vids);
      setAudioDevices(auds);

      setCamera((prev) => ({
        ...prev,
        deviceId:
          prev.deviceId && vids.some((v) => v.deviceId === prev.deviceId)
            ? prev.deviceId
            : vids[0]?.deviceId || '',
      }));

      setAudio((prev) => ({
        ...prev,
        micDeviceId:
          prev.micDeviceId && auds.some((a) => a.deviceId === prev.micDeviceId)
            ? prev.micDeviceId
            : auds[0]?.deviceId || '',
      }));
    } catch {
      // Ignore silent enumeration failures prior to permission grant
    }
  }, []);

  useEffect(() => {
    mixerRef.current = new RealtimeAudioMixer();
    void refreshDevices();

    const handleDeviceChange = () => {
      void refreshDevices();
    };
    navigator.mediaDevices?.addEventListener?.('devicechange', handleDeviceChange);

    return () => {
      navigator.mediaDevices?.removeEventListener?.('devicechange', handleDeviceChange);
      screenStreamRef.current?.getTracks().forEach((t) => t.stop());
      cameraStreamRef.current?.getTracks().forEach((t) => t.stop());
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      mixerRef.current?.destroy();
      if (countdownTimerRef.current) clearInterval(countdownTimerRef.current);
      if (recordingTimerRef.current) clearInterval(recordingTimerRef.current);
    };
  }, [refreshDevices]);

  // Sync audio mixer gains/mutes in real time
  useEffect(() => {
    mixerRef.current?.updateMicMix(audio.micVolume, audio.micMuted);
  }, [audio.micVolume, audio.micMuted]);

  useEffect(() => {
    mixerRef.current?.updateSystemMix(audio.systemVolume, audio.systemMuted);
  }, [audio.systemVolume, audio.systemMuted]);

  // Poll live VU audio levels smoothly
  useEffect(() => {
    const timer = window.setInterval(() => {
      if (mixerRef.current) {
        setAudioLevels(mixerRef.current.getLevels());
      }
    }, 65);
    return () => clearInterval(timer);
  }, []);

  // Stop screen sharing cleanly
  const stopScreenShare = useCallback(() => {
    if (screenStreamRef.current) {
      screenStreamRef.current.getTracks().forEach((t) => t.stop());
      screenStreamRef.current = null;
    }
    if (screenVideoRef.current) {
      screenVideoRef.current.srcObject = null;
    }
    mixerRef.current?.setSystemStream(null, 1, false);
    setHasScreen(false);
    setHasSystemAudio(false);
    setCrop((prev) => ({ ...prev, editing: false }));
  }, []);

  // Start screen sharing via getDisplayMedia
  const startScreenShare = useCallback(async () => {
    if (!navigator.mediaDevices?.getDisplayMedia) {
      pushNotice({
        type: 'error',
        title: 'Captura de pantalla no disponible',
        message:
          'Este navegador no soporta getDisplayMedia. Prueba con Chrome, Edge o Firefox actualizado.',
      });
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({
        video: {
          frameRate: { ideal: fps },
        },
        audio: true,
      });

      // Clean up old screen stream after acquiring the new one
      if (screenStreamRef.current) {
        screenStreamRef.current.getTracks().forEach((t) => t.stop());
      }

      screenStreamRef.current = stream;
      const videoTrack = stream.getVideoTracks()[0];
      const audioTracks = stream.getAudioTracks();

      if (screenVideoRef.current) {
        screenVideoRef.current.srcObject = stream;
        await screenVideoRef.current.play().catch(() => undefined);
      }

      const settings = videoTrack?.getSettings();
      if (settings?.width && settings?.height) {
        setScreenDimensions({ width: settings.width, height: settings.height });
      }

      videoTrack?.addEventListener('ended', () => {
        stopScreenShare();
      });

      const sysAudioAvailable = audioTracks.length > 0;
      setHasScreen(true);
      setHasSystemAudio(sysAudioAvailable);

      await mixerRef.current?.resume();
      mixerRef.current?.setSystemStream(
        sysAudioAvailable ? stream : null,
        audio.systemVolume,
        audio.systemMuted
      );

      if (!sysAudioAvailable) {
        pushNotice({
          type: 'warning',
          title: 'Sin audio del sistema',
          message:
            'La fuente compartida no incluyó pista de audio. Si deseas grabar sonido del sistema o pestaña, marca "Compartir audio" en el diálogo del navegador.',
        });
      }
    } catch (err) {
      pushNotice(parseMediaError(err, 'screen'));
    }
  }, [fps, audio.systemVolume, audio.systemMuted, pushNotice, stopScreenShare]);

  // Toggle or switch camera via getUserMedia
  const toggleCamera = useCallback(
    async (enable: boolean, overrideDeviceId?: string) => {
      if (!enable) {
        if (cameraStreamRef.current) {
          cameraStreamRef.current.getTracks().forEach((t) => t.stop());
          cameraStreamRef.current = null;
        }
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = null;
        }
        setHasCamera(false);
        setCamera((prev) => ({ ...prev, enabled: false }));
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        pushNotice({
          type: 'error',
          title: 'Cámara no soportada',
          message: 'Tu navegador no permite acceso a cámara web mediante getUserMedia.',
        });
        return;
      }

      const targetId = overrideDeviceId ?? camera.deviceId;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: targetId
            ? { deviceId: { exact: targetId }, width: { ideal: 1280 }, height: { ideal: 720 } }
            : { width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });

        if (cameraStreamRef.current) {
          cameraStreamRef.current.getTracks().forEach((t) => t.stop());
        }

        cameraStreamRef.current = stream;
        if (cameraVideoRef.current) {
          cameraVideoRef.current.srcObject = stream;
          await cameraVideoRef.current.play().catch(() => undefined);
        }

        const activeTrack = stream.getVideoTracks()[0];
        const activeId = activeTrack?.getSettings()?.deviceId || targetId;

        setHasCamera(true);
        setCamera((prev) => ({ ...prev, enabled: true, deviceId: activeId }));
        void refreshDevices();
      } catch (err) {
        pushNotice(parseMediaError(err, 'camera'));
      }
    },
    [camera.deviceId, pushNotice, refreshDevices]
  );

  // Toggle or switch microphone via getUserMedia + AudioMixer
  const toggleMic = useCallback(
    async (enable: boolean, overrideDeviceId?: string) => {
      if (!enable) {
        if (micStreamRef.current) {
          micStreamRef.current.getTracks().forEach((t) => t.stop());
          micStreamRef.current = null;
        }
        mixerRef.current?.setMicStream(null, 1, false);
        setAudio((prev) => ({ ...prev, micEnabled: false }));
        return;
      }

      if (!navigator.mediaDevices?.getUserMedia) {
        pushNotice({
          type: 'error',
          title: 'Micrófono no soportado',
          message: 'Tu navegador no soporta captura de micrófono mediante getUserMedia.',
        });
        return;
      }

      const targetId = overrideDeviceId ?? audio.micDeviceId;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: targetId
            ? {
                deviceId: { exact: targetId },
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              }
            : {
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true,
              },
          video: false,
        });

        if (micStreamRef.current) {
          micStreamRef.current.getTracks().forEach((t) => t.stop());
        }

        micStreamRef.current = stream;
        await mixerRef.current?.resume();
        mixerRef.current?.setMicStream(stream, audio.micVolume, audio.micMuted);

        const activeTrack = stream.getAudioTracks()[0];
        const activeId = activeTrack?.getSettings()?.deviceId || targetId;

        setAudio((prev) => ({ ...prev, micEnabled: true, micDeviceId: activeId }));
        void refreshDevices();
      } catch (err) {
        pushNotice(parseMediaError(err, 'mic'));
      }
    },
    [audio.micDeviceId, audio.micVolume, audio.micMuted, pushNotice, refreshDevices]
  );

  // Begin actual MediaRecorder capture
  const beginMediaRecording = useCallback(async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    await mixerRef.current?.resume();

    const canvasStream = canvas.captureStream(fps);
    const mixedAudioTracks = mixerRef.current?.getOutputTracks() ?? [];
    const combinedStream = new MediaStream([
      ...canvasStream.getVideoTracks(),
      ...mixedAudioTracks,
    ]);

    const { mimeType, actualFormat, fallbackNotice } = resolveRecordingConfig(outputFormat);
    if (fallbackNotice) {
      pushNotice({
        type: 'info',
        title: 'Formato adaptado al navegador',
        message: fallbackNotice,
      });
    }

    const options: MediaRecorderOptions = mimeType
      ? {
          mimeType,
          videoBitsPerSecond: resolution === '1080p' ? 5_500_000 : 3_200_000,
          audioBitsPerSecond: 128_000,
        }
      : {};

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(combinedStream, options);
    } catch {
      recorder = new MediaRecorder(combinedStream);
    }

    recordedChunksRef.current = [];
    subtitleCuesRef.current = [];
    setSubtitleCues([]);
    setLiveInterimSubtitle(null);
    elapsedMsRef.current = 0;
    lastTickRef.current = performance.now();
    setElapsedSec(0);

    const captureWidth = canvasDimensions.width;
    const captureHeight = canvasDimensions.height;
    const captureFps = fps;
    const captureHasAudio = mixedAudioTracks.length > 0;
    const reqFormat = outputFormat;

    // Start live voice dictation if enabled with Web Speech API
    if (subtitleStyleRef.current.enabled && subtitleStyleRef.current.engine === 'webspeech') {
      const dictation = new LiveSpeechDictation({
        language: subtitleStyleRef.current.language,
        getElapsedSec: () => elapsedMsRef.current / 1000,
        isPaused: () => mediaRecorderRef.current?.state === 'paused',
        onInterim: (text, startedAtSec) => {
          setLiveInterimSubtitle(text ? { text, startedAtSec } : null);
        },
        onFinalCue: (cue) => {
          subtitleCuesRef.current = [...subtitleCuesRef.current, cue];
          setSubtitleCues(subtitleCuesRef.current);
        },
        onError: (msg) => {
          pushNotice({
            type: 'warning',
            title: 'Dictado en vivo',
            message: msg,
          });
        },
      });
      dictation.start();
      dictationRef.current = dictation;
    }

    recorder.ondataavailable = (e) => {
      if (e.data && e.data.size > 0) {
        recordedChunksRef.current.push(e.data);
      }
    };

    recorder.onstop = () => {
      dictationRef.current?.stop();
      dictationRef.current = null;
      setLiveInterimSubtitle(null);

      if (recordingTimerRef.current) {
        clearInterval(recordingTimerRef.current);
        recordingTimerRef.current = null;
      }

      const finalMime = recorder.mimeType || mimeType || 'video/webm';
      const blob = new Blob(recordedChunksRef.current, { type: finalMime });
      const url = URL.createObjectURL(blob);
      const durationSec = Math.max(1, Math.round(elapsedMsRef.current / 1000));

      const take: RecordedTake = {
        id: `take-${Date.now()}`,
        name: `Grabación ${new Date().toLocaleTimeString('es-ES', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        })}`,
        createdAt: Date.now(),
        durationSec,
        blob,
        url,
        mimeType: finalMime,
        recordedFormat: actualFormat,
        requestedFormat: reqFormat,
        width: captureWidth,
        height: captureHeight,
        fps: captureFps,
        hasAudio: captureHasAudio,
        subtitles: subtitleCuesRef.current,
        subtitleStyle: { ...subtitleStyleRef.current },
      };

      setTakes((prev) => [take, ...prev]);
      setActivePreviewTakeId(take.id);
      setRecordingStatus('idle');
      setElapsedSec(0);

      // Stop canvas stream tracks cleanly
      canvasStream.getTracks().forEach((t) => t.stop());
    };

    mediaRecorderRef.current = recorder;
    recorder.start(500);
    setRecordingStatus('recording');

    recordingTimerRef.current = window.setInterval(() => {
      if (mediaRecorderRef.current?.state === 'recording') {
        const now = performance.now();
        elapsedMsRef.current += now - lastTickRef.current;
        lastTickRef.current = now;
        setElapsedSec(Math.floor(elapsedMsRef.current / 1000));
      } else {
        lastTickRef.current = performance.now();
      }
    }, 200);
  }, [fps, outputFormat, resolution, canvasDimensions, pushNotice]);

  // Trigger recording (with optional 3s countdown)
  const handleStartRecording = useCallback(() => {
    if (recordingStatus !== 'idle') return;

    if (!hasScreen && !(hasCamera && camera.enabled)) {
      pushNotice({
        type: 'warning',
        title: 'Selecciona al menos una fuente',
        message:
          'Comparte tu pantalla o activa la cámara web antes de iniciar la grabación.',
      });
      return;
    }

    // Exit crop editing mode automatically when starting
    if (crop.editing) {
      setCrop((prev) => ({ ...prev, editing: false }));
    }

    if (!countdownEnabled) {
      void beginMediaRecording();
      return;
    }

    setRecordingStatus('countdown');
    setCountdownValue(3);
    let current = 3;
    countdownTimerRef.current = window.setInterval(() => {
      current -= 1;
      if (current <= 0) {
        if (countdownTimerRef.current) {
          clearInterval(countdownTimerRef.current);
          countdownTimerRef.current = null;
        }
        void beginMediaRecording();
      } else {
        setCountdownValue(current);
      }
    }, 1000);
  }, [
    recordingStatus,
    hasScreen,
    hasCamera,
    camera.enabled,
    crop.editing,
    countdownEnabled,
    beginMediaRecording,
    pushNotice,
  ]);

  const handlePauseResume = useCallback(() => {
    const rec = mediaRecorderRef.current;
    if (!rec) return;

    if (rec.state === 'recording') {
      rec.pause();
      setRecordingStatus('paused');
    } else if (rec.state === 'paused') {
      lastTickRef.current = performance.now();
      rec.resume();
      setRecordingStatus('recording');
    }
  }, []);

  const handleStopRecording = useCallback(() => {
    if (recordingStatus === 'countdown' && countdownTimerRef.current) {
      clearInterval(countdownTimerRef.current);
      countdownTimerRef.current = null;
      setRecordingStatus('idle');
      return;
    }

    const rec = mediaRecorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    }
  }, [recordingStatus]);

  const handleUpdateTake = useCallback(
    (id: string, patch: Partial<Pick<RecordedTake, 'subtitles' | 'subtitleStyle'>>) => {
      setTakes((prev) => prev.map((t) => (t.id === id ? { ...t, ...patch } : t)));
    },
    []
  );

  const handleDeleteTake = useCallback(
    (id: string) => {
      setTakes((prev) => {
        const target = prev.find((t) => t.id === id);
        if (target) URL.revokeObjectURL(target.url);
        return prev.filter((t) => t.id !== id);
      });
      if (activePreviewTakeId === id) {
        setActivePreviewTakeId(null);
      }
    },
    [activePreviewTakeId]
  );

  return (
    <div className="min-h-screen lg:h-screen flex flex-col bg-[#0B0D11] text-[#F1F5F9] overflow-x-hidden">
      {/* Hidden offscreen video elements driving the Canvas2D compositor */}
      <video ref={screenVideoRef} muted playsInline autoPlay className="hidden" />
      <video ref={cameraVideoRef} muted playsInline autoPlay className="hidden" />

      {/* Top Studio Bar (3-zone contract) */}
      <header className="h-14 shrink-0 px-4 sm:px-6 border-b border-white/[0.08] bg-[#0E1116] flex items-center justify-between gap-4 sm:gap-8">
        {/* Zone 1: Brand Wordmark */}
        <div className="text-base sm:text-lg font-bold font-display tracking-tight text-white whitespace-nowrap shrink-0">
          Captura Estudio
        </div>

        {/* Zone 2: Clean Inline Source Summary */}
        <div className="hidden md:flex items-center gap-3 text-xs text-slate-400 whitespace-nowrap">
          <span className={hasScreen ? 'text-slate-200' : 'text-slate-500'}>
            {hasScreen ? 'Pantalla activa' : 'Sin pantalla'}
          </span>
          <span aria-hidden="true">·</span>
          <span className={hasCamera && camera.enabled ? 'text-slate-200' : 'text-slate-500'}>
            {hasCamera && camera.enabled ? 'Cámara activa' : 'Sin cámara'}
          </span>
          <span aria-hidden="true">·</span>
          <span className={audio.micEnabled || hasSystemAudio ? 'text-slate-200' : 'text-slate-500'}>
            {audio.micEnabled && hasSystemAudio
              ? 'Mic + Sistema'
              : audio.micEnabled
                ? 'Solo micrófono'
                : hasSystemAudio
                  ? 'Solo sistema'
                  : 'Sin audio'}
          </span>
        </div>

        {/* Zone 3: Recording Timer & Primary Controls */}
        <div className="flex items-center gap-2.5 shrink-0">
          {(recordingStatus === 'recording' || recordingStatus === 'paused') && (
            <div className="flex items-center gap-2 px-2.5 py-1 rounded-md bg-rose-500/10 border border-rose-500/30">
              <span
                className={`w-2 h-2 rounded-full ${
                  recordingStatus === 'recording'
                    ? 'bg-rose-500 animate-pulse'
                    : 'bg-amber-400'
                }`}
              />
              <span className="text-xs font-mono-tabular font-semibold text-rose-200 whitespace-nowrap">
                {recordingStatus === 'paused' ? 'PAUSA ' : ''}
                {formatDuration(elapsedSec)}
              </span>
            </div>
          )}

          {recordingStatus === 'idle' ? (
            <button
              type="button"
              onClick={handleStartRecording}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <span className="w-2.5 h-2.5 rounded-full bg-white" />
              <span>Iniciar grabación</span>
            </button>
          ) : (
            <div className="flex items-center gap-2">
              {recordingStatus !== 'countdown' && (
                <button
                  type="button"
                  onClick={handlePauseResume}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] border border-white/10 text-slate-100 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  {recordingStatus === 'paused' ? (
                    <>
                      <Play className="w-3.5 h-3.5 text-emerald-400" />
                      <span>Reanudar</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5 text-amber-300" />
                      <span>Pausar</span>
                    </>
                  )}
                </button>
              )}

              <button
                type="button"
                onClick={handleStopRecording}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-rose-600 hover:bg-rose-500 text-white text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>{recordingStatus === 'countdown' ? 'Cancelar' : 'Detener'}</span>
              </button>
            </div>
          )}
        </div>
      </header>

      {/* Friendly Dismissible Permission / Capability Notices */}
      {notices.length > 0 && (
        <div className="px-4 sm:px-6 pt-3 space-y-2 shrink-0">
          {notices.map((n) => (
            <div
              key={n.id}
              className={`flex items-start justify-between gap-3 px-4 py-2.5 rounded-lg border text-xs ${
                n.type === 'error'
                  ? 'bg-rose-500/10 border-rose-500/30 text-rose-200'
                  : n.type === 'warning'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-sky-500/10 border-sky-500/30 text-sky-200'
              }`}
            >
              <div className="flex items-start gap-2.5">
                {n.type === 'info' ? (
                  <Info className="w-4 h-4 shrink-0 mt-0.5 text-sky-400" />
                ) : (
                  <AlertTriangle
                    className={`w-4 h-4 shrink-0 mt-0.5 ${
                      n.type === 'error' ? 'text-rose-400' : 'text-amber-400'
                    }`}
                  />
                )}
                <div>
                  <span className="font-semibold mr-1.5">{n.title}:</span>
                  <span className="opacity-90">{n.message}</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => dismissNotice(n.id)}
                aria-label="Cerrar aviso"
                className="p-0.5 rounded hover:bg-white/10 transition-colors cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Main Two-Zone Workspace */}
      <main className="flex-1 min-h-0 p-4 sm:p-5 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_360px] xl:grid-cols-[minmax(0,1fr)_380px] gap-4 sm:gap-5">
        {/* Left / Center Zone: Interactive Canvas Preview + Quick Source Bar */}
        <div className="flex flex-col min-h-[420px] lg:min-h-0 gap-3">
          <div className="flex-1 min-h-0">
            <CanvasStage
              canvasRef={canvasRef}
              screenVideoRef={screenVideoRef}
              cameraVideoRef={cameraVideoRef}
              hasScreen={hasScreen}
              hasCamera={hasCamera}
              screenDimensions={screenDimensions}
              canvasDimensions={canvasDimensions}
              fps={fps}
              camera={camera}
              onCameraChange={setCamera}
              crop={crop}
              onCropChange={setCrop}
              recordingStatus={recordingStatus}
              countdownValue={countdownValue}
              elapsedSec={elapsedSec}
              activeTab={activeTab}
              subtitleStyle={subtitleStyle}
              onSubtitleStyleChange={setSubtitleStyle}
              subtitleCues={subtitleCues}
              liveInterimSubtitle={liveInterimSubtitle}
              onStartScreen={startScreenShare}
              onStartCamera={() => void toggleCamera(true)}
            />
          </div>

          {/* Quick Action Bar Below Stage */}
          <div className="shrink-0 flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-[#12151B] border border-white/[0.08]">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={hasScreen ? stopScreenShare : startScreenShare}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  hasScreen
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-200 hover:bg-sky-500/25'
                    : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/[0.1]'
                }`}
              >
                {hasScreen ? <MonitorOff className="w-3.5 h-3.5" /> : <Monitor className="w-3.5 h-3.5" />}
                <span>{hasScreen ? 'Detener pantalla' : 'Pantalla'}</span>
              </button>

              <button
                type="button"
                disabled={!hasScreen}
                onClick={() =>
                  setCrop((prev) => ({
                    ...prev,
                    editing: !prev.editing,
                  }))
                }
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                  crop.editing || crop.enabled
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                    : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/[0.1]'
                }`}
              >
                <Crop className="w-3.5 h-3.5" />
                <span>{crop.editing ? 'Finalizar recorte' : 'Recortar área'}</span>
              </button>

              <button
                type="button"
                onClick={() => void toggleCamera(!(hasCamera && camera.enabled))}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  hasCamera && camera.enabled
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-200 hover:bg-sky-500/25'
                    : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/[0.1]'
                }`}
              >
                {hasCamera && camera.enabled ? (
                  <Camera className="w-3.5 h-3.5" />
                ) : (
                  <CameraOff className="w-3.5 h-3.5" />
                )}
                <span>{hasCamera && camera.enabled ? 'Cámara activa' : 'Cámara'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  if (!audio.micEnabled) {
                    void toggleMic(true);
                  } else {
                    setAudio((prev) => ({ ...prev, micMuted: !prev.micMuted }));
                  }
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  audio.micEnabled && !audio.micMuted
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                    : audio.micEnabled && audio.micMuted
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                      : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/[0.1]'
                }`}
              >
                {audio.micEnabled && !audio.micMuted ? (
                  <Mic className="w-3.5 h-3.5" />
                ) : (
                  <MicOff className="w-3.5 h-3.5" />
                )}
                <span>
                  {!audio.micEnabled
                    ? 'Micrófono'
                    : audio.micMuted
                      ? 'Mic silenciado'
                      : 'Mic activo'}
                </span>
              </button>

              {hasSystemAudio && (
                <button
                  type="button"
                  onClick={() =>
                    setAudio((prev) => ({ ...prev, systemMuted: !prev.systemMuted }))
                  }
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                    !audio.systemMuted
                      ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                      : 'bg-rose-500/15 border-rose-500/40 text-rose-200'
                  }`}
                >
                  {audio.systemMuted ? (
                    <VolumeX className="w-3.5 h-3.5" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5" />
                  )}
                  <span>{audio.systemMuted ? 'Sistema silenciado' : 'Sistema activo'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  setSubtitleStyle((prev) => ({ ...prev, enabled: !prev.enabled }));
                  setActiveTab('subtitles');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  subtitleStyle.enabled
                    ? 'bg-sky-500/15 border-sky-400/50 text-sky-200'
                    : 'bg-white/[0.05] border-white/10 text-slate-300 hover:bg-white/[0.1]'
                }`}
              >
                <Subtitles className="w-3.5 h-3.5" />
                <span>{subtitleStyle.enabled ? 'Dictado activo' : 'Subtítulos'}</span>
              </button>
            </div>

            <div className="text-xs font-mono-tabular text-slate-400 whitespace-nowrap">
              Salida .{outputFormat.toUpperCase()}
            </div>
          </div>
        </div>

        {/* Right Zone: Sources, Masks, Audio & Export Panel */}
        <div className="min-h-0 h-[560px] lg:h-full">
          <StudioSidebar
            activeTab={activeTab}
            onTabChange={setActiveTab}
            hasScreen={hasScreen}
            hasSystemAudio={hasSystemAudio}
            screenDimensions={screenDimensions}
            onStartScreen={startScreenShare}
            onStopScreen={stopScreenShare}
            crop={crop}
            onCropChange={setCrop}
            resolution={resolution}
            onResolutionChange={setResolution}
            fps={fps}
            onFpsChange={setFps}
            videoDevices={videoDevices}
            hasCamera={hasCamera}
            camera={camera}
            onCameraChange={setCamera}
            onToggleCamera={(enable, devId) => void toggleCamera(enable, devId)}
            onRefreshDevices={() => void refreshDevices()}
            audioDevices={audioDevices}
            audio={audio}
            audioLevels={audioLevels}
            onAudioChange={setAudio}
            onToggleMic={(enable, devId) => void toggleMic(enable, devId)}
            outputFormat={outputFormat}
            onOutputFormatChange={setOutputFormat}
            formatMatrix={formatMatrix}
            countdownEnabled={countdownEnabled}
            onCountdownToggle={setCountdownEnabled}
            takes={takes}
            onOpenTake={(t) => setActivePreviewTakeId(t.id)}
            onDeleteTake={handleDeleteTake}
            recordingStatus={recordingStatus}
            subtitleStyle={subtitleStyle}
            onSubtitleStyleChange={setSubtitleStyle}
          />
        </div>
      </main>

      {/* Post-Recording Video Preview, Subtitle Editor & Burn-In Export Modal */}
      <RecordingPreviewModal
        take={activePreviewTake}
        formatMatrix={formatMatrix}
        onUpdateTake={handleUpdateTake}
        onClose={() => setActivePreviewTakeId(null)}
      />
    </div>
  );
}
