import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Cpu,
  Download,
  FileText,
  Loader2,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  FormatSupportInfo,
  OutputFormat,
  RecordedTake,
  SubtitleCue,
  SubtitleStyle,
} from '../types/studio';
import {
  exportBurnedSubtitlesViaRecorder,
  formatBytes,
  formatDuration,
  transcodeBlobToMp4,
  triggerBlobDownload,
} from '../utils/mediaFormats';
import { transcribeBlobWithLocalWhisper } from '../utils/speechTranscription';
import { generateSrtContent, renderSubtitlesOnCanvas } from '../utils/subtitleRenderer';
import { SubtitleStyleControls } from './SubtitleStyleControls';

interface RecordingPreviewModalProps {
  take: RecordedTake | null;
  formatMatrix: Record<OutputFormat, FormatSupportInfo>;
  onUpdateTake: (id: string, patch: Partial<Pick<RecordedTake, 'subtitles' | 'subtitleStyle'>>) => void;
  onClose: () => void;
}

export const RecordingPreviewModal: React.FC<RecordingPreviewModalProps> = ({
  take,
  formatMatrix,
  onUpdateTake,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const previewOverlayRef = useRef<HTMLCanvasElement | null>(null);

  const [selectedFormat, setSelectedFormat] = useState<OutputFormat>('webm');
  const [editorTab, setEditorTab] = useState<'cues' | 'style'>('cues');
  const [cues, setCues] = useState<SubtitleCue[]>([]);
  const [style, setStyle] = useState<SubtitleStyle | null>(null);
  const [burnSubtitles, setBurnSubtitles] = useState(true);

  const [converting, setConverting] = useState(false);
  const [progress, setProgress] = useState(0);

  const [whisperBusy, setWhisperBusy] = useState(false);
  const [whisperPct, setWhisperPct] = useState(0);
  const [whisperMsg, setWhisperMsg] = useState('');

  const [statusNotice, setStatusNotice] = useState<{
    type: 'info' | 'warning' | 'success';
    text: string;
  } | null>(null);

  useEffect(() => {
    if (take) {
      setSelectedFormat(take.requestedFormat);
      setCues(take.subtitles);
      setStyle(take.subtitleStyle);
      setBurnSubtitles(take.subtitles.length > 0 || take.subtitleStyle.enabled);
      setConverting(false);
      setProgress(0);
      setWhisperBusy(false);
      setWhisperPct(0);
      setWhisperMsg('');
      setStatusNotice(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [take?.id]);

  // Persist edits back to the take
  useEffect(() => {
    if (take && style) {
      onUpdateTake(take.id, { subtitles: cues, subtitleStyle: style });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cues, style, take?.id, onUpdateTake]);

  // Live synchronized Canvas2D subtitle preview over the <video> player
  const liveRefs = useRef({ cues, style, burnSubtitles, take });
  liveRefs.current = { cues, style, burnSubtitles, take };

  useEffect(() => {
    if (!take) return;
    let rafId = 0;

    const renderLoop = () => {
      const vid = videoRef.current;
      const overlay = previewOverlayRef.current;
      const { cues: cList, style: cStyle, burnSubtitles: burn, take: tObj } = liveRefs.current;

      if (vid && overlay && cStyle && tObj) {
        if (overlay.width !== tObj.width || overlay.height !== tObj.height) {
          overlay.width = tObj.width;
          overlay.height = tObj.height;
        }
        const ctx = overlay.getContext('2d');
        if (ctx) {
          ctx.clearRect(0, 0, overlay.width, overlay.height);
          if (burn && cList.length > 0) {
            renderSubtitlesOnCanvas(
              ctx,
              overlay.width,
              overlay.height,
              vid.currentTime || 0,
              cList,
              cStyle
            );
          }
        }
      }
      rafId = requestAnimationFrame(renderLoop);
    };

    rafId = requestAnimationFrame(renderLoop);
    return () => cancelAnimationFrame(rafId);
  }, [take]);

  if (!take || !style) return null;

  const baseFilename = take.name.replace(/\s+/g, '-').toLowerCase();
  const shouldBurnIn = burnSubtitles && cues.length > 0;

  const handleRunLocalWhisper = async () => {
    if (whisperBusy) return;
    if (!take.hasAudio) {
      setStatusNotice({
        type: 'warning',
        text: 'Esta grabación no contiene pista de audio. Puedes añadir subtítulos manualmente con el botón "+ Añadir".',
      });
      return;
    }

    setWhisperBusy(true);
    setWhisperPct(5);
    setWhisperMsg('Preparando audio...');
    setStatusNotice(null);

    try {
      const generated = await transcribeBlobWithLocalWhisper(
        take.blob,
        style.language,
        (info) => {
          setWhisperPct(info.progressPct);
          setWhisperMsg(info.message);
        }
      );

      if (generated.length === 0) {
        setStatusNotice({
          type: 'warning',
          text: 'No se detectó voz clara en el audio. Puedes agregar subtítulos manualmente.',
        });
      } else {
        setCues(generated);
        setBurnSubtitles(true);
        setStatusNotice({
          type: 'success',
          text: `Se generaron ${generated.length} segmentos de subtítulos localmente con Whisper en tu navegador.`,
        });
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Error al ejecutar Whisper local.';
      setStatusNotice({
        type: 'warning',
        text: `No se pudo completar la transcripción local (${msg}). Puedes editar o añadir subtítulos manualmente.`,
      });
    } finally {
      setWhisperBusy(false);
    }
  };

  const handleAddCueAtCurrentTime = () => {
    const t = Number((videoRef.current?.currentTime ?? 0).toFixed(2));
    const newCue: SubtitleCue = {
      id: `cue-${Date.now()}`,
      startSec: t,
      endSec: Number(Math.min(Math.max(t + 2.5, 2.5), take.durationSec + 2).toFixed(2)),
      text: 'Nuevo subtítulo',
    };
    setCues((prev) => [...prev, newCue].sort((a, b) => a.startSec - b.startSec));
    setBurnSubtitles(true);
  };

  const handleUpdateCue = (id: string, patch: Partial<SubtitleCue>) => {
    setCues((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  };

  const handleDeleteCue = (id: string) => {
    setCues((prev) => prev.filter((c) => c.id !== id));
  };

  const handleJumpToCue = (sec: number) => {
    if (videoRef.current) {
      videoRef.current.currentTime = Math.max(0, sec);
    }
  };

  const handleDownloadSrt = () => {
    const srt = generateSrtContent(cues);
    const srtBlob = new Blob([srt], { type: 'text/plain;charset=utf-8' });
    triggerBlobDownload(srtBlob, `${baseFilename}.srt`);
  };

  const handleDownloadVideo = async () => {
    if (converting) return;

    // Case 1: No burn-in needed AND format matches original recorded container
    if (!shouldBurnIn && selectedFormat === take.recordedFormat) {
      triggerBlobDownload(take.blob, `${baseFilename}.${take.recordedFormat}`);
      setStatusNotice({
        type: 'success',
        text: `Video descargado como ${baseFilename}.${take.recordedFormat}`,
      });
      return;
    }

    // Case 2: MP4 export via WebCodecs + mp4-muxer (with or without burned-in subtitles)
    if (selectedFormat === 'mp4' && formatMatrix.mp4.canTranscodeFallback) {
      setConverting(true);
      setProgress(2);
      setStatusNotice({
        type: 'info',
        text: shouldBurnIn
          ? 'Incrustando subtítulos y codificando a MP4 (H.264) en tu navegador...'
          : 'Convirtiendo grabación a MP4 (H.264) en tu navegador...',
      });

      try {
        const mp4Blob = await transcodeBlobToMp4(
          take.blob,
          take.width,
          take.height,
          take.fps,
          take.hasAudio,
          (pct) => setProgress(pct),
          shouldBurnIn ? { cues, style } : null
        );
        triggerBlobDownload(mp4Blob, `${baseFilename}.mp4`);
        setStatusNotice({
          type: 'success',
          text: `MP4 exportado (${formatBytes(mp4Blob.size)}) y descargado correctamente.`,
        });
        return;
      } catch {
        // Fall through cleanly to MediaRecorder burn-in / fallback below
      } finally {
        setConverting(false);
        setProgress(0);
      }
    }

    // Case 3: Burn-in subtitles via Canvas + MediaRecorder (WebM / MKV / MP4 fallback)
    if (shouldBurnIn) {
      setConverting(true);
      setProgress(2);
      setStatusNotice({
        type: 'info',
        text: 'Renderizando subtítulos incrustados en el video... No cierres esta ventana.',
      });

      try {
        const result = await exportBurnedSubtitlesViaRecorder(
          take.blob,
          selectedFormat,
          take.width,
          take.height,
          take.fps,
          take.hasAudio,
          { cues, style },
          (pct) => setProgress(pct)
        );
        triggerBlobDownload(result.blob, `${baseFilename}-subtitulado.${result.actualFormat}`);
        setStatusNotice({
          type: result.fallbackNotice ? 'warning' : 'success',
          text:
            result.fallbackNotice ||
            `Video con subtítulos incrustados descargado (${formatBytes(result.blob.size)}).`,
        });
      } catch {
        triggerBlobDownload(take.blob, `${baseFilename}.${take.recordedFormat}`);
        setStatusNotice({
          type: 'warning',
          text: `Hubo un límite del navegador al renderizar los efectos; se descargó el video original en ${take.recordedFormat.toUpperCase()} junto con tu archivo disponible para no perder la grabación.`,
        });
      } finally {
        setConverting(false);
        setProgress(0);
      }
      return;
    }

    // Case 4: Clean download fallback if container conversion isn't natively supported
    triggerBlobDownload(take.blob, `${baseFilename}.${take.recordedFormat}`);
    setStatusNotice({
      type: 'warning',
      text: `La conversión directa a ${selectedFormat.toUpperCase()} no está soportada en este navegador. Se descargó en ${take.recordedFormat.toUpperCase()} compatible.`,
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/80 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="preview-modal-title"
    >
      <div className="w-full max-w-6xl bg-[#12151B] border border-white/10 rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3 border-b border-white/[0.08] shrink-0">
          <div>
            <h2 id="preview-modal-title" className="text-base font-semibold text-slate-100">
              {take.name} · Editor de subtítulos y exportación
            </h2>
            <p className="text-xs font-mono-tabular text-slate-400 mt-0.5">
              {formatDuration(take.durationSec)} · {take.width}×{take.height} · {take.fps} FPS ·{' '}
              {formatBytes(take.blob.size)} · {cues.length} subtítulos
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar editor"
            className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Main 2-Column Body */}
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] overflow-hidden">
          {/* Left: Video Playback + Live Burn-In Preview */}
          <div className="bg-black flex items-center justify-center p-4 overflow-hidden min-h-[260px]">
            <div
              className="relative max-w-full max-h-full flex items-center justify-center"
              style={{ aspectRatio: `${take.width} / ${take.height}` }}
            >
              <video
                ref={videoRef}
                src={take.url}
                controls
                playsInline
                className="w-full h-full max-h-[54vh] rounded-md object-contain bg-black"
              />
              <canvas
                ref={previewOverlayRef}
                width={take.width}
                height={take.height}
                className="absolute inset-0 w-full h-full pointer-events-none rounded-md"
              />
            </div>
          </div>

          {/* Right: Cues Editor & Style Tweaker */}
          <div className="flex flex-col min-h-0 border-t lg:border-t-0 lg:border-l border-white/[0.08] bg-[#101319]">
            <div className="p-2 border-b border-white/[0.08]">
              <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#090B0E]">
                <button
                  type="button"
                  onClick={() => setEditorTab('cues')}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    editorTab === 'cues'
                      ? 'bg-[#1D222C] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Subtítulos ({cues.length})
                </button>
                <button
                  type="button"
                  onClick={() => setEditorTab('style')}
                  className={`py-1.5 px-2 rounded-md text-xs font-medium transition-colors cursor-pointer ${
                    editorTab === 'style'
                      ? 'bg-[#1D222C] text-white'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  Estilos y efectos
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto studio-scroll p-3.5 space-y-3">
              {editorTab === 'cues' ? (
                <>
                  {/* Local Whisper & Manual Add Actions */}
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={whisperBusy}
                      onClick={handleRunLocalWhisper}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/40 text-sky-200 text-xs font-medium transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap"
                    >
                      {whisperBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Cpu className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {whisperBusy ? `Whisper ${whisperPct}%` : 'Transcribir (Whisper local)'}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleAddCueAtCurrentTime}
                      className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-200 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Añadir</span>
                    </button>

                    {cues.length > 0 && (
                      <button
                        type="button"
                        onClick={handleDownloadSrt}
                        title="Descargar subtítulos .SRT"
                        className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-slate-300 text-xs transition-colors cursor-pointer"
                      >
                        <FileText className="w-3.5 h-3.5" />
                        <span>.SRT</span>
                      </button>
                    )}
                  </div>

                  {whisperBusy && (
                    <div className="space-y-1.5 p-2.5 rounded-lg bg-[#0B0D11] border border-white/10">
                      <div className="text-[11px] text-sky-300">{whisperMsg}</div>
                      <div className="h-1.5 rounded-full bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-sky-400 transition-[width] duration-150"
                          style={{ width: `${whisperPct}%` }}
                        />
                      </div>
                    </div>
                  )}

                  {cues.length === 0 ? (
                    <div className="py-8 px-4 text-center rounded-lg border border-dashed border-white/10 bg-[#0B0D11]/50 space-y-2">
                      <p className="text-xs text-slate-400">
                        No hay subtítulos aún en esta toma.
                      </p>
                      <p className="text-[11px] text-slate-500">
                        Usa «Transcribir (Whisper local)» para generarlos directo en tu navegador sin APIs externas, o pulsa «Añadir» para crearlos manualmente.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {cues.map((cue) => (
                        <div
                          key={cue.id}
                          className="p-2.5 rounded-lg bg-[#0B0D11] border border-white/[0.08] space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <label className="flex items-center gap-1 text-[11px] text-slate-400">
                              <span>De</span>
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                value={cue.startSec}
                                onChange={(e) =>
                                  handleUpdateCue(cue.id, {
                                    startSec: Math.max(0, Number(e.target.value)),
                                  })
                                }
                                className="w-16 px-1.5 py-0.5 rounded bg-[#141821] border border-white/10 text-xs font-mono-tabular text-slate-100 focus:border-sky-400 focus:outline-none"
                              />
                            </label>
                            <label className="flex items-center gap-1 text-[11px] text-slate-400">
                              <span>a</span>
                              <input
                                type="number"
                                step="0.1"
                                min={0}
                                value={cue.endSec}
                                onChange={(e) =>
                                  handleUpdateCue(cue.id, {
                                    endSec: Math.max(cue.startSec + 0.2, Number(e.target.value)),
                                  })
                                }
                                className="w-16 px-1.5 py-0.5 rounded bg-[#141821] border border-white/10 text-xs font-mono-tabular text-slate-100 focus:border-sky-400 focus:outline-none"
                              />
                            </label>
                            <button
                              type="button"
                              onClick={() => handleJumpToCue(cue.startSec)}
                              className="ml-auto px-2 py-0.5 rounded text-[11px] text-sky-300 hover:bg-sky-500/15 transition-colors cursor-pointer"
                            >
                              Ir
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteCue(cue.id)}
                              aria-label="Eliminar subtítulo"
                              className="p-1 rounded text-slate-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>

                          <textarea
                            rows={2}
                            value={cue.text}
                            onChange={(e) => handleUpdateCue(cue.id, { text: e.target.value })}
                            className="w-full px-2.5 py-1.5 rounded-md bg-[#141821] border border-white/10 text-xs text-slate-100 focus:border-sky-400 focus:outline-none resize-none"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                </>
              ) : (
                <SubtitleStyleControls
                  style={style}
                  onChange={(updater) =>
                    setStyle((prev) => (prev ? updater(prev) : prev))
                  }
                  compact
                />
              )}
            </div>
          </div>
        </div>

        {/* Export Footer */}
        <div className="px-5 py-3.5 space-y-3 border-t border-white/[0.08] bg-[#0F1217] shrink-0">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-4">
              {/* Burn-in toggle */}
              <label className="flex items-center gap-2.5 cursor-pointer select-none">
                <button
                  type="button"
                  role="switch"
                  aria-checked={burnSubtitles}
                  disabled={cues.length === 0 || converting}
                  onClick={() => setBurnSubtitles((v) => !v)}
                  className={`relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40 ${
                    shouldBurnIn ? 'bg-sky-500' : 'bg-white/15'
                  }`}
                >
                  <span
                    className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${
                      shouldBurnIn ? 'translate-x-4.5' : 'translate-x-1'
                    }`}
                  />
                </button>
                <span className="text-xs font-medium text-slate-200">
                  Incrustar subtítulos al exportar
                </span>
              </label>

              {/* Format selector */}
              <div className="flex items-center gap-1.5">
                {(['webm', 'mp4', 'mkv'] as OutputFormat[]).map((fmt) => (
                  <button
                    key={fmt}
                    type="button"
                    disabled={converting}
                    onClick={() => setSelectedFormat(fmt)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer whitespace-nowrap ${
                      selectedFormat === fmt
                        ? 'bg-sky-500/15 border-sky-400 text-sky-200'
                        : 'bg-[#0B0D11] border-white/10 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    .{fmt.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={handleDownloadVideo}
              disabled={converting}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 disabled:opacity-60 text-[#071018] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {converting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Exportando {progress}%</span>
                </>
              ) : (
                <>
                  <Download className="w-4 h-4" />
                  <span>
                    {shouldBurnIn
                      ? `Incrustar y descargar .${selectedFormat.toUpperCase()}`
                      : `Descargar .${selectedFormat.toUpperCase()}`}
                  </span>
                </>
              )}
            </button>
          </div>

          {converting && (
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full bg-sky-400 transition-[width] duration-150"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          {statusNotice && (
            <div
              className={`flex items-start gap-2.5 px-3.5 py-2 rounded-lg text-xs border ${
                statusNotice.type === 'success'
                  ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-200'
                  : statusNotice.type === 'warning'
                    ? 'bg-amber-500/10 border-amber-500/30 text-amber-200'
                    : 'bg-sky-500/10 border-sky-500/30 text-sky-200'
              }`}
            >
              {statusNotice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              )}
              <span>{statusNotice.text}</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
