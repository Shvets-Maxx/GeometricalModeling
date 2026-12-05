import { Mat3 } from './mat3';
import { Viewport2D } from './viewport';
import { Pen, pen, line, polyline, text } from './draw';
import { Point, Vec2 } from './vec2';

/** Координатна сітка та осі з підписами. Крок сітки підбирається автоматично під масштаб. */
const MinorPen = pen('rgb(236,236,236)', 1, undefined, false);
const MajorPen = pen('rgb(214,214,214)', 1, undefined, false);
export const GridAxisPen = pen('rgb(40,40,40)', 1.5, undefined, false);
const LabelColor = 'dimgray';

export function niceStep(scale: number, minPixels = 40): number {
  const raw = minPixels / scale;
  const pow = Math.pow(10, Math.floor(Math.log10(raw)));
  for (const m of [1, 2, 5, 10]) if (m * pow >= raw) return m * pow;
  return 10 * pow;
}

export function formatNum(v: number): string {
  const r = Math.round(v * 1e6) / 1e6;
  return Object.is(r, -0) ? '0' : String(r);
}

const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);

export function drawGrid(
  ctx: CanvasRenderingContext2D, vp: Viewport2D, width: number, height: number,
  labels = true, xName = 'X', yName = 'Y',
): void {
  const step = niceStep(vp.scale);
  const minor = step / 5;
  const tl = vp.toWorld({ x: 0, y: 0 });
  const br = vp.toWorld({ x: width, y: height });
  const minX = tl.x, maxX = br.x, minY = br.y, maxY = tl.y;

  const lines = (p: Pen, s: number) => {
    for (let x = Math.floor(minX / s) * s; x <= maxX; x += s) line(ctx, p, vp.toScreen(x, minY), vp.toScreen(x, maxY));
    for (let y = Math.floor(minY / s) * s; y <= maxY; y += s) line(ctx, p, vp.toScreen(minX, y), vp.toScreen(maxX, y));
  };
  if (minor * vp.scale >= 6) lines(MinorPen, minor);
  lines(MajorPen, step);

  const o = vp.toScreen(0, 0);
  line(ctx, GridAxisPen, { x: 0, y: o.y }, { x: width, y: o.y });
  line(ctx, GridAxisPen, { x: o.x, y: 0 }, { x: o.x, y: height });
  drawArrow(ctx, { x: width - 2, y: o.y }, { x: 1, y: 0 });
  drawArrow(ctx, { x: o.x, y: 2 }, { x: 0, y: -1 });

  if (!labels) return;

  const ly = clamp(o.y + 3, 0, height - 16);
  for (let x = Math.floor(minX / step) * step; x <= maxX; x += step) {
    if (Math.abs(x) < step * 1e-6) continue;
    const p = vp.toScreen(x, 0);
    text(ctx, formatNum(x), p.x + 2, ly, 10, LabelColor);
  }
  const lx = clamp(o.x + 3, 0, width - 30);
  for (let y = Math.floor(minY / step) * step; y <= maxY; y += step) {
    if (Math.abs(y) < step * 1e-6) continue;
    const p = vp.toScreen(0, y);
    text(ctx, formatNum(y), lx, p.y - 14, 10, LabelColor);
  }
  text(ctx, xName, width - 14, clamp(o.y - 18, 0, height - 16), 12, 'black');
  text(ctx, yName, clamp(o.x + 8, 0, width - 12), 4, 12, 'black');
  text(ctx, '0', o.x + 3, o.y + 2, 10, LabelColor);
}

/**
 * Сітка в перетвореній (афінній / проективній) системі координат:
 * лінії x = const, y = const у межах [-range, range] пропускаються через mapping.
 */
export function drawMappedGrid(ctx: CanvasRenderingContext2D, vp: Viewport2D, mapping: Mat3, range: number, step: number): void {
  const samples = 60;
  for (let v = -range; v <= range + 1e-9; v += step) {
    const p = Math.abs(v) < 1e-9 ? GridAxisPen : MajorPen;
    drawMappedLine(ctx, vp, mapping, new Vec2(v, -range), new Vec2(v, range), samples, p);
    drawMappedLine(ctx, vp, mapping, new Vec2(-range, v), new Vec2(range, v), samples, p);
  }

  const os = vp.toScreen(mapping.transform(new Vec2(0, 0)));
  text(ctx, '0', os.x + 3, os.y + 2, 10, LabelColor);
  for (let v = step * 2; v <= range + 1e-9; v += step * 2) {
    if (mapping.w(new Vec2(v, 0)) > 1e-6) {
      const p = vp.toScreen(mapping.transform(new Vec2(v, 0)));
      text(ctx, formatNum(v), p.x + 2, p.y + 2, 10, LabelColor);
    }
    if (mapping.w(new Vec2(0, v)) > 1e-6) {
      const p = vp.toScreen(mapping.transform(new Vec2(0, v)));
      text(ctx, formatNum(v), p.x + 3, p.y - 14, 10, LabelColor);
    }
  }
  if (mapping.w(new Vec2(range, 0)) > 1e-6) {
    const px = vp.toScreen(mapping.transform(new Vec2(range, 0)));
    text(ctx, 'X', px.x + 4, px.y - 8, 12, 'black');
  }
  if (mapping.w(new Vec2(0, range)) > 1e-6) {
    const py = vp.toScreen(mapping.transform(new Vec2(0, range)));
    text(ctx, 'Y', py.x + 4, py.y - 16, 12, 'black');
  }
}

export function drawMappedLine(
  ctx: CanvasRenderingContext2D, vp: Viewport2D, mapping: Mat3, a: Vec2, b: Vec2, samples: number, p: Pen,
): void {
  const pts: (Point | null)[] = [];
  for (let i = 0; i <= samples; i++) {
    const q = Vec2.lerp(a, b, i / samples);
    pts.push(mapping.w(q) <= 1e-6 ? null : vp.toScreen(mapping.transform(q)));
  }
  polyline(ctx, p, pts);
}

function drawArrow(ctx: CanvasRenderingContext2D, tip: Point, dir: Point): void {
  const n = { x: -dir.y, y: dir.x };
  line(ctx, GridAxisPen, tip, { x: tip.x - dir.x * 9 + n.x * 4, y: tip.y - dir.y * 9 + n.y * 4 });
  line(ctx, GridAxisPen, tip, { x: tip.x - dir.x * 9 - n.x * 4, y: tip.y - dir.y * 9 - n.y * 4 });
}
