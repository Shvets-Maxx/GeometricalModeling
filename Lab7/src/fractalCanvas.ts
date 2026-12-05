import { PanZoomCanvas } from './common/panZoomCanvas';
import { Vec2 } from './common/vec2';
import { applyPen, crosshair, line, pen, text } from './common/draw';
import { Fractal } from './fractal';
import { LSystem } from './lsystem';

const GridPen = pen('rgb(225,225,225)', 1, undefined, false);
const AxisPen = pen('black', 2, undefined, false);
const LinePen = pen('rgb(30,90,200)', 1.2);
const FillColor = 'rgba(30,90,200,0.157)';

/**
 * Полотно з фракталом. Координатна сітка – з кроком 1 одиниця (як в оригінальній версії ЛР №7),
 * ЛКМ / середня кнопка – панорамування, ПКМ – встановити pivot, колесо – масштаб.
 */
export class FractalCanvas extends PanZoomCanvas {
  fractal!: Fractal;
  pivot = new Vec2(0, 0);
  showPivot = true;
  fill = true;

  onPivotChanged: (() => void) | null = null;

  constructor(host: HTMLElement) {
    super(host);
    this.rebuild(LSystem.kochSnowflake(), 4, 15, 0);
    this.onRightClick = (p) => {
      this.pivot = this.viewport.toWorld(p);
      this.invalidate();
      this.onPivotChanged?.();
    };
  }

  rebuild(system: LSystem, iterations: number, size: number, startHeading: number): void {
    this.fractal = new Fractal(system, iterations, size, startHeading);
    this.invalidate();
  }

  resetView(): void {
    this.viewport.scale = 20;
    this.viewport.offsetX = this.width / 2;
    this.viewport.offsetY = this.height / 2;
    this.invalidate();
    this.onViewChanged?.();
  }

  protected fitInitial(): void {
    this.viewport.scale = 20;
    this.viewport.offsetX = this.width / 2;
    this.viewport.offsetY = this.height / 2;
  }

  protected drawGrid(ctx: CanvasRenderingContext2D): void {
    const vp = this.viewport, w = this.width, h = this.height;
    const minX = -vp.offsetX / vp.scale, maxX = (w - vp.offsetX) / vp.scale;
    const minY = (vp.offsetY - h) / vp.scale, maxY = vp.offsetY / vp.scale;
    // крок 1 одиниця; при дуже дрібному масштабі – більший, щоб сітка не злилась у суцільну заливку
    let step = 1;
    while (step * vp.scale < 8) step *= 5;

    for (let x = Math.floor(minX / step) * step; x <= maxX; x += step) line(ctx, GridPen, vp.toScreen(x, minY), vp.toScreen(x, maxY));
    for (let y = Math.floor(minY / step) * step; y <= maxY; y += step) line(ctx, GridPen, vp.toScreen(minX, y), vp.toScreen(maxX, y));

    const o = vp.toScreen(0, 0);
    line(ctx, AxisPen, { x: 0, y: o.y }, { x: w, y: o.y });
    line(ctx, AxisPen, { x: o.x, y: 0 }, { x: o.x, y: h });
    const s = 8;
    line(ctx, AxisPen, { x: w, y: o.y }, { x: w - s, y: o.y - s / 2 });
    line(ctx, AxisPen, { x: w, y: o.y }, { x: w - s, y: o.y + s / 2 });
    line(ctx, AxisPen, { x: o.x, y: 0 }, { x: o.x - s / 2, y: s });
    line(ctx, AxisPen, { x: o.x, y: 0 }, { x: o.x + s / 2, y: s });

    let labelStep = step;
    while (labelStep * vp.scale < 30) labelStep *= 2;
    for (let x = Math.floor(minX / labelStep) * labelStep; x <= maxX; x += labelStep) {
      if (Math.abs(x) < 1e-9) continue;
      const p = vp.toScreen(x, 0);
      text(ctx, String(x), p.x - 5, p.y + 5, 12, 'black');
    }
    for (let y = Math.floor(minY / labelStep) * labelStep; y <= maxY; y += labelStep) {
      if (Math.abs(y) < 1e-9) continue;
      const p = vp.toScreen(0, y);
      text(ctx, String(y), p.x + 5, p.y - 10, 12, 'black');
    }
    text(ctx, 'X', o.x - 15, o.y + 10, 12, 'black');
    text(ctx, 'Y', o.x + 10, o.y + 5, 12, 'black');
    text(ctx, '0', o.x + 5, o.y + 5, 12, 'black');
  }

  protected renderContent(ctx: CanvasRenderingContext2D): void {
    const f = this.fractal;
    if (f) {
      const vp = this.viewport;
      const stroke = new Path2D();
      const fillPath = new Path2D(); // заливаються лише замкнені ламані (як у WPF-версії)
      let anyClosed = false;
      for (const l of f.polylines) {
        if (l.length < 2) continue;
        const first = l[0], last = l[l.length - 1];
        const closed = (first.x - last.x) ** 2 + (first.y - last.y) ** 2 < 1e-12;
        const sub = new Path2D();
        const s0 = vp.toScreen(first.x, first.y);
        sub.moveTo(s0.x, s0.y);
        for (let i = 1; i < l.length; i++) {
          const s = vp.toScreen(l[i].x, l[i].y);
          sub.lineTo(s.x, s.y);
        }
        if (closed) { sub.closePath(); fillPath.addPath(sub); anyClosed = true; }
        stroke.addPath(sub);
      }
      if (this.fill && anyClosed) {
        ctx.fillStyle = FillColor;
        ctx.fill(fillPath, 'evenodd');
      }
      applyPen(ctx, LinePen);
      ctx.stroke(stroke);
    }
    if (this.showPivot) crosshair(ctx, this.viewport.toScreen(this.pivot), 6, 9);
  }
}
