import { CameraAspectRatio, CameraConfig } from '../types/studio';

export interface CameraBounds {
  cx: number;
  cy: number;
  width: number;
  height: number;
  left: number;
  top: number;
}

export function getCameraAspectValue(
  shape: CameraConfig['shape'],
  aspectRatio: CameraAspectRatio
): number {
  if (shape === 'circle' || shape === 'polygon' || shape === 'star') {
    return 1;
  }
  switch (aspectRatio) {
    case '16:9':
      return 16 / 9;
    case '4:3':
      return 4 / 3;
    case '1:1':
    default:
      return 1;
  }
}

export function computeCameraBounds(
  canvasWidth: number,
  canvasHeight: number,
  camera: CameraConfig
): CameraBounds {
  const width = Math.max(40, (camera.sizePct / 100) * canvasWidth);
  const aspect = getCameraAspectValue(camera.shape, camera.aspectRatio);
  const height = width / aspect;

  const halfW = width / 2;
  const halfH = height / 2;
  const cx = Math.min(Math.max(camera.x * canvasWidth, halfW), canvasWidth - halfW);
  const cy = Math.min(Math.max(camera.y * canvasHeight, halfH), canvasHeight - halfH);

  return {
    cx,
    cy,
    width,
    height,
    left: cx - halfW,
    top: cy - halfH,
  };
}

/**
 * Generates polygon points centered at (cx, cy) with outer radius R.
 */
export function getPolygonPoints(
  cx: number,
  cy: number,
  radius: number,
  sides: number,
  rotationDeg: number
): Array<{ x: number; y: number }> {
  const count = Math.max(3, Math.min(10, Math.round(sides)));
  const radOffset = ((rotationDeg - 90) * Math.PI) / 180;
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i < count; i++) {
    const angle = radOffset + (i * 2 * Math.PI) / count;
    pts.push({
      x: cx + radius * Math.cos(angle),
      y: cy + radius * Math.sin(angle),
    });
  }
  return pts;
}

/**
 * Generates star polygon points centered at (cx, cy).
 */
export function getStarPoints(
  cx: number,
  cy: number,
  outerRadius: number,
  points: number,
  rotationDeg: number
): Array<{ x: number; y: number }> {
  const count = Math.max(3, Math.min(10, Math.round(points)));
  const innerRadius = outerRadius * 0.46;
  const radOffset = ((rotationDeg - 90) * Math.PI) / 180;
  const pts: Array<{ x: number; y: number }> = [];
  const totalVertices = count * 2;
  for (let i = 0; i < totalVertices; i++) {
    const r = i % 2 === 0 ? outerRadius : innerRadius;
    const angle = radOffset + (i * Math.PI) / count;
    pts.push({
      x: cx + r * Math.cos(angle),
      y: cy + r * Math.sin(angle),
    });
  }
  return pts;
}

/**
 * Traces the active camera mask path into a Canvas2D context.
 */
export function traceCameraMaskPath(
  ctx: CanvasRenderingContext2D,
  bounds: CameraBounds,
  camera: CameraConfig
): void {
  const { cx, cy, width, height, left, top } = bounds;
  ctx.beginPath();

  if (camera.shape === 'circle') {
    ctx.ellipse(cx, cy, width / 2, height / 2, 0, 0, Math.PI * 2);
    ctx.closePath();
    return;
  }

  if (camera.shape === 'rounded') {
    const maxRadius = Math.min(width, height) / 2;
    const radius = (Math.max(0, Math.min(50, camera.borderRadius)) / 50) * maxRadius;
    ctx.roundRect(left, top, width, height, radius);
    return;
  }

  const radius = Math.min(width, height) / 2;
  const pts =
    camera.shape === 'star'
      ? getStarPoints(cx, cy, radius, camera.sides, camera.rotation)
      : getPolygonPoints(cx, cy, radius, camera.sides, camera.rotation);

  pts.forEach((pt, idx) => {
    if (idx === 0) ctx.moveTo(pt.x, pt.y);
    else ctx.lineTo(pt.x, pt.y);
  });
  ctx.closePath();
}

/**
 * Builds an SVG path string inside a normalized (0..100, 0..100) viewBox
 * for rendering the interactive mask outline in the DOM overlay.
 */
export function getCameraSvgOutlinePath(camera: CameraConfig, width: number, height: number): string {
  if (camera.shape === 'circle') {
    const rx = width / 2;
    const ry = height / 2;
    return `M ${rx}, 0 A ${rx} ${ry} 0 1 1 ${rx}, ${height} A ${rx} ${ry} 0 1 1 ${rx}, 0 Z`;
  }

  if (camera.shape === 'rounded') {
    const maxRadius = Math.min(width, height) / 2;
    const r = (Math.max(0, Math.min(50, camera.borderRadius)) / 50) * maxRadius;
    return [
      `M ${r}, 0`,
      `L ${width - r}, 0`,
      `Q ${width}, 0 ${width}, ${r}`,
      `L ${width}, ${height - r}`,
      `Q ${width}, ${height} ${width - r}, ${height}`,
      `L ${r}, ${height}`,
      `Q 0, ${height} 0, ${height - r}`,
      `L 0, ${r}`,
      `Q 0, 0 ${r}, 0 Z`,
    ].join(' ');
  }

  const radius = Math.min(width, height) / 2;
  const cx = width / 2;
  const cy = height / 2;
  const pts =
    camera.shape === 'star'
      ? getStarPoints(cx, cy, radius, camera.sides, camera.rotation)
      : getPolygonPoints(cx, cy, radius, camera.sides, camera.rotation);

  return (
    pts
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${p.x.toFixed(2)} ${p.y.toFixed(2)}`)
      .join(' ') + ' Z'
  );
}
