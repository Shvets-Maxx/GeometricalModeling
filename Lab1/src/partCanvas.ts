import { PanZoomCanvas } from './common/panZoomCanvas';
import { Mat3 } from './common/mat3';
import { Point, Vec2 } from './common/vec2';
import { pen, polyline, crosshair, Pen } from './common/draw';
import { drawMappedGrid } from './common/grid';
import { LineKind, Primitive } from './model';

export enum CoordinateSystemMode {
  Euclidean,  // звичайна декартова система
  Affine,     // афінна система координат
  Projective, // проективна система координат
}

const ContourPen = pen('rgb(20,60,160)', 2.2);
const HiddenPen = pen('rgb(90,90,90)', 1.2, [6, 4]);
const AxisPen = pen('rgb(200,60,60)', 1, [14, 3, 2, 3]);
const SelectedPen = pen('rgb(255,140,0)', 4);

/**
 * Полотно з деталлю. Ланцюжок перетворень точки деталі:
 *   p (система деталі) → placement (евклідові та афінні перетворення деталі)
 *   → systemMatrix (афінна / проективна система координат) → екран.
 */
export class PartCanvas extends PanZoomCanvas {
  primitives: Primitive[] = [];
  /** Накопичене положення деталі (зсув, обертання, симетрія, масштаб, афінні). */
  placement = Mat3.identity;
  mode = CoordinateSystemMode.Euclidean;
  /** Матриця системи координат (для афінного та проективного режимів). */
  systemMatrix = Mat3.identity;
  selected: Primitive | null = null;
  markerPoint: Vec2 | null = null;

  onPrimitiveClicked: ((p: Primitive) => void) | null = null;

  private get fullMatrix(): Mat3 {
    return this.mode === CoordinateSystemMode.Euclidean ? this.placement : this.systemMatrix.mul(this.placement);
  }

  protected fitInitial(): void {
    this.viewport.fit(-50, -45, 50, 105, this.width, this.height, 30);
  }

  protected drawGrid(ctx: CanvasRenderingContext2D): void {
    if (this.mode === CoordinateSystemMode.Euclidean) super.drawGrid(ctx);
    else drawMappedGrid(ctx, this.viewport, this.systemMatrix, 100, 10);
  }

  protected renderContent(ctx: CanvasRenderingContext2D): void {
    const m = this.fullMatrix;
    for (const prim of this.primitives) {
      const p = prim.kind === LineKind.Contour ? ContourPen : prim.kind === LineKind.Hidden ? HiddenPen : AxisPen;
      if (prim === this.selected) this.drawPrimitive(ctx, prim, m, SelectedPen);
      this.drawPrimitive(ctx, prim, m, p);
    }
    if (this.markerPoint) {
      const wp = this.mode === CoordinateSystemMode.Euclidean ? this.markerPoint : this.systemMatrix.transform(this.markerPoint);
      crosshair(ctx, this.viewport.toScreen(wp));
    }
  }

  private drawPrimitive(ctx: CanvasRenderingContext2D, prim: Primitive, m: Mat3, p: Pen): void {
    // точка «за горизонтом» проективного перетворення розриває лінію
    const pts = prim.sample().map((q) => (m.w(q) <= 1e-9 ? null : this.viewport.toScreen(m.transform(q))));
    polyline(ctx, p, pts);
  }

  hitTest(screen: Point, tolerance = 6): Primitive | null {
    const m = this.fullMatrix;
    let best: Primitive | null = null;
    let bestDist = tolerance;
    for (const prim of this.primitives) {
      if (prim.kind === LineKind.Axis) continue;
      const pts = prim.sample();
      for (let i = 0; i + 1 < pts.length; i++) {
        if (m.w(pts[i]) <= 1e-9 || m.w(pts[i + 1]) <= 1e-9) continue;
        const a = this.viewport.toScreen(m.transform(pts[i]));
        const b = this.viewport.toScreen(m.transform(pts[i + 1]));
        const d = distToSegment(screen, a, b);
        if (d < bestDist) { bestDist = d; best = prim; }
      }
    }
    return best;
  }

  protected onLeftDown(screen: Point): boolean {
    const hit = this.hitTest(screen);
    if (!hit) return false;
    this.selected = hit;
    this.invalidate();
    this.onPrimitiveClicked?.(hit);
    return true;
  }

  getBounds(): { minX: number; minY: number; maxX: number; maxY: number } {
    const m = this.fullMatrix;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const prim of this.primitives)
      for (const p of prim.sample()) {
        if (m.w(p) <= 1e-9) continue;
        const t = m.transform(p);
        minX = Math.min(minX, t.x); maxX = Math.max(maxX, t.x);
        minY = Math.min(minY, t.y); maxY = Math.max(maxY, t.y);
      }
    if (minX > maxX) return { minX: -50, minY: -50, maxX: 50, maxY: 50 };
    return { minX, minY, maxX, maxY };
  }

  fitToContent(): void {
    const r = this.getBounds();
    this.viewport.fit(r.minX, r.minY, r.maxX, r.maxY, this.width, this.height, 30);
    this.markViewChangedByUser();
    this.invalidate();
    this.onViewChanged?.();
  }
}

export function distToSegment(p: Point, a: Point, b: Point): number {
  const abx = b.x - a.x, aby = b.y - a.y;
  const len2 = abx * abx + aby * aby;
  const t = len2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * abx + (p.y - a.y) * aby) / len2));
  return Math.hypot(p.x - (a.x + abx * t), p.y - (a.y + aby * t));
}
