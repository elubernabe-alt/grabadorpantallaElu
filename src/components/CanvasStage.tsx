import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  Check,
  Crop,
  Maximize2,
  Monitor,
  Move,
  RotateCcw,
} from 'lucide-react';
import {
  CameraConfig,
  CropRegion,
  RecordingStatus,
  SidebarTab,
  SubtitleCue,
  SubtitleStyle,
} from '../types/studio';
import {
  computeCameraBounds,
  getCameraSvgOutlinePath,
  traceCameraMaskPath,
} from '../utils/canvasMasks';
import {
  LiveSubtitleOverride,
  renderSubtitlesOnCanvas,
} from '../utils/subtitleRenderer';

interface CanvasStageProps {
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
  screenVideoRef: React.RefObject<HTMLVideoElement | null>;
  cameraVideoRef: React.RefObject<HTMLVideoElement | null>;
  hasScreen: boolean;
  hasCamera: boolean;
  screenDimensions: { width: number; height: number };
  canvasDimensions: { width: number; height: number };
  fps: 30 | 60;
  camera: CameraConfig;
  onCameraChange: (updater: (prev: CameraConfig) => CameraConfig) => void;
  crop: CropRegion;
  onCropChange: (updater: (prev: CropRegion) => CropRegion) => void;
  recordingStatus: RecordingStatus;
  countdownValue: number;
  elapsedSec: number;
  activeTab: SidebarTab;
  subtitleStyle: SubtitleStyle;
  onSubtitleStyleChange: (updater: (prev: SubtitleStyle) => SubtitleStyle) => void;
  subtitleCues: SubtitleCue[];
  liveInterimSubtitle: LiveSubtitleOverride | null;
  onStartScreen: () => void;
  onStartCamera: () => void;
}

type DragMode =
  | { kind: 'cam-move'; startX: number; startY: number; origCamX: number; origCamY: number }
  | { kind: 'cam-resize'; startX: number; startY: number; origSizePct: number }
  | {
      kind: 'crop-move';
      startX: number;
      startY: number;
      origCrop: CropRegion;
    }
  | {
      kind: 'crop-handle';
      handle: 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w';
      startX: number;
      startY: number;
      origCrop: CropRegion;
    };

export const CanvasStage: React.FC<CanvasStageProps> = ({
  canvasRef,
  screenVideoRef,
  cameraVideoRef,
  hasScreen,
  hasCamera,
  screenDimensions,
  canvasDimensions,
  fps,
  camera,
  onCameraChange,
  crop,
  onCropChange,
  recordingStatus,
  countdownValue,
  elapsedSec,
  activeTab,
  subtitleStyle,
  onSubtitleStyleChange,
  subtitleCues,
  liveInterimSubtitle,
  onStartScreen,
  onStartCamera,
}) => {
  const stageWrapperRef = useRef<HTMLDivElement | null>(null);
  const subtitleOverlayRef = useRef<HTMLCanvasElement | null>(null);
  const [stageBox, setStageBox] = useState<{ width: number; height: number }>({
    width: 960,
    height: 540,
  });
  const [dragMode, setDragMode] = useState<DragMode | null>(null);
  const [cameraHovered, setCameraHovered] = useState(false);

  // Keep latest mutable refs for the 30/60fps render loop so it never tears down on slider drags
  const stateRef = useRef({
    hasScreen,
    hasCamera,
    canvasDimensions,
    camera,
    crop,
    recordingStatus,
    elapsedSec,
    activeTab,
    subtitleStyle,
    subtitleCues,
    liveInterimSubtitle,
  });
  stateRef.current = {
    hasScreen,
    hasCamera,
    canvasDimensions,
    camera,
    crop,
    recordingStatus,
    elapsedSec,
    activeTab,
    subtitleStyle,
    subtitleCues,
    liveInterimSubtitle,
  };

  // Measure rendered canvas display size for accurate DOM overlay coordinates
  useEffect(() => {
    const el = canvasRef.current;
    if (!el) return;

    const updateRect = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setStageBox({ width: rect.width, height: rect.height });
      }
    };

    updateRect();
    const observer = new ResizeObserver(updateRect);
    observer.observe(el);
    window.addEventListener('resize', updateRect);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', updateRect);
    };
  }, [canvasRef, canvasDimensions.width, canvasDimensions.height]);

  // Background-resilient 30/60 FPS render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const drawFrame = () => {
      const {
        hasScreen: sActive,
        hasCamera: cActive,
        canvasDimensions: dims,
        camera: cam,
        crop: crp,
      } = stateRef.current;

      if (canvas.width !== dims.width || canvas.height !== dims.height) {
        canvas.width = dims.width;
        canvas.height = dims.height;
      }

      // 1. Clean studio backdrop
      ctx.fillStyle = '#0B0D11';
      ctx.fillRect(0, 0, dims.width, dims.height);

      // 2. Screen capture layer
      const screenVid = screenVideoRef.current;
      if (sActive && screenVid && screenVid.readyState >= 2 && screenVid.videoWidth > 0) {
        const vw = screenVid.videoWidth;
        const vh = screenVid.videoHeight;

        const useCrop = crp.enabled && !crp.editing;
        const sx = useCrop ? Math.round(crp.x * vw) : 0;
        const sy = useCrop ? Math.round(crp.y * vh) : 0;
        const sw = useCrop ? Math.max(20, Math.round(crp.width * vw)) : vw;
        const sh = useCrop ? Math.max(20, Math.round(crp.height * vh)) : vh;

        // Aspect-fit source rect into canvas
        const scale = Math.min(dims.width / sw, dims.height / sh);
        const dw = sw * scale;
        const dh = sh * scale;
        const dx = (dims.width - dw) / 2;
        const dy = (dims.height - dh) / 2;

        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(screenVid, sx, sy, sw, sh, dx, dy, dw, dh);
      } else {
        // Subtle studio grid when no screen is shared
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.035)';
        ctx.lineWidth = 1;
        const step = Math.round(dims.width / 16);
        for (let x = step; x < dims.width; x += step) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x, dims.height);
          ctx.stroke();
        }
        for (let y = step; y < dims.height; y += step) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(dims.width, y);
          ctx.stroke();
        }
      }

      // 3. Camera overlay layer (hidden only while actively editing screen crop region if desired, or shown subtly)
      const camVid = cameraVideoRef.current;
      if (
        cActive &&
        cam.enabled &&
        camVid &&
        camVid.readyState >= 2 &&
        camVid.videoWidth > 0 &&
        !crp.editing
      ) {
        const bounds = computeCameraBounds(dims.width, dims.height, cam);
        const alpha = Math.max(0, Math.min(1, cam.opacity / 100));

        if (alpha > 0.005) {
          ctx.save();
          ctx.globalAlpha = alpha;
          traceCameraMaskPath(ctx, bounds, cam);
          ctx.clip();

          // Object-cover crop for webcam feed inside bounds
          const camW = camVid.videoWidth;
          const camH = camVid.videoHeight;
          const boxAspect = bounds.width / bounds.height;
          const vidAspect = camW / camH;

          let sx = 0;
          let sy = 0;
          let sw = camW;
          let sh = camH;

          if (vidAspect > boxAspect) {
            sw = camH * boxAspect;
            sx = (camW - sw) / 2;
          } else {
            sh = camW / boxAspect;
            sy = (camH - sh) / 2;
          }

          if (cam.mirrored) {
            ctx.translate(bounds.cx, bounds.cy);
            ctx.scale(-1, 1);
            ctx.drawImage(
              camVid,
              sx,
              sy,
              sw,
              sh,
              -bounds.width / 2,
              -bounds.height / 2,
              bounds.width,
              bounds.height
            );
          } else {
            ctx.drawImage(
              camVid,
              sx,
              sy,
              sw,
              sh,
              bounds.left,
              bounds.top,
              bounds.width,
              bounds.height
            );
          }
          ctx.restore();

          // Optional border around exact mask silhouette
          if (cam.borderEnabled && cam.borderWidth > 0) {
            ctx.save();
            ctx.globalAlpha = alpha;
            traceCameraMaskPath(ctx, bounds, cam);
            ctx.strokeStyle = cam.borderColor;
            ctx.lineWidth = cam.borderWidth * (dims.width / 1280);
            ctx.stroke();
            ctx.restore();
          }
        }
      }

      // 4. Render live subtitle preview onto the separate overlay canvas (NOT burned into recording)
      const subCanvas = subtitleOverlayRef.current;
      if (subCanvas) {
        if (subCanvas.width !== dims.width || subCanvas.height !== dims.height) {
          subCanvas.width = dims.width;
          subCanvas.height = dims.height;
        }
        const subCtx = subCanvas.getContext('2d');
        if (subCtx) {
          subCtx.clearRect(0, 0, dims.width, dims.height);
          const {
            recordingStatus: recStat,
            elapsedSec: eSec,
            activeTab: tab,
            subtitleStyle: subStyle,
            subtitleCues: subCues,
            liveInterimSubtitle: interim,
          } = stateRef.current;

          if (recStat === 'recording' || recStat === 'paused') {
            if (subStyle.enabled) {
              const latestCue = subCues[subCues.length - 1];
              const showCue =
                !interim &&
                latestCue &&
                eSec >= latestCue.startSec &&
                eSec <= latestCue.endSec + 1.5;

              const override = interim
                ? interim
                : showCue
                  ? { text: latestCue.text, startedAtSec: latestCue.startSec }
                  : null;

              if (override) {
                renderSubtitlesOnCanvas(
                  subCtx,
                  dims.width,
                  dims.height,
                  eSec,
                  subCues,
                  subStyle,
                  override
                );
              }
            }
          } else if (tab === 'subtitles') {
            // Live interactive sample preview while configuring subtitle styles
            const loopSec = (performance.now() / 1000) % 3.2;
            const sampleCue: SubtitleCue = {
              id: 'sample',
              startSec: 0,
              endSec: 3.2,
              text: 'Vista previa de subtítulos en tiempo real',
            };
            renderSubtitlesOnCanvas(subCtx, dims.width, dims.height, loopSec, [sampleCue], subStyle);
          }
        }
      }
    };

    let rafId = 0;
    let intervalId: number | null = null;
    let worker: Worker | null = null;
    const intervalMs = Math.round(1000 / fps);

    // Web Worker ticker keeps canvas stream alive at 30/60fps even when browser tab is backgrounded
    try {
      const workerBlob = new Blob(
        [
          `let timer = null;
           self.onmessage = (e) => {
             if (e.data.cmd === 'start') {
               if (timer) clearInterval(timer);
               timer = setInterval(() => self.postMessage('tick'), e.data.ms);
             } else if (e.data.cmd === 'stop') {
               if (timer) clearInterval(timer);
               timer = null;
             }
           };`,
        ],
        { type: 'application/javascript' }
      );
      const workerUrl = URL.createObjectURL(workerBlob);
      worker = new Worker(workerUrl);
      URL.revokeObjectURL(workerUrl);
      worker.onmessage = () => {
        if (document.hidden) {
          drawFrame();
        }
      };
      worker.postMessage({ cmd: 'start', ms: intervalMs });
    } catch {
      intervalId = window.setInterval(() => {
        if (document.hidden) drawFrame();
      }, intervalMs);
    }

    let lastDraw = 0;
    const loop = (ts: number) => {
      if (ts - lastDraw >= intervalMs * 0.85) {
        drawFrame();
        lastDraw = ts;
      }
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      if (intervalId !== null) clearInterval(intervalId);
      if (worker) {
        worker.postMessage({ cmd: 'stop' });
        worker.terminate();
      }
    };
  }, [canvasRef, screenVideoRef, cameraVideoRef, fps]);

  // Compute screen image rendered bounds inside canvas (used when editing crop region)
  const screenDisplayBounds = useMemo(() => {
    const sw = screenDimensions.width || 1920;
    const sh = screenDimensions.height || 1080;
    const cw = stageBox.width;
    const ch = stageBox.height;
    const scale = Math.min(cw / sw, ch / sh);
    const w = sw * scale;
    const h = sh * scale;
    return {
      left: (cw - w) / 2,
      top: (ch - h) / 2,
      width: w,
      height: h,
    };
  }, [screenDimensions.width, screenDimensions.height, stageBox.width, stageBox.height]);

  // Camera bounding box mapped to DOM pixels
  const camDomBounds = useMemo(() => {
    const b = computeCameraBounds(stageBox.width, stageBox.height, camera);
    return {
      left: b.left,
      top: b.top,
      width: b.width,
      height: b.height,
      outlinePath: getCameraSvgOutlinePath(camera, b.width, b.height),
    };
  }, [stageBox.width, stageBox.height, camera]);

  // Pointer drag / resize handlers
  const handlePointerMove = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (!dragMode) return;
      const dx = e.clientX - dragMode.startX;
      const dy = e.clientY - dragMode.startY;

      if (dragMode.kind === 'cam-move') {
        const nextX = dragMode.origCamX + dx / Math.max(1, stageBox.width);
        const nextY = dragMode.origCamY + dy / Math.max(1, stageBox.height);
        onCameraChange((prev) => ({
          ...prev,
          x: Math.max(0.05, Math.min(0.95, nextX)),
          y: Math.max(0.05, Math.min(0.95, nextY)),
        }));
      } else if (dragMode.kind === 'cam-resize') {
        const deltaPct = ((dx + dy) * 0.5 / Math.max(1, stageBox.width)) * 200;
        const nextSize = Math.max(10, Math.min(65, Math.round(dragMode.origSizePct + deltaPct)));
        onCameraChange((prev) => ({ ...prev, sizePct: nextSize }));
      } else if (dragMode.kind === 'crop-move') {
        const normDx = dx / Math.max(1, screenDisplayBounds.width);
        const normDy = dy / Math.max(1, screenDisplayBounds.height);
        const w = dragMode.origCrop.width;
        const h = dragMode.origCrop.height;
        const nx = Math.max(0, Math.min(1 - w, dragMode.origCrop.x + normDx));
        const ny = Math.max(0, Math.min(1 - h, dragMode.origCrop.y + normDy));
        onCropChange((prev) => ({ ...prev, x: nx, y: ny }));
      } else if (dragMode.kind === 'crop-handle') {
        const normDx = dx / Math.max(1, screenDisplayBounds.width);
        const normDy = dy / Math.max(1, screenDisplayBounds.height);
        const orig = dragMode.origCrop;
        const minSize = 0.08;

        let left = orig.x;
        let top = orig.y;
        let right = orig.x + orig.width;
        let bottom = orig.y + orig.height;

        if (dragMode.handle.includes('w')) {
          left = Math.max(0, Math.min(right - minSize, orig.x + normDx));
        }
        if (dragMode.handle.includes('e')) {
          right = Math.min(1, Math.max(left + minSize, orig.x + orig.width + normDx));
        }
        if (dragMode.handle.includes('n')) {
          top = Math.max(0, Math.min(bottom - minSize, orig.y + normDy));
        }
        if (dragMode.handle.includes('s')) {
          bottom = Math.min(1, Math.max(top + minSize, orig.y + orig.height + normDy));
        }

        onCropChange((prev) => ({
          ...prev,
          x: left,
          y: top,
          width: right - left,
          height: bottom - top,
        }));
      }
    },
    [dragMode, stageBox.width, stageBox.height, screenDisplayBounds.width, screenDisplayBounds.height, onCameraChange, onCropChange]
  );

  const handlePointerUp = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    if (dragMode) {
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // Ignore if not captured
      }
      setDragMode(null);
    }
  }, [dragMode]);

  const startDrag = (e: React.PointerEvent, mode: DragMode) => {
    e.stopPropagation();
    e.preventDefault();
    stageWrapperRef.current?.setPointerCapture(e.pointerId);
    setDragMode(mode);
  };

  const cropPx = useMemo(() => {
    const sw = screenDimensions.width || 1920;
    const sh = screenDimensions.height || 1080;
    return {
      x: Math.round(crop.x * sw),
      y: Math.round(crop.y * sh),
      w: Math.round(crop.width * sw),
      h: Math.round(crop.height * sh),
    };
  }, [crop.x, crop.y, crop.width, crop.height, screenDimensions.width, screenDimensions.height]);

  const showEmptyOverlay = !hasScreen && !(hasCamera && camera.enabled);

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* Stage Canvas Container */}
      <div className="relative flex-1 min-h-0 flex items-center justify-center bg-[#07090C] rounded-xl border border-white/[0.07] overflow-hidden p-3 sm:p-5">
        <div
          ref={stageWrapperRef}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          className="relative max-w-full max-h-full flex items-center justify-center select-none touch-none shadow-2xl"
          style={{
            aspectRatio: `${canvasDimensions.width} / ${canvasDimensions.height}`,
            width: '100%',
            maxHeight: '100%',
          }}
        >
          <canvas
            ref={canvasRef}
            width={canvasDimensions.width}
            height={canvasDimensions.height}
            className="w-full h-full block rounded-lg border border-white/10 bg-[#0B0D11]"
          />

          {/* Non-destructive live subtitle preview overlay (never captured into raw recording) */}
          <canvas
            ref={subtitleOverlayRef}
            width={canvasDimensions.width}
            height={canvasDimensions.height}
            onPointerDown={(e) => {
              if (activeTab === 'subtitles' && !crop.editing && recordingStatus === 'idle') {
                const rect = e.currentTarget.getBoundingClientRect();
                const pctX = Math.round(((e.clientX - rect.left) / rect.width) * 100);
                const pctY = Math.round(((e.clientY - rect.top) / rect.height) * 100);
                onSubtitleStyleChange((prev) => ({
                  ...prev,
                  posX: Math.max(10, Math.min(90, pctX)),
                  posY: Math.max(8, Math.min(92, pctY)),
                }));
              }
            }}
            className={`absolute inset-0 w-full h-full rounded-lg ${
              activeTab === 'subtitles' && !crop.editing && recordingStatus === 'idle'
                ? 'cursor-crosshair'
                : 'pointer-events-none'
            }`}
          />

          {/* Interactive Camera Overlay (never rendered into exported video) */}
          {hasCamera && camera.enabled && !crop.editing && (
            <div
              onPointerEnter={() => setCameraHovered(true)}
              onPointerLeave={() => setCameraHovered(false)}
              onPointerDown={(e) =>
                startDrag(e, {
                  kind: 'cam-move',
                  startX: e.clientX,
                  startY: e.clientY,
                  origCamX: camera.x,
                  origCamY: camera.y,
                })
              }
              style={{
                left: `${camDomBounds.left}px`,
                top: `${camDomBounds.top}px`,
                width: `${camDomBounds.width}px`,
                height: `${camDomBounds.height}px`,
              }}
              className="absolute cursor-grab active:cursor-grabbing group"
              title="Arrastra para mover la cámara"
            >
              {/* Exact Mask Outline Guide */}
              <svg
                width={camDomBounds.width}
                height={camDomBounds.height}
                viewBox={`0 0 ${camDomBounds.width} ${camDomBounds.height}`}
                className={`absolute inset-0 pointer-events-none transition-opacity duration-150 ${
                  cameraHovered || dragMode?.kind.startsWith('cam')
                    ? 'opacity-100'
                    : 'opacity-0'
                }`}
              >
                <path
                  d={camDomBounds.outlinePath}
                  fill="none"
                  stroke="#38BDF8"
                  strokeWidth="2"
                  strokeDasharray="6 4"
                />
              </svg>

              {/* Bounding box & Resize handle on hover/drag */}
              <div
                className={`absolute inset-0 border border-sky-400/50 rounded-sm pointer-events-none transition-opacity duration-150 ${
                  cameraHovered || dragMode?.kind.startsWith('cam')
                    ? 'opacity-100'
                    : 'opacity-0'
                }`}
              />

              {/* Drag badge */}
              <div
                className={`absolute -top-7 left-1/2 -translate-x-1/2 px-2 py-0.5 rounded bg-[#11151D]/90 border border-white/15 text-[11px] font-medium text-slate-200 flex items-center gap-1 whitespace-nowrap pointer-events-none transition-opacity duration-150 ${
                  cameraHovered || dragMode?.kind.startsWith('cam')
                    ? 'opacity-100'
                    : 'opacity-0'
                }`}
              >
                <Move className="w-3 h-3 text-sky-400" />
                <span>{camera.sizePct}%</span>
              </div>

              {/* Corner Resize Handle (mouse + touch friendly) */}
              <button
                type="button"
                aria-label="Redimensionar cámara"
                onPointerDown={(e) =>
                  startDrag(e, {
                    kind: 'cam-resize',
                    startX: e.clientX,
                    startY: e.clientY,
                    origSizePct: camera.sizePct,
                  })
                }
                className={`absolute -bottom-2 -right-2 w-6 h-6 rounded-full bg-sky-400 text-[#0B0D11] border-2 border-[#0B0D11] shadow-md flex items-center justify-center cursor-nwse-resize transition-opacity duration-150 ${
                  cameraHovered || dragMode?.kind.startsWith('cam')
                    ? 'opacity-100'
                    : 'opacity-0 group-hover:opacity-100'
                }`}
              >
                <Maximize2 className="w-3 h-3 rotate-90" />
              </button>
            </div>
          )}

          {/* Interactive Crop Selection Overlay */}
          {hasScreen && crop.editing && (
            <div
              style={{
                left: `${screenDisplayBounds.left}px`,
                top: `${screenDisplayBounds.top}px`,
                width: `${screenDisplayBounds.width}px`,
                height: `${screenDisplayBounds.height}px`,
              }}
              className="absolute inset-0 overflow-hidden rounded-lg"
            >
              {/* Dimmed surround using 4 scrim rectangles */}
              <div
                className="absolute left-0 right-0 top-0 bg-black/65 pointer-events-none"
                style={{ height: `${crop.y * 100}%` }}
              />
              <div
                className="absolute left-0 right-0 bottom-0 bg-black/65 pointer-events-none"
                style={{ height: `${(1 - crop.y - crop.height) * 100}%` }}
              />
              <div
                className="absolute left-0 bg-black/65 pointer-events-none"
                style={{
                  top: `${crop.y * 100}%`,
                  height: `${crop.height * 100}%`,
                  width: `${crop.x * 100}%`,
                }}
              />
              <div
                className="absolute right-0 bg-black/65 pointer-events-none"
                style={{
                  top: `${crop.y * 100}%`,
                  height: `${crop.height * 100}%`,
                  width: `${(1 - crop.x - crop.width) * 100}%`,
                }}
              />

              {/* Draggable Crop Box */}
              <div
                onPointerDown={(e) =>
                  startDrag(e, {
                    kind: 'crop-move',
                    startX: e.clientX,
                    startY: e.clientY,
                    origCrop: { ...crop },
                  })
                }
                style={{
                  left: `${crop.x * 100}%`,
                  top: `${crop.y * 100}%`,
                  width: `${crop.width * 100}%`,
                  height: `${crop.height * 100}%`,
                }}
                className="absolute border-2 border-sky-400 cursor-move"
              >
                {/* Rule-of-thirds subtle guides */}
                <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 pointer-events-none">
                  <div className="border-r border-b border-white/15" />
                  <div className="border-r border-b border-white/15" />
                  <div className="border-b border-white/15" />
                  <div className="border-r border-b border-white/15" />
                  <div className="border-r border-b border-white/15" />
                  <div className="border-b border-white/15" />
                  <div className="border-r border-white/15" />
                  <div className="border-r border-white/15" />
                  <div />
                </div>

                {/* Live Pixel Readout */}
                <div className="absolute top-2 left-2 px-2 py-0.5 rounded bg-[#0B0D11]/90 border border-white/15 text-[11px] font-mono-tabular text-sky-300 pointer-events-none whitespace-nowrap">
                  {cropPx.x}, {cropPx.y} · {cropPx.w}×{cropPx.h}
                </div>

                {/* 8 Resize Handles */}
                {(
                  [
                    { id: 'nw', cls: '-top-1.5 -left-1.5 cursor-nwse-resize' },
                    { id: 'n', cls: '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                    { id: 'ne', cls: '-top-1.5 -right-1.5 cursor-nesw-resize' },
                    { id: 'e', cls: 'top-1/2 -translate-y-1/2 -right-1.5 cursor-ew-resize' },
                    { id: 'se', cls: '-bottom-1.5 -right-1.5 cursor-nwse-resize' },
                    { id: 's', cls: '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize' },
                    { id: 'sw', cls: '-bottom-1.5 -left-1.5 cursor-nesw-resize' },
                    { id: 'w', cls: 'top-1/2 -translate-y-1/2 -left-1.5 cursor-ew-resize' },
                  ] as const
                ).map((h) => (
                  <div
                    key={h.id}
                    onPointerDown={(e) =>
                      startDrag(e, {
                        kind: 'crop-handle',
                        handle: h.id,
                        startX: e.clientX,
                        startY: e.clientY,
                        origCrop: { ...crop },
                      })
                    }
                    className={`absolute w-3.5 h-3.5 rounded-sm bg-sky-400 border border-[#0B0D11] shadow ${h.cls}`}
                  />
                ))}
              </div>
            </div>
          )}

          {/* Empty Stage Call-to-Action */}
          {showEmptyOverlay && (
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center bg-[#0B0D11]/60 backdrop-blur-[2px] rounded-lg">
              <div className="max-w-md space-y-5">
                <div className="space-y-2">
                  <h2 className="text-xl sm:text-2xl font-semibold text-slate-100 tracking-tight">
                    Prepara tu escena de grabación
                  </h2>
                  <p className="text-sm text-slate-400 leading-relaxed">
                    Captura tu pantalla, ventana o área recortada, combina tu cámara con máscaras personalizadas y mezcla audio del sistema con micrófono.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={onStartScreen}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-sky-500 hover:bg-sky-400 text-[#071018] font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Monitor className="w-4 h-4" />
                    Compartir pantalla
                  </button>
                  <button
                    type="button"
                    onClick={onStartCamera}
                    className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white/[0.07] hover:bg-white/[0.12] border border-white/10 text-slate-100 font-medium text-sm transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Camera className="w-4 h-4 text-sky-400" />
                    Activar cámara
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Countdown Overlay */}
          {recordingStatus === 'countdown' && (
            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/65 backdrop-blur-xs rounded-lg z-20">
              <span className="text-7xl font-bold font-mono-tabular text-white tracking-tight">
                {countdownValue}
              </span>
              <span className="mt-2 text-sm text-slate-300">Iniciando grabación...</span>
            </div>
          )}
        </div>

        {/* Floating Crop Edit Bar */}
        {hasScreen && crop.editing && (
          <div className="absolute bottom-5 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-2 rounded-xl bg-[#141821]/95 border border-white/15 shadow-2xl z-10">
            <Crop className="w-4 h-4 text-sky-400 shrink-0" />
            <span className="text-xs text-slate-200 whitespace-nowrap hidden sm:inline">
              Ajusta el rectángulo de recorte
            </span>
            <span className="text-xs font-mono-tabular text-slate-400 whitespace-nowrap">
              {cropPx.w}×{cropPx.h}
            </span>
            <button
              type="button"
              onClick={() =>
                onCropChange((prev) => ({
                  ...prev,
                  x: 0.1,
                  y: 0.1,
                  width: 0.8,
                  height: 0.8,
                }))
              }
              className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap"
              title="Restablecer recorte"
            >
              <RotateCcw className="w-3.5 h-3.5 inline mr-1" />
              Restablecer
            </button>
            <button
              type="button"
              onClick={() =>
                onCropChange((prev) => ({
                  ...prev,
                  enabled: true,
                  editing: false,
                }))
              }
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-md bg-sky-500 hover:bg-sky-400 text-[#071018] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
            >
              <Check className="w-3.5 h-3.5" />
              Aplicar área
            </button>
          </div>
        )}
      </div>

      {/* Stage Footer Telemetry & Quick Tip */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400">
        <div className="flex items-center gap-2 font-mono-tabular">
          <span>
            Lienzo {canvasDimensions.width}×{canvasDimensions.height}
          </span>
          <span aria-hidden="true">·</span>
          <span>{fps} FPS</span>
          {hasScreen && crop.enabled && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-sky-400">
                Recorte {cropPx.w}×{cropPx.h} ({cropPx.x}, {cropPx.y})
              </span>
            </>
          )}
        </div>
        <div className="text-slate-500">
          {hasCamera && camera.enabled && !crop.editing
            ? 'Arrastra la cámara para moverla o usa la esquina inferior derecha para redimensionar.'
            : hasScreen && crop.editing
              ? 'Arrastra los bordes azules para definir el área exacta de grabación.'
              : 'Composición en tiempo real lista.'}
        </div>
      </div>
    </div>
  );
};
