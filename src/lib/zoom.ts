export type Zoom = { scale: number; x: number; y: number };
type Size = { width: number; height: number };

export const NO_ZOOM: Zoom = { scale: 1, x: 0, y: 0 };
const MAX_SCALE = 4;

/** Zooms around a point, which stays under the fingers, then moves. The picture never leaves its frame. */
export function zoomBy(zoom: Zoom, by: number, at: { x: number; y: number }, move: { x: number; y: number }, size: Size): Zoom {
  'worklet';
  const scale = Math.min(MAX_SCALE, Math.max(1, zoom.scale * by));
  const ratio = scale / zoom.scale;
  const keepInside = (offset: number, length: number) => Math.min(0, Math.max(length * (1 - scale), offset));
  return {
    scale,
    x: keepInside(at.x - (at.x - zoom.x) * ratio + move.x, size.width),
    y: keepInside(at.y - (at.y - zoom.y) * ratio + move.y, size.height),
  };
}
