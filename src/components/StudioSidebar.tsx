import React from 'react';
import {
  Camera,
  Crop,
  Download,
  Film,
  FlipHorizontal2,
  Mic,
  MicOff,
  Monitor,
  MonitorOff,
  Play,
  RefreshCw,
  Sliders,
  Trash2,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AudioConfig,
  AudioLevels,
  CameraAspectRatio,
  CameraConfig,
  CameraMaskShape,
  CropRegion,
  FormatSupportInfo,
  OutputFormat,
  RecordedTake,
  RecordingStatus,
  ResolutionPreset,
  SidebarTab,
  SubtitleStyle,
} from '../types/studio';
import { formatBytes, formatDuration } from '../utils/mediaFormats';
import { isSpeechRecognitionSupported } from '../utils/speechTranscription';
import { SubtitleStyleControls } from './SubtitleStyleControls';

interface StudioSidebarProps {
  activeTab: SidebarTab;
  onTabChange: (tab: SidebarTab) => void;
  // Screen
  hasScreen: boolean;
  hasSystemAudio: boolean;
  screenDimensions: { width: number; height: number };
  onStartScreen: () => void;
  onStopScreen: () => void;
  // Crop
  crop: CropRegion;
  onCropChange: (updater: (prev: CropRegion) => CropRegion) => void;
  // Canvas settings
  resolution: ResolutionPreset;
  onResolutionChange: (res: ResolutionPreset) => void;
  fps: 30 | 60;
  onFpsChange: (fps: 30 | 60) => void;
  // Camera
  videoDevices: MediaDeviceInfo[];
  hasCamera: boolean;
  camera: CameraConfig;
  onCameraChange: (updater: (prev: CameraConfig) => CameraConfig) => void;
  onToggleCamera: (enable: boolean, deviceId?: string) => void;
  onRefreshDevices: () => void;
  // Audio
  audioDevices: MediaDeviceInfo[];
  audio: AudioConfig;
  audioLevels: AudioLevels;
  onAudioChange: (updater: (prev: AudioConfig) => AudioConfig) => void;
  onToggleMic: (enable: boolean, deviceId?: string) => void;
  // Export & takes
  outputFormat: OutputFormat;
  onOutputFormatChange: (fmt: OutputFormat) => void;
  formatMatrix: Record<OutputFormat, FormatSupportInfo>;
  countdownEnabled: boolean;
  onCountdownToggle: (val: boolean) => void;
  takes: RecordedTake[];
  onOpenTake: (take: RecordedTake) => void;
  onDeleteTake: (id: string) => void;
  recordingStatus: RecordingStatus;
  // Subtitles
  subtitleStyle: SubtitleStyle;
  onSubtitleStyleChange: (updater: (prev: SubtitleStyle) => SubtitleStyle) => void;
}

const BORDER_COLORS = ['#FFFFFF', '#38BDF8', '#F43F5E', '#10B981', '#F59E0B', '#0B0D11'];

export const StudioSidebar: React.FC<StudioSidebarProps> = ({
  activeTab,
  onTabChange,
  hasScreen,
  hasSystemAudio,
  screenDimensions,
  onStartScreen,
  onStopScreen,
  crop,
  onCropChange,
  resolution,
  onResolutionChange,
  fps,
  onFpsChange,
  videoDevices,
  hasCamera,
  camera,
  onCameraChange,
  onToggleCamera,
  onRefreshDevices,
  audioDevices,
  audio,
  audioLevels,
  onAudioChange,
  onToggleMic,
  outputFormat,
  onOutputFormatChange,
  formatMatrix,
  countdownEnabled,
  onCountdownToggle,
  takes,
  onOpenTake,
  onDeleteTake,
  recordingStatus,
  subtitleStyle,
  onSubtitleStyleChange,
}) => {
  const isRecordingOrPaused = recordingStatus === 'recording' || recordingStatus === 'paused';
  const speechSupported = isSpeechRecognitionSupported();

  const sw = screenDimensions.width || 1920;
  const sh = screenDimensions.height || 1080;
  const cropPx = {
    x: Math.round(crop.x * sw),
    y: Math.round(crop.y * sh),
    w: Math.round(crop.width * sw),
    h: Math.round(crop.height * sh),
  };

  const updateCropPixel = (field: 'x' | 'y' | 'w' | 'h', rawValue: number) => {
    const val = Number.isFinite(rawValue) ? Math.max(0, rawValue) : 0;
    onCropChange((prev) => {
      let x = Math.round(prev.x * sw);
      let y = Math.round(prev.y * sh);
      let w = Math.round(prev.width * sw);
      let h = Math.round(prev.height * sh);

      if (field === 'x') x = Math.min(val, sw - 64);
      if (field === 'y') y = Math.min(val, sh - 64);
      if (field === 'w') w = Math.max(64, Math.min(val, sw - x));
      if (field === 'h') h = Math.max(64, Math.min(val, sh - y));

      if (x + w > sw) w = sw - x;
      if (y + h > sh) h = sh - y;

      return {
        ...prev,
        enabled: true,
        x: x / sw,
        y: y / sh,
        width: w / sw,
        height: h / sh,
      };
    });
  };

  const tabs: Array<{ id: SidebarTab; label: string; badge?: number }> = [
    { id: 'sources', label: 'Fuentes' },
    { id: 'camera', label: 'Cámara' },
    { id: 'audio', label: 'Audio' },
    { id: 'subtitles', label: 'Subtít.' },
    { id: 'export', label: 'Exportar', badge: takes.length > 0 ? takes.length : undefined },
  ];

  return (
    <aside className="flex flex-col h-full bg-[#12151B] border border-white/[0.08] rounded-xl overflow-hidden">
      {/* Segmented Navigation Tabs */}
      <div className="p-2 border-b border-white/[0.08] bg-[#0F1217]">
        <div className="grid grid-cols-5 gap-1 p-1 rounded-lg bg-[#090B0E]">
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onTabChange(tab.id)}
                className={`px-2 py-2 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap flex items-center justify-center gap-1.5 ${
                  active
                    ? 'bg-[#1D222C] text-white shadow-sm'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <span>{tab.label}</span>
                {tab.badge !== undefined && (
                  <span className="font-mono-tabular text-[11px] text-sky-400">
                    ({tab.badge})
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Scrollable Panel Content */}
      <div className="flex-1 overflow-y-auto studio-scroll p-4 space-y-6">
        {/* TAB 1: FUENTES */}
        {activeTab === 'sources' && (
          <>
            {/* Screen Capture Section */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Pantalla o ventana</h3>
                <span className="text-xs font-mono-tabular text-slate-400">
                  {hasScreen ? `${sw}×${sh}` : 'Inactiva'}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={onStartScreen}
                  className="flex-1 inline-flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#071018] font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Monitor className="w-4 h-4" />
                  {hasScreen ? 'Cambiar fuente' : 'Compartir pantalla'}
                </button>
                {hasScreen && (
                  <button
                    type="button"
                    onClick={onStopScreen}
                    title="Detener captura de pantalla"
                    className="inline-flex items-center justify-center px-3 py-2.5 rounded-lg bg-white/[0.06] hover:bg-rose-500/20 hover:text-rose-300 border border-white/10 text-slate-300 text-xs transition-colors cursor-pointer"
                  >
                    <MonitorOff className="w-4 h-4" />
                  </button>
                )}
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                {hasScreen
                  ? hasSystemAudio
                    ? 'Audio del sistema/pestaña capturado y listo en el mezclador.'
                    : 'Sin pista de audio del sistema. Para capturarla, marca "Compartir audio" en el diálogo del navegador.'
                  : 'Selecciona pantalla completa, ventana de aplicación o pestaña del navegador.'}
              </p>
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* Custom Crop Region Section */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Área personalizada (recorte)</h3>
                <button
                  type="button"
                  role="switch"
                  aria-checked={crop.enabled}
                  disabled={!hasScreen}
                  onClick={() =>
                    onCropChange((prev) => ({
                      ...prev,
                      enabled: !prev.enabled,
                      editing: !prev.enabled ? prev.editing : false,
                    }))
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                    crop.enabled ? 'bg-sky-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      crop.enabled ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={!hasScreen}
                  onClick={() =>
                    onCropChange((prev) => ({
                      ...prev,
                      editing: !prev.editing,
                    }))
                  }
                  className={`flex-1 inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed ${
                    crop.editing
                      ? 'bg-sky-500/20 border-sky-400 text-sky-200'
                      : 'bg-white/[0.05] hover:bg-white/[0.09] border-white/10 text-slate-200'
                  }`}
                >
                  <Crop className="w-3.5 h-3.5" />
                  {crop.editing ? 'Editando área en lienzo...' : 'Seleccionar área en lienzo'}
                </button>
              </div>

              {/* Numeric X, Y, Width, Height Coordinates */}
              <div className="grid grid-cols-2 gap-2.5 pt-1">
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Posición X (px)</span>
                  <input
                    type="number"
                    disabled={!hasScreen}
                    value={cropPx.x}
                    min={0}
                    max={sw - 64}
                    onChange={(e) => updateCropPixel('x', Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0D11] border border-white/10 text-xs font-mono-tabular text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-40"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Posición Y (px)</span>
                  <input
                    type="number"
                    disabled={!hasScreen}
                    value={cropPx.y}
                    min={0}
                    max={sh - 64}
                    onChange={(e) => updateCropPixel('y', Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0D11] border border-white/10 text-xs font-mono-tabular text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-40"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Ancho (px)</span>
                  <input
                    type="number"
                    disabled={!hasScreen}
                    value={cropPx.w}
                    min={64}
                    max={sw - cropPx.x}
                    onChange={(e) => updateCropPixel('w', Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0D11] border border-white/10 text-xs font-mono-tabular text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-40"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-slate-400 block">Alto (px)</span>
                  <input
                    type="number"
                    disabled={!hasScreen}
                    value={cropPx.h}
                    min={64}
                    max={sh - cropPx.y}
                    onChange={(e) => updateCropPixel('h', Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 rounded-md bg-[#0B0D11] border border-white/10 text-xs font-mono-tabular text-slate-100 focus:border-sky-400 focus:outline-none disabled:opacity-40"
                  />
                </label>
              </div>
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* Canvas Resolution & FPS */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Calidad del lienzo</h3>
                {isRecordingOrPaused && (
                  <span className="text-[11px] text-amber-400">Bloqueado al grabar</span>
                )}
              </div>

              <div className="space-y-2">
                <span className="text-xs text-slate-400 block">Resolución de salida</span>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: '1080p', label: '1080p' },
                      { id: '720p', label: '720p' },
                      { id: 'source', label: 'Nativa' },
                    ] as const
                  ).map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() => onResolutionChange(item.id)}
                      className={`py-2 px-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                        resolution === item.id
                          ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                          : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-2">
                <span className="text-xs text-slate-400 block">Frecuencia de cuadros (FPS)</span>
                <div className="grid grid-cols-2 gap-1.5">
                  {([30, 60] as const).map((rate) => (
                    <button
                      key={rate}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() => onFpsChange(rate)}
                      className={`py-2 px-3 rounded-lg text-xs font-mono-tabular font-medium border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                        fps === rate
                          ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                          : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      {rate} FPS
                    </button>
                  ))}
                </div>
              </div>
            </section>
          </>
        )}

        {/* TAB 2: CÁMARA Y MÁSCARAS */}
        {activeTab === 'camera' && (
          <>
            {/* Camera Device & Enable */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Cámara web</h3>
                <button
                  type="button"
                  role="switch"
                  aria-checked={hasCamera && camera.enabled}
                  onClick={() => onToggleCamera(!(hasCamera && camera.enabled))}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    hasCamera && camera.enabled ? 'bg-sky-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      hasCamera && camera.enabled ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={camera.deviceId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    onCameraChange((prev) => ({ ...prev, deviceId: nextId }));
                    if (hasCamera && camera.enabled) {
                      onToggleCamera(true, nextId);
                    }
                  }}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-100 focus:border-sky-400 focus:outline-none truncate"
                >
                  {videoDevices.length === 0 ? (
                    <option value="">Sin cámaras detectadas</option>
                  ) : (
                    videoDevices.map((dev, idx) => (
                      <option key={dev.deviceId || idx} value={dev.deviceId}>
                        {dev.label || `Cámara ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={onRefreshDevices}
                  title="Actualizar lista de dispositivos"
                  className="p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-300 transition-colors cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>

              {!hasCamera && (
                <button
                  type="button"
                  onClick={() => onToggleCamera(true)}
                  className="w-full inline-flex items-center justify-center gap-2 px-3 py-2 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#071018] font-semibold text-xs transition-colors cursor-pointer whitespace-nowrap"
                >
                  <Camera className="w-4 h-4" />
                  Activar cámara
                </button>
              )}
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* Mask Selector */}
            <section className="space-y-3.5">
              <h3 className="text-sm font-semibold text-slate-100">Máscara de recorte</h3>
              <div className="grid grid-cols-4 gap-1.5">
                {(
                  [
                    { id: 'circle', label: 'Círculo' },
                    { id: 'rounded', label: 'Rect' },
                    { id: 'polygon', label: 'Polígono' },
                    { id: 'star', label: 'Estrella' },
                  ] as Array<{ id: CameraMaskShape; label: string }>
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => onCameraChange((prev) => ({ ...prev, shape: m.id }))}
                    className={`py-2 px-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap flex flex-col items-center gap-1 ${
                      camera.shape === m.id
                        ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                        : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <MaskPreviewIcon shape={m.id} />
                    <span>{m.label}</span>
                  </button>
                ))}
              </div>

              {/* Shape-specific controls */}
              {camera.shape === 'rounded' && (
                <div className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <div className="flex justify-between text-xs">
                      <span className="text-slate-400">Proporción</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {(['1:1', '4:3', '16:9'] as CameraAspectRatio[]).map((ratio) => (
                        <button
                          key={ratio}
                          type="button"
                          onClick={() =>
                            onCameraChange((prev) => ({ ...prev, aspectRatio: ratio }))
                          }
                          className={`py-1.5 rounded-md text-xs font-mono-tabular border transition-colors cursor-pointer ${
                            camera.aspectRatio === ratio
                              ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                              : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {ratio}
                        </button>
                      ))}
                    </div>
                  </div>

                  <SliderControl
                    label="Redondez de esquinas"
                    valueText={`${camera.borderRadius}%`}
                    min={0}
                    max={50}
                    value={camera.borderRadius}
                    onChange={(val) =>
                      onCameraChange((prev) => ({ ...prev, borderRadius: val }))
                    }
                  />
                </div>
              )}

              {(camera.shape === 'polygon' || camera.shape === 'star') && (
                <div className="space-y-3 pt-1">
                  {camera.shape === 'polygon' && (
                    <div className="grid grid-cols-4 gap-1.5">
                      {[
                        { sides: 3, label: 'Triáng.' },
                        { sides: 5, label: 'Pentág.' },
                        { sides: 6, label: 'Hexág.' },
                        { sides: 8, label: 'Octág.' },
                      ].map((preset) => (
                        <button
                          key={preset.sides}
                          type="button"
                          onClick={() =>
                            onCameraChange((prev) => ({ ...prev, sides: preset.sides }))
                          }
                          className={`py-1.5 rounded-md text-[11px] font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                            camera.sides === preset.sides
                              ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                              : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                          }`}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>
                  )}

                  <SliderControl
                    label={camera.shape === 'star' ? 'Puntas de estrella' : 'Número de lados'}
                    valueText={`${camera.sides}`}
                    min={3}
                    max={10}
                    value={camera.sides}
                    onChange={(val) => onCameraChange((prev) => ({ ...prev, sides: val }))}
                  />

                  <SliderControl
                    label="Rotación"
                    valueText={`${camera.rotation}°`}
                    min={0}
                    max={360}
                    value={camera.rotation}
                    onChange={(val) => onCameraChange((prev) => ({ ...prev, rotation: val }))}
                  />
                </div>
              )}
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* Size, Opacity, Mirror, Border, Position */}
            <section className="space-y-4">
              <h3 className="text-sm font-semibold text-slate-100">Apariencia y posición</h3>

              <SliderControl
                label="Tamaño en lienzo"
                valueText={`${camera.sizePct}%`}
                min={10}
                max={65}
                value={camera.sizePct}
                onChange={(val) => onCameraChange((prev) => ({ ...prev, sizePct: val }))}
              />

              <SliderControl
                label="Opacidad"
                valueText={`${camera.opacity}%`}
                min={0}
                max={100}
                value={camera.opacity}
                onChange={(val) => onCameraChange((prev) => ({ ...prev, opacity: val }))}
              />

              {/* Quick Corner Snap Presets */}
              <div className="space-y-1.5">
                <span className="text-xs text-slate-400 block">Anclaje rápido</span>
                <div className="grid grid-cols-4 gap-1.5">
                  {[
                    { label: 'Sup. Izq', x: 0.14, y: 0.18 },
                    { label: 'Sup. Der', x: 0.86, y: 0.18 },
                    { label: 'Inf. Izq', x: 0.14, y: 0.82 },
                    { label: 'Inf. Der', x: 0.86, y: 0.82 },
                  ].map((pos) => (
                    <button
                      key={pos.label}
                      type="button"
                      onClick={() =>
                        onCameraChange((prev) => ({ ...prev, x: pos.x, y: pos.y }))
                      }
                      className="py-1.5 px-1 rounded-md bg-[#0B0D11] hover:bg-white/[0.08] border border-white/10 text-[11px] text-slate-300 transition-colors cursor-pointer whitespace-nowrap"
                    >
                      {pos.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Mirror Toggle */}
              <div className="flex items-center justify-between pt-1">
                <span className="text-xs text-slate-200 flex items-center gap-2">
                  <FlipHorizontal2 className="w-3.5 h-3.5 text-slate-400" />
                  Espejo horizontal
                </span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={camera.mirrored}
                  onClick={() =>
                    onCameraChange((prev) => ({ ...prev, mirrored: !prev.mirrored }))
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    camera.mirrored ? 'bg-sky-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      camera.mirrored ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              {/* Border Toggle & Controls */}
              <div className="space-y-3 pt-1">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-slate-200 flex items-center gap-2">
                    <Sliders className="w-3.5 h-3.5 text-slate-400" />
                    Borde en máscara
                  </span>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={camera.borderEnabled}
                    onClick={() =>
                      onCameraChange((prev) => ({
                        ...prev,
                        borderEnabled: !prev.borderEnabled,
                      }))
                    }
                    className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                      camera.borderEnabled ? 'bg-sky-500' : 'bg-white/15'
                    }`}
                  >
                    <span
                      className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                        camera.borderEnabled ? 'translate-x-4.5' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                {camera.borderEnabled && (
                  <div className="space-y-2.5 pl-1">
                    <div className="flex items-center gap-2">
                      {BORDER_COLORS.map((color) => (
                        <button
                          key={color}
                          type="button"
                          aria-label={`Color de borde ${color}`}
                          onClick={() =>
                            onCameraChange((prev) => ({ ...prev, borderColor: color }))
                          }
                          className={`w-6 h-6 rounded-full border transition-transform cursor-pointer ${
                            camera.borderColor === color
                              ? 'scale-110 ring-2 ring-sky-400 ring-offset-2 ring-offset-[#12151B]'
                              : 'border-white/20'
                          }`}
                          style={{ backgroundColor: color }}
                        />
                      ))}
                    </div>
                    <SliderControl
                      label="Grosor del borde"
                      valueText={`${camera.borderWidth} px`}
                      min={1}
                      max={14}
                      value={camera.borderWidth}
                      onChange={(val) =>
                        onCameraChange((prev) => ({ ...prev, borderWidth: val }))
                      }
                    />
                  </div>
                )}
              </div>
            </section>
          </>
        )}

        {/* TAB 3: AUDIO MIXER */}
        {activeTab === 'audio' && (
          <>
            {/* Microphone Channel */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Micrófono</h3>
                <button
                  type="button"
                  role="switch"
                  aria-checked={audio.micEnabled}
                  onClick={() => onToggleMic(!audio.micEnabled)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    audio.micEnabled ? 'bg-sky-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      audio.micEnabled ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={audio.micDeviceId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    onAudioChange((prev) => ({ ...prev, micDeviceId: nextId }));
                    if (audio.micEnabled) {
                      onToggleMic(true, nextId);
                    }
                  }}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-100 focus:border-sky-400 focus:outline-none truncate"
                >
                  {audioDevices.length === 0 ? (
                    <option value="">Sin micrófonos detectados</option>
                  ) : (
                    audioDevices.map((dev, idx) => (
                      <option key={dev.deviceId || idx} value={dev.deviceId}>
                        {dev.label || `Micrófono ${idx + 1}`}
                      </option>
                    ))
                  )}
                </select>
                <button
                  type="button"
                  onClick={onRefreshDevices}
                  title="Actualizar micrófonos"
                  className="p-2 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-slate-300 transition-colors cursor-pointer shrink-0"
                >
                  <RefreshCw className="w-4 h-4" />
                </button>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={!audio.micEnabled}
                  onClick={() =>
                    onAudioChange((prev) => ({ ...prev, micMuted: !prev.micMuted }))
                  }
                  aria-label={audio.micMuted ? 'Activar micrófono' : 'Silenciar micrófono'}
                  className={`p-2 rounded-lg border transition-colors cursor-pointer disabled:opacity-40 ${
                    audio.micMuted
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      : 'bg-white/[0.05] border-white/10 text-slate-200 hover:bg-white/[0.1]'
                  }`}
                >
                  {audio.micMuted ? (
                    <MicOff className="w-4 h-4" />
                  ) : (
                    <Mic className="w-4 h-4 text-sky-400" />
                  )}
                </button>
                <div className="flex-1 space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Ganancia</span>
                    <span className="font-mono-tabular text-slate-200">
                      {Math.round(audio.micVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={Math.round(audio.micVolume * 100)}
                    disabled={!audio.micEnabled}
                    onChange={(e) =>
                      onAudioChange((prev) => ({
                        ...prev,
                        micVolume: Number(e.target.value) / 100,
                      }))
                    }
                    className="w-full studio-slider disabled:opacity-40"
                  />
                </div>
              </div>

              <AudioMeterBar
                level={audio.micEnabled && !audio.micMuted ? audioLevels.mic : 0}
                active={audio.micEnabled}
              />
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* System / Tab Audio Channel */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Audio del sistema / pestaña</h3>
                <span
                  className={`text-xs ${
                    hasSystemAudio ? 'text-emerald-400' : 'text-slate-500'
                  }`}
                >
                  {hasSystemAudio ? 'Activo' : 'Sin señal'}
                </span>
              </div>

              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={!hasSystemAudio}
                  onClick={() =>
                    onAudioChange((prev) => ({ ...prev, systemMuted: !prev.systemMuted }))
                  }
                  aria-label={
                    audio.systemMuted ? 'Activar audio del sistema' : 'Silenciar audio del sistema'
                  }
                  className={`p-2 rounded-lg border transition-colors cursor-pointer disabled:opacity-40 ${
                    audio.systemMuted
                      ? 'bg-rose-500/15 border-rose-500/40 text-rose-300'
                      : 'bg-white/[0.05] border-white/10 text-slate-200 hover:bg-white/[0.1]'
                  }`}
                >
                  {audio.systemMuted ? (
                    <VolumeX className="w-4 h-4" />
                  ) : (
                    <Volume2 className="w-4 h-4 text-sky-400" />
                  )}
                </button>
                <div className="flex-1 space-y-1">
                  <div className="flex justify-between text-xs">
                    <span className="text-slate-400">Volumen</span>
                    <span className="font-mono-tabular text-slate-200">
                      {Math.round(audio.systemVolume * 100)}%
                    </span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={150}
                    value={Math.round(audio.systemVolume * 100)}
                    disabled={!hasSystemAudio}
                    onChange={(e) =>
                      onAudioChange((prev) => ({
                        ...prev,
                        systemVolume: Number(e.target.value) / 100,
                      }))
                    }
                    className="w-full studio-slider disabled:opacity-40"
                  />
                </div>
              </div>

              <AudioMeterBar
                level={hasSystemAudio && !audio.systemMuted ? audioLevels.system : 0}
                active={hasSystemAudio}
              />

              {!hasSystemAudio && (
                <p className="text-xs text-slate-500 leading-relaxed">
                  Al compartir pantalla o pestaña, habilita la casilla de audio en el selector del navegador para mezclar música, videos o llamadas junto a tu voz.
                </p>
              )}
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* Master Output Meter */}
            <section className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-slate-300">Mezcla maestra grabada</h3>
                <span className="text-[11px] font-mono-tabular text-slate-400">
                  {audio.micEnabled || hasSystemAudio ? 'Estéreo 48 kHz' : 'Sin pistas de audio'}
                </span>
              </div>
              <AudioMeterBar
                level={audioLevels.master}
                active={audio.micEnabled || hasSystemAudio}
              />
            </section>
          </>
        )}

        {/* TAB 4: SUBTÍTULOS Y DICTADO */}
        {activeTab === 'subtitles' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Dictado automático</h3>
                <button
                  type="button"
                  role="switch"
                  aria-checked={subtitleStyle.enabled}
                  onClick={() =>
                    onSubtitleStyleChange((prev) => ({ ...prev, enabled: !prev.enabled }))
                  }
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    subtitleStyle.enabled ? 'bg-sky-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      subtitleStyle.enabled ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-1.5">
                <span className="text-xs text-slate-400 block">Motor en el navegador (sin API)</span>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      onSubtitleStyleChange((prev) => ({ ...prev, engine: 'webspeech' }))
                    }
                    className={`py-2 px-2 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      subtitleStyle.engine === 'webspeech'
                        ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                        : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Dictado en vivo
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onSubtitleStyleChange((prev) => ({ ...prev, engine: 'whisper' }))
                    }
                    className={`py-2 px-2 rounded-lg text-[11px] font-medium border transition-colors cursor-pointer ${
                      subtitleStyle.engine === 'whisper'
                        ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                        : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    Whisper local
                  </button>
                </div>
                <p className="text-[11px] text-slate-400 leading-relaxed">
                  {subtitleStyle.engine === 'webspeech'
                    ? speechSupported
                      ? 'Usa el reconocimiento de voz nativo de Chrome/Chromium en tiempo real durante la grabación.'
                      : 'Tu navegador no expone Web Speech API; al finalizar podrás generar subtítulos con Whisper local.'
                    : 'Descarga y ejecuta el modelo Whisper directamente en tu navegador al terminar la grabación.'}
                </p>
              </div>

              <label className="space-y-1 block">
                <span className="text-xs text-slate-400 block">Idioma de transcripción</span>
                <select
                  value={subtitleStyle.language}
                  onChange={(e) =>
                    onSubtitleStyleChange((prev) => ({ ...prev, language: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0B0D11] border border-white/10 text-xs text-slate-100 focus:border-sky-400 focus:outline-none"
                >
                  <option value="es-ES">Español (España)</option>
                  <option value="es-MX">Español (México)</option>
                  <option value="es-AR">Español (Argentina / LatAm)</option>
                  <option value="en-US">Inglés (Estados Unidos)</option>
                  <option value="pt-BR">Portugués (Brasil)</option>
                  <option value="fr-FR">Francés</option>
                </select>
              </label>

              <p className="text-[11px] text-sky-300/90 bg-sky-500/10 border border-sky-500/20 rounded-lg px-3 py-2 leading-relaxed">
                Vista previa no destructiva: podrás corregir tiempos y textos tras grabar; solo se incrustan al exportar.
              </p>
            </section>

            <div className="h-px bg-white/[0.07]" />

            <SubtitleStyleControls
              style={subtitleStyle}
              onChange={onSubtitleStyleChange}
            />
          </>
        )}

        {/* TAB 5: EXPORTAR & TOMAS */}
        {activeTab === 'export' && (
          <>
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Formato de salida</h3>
                {isRecordingOrPaused && (
                  <span className="text-[11px] text-amber-400">En curso</span>
                )}
              </div>

              <div className="grid grid-cols-3 gap-1.5">
                {(['webm', 'mp4', 'mkv'] as OutputFormat[]).map((fmt) => {
                  const info = formatMatrix[fmt];
                  const selected = outputFormat === fmt;
                  return (
                    <button
                      key={fmt}
                      type="button"
                      disabled={isRecordingOrPaused}
                      onClick={() => onOutputFormatChange(fmt)}
                      className={`py-2.5 px-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap disabled:opacity-45 disabled:cursor-not-allowed ${
                        selected
                          ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                          : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                      }`}
                    >
                      .{fmt.toUpperCase()}
                    </button>
                  );
                })}
              </div>

              <p className="text-xs text-slate-400 leading-relaxed">
                {formatMatrix[outputFormat].description}
              </p>

              {/* Countdown option */}
              <div className="flex items-center justify-between pt-2">
                <span className="text-xs text-slate-200">Cuenta regresiva (3s) antes de grabar</span>
                <button
                  type="button"
                  role="switch"
                  aria-checked={countdownEnabled}
                  onClick={() => onCountdownToggle(!countdownEnabled)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer ${
                    countdownEnabled ? 'bg-sky-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      countdownEnabled ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
              </div>
            </section>

            <div className="h-px bg-white/[0.07]" />

            {/* Session Recorded Takes */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-slate-100">Grabaciones de la sesión</h3>
                <span className="text-xs font-mono-tabular text-slate-400">{takes.length}</span>
              </div>

              {takes.length === 0 ? (
                <div className="py-8 px-4 text-center rounded-lg border border-dashed border-white/10 bg-[#0B0D11]/50">
                  <Film className="w-6 h-6 text-slate-500 mx-auto mb-2" />
                  <p className="text-xs text-slate-400">
                    Tus videos aparecerán aquí al detener una grabación.
                  </p>
                </div>
              ) : (
                <div className="space-y-2">
                  {takes.map((take) => (
                    <div
                      key={take.id}
                      className="p-3 rounded-lg bg-[#0B0D11] border border-white/[0.08] flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-slate-100 truncate">
                          {take.name}
                        </div>
                        <div className="text-[11px] font-mono-tabular text-slate-400 mt-0.5 flex items-center gap-1.5">
                          <span>{formatDuration(take.durationSec)}</span>
                          <span aria-hidden="true">·</span>
                          <span>{formatBytes(take.blob.size)}</span>
                          <span aria-hidden="true">·</span>
                          <span className="uppercase">{take.recordedFormat}</span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onOpenTake(take)}
                          title="Previsualizar y exportar"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md bg-sky-500/15 hover:bg-sky-500/25 text-sky-300 text-xs font-medium transition-colors cursor-pointer"
                        >
                          <Play className="w-3 h-3" />
                          <span>Abrir</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenTake(take)}
                          title="Descargar"
                          className="p-1.5 rounded-md text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTake(take.id)}
                          title="Eliminar toma"
                          className="p-1.5 rounded-md text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </aside>
  );
};

interface SliderControlProps {
  label: string;
  valueText: string;
  min: number;
  max: number;
  value: number;
  onChange: (value: number) => void;
}

const SliderControl: React.FC<SliderControlProps> = ({
  label,
  valueText,
  min,
  max,
  value,
  onChange,
}) => (
  <div className="space-y-1.5">
    <div className="flex items-center justify-between text-xs">
      <span className="text-slate-400">{label}</span>
      <span className="font-mono-tabular text-slate-200">{valueText}</span>
    </div>
    <input
      type="range"
      min={min}
      max={max}
      value={value}
      onChange={(e) => onChange(Number(e.target.value))}
      className="w-full studio-slider"
    />
  </div>
);

const AudioMeterBar: React.FC<{ level: number; active: boolean }> = ({ level, active }) => {
  const pct = Math.min(100, Math.max(0, Math.round(level * 100)));
  return (
    <div className="h-2 w-full rounded-full bg-[#090B0E] border border-white/[0.06] overflow-hidden">
      <div
        className={`h-full transition-[width] duration-75 ${
          !active
            ? 'bg-slate-700'
            : pct > 85
              ? 'bg-rose-500'
              : pct > 60
                ? 'bg-amber-400'
                : 'bg-emerald-400'
        }`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
};

const MaskPreviewIcon: React.FC<{ shape: CameraMaskShape }> = ({ shape }) => {
  if (shape === 'circle') {
    return (
      <svg className="w-4 h-4" viewBox="0 0 20 20" fill="none">
        <circle cx="10" cy="10" r="7" stroke="currentColor" strokeWidth="1.75" />
      </svg>
    );
  }
  if (shape === 'rounded') {
    return (
      <svg className="w-4 h-4" viewBox="0 0 20 20" fill="none">
        <rect x="3" y="4" width="14" height="12" rx="3" stroke="currentColor" strokeWidth="1.75" />
      </svg>
    );
  }
  if (shape === 'polygon') {
    return (
      <svg className="w-4 h-4" viewBox="0 0 20 20" fill="none">
        <polygon
          points="10,2.5 16.5,6.25 16.5,13.75 10,17.5 3.5,13.75 3.5,6.25"
          stroke="currentColor"
          strokeWidth="1.75"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg className="w-4 h-4" viewBox="0 0 20 20" fill="none">
      <polygon
        points="10,2.2 12.4,7 17.7,7.8 13.8,11.5 14.7,16.8 10,14.3 5.3,16.8 6.2,11.5 2.3,7.8 7.6,7"
        stroke="currentColor"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
    </svg>
  );
};
