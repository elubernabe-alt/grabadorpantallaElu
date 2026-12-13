import { SubtitleCue, SubtitleStyle } from '../types/studio';

export const DEFAULT_SUBTITLE_STYLE: SubtitleStyle = {
  enabled: false,
  engine: 'webspeech',
  language: 'es-ES',
  positionPreset: 'bottom',
  posX: 50,
  posY: 86,
  maxWidthPct: 80,
  align: 'center',
  fontSize: 42,
  fontFamily: 'Plus Jakarta Sans',
  fontWeight: 700,
  italic: false,
  uppercase: false,
  textColor: '#FFFFFF',
  gradientEnabled: false,
  gradientFrom: '#38BDF8',
  gradientTo: '#F472B6',
  gradientAngle: 90,
  outlineEnabled: true,
  outlineColor: '#000000',
  outlineWidth: 4,
  shadowEnabled: true,
  shadowColor: '#000000',
  shadowBlur: 12,
  shadowOffsetY: 4,
  effect3dEnabled: false,
  effect3dDepth: 5,
  effect3dColor: '#0F172A',
  highlightMode: 'box',
  highlightColor: '#0B0D11',
  highlightOpacity: 72,
  animation: 'pop',
};

function hexToRgba(hex: string, opacity01: number): string {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return `rgba(0,0,0,${opacity01})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${Math.max(0, Math.min(1, opacity01))})`;
}

interface WordToken {
  text: string;
  width: number;
  index: number;
}

interface WrappedLine {
  words: WordToken[];
  totalWidth: number;
}

function wrapWords(
  ctx: CanvasRenderingContext2D,
  rawText: string,
  maxWidth: number
): WrappedLine[] {
  const spaceW = ctx.measureText(' ').width;
  const paragraphs = rawText.split(/\n/);
  const lines: WrappedLine[] = [];
  let globalWordIndex = 0;

  for (const para of paragraphs) {
    const rawWords = para.trim().split(/\s+/).filter(Boolean);
    if (rawWords.length === 0) continue;

    let currentWords: WordToken[] = [];
    let currentWidth = 0;

    for (const w of rawWords) {
      const ww = ctx.measureText(w).width;
      const needed = currentWords.length === 0 ? ww : currentWidth + spaceW + ww;
      if (currentWords.length > 0 && needed > maxWidth) {
        lines.push({ words: currentWords, totalWidth: currentWidth });
        currentWords = [{ text: w, width: ww, index: globalWordIndex++ }];
        currentWidth = ww;
      } else {
        currentWords.push({ text: w, width: ww, index: globalWordIndex++ });
        currentWidth = needed;
      }
    }

    if (currentWords.length > 0) {
      lines.push({ words: currentWords, totalWidth: currentWidth });
    }
  }

  return lines;
}

export interface LiveSubtitleOverride {
  text: string;
  startedAtSec: number;
}

/**
 * Renders either the active cue for `currentTimeSec` or a live override text
 * directly onto a Canvas2D context using full styling, gradients, 3D extrusion,
 * outlines, shadows, highlight boxes/pills/words, and frame-accurate animations.
 */
export function renderSubtitlesOnCanvas(
  ctx: CanvasRenderingContext2D,
  canvasWidth: number,
  canvasHeight: number,
  currentTimeSec: number,
  cues: SubtitleCue[],
  style: SubtitleStyle,
  liveOverride?: LiveSubtitleOverride | null
): void {
  let displayText = '';
  let elapsedInCue = 0.5;
  let cueDuration = 2.5;

  if (liveOverride && liveOverride.text.trim()) {
    displayText = liveOverride.text.trim();
    elapsedInCue = Math.max(0, currentTimeSec - liveOverride.startedAtSec);
    cueDuration = Math.max(1.8, elapsedInCue + 0.6);
  } else {
    const activeCue = cues.find(
      (c) => currentTimeSec >= c.startSec && currentTimeSec <= c.endSec
    );
    if (!activeCue || !activeCue.text.trim()) return;
    displayText = activeCue.text.trim();
    elapsedInCue = Math.max(0, currentTimeSec - activeCue.startSec);
    cueDuration = Math.max(0.2, activeCue.endSec - activeCue.startSec);
  }

  if (style.uppercase) {
    displayText = displayText.toUpperCase();
  }

  // Typewriter reveals characters progressively over first 85% of cue duration
  if (style.animation === 'typewriter' && !liveOverride) {
    const progress = Math.min(1, elapsedInCue / Math.max(0.35, cueDuration * 0.85));
    const charCount = Math.max(1, Math.ceil(displayText.length * progress));
    displayText = displayText.slice(0, charCount);
  }

  const scale = canvasHeight / 1080;
  const fontSize = Math.max(12, Math.round(style.fontSize * scale));
  const lineHeight = fontSize * 1.28;
  const maxBoxWidth = Math.max(120, (style.maxWidthPct / 100) * canvasWidth);

  const fontSpec = `${style.italic ? 'italic ' : ''}${style.fontWeight} ${fontSize}px "${style.fontFamily}", sans-serif`;

  ctx.save();
  ctx.font = fontSpec;
  ctx.textBaseline = 'middle';

  const lines = wrapWords(ctx, displayText, maxBoxWidth);
  if (lines.length === 0) {
    ctx.restore();
    return;
  }

  const spaceW = ctx.measureText(' ').width;
  const totalWords = lines.reduce((acc, l) => acc + l.words.length, 0);
  const activeWordIndex =
    style.animation === 'karaoke' || style.highlightMode === 'word'
      ? Math.min(
          totalWords - 1,
          Math.floor((elapsedInCue / Math.max(0.25, cueDuration)) * totalWords)
        )
      : -1;

  // Animation transforms (fade, pop, slide-up)
  let animAlpha = 1;
  let animScale = 1;
  let animOffsetY = 0;

  if (style.animation === 'fade') {
    const fadeIn = Math.min(1, elapsedInCue / 0.18);
    const fadeOut = liveOverride ? 1 : Math.min(1, Math.max(0, (cueDuration - elapsedInCue) / 0.18));
    animAlpha = Math.min(fadeIn, fadeOut);
  } else if (style.animation === 'pop') {
    const t = Math.min(1, elapsedInCue / 0.2);
    // Elastic overshoot curve
    animScale = t < 0.7 ? 0.78 + (t / 0.7) * 0.28 : 1.06 - ((t - 0.7) / 0.3) * 0.06;
    animAlpha = Math.min(1, elapsedInCue / 0.09);
  } else if (style.animation === 'slide-up') {
    const t = Math.min(1, elapsedInCue / 0.22);
    const eased = 1 - Math.pow(1 - t, 3);
    animOffsetY = (1 - eased) * 26 * scale;
    animAlpha = Math.min(1, t * 1.3);
  }

  const anchorX = (style.posX / 100) * canvasWidth;
  const anchorY = (style.posY / 100) * canvasHeight + animOffsetY;

  const blockContentW = Math.max(...lines.map((l) => l.totalWidth));
  const blockContentH = lines.length * lineHeight;
  const padX = 20 * scale;
  const padY = 12 * scale;

  // Anchor block position vertically around anchorY
  const blockTop =
    style.positionPreset === 'top'
      ? anchorY
      : style.positionPreset === 'center'
        ? anchorY - blockContentH / 2
        : anchorY - blockContentH;

  // Clamp block inside canvas safely
  const clampedBlockTop = Math.max(
    padY + 6 * scale,
    Math.min(canvasHeight - blockContentH - padY - 6 * scale, blockTop)
  );

  // Horizontal block bounds
  const blockLeft =
    style.align === 'left'
      ? Math.max(padX + 8 * scale, anchorX - maxBoxWidth / 2)
      : style.align === 'right'
        ? Math.min(canvasWidth - blockContentW - padX - 8 * scale, anchorX + maxBoxWidth / 2 - blockContentW)
        : Math.max(padX + 8 * scale, Math.min(canvasWidth - blockContentW - padX - 8 * scale, anchorX - blockContentW / 2));

  const centerPivotX = blockLeft + blockContentW / 2;
  const centerPivotY = clampedBlockTop + blockContentH / 2;

  ctx.globalAlpha = Math.max(0, Math.min(1, animAlpha));
  if (animScale !== 1) {
    ctx.translate(centerPivotX, centerPivotY);
    ctx.scale(animScale, animScale);
    ctx.translate(-centerPivotX, -centerPivotY);
  }

  // 1. Highlight Box / Pill behind entire subtitle block
  if (style.highlightMode === 'box' || style.highlightMode === 'pill') {
    const bgLeft = blockLeft - padX;
    const bgTop = clampedBlockTop - padY * 0.7;
    const bgW = blockContentW + padX * 2;
    const bgH = blockContentH + padY * 1.4;
    const radius = style.highlightMode === 'pill' ? Math.min(bgH / 2, 999) : 10 * scale;

    ctx.save();
    ctx.fillStyle = hexToRgba(style.highlightColor, style.highlightOpacity / 100);
    ctx.beginPath();
    ctx.roundRect(bgLeft, bgTop, bgW, bgH, radius);
    ctx.fill();
    ctx.restore();
  }

  // Build reusable gradient if enabled
  let textGradient: CanvasGradient | null = null;
  if (style.gradientEnabled) {
    const rad = (style.gradientAngle * Math.PI) / 180;
    const dx = Math.cos(rad) * (blockContentW / 2);
    const dy = Math.sin(rad) * (blockContentH / 2 + fontSize * 0.5);
    textGradient = ctx.createLinearGradient(
      centerPivotX - dx,
      centerPivotY - dy,
      centerPivotX + dx,
      centerPivotY + dy
    );
    textGradient.addColorStop(0, style.gradientFrom);
    textGradient.addColorStop(1, style.gradientTo);
  }

  // 2. Render each line & word
  lines.forEach((line, lineIdx) => {
    const lineY = clampedBlockTop + lineIdx * lineHeight + lineHeight / 2;
    let cursorX = blockLeft;
    if (style.align === 'center') {
      cursorX = blockLeft + (blockContentW - line.totalWidth) / 2;
    } else if (style.align === 'right') {
      cursorX = blockLeft + (blockContentW - line.totalWidth);
    }

    for (const word of line.words) {
      const isWordActive = word.index === activeWordIndex;

      // Active Word Highlight pill
      if (style.highlightMode === 'word' && isWordActive) {
        const wPadX = 8 * scale;
        const wPadY = 4 * scale;
        ctx.save();
        ctx.fillStyle = hexToRgba(style.highlightColor, Math.max(0.35, style.highlightOpacity / 100));
        ctx.beginPath();
        ctx.roundRect(
          cursorX - wPadX,
          lineY - fontSize * 0.54 - wPadY,
          word.width + wPadX * 2,
          fontSize * 1.08 + wPadY * 2,
          7 * scale
        );
        ctx.fill();
        ctx.restore();
      }

      // 3D Extruded Depth Layers
      if (style.effect3dEnabled && style.effect3dDepth > 0) {
        const layers = Math.max(1, Math.round(style.effect3dDepth * scale));
        ctx.save();
        ctx.fillStyle = style.effect3dColor;
        for (let d = layers; d >= 1; d--) {
          ctx.fillText(word.text, cursorX + d, lineY + d);
        }
        ctx.restore();
      }

      // Drop Shadow
      ctx.save();
      if (style.shadowEnabled) {
        ctx.shadowColor = hexToRgba(style.shadowColor, 0.85);
        ctx.shadowBlur = style.shadowBlur * scale;
        ctx.shadowOffsetX = 0;
        ctx.shadowOffsetY = style.shadowOffsetY * scale;
      }

      // Outline / Stroke
      if (style.outlineEnabled && style.outlineWidth > 0) {
        ctx.lineJoin = 'round';
        ctx.miterLimit = 2;
        ctx.strokeStyle = style.outlineColor;
        ctx.lineWidth = style.outlineWidth * 2 * scale;
        ctx.strokeText(word.text, cursorX, lineY);
      }

      // Primary Fill (Karaoke active color, Gradient, or Solid)
      if (style.animation === 'karaoke' && activeWordIndex >= 0) {
        if (word.index <= activeWordIndex) {
          ctx.fillStyle = textGradient || (style.gradientFrom !== style.textColor ? style.gradientFrom : '#38BDF8');
        } else {
          ctx.fillStyle = style.textColor;
        }
      } else {
        ctx.fillStyle = textGradient || style.textColor;
      }

      ctx.fillText(word.text, cursorX, lineY);
      ctx.restore();

      cursorX += word.width + spaceW;
    }
  });

  ctx.restore();
}

function formatSrtTimestamp(sec: number): string {
  const safe = Math.max(0, sec);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.round((safe - Math.floor(safe)) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(
    2,
    '0'
  )},${String(ms).padStart(3, '0')}`;
}

export function generateSrtContent(cues: SubtitleCue[]): string {
  return cues
    .map((cue, idx) => {
      return `${idx + 1}\n${formatSrtTimestamp(cue.startSec)} --> ${formatSrtTimestamp(
        cue.endSec
      )}\n${cue.text.trim()}\n`;
    })
    .join('\n');
}
