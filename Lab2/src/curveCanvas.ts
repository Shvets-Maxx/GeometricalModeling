import { PanZoomCanvas } from './common/panZoomCanvas';
import { Mat3 } from './common/mat3';
import { Point, Vec2 } from './common/vec2';
import { pen, polyline, line, circle, crosshair, Pen } from './common/draw';
import { Hypocycloid } from './hypocycloid';

const CurvePen = pen('rgb(25,80,200)', 2.2, undefined, false);
const FixedPen = pen('rgb(150,150,150)', 1.2, [6, 4], false);
const RollingPen = pen('rgb(0,150,120)', 1.5, undefined, false);
const TangentPen = pen('rgb(220,40,40)', 1.8, undefined, false);
const NormalPen = pen('rgb(30,160,40)', 1.8, undefined, false);
const OscPen = pen('rgb(170,70,200)', 1.2, [4, 3], false);
const WhiteRim = pen('white', 1);

/**
 * Полотно з гіпоциклоїдою. Усі елементи (крива, дотична, нормаль, кола) проходять через
 * матрицю placement – евклідове перетворення (зсув + обертання навколо довільної точки).
 */
export class CurveCanvas extends PanZoomCanvas {
  curve = new Hypocycloid();
  placement = Mat3.identity;
  /** Параметр t точки, для якої будуються дотична, нормаль і коло кривини. */
  t0 = 0.6;
  /** Крива малюється від 0 до drawUntil (для анімації «кочення»); null – повністю. */
  drawUntil: number | null = null;

  showFixedCircle = true;
  showRollingCircle = false;
  showTangent = true;
  showNormal = true;
  showOsculating = true;
  showSpecialPoints = true;

  inflections: number[] = [];
  cusps: number[] = [];
  pivot = new Vec2(0, 0);

  onPointPicked: ((t: number) => void) | null = null;
  private dragging = false;

  protected fitInitial(): void {
    const e = this.curve.R + 1;
    this.viewport.fit(-e, -e, e, e, this.width, this.height, 40);
  }

  private s(p: Vec2): Point { return this.viewport.toScreen(this.placement.transform(p)); }

  private drawPolyline(ctx: CanvasRenderingContext2D, pts: Vec2[], p: Pen, closed = false): void {
    if (pts.length < 2) return;
    polyline(ctx, p, pts.map((q) => this.s(q)), closed);
  }

  private drawCircle(ctx: CanvasRenderingContext2D, c: Vec2, radius: number, p: Pen): void {
    const pts: Vec2[] = [];
    for (let i = 0; i <= 180; i++) {
      const a = (2 * Math.PI * i) / 180;
      pts.push(new Vec2(c.x + radius * Math.cos(a), c.y + radius * Math.sin(a)));
    }
    this.drawPolyline(ctx, pts, p, true);
  }

  private dot(ctx: CanvasRenderingContext2D, p: Vec2, fill: string, size = 4): void {
    circle(ctx, this.s(p), size, fill, WhiteRim);
  }

  protected renderContent(ctx: CanvasRenderingContext2D): void {
    const c = this.curve;
    if (this.showFixedCircle) this.drawCircle(ctx, new Vec2(0, 0), c.R, FixedPen);

    const tEnd = this.drawUntil ?? c.tMax;
    this.drawPolyline(ctx, c.sample(0, tEnd), CurvePen);

    if (this.showRollingCircle && this.drawUntil !== null) {
      const t = this.drawUntil;
      const rc = c.rollingCenter(t), p = c.point(t);
      this.drawCircle(ctx, rc, c.r, RollingPen);
      line(ctx, RollingPen, this.s(rc), this.s(p));
      this.dot(ctx, rc, 'seagreen', 3);
      this.dot(ctx, p, 'orangered', 5);
    }

    if (this.showSpecialPoints && this.drawUntil === null) {
      for (const t of this.cusps) this.dot(ctx, c.point(t), 'darkorange', 4);
      for (const t of this.inflections) this.dot(ctx, c.point(t), 'mediumvioletred', 4);
    }

    if (this.drawUntil === null) {
      const T0 = this.t0;
      const p0 = c.point(T0);
      const len = c.R * 0.6;
      if (c.d1(T0).length > 1e-9) {
        const tg = c.tangent(T0), nr = c.normal(T0);
        if (this.showTangent) line(ctx, TangentPen, this.s(p0.sub(tg.mul(len))), this.s(p0.add(tg.mul(len))));
        if (this.showNormal) line(ctx, NormalPen, this.s(p0.sub(nr.mul(len))), this.s(p0.add(nr.mul(len))));
        if (this.showOsculating) {
          const rho = c.curvatureRadius(T0);
          if (rho > 1e-9 && rho < 50 * c.R) {
            const cc = c.curvatureCenter(T0);
            this.drawCircle(ctx, cc, rho, OscPen);
            this.dot(ctx, cc, 'mediumpurple', 3);
          }
        }
      }
      this.dot(ctx, p0, 'red', 5);
    }

    crosshair(ctx, this.viewport.toScreen(this.pivot), 6, 10);
  }

  pickT(screen: Point, tolerance = 10): number | null {
    const c = this.curve;
    const n = c.turns * 1440;
    let best = tolerance, bestT = -1;
    for (let i = 0; i <= n; i++) {
      const t = (c.tMax * i) / n;
      const dist = Vec2.dist(this.s(c.point(t)), screen);
      if (dist < best) { best = dist; bestT = t; }
    }
    return bestT < 0 ? null : bestT;
  }

  protected onLeftDown(screen: Point): boolean {
    if (this.drawUntil !== null) return false;
    const t = this.pickT(screen);
    if (t === null) return false;
    this.dragging = true;
    this.t0 = t;
    this.onPointPicked?.(t);
    this.invalidate();
    return true;
  }

  protected onLeftDrag(screen: Point): void {
    if (!this.dragging) return;
    const t = this.pickT(screen, 40);
    if (t === null) return;
    this.t0 = t;
    this.onPointPicked?.(t);
    this.invalidate();
  }

  protected onLeftUp(): void { this.dragging = false; }
}
