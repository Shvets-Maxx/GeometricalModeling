import { PanZoomCanvas } from '../common/panZoomCanvas';
import { Point, Vec2 } from '../common/vec2';
import { pen, polyline, line, circle, crosshair, applyPen, Pen } from '../common/draw';
import { BezierContour, BezierNode, HandleKind } from '../common/bezierContour';

const CurvePen = pen('rgb(25,70,190)', 2.4, undefined, false);
const SelSegPen = pen('rgb(255,150,0)', 5, undefined, false);
const PolyPen = pen('rgb(160,160,160)', 1, [4, 3], false);
const HandleLinePen = pen('rgb(120,180,120)', 1, undefined, false);
const HandleFill = 'rgb(40,170,60)';
const NodeFill = 'rgb(220,30,30)';
const BreakFill = 'rgb(40,40,40)';

const outlinePen = (selected: boolean): Pen => pen(selected ? 'orange' : 'white', selected ? 2.5 : 1, undefined, false);

/**
 * Редактор криволінійного контуру: малює криві Безьє, характеристичні багатокутники,
 * дозволяє перетягувати точки мишею. У режимі smoothMode (ЛР №4) підтримує гладкість 1-го порядку.
 */
export class ContourCanvas extends PanZoomCanvas {
  contour!: BezierContour;
  showPolygon = true;
  showPoints = true;
  stepsPerSegment = 40;
  /** ЛР №4: забезпечувати гладкість у вузлових точках. */
  smoothMode = false;
  /** ЛР №4: рівні довжини реперних векторів у вузлі (C1) замість лише колінеарності (G1). */
  equalLengths = false;
  editable = true;
  pivot = new Vec2(0, 0);

  selectedNode = -1;
  selectedKind: HandleKind = 'anchor';
  selectedSegment = -1;

  onSelectionChanged: (() => void) | null = null;
  onContourEdited: (() => void) | null = null;
  onNodeDoubleClicked: ((node: number) => void) | null = null;

  private dragging = false;

  constructor(host: HTMLElement) {
    super(host);
    this.canvas.addEventListener('dblclick', (e) => {
      if (!this.editable || !this.contour) return;
      const hit = this.hitPoint(this.pos(e));
      if (hit && hit.kind === 'anchor') this.onNodeDoubleClicked?.(hit.node);
    });
  }

  protected fitInitial(): void { this.fitView(); }

  private fitView(): void {
    if (!this.contour || this.width <= 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const p of this.contour.allPoints()) {
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    }
    this.viewport.fit(minX, minY, maxX, maxY, this.width, this.height, 50);
  }

  fitToContent(): void {
    this.fitView();
    this.markViewChangedByUser();
    this.invalidate();
    this.onViewChanged?.();
  }

  private s(p: Vec2): Point { return this.viewport.toScreen(p); }

  protected renderContent(ctx: CanvasRenderingContext2D): void {
    const c = this.contour;
    if (!c) return;

    if (this.selectedSegment >= 0 && this.selectedSegment < c.segmentCount)
      polyline(ctx, SelSegPen, c.sampleSegment(this.selectedSegment, this.stepsPerSegment).map((p) => this.s(p)));
    polyline(ctx, CurvePen, c.sample(this.stepsPerSegment).map((p) => this.s(p)));

    if (this.showPolygon)
      for (let i = 0; i < c.segmentCount; i++) polyline(ctx, PolyPen, c.getSegment(i).map((p) => this.s(p)));

    if (this.showPoints) {
      c.nodes.forEach((n, i) => {
        if (!this.showPolygon) {
          line(ctx, HandleLinePen, this.s(n.in_), this.s(n.anchor));
          line(ctx, HandleLinePen, this.s(n.anchor), this.s(n.out));
        }
        this.drawHandle(ctx, n.in_, i === this.selectedNode && this.selectedKind === 'in');
        this.drawHandle(ctx, n.out, i === this.selectedNode && this.selectedKind === 'out');
      });
      c.nodes.forEach((n, i) => this.drawAnchor(ctx, n, i === this.selectedNode && this.selectedKind === 'anchor'));
    }

    crosshair(ctx, this.s(this.pivot), 6, 10);
  }

  private drawHandle(ctx: CanvasRenderingContext2D, p: Vec2, selected: boolean): void {
    circle(ctx, this.s(p), selected ? 6 : 4.5, HandleFill, outlinePen(selected));
  }

  private drawAnchor(ctx: CanvasRenderingContext2D, n: BezierNode, selected: boolean): void {
    const s = this.s(n.anchor);
    const r = selected ? 7 : 5.5;
    const rect = (half: number, fill: string, stroke: Pen) => {
      ctx.fillStyle = fill;
      ctx.fillRect(s.x - half, s.y - half, 2 * half, 2 * half);
      applyPen(ctx, stroke);
      ctx.strokeRect(s.x - half, s.y - half, 2 * half, 2 * half);
    };
    if (!this.smoothMode) rect(r - 1, BreakFill, outlinePen(selected));
    else if (n.smooth) circle(ctx, s, r, NodeFill, outlinePen(selected));
    else rect(r, NodeFill, pen(selected ? 'orange' : 'black', 2, undefined, false));
  }

  private hitPoint(screen: Point): { node: number; kind: HandleKind } | null {
    if (!this.contour || !this.showPoints) return null;
    let best = 9;
    let res: { node: number; kind: HandleKind } | null = null;
    this.contour.nodes.forEach((n, i) => {
      for (const k of ['anchor', 'in', 'out'] as HandleKind[]) {
        let d = Vec2.dist(this.s(n.get(k)), screen);
        if (k === 'anchor') d -= 0.5;
        if (d < best) { best = d; res = { node: i, kind: k }; }
      }
    });
    return res;
  }

  private hitSegment(screen: Point): number {
    if (!this.contour) return -1;
    let best = 7, res = -1;
    for (let i = 0; i < this.contour.segmentCount; i++)
      for (const p of this.contour.sampleSegment(i, this.stepsPerSegment)) {
        const d = Vec2.dist(this.s(p), screen);
        if (d < best) { best = d; res = i; }
      }
    return res;
  }

  protected onLeftDown(screen: Point): boolean {
    if (!this.editable || !this.contour) return false;
    const hit = this.hitPoint(screen);
    if (hit) {
      const n = this.contour.segmentCount;
      this.selectedNode = hit.node;
      this.selectedKind = hit.kind;
      this.selectedSegment = hit.kind === 'in' ? (hit.node - 1 + n) % n : hit.node;
      this.dragging = true;
      this.canvas.style.cursor = 'grabbing';
      this.onSelectionChanged?.();
      this.invalidate();
      return true;
    }
    const seg = this.hitSegment(screen);
    if (seg >= 0) {
      this.selectedSegment = seg;
      this.selectedNode = -1;
      this.onSelectionChanged?.();
      this.invalidate();
      return true;
    }
    return false;
  }

  protected onLeftDrag(screen: Point): void {
    if (!this.dragging || this.selectedNode < 0) return;
    this.movePoint(this.selectedNode, this.selectedKind, this.viewport.toWorld(screen));
    this.onContourEdited?.();
    this.invalidate();
  }

  protected onLeftUp(): void {
    this.dragging = false;
    this.canvas.style.cursor = '';
  }

  /** Переміщення точки характеристичного багатокутника з урахуванням умов гладкості. */
  movePoint(nodeIndex: number, kind: HandleKind, target: Vec2): void {
    const n = this.contour.nodes[nodeIndex];
    if (kind === 'anchor' && this.smoothMode) {
      // вузол переміщується разом зі своїми реперними точками – дотична зберігається
      const d = target.sub(n.anchor);
      n.anchor = target;
      n.in_ = n.in_.add(d);
      n.out = n.out.add(d);
    } else {
      n.set(kind, target);
      if (this.smoothMode) this.contour.enforceSmoothness(nodeIndex, kind, this.equalLengths);
    }
  }

  clearSelection(): void {
    this.selectedNode = -1;
    this.selectedSegment = -1;
    this.onSelectionChanged?.();
  }
}
