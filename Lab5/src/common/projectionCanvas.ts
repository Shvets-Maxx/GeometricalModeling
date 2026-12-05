import { PanZoomCanvas } from './panZoomCanvas';
import { Vec3 } from './vec3';
import { Vec2 } from './vec2';
import { drawGrid } from './grid';
import { line, pen, polyline, circle, text } from './draw';
import { axisH, axisV, Marker3D, Polyline3D, project, ProjectionPlane, projectionTitle } from './projection';

const WhiteRim = pen('white', 1);

/**
 * Полотно однієї проекції: проектує 3D-ламані сцени на вибрану площину та малює їх
 * поверх сітки з підписами відповідних осей.
 */
export class ProjectionCanvas extends PanZoomCanvas {
  sceneProvider: (() => Polyline3D[]) | null = null;
  markers: Marker3D[] = [];
  overviewYaw = 135;
  overviewPitch = 25;

  constructor(host: HTMLElement, public plane: ProjectionPlane) {
    super(host);
  }

  p(v: Vec3): Vec2 { return project(v, this.plane, this.overviewYaw, this.overviewPitch); }

  protected drawGrid(ctx: CanvasRenderingContext2D): void {
    if (this.plane === ProjectionPlane.Overview) {
      const o = this.viewport.toScreen(this.p(new Vec3(0, 0, 0)));
      const axes: [string, Vec3, string][] = [
        ['X', new Vec3(1, 0, 0), 'red'], ['Y', new Vec3(0, 1, 0), 'green'], ['Z', new Vec3(0, 0, 1), 'blue'],
      ];
      const len = 80 / this.viewport.scale;
      for (const [name, dir, color] of axes) {
        const e = this.viewport.toScreen(this.p(dir.mul(len)));
        line(ctx, pen(color, 1.5, undefined, false), o, e);
        text(ctx, name, e.x + 3, e.y - 8, 12, color);
      }
    } else {
      drawGrid(ctx, this.viewport, this.width, this.height, true, axisH(this.plane), axisV(this.plane));
    }
  }

  protected renderContent(ctx: CanvasRenderingContext2D): void {
    if (this.sceneProvider)
      for (const pl of this.sceneProvider()) {
        if (pl.points.length < 2) continue;
        polyline(ctx, pl.pen, pl.points.map((q) => this.viewport.toScreen(this.p(q))), pl.closed);
      }

    for (const m of this.markers) {
      const s = this.viewport.toScreen(this.p(m.p));
      circle(ctx, s, 4, m.color, WhiteRim);
      if (m.label) text(ctx, m.label, s.x + 6, s.y - 6, 11, m.color);
    }

    ctx.fillStyle = 'rgba(255,255,255,0.86)';
    ctx.fillRect(4, 4, 290, 20);
    text(ctx, projectionTitle(this.plane), 8, 7, 13, 'black', true);
  }

  fitToScene(margin = 40): void {
    if (!this.sceneProvider || this.width <= 0) return;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const pl of this.sceneProvider())
      for (const v of pl.points) {
        const q = this.p(v);
        minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
        minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
      }
    if (minX > maxX) return;
    this.viewport.fit(minX, minY, maxX, maxY, this.width, this.height, margin);
    this.invalidate();
  }

  protected fitInitial(): void { this.fitToScene(40); }
}

/**
 * Чотири види (епюр): спереду, збоку, зверху і загальний вигляд у сітці 2×2.
 * mode = 'all' – усі (загальний вигляд за бажанням), інакше – лише одна проекція на весь простір.
 */
export class ProjectionViews {
  readonly front: ProjectionCanvas;
  readonly side: ProjectionCanvas;
  readonly top: ProjectionCanvas;
  readonly over: ProjectionCanvas;
  private readonly cells: HTMLElement[];

  constructor(host: HTMLElement, scene: () => Polyline3D[]) {
    host.classList.add('views', 'v2x2');
    const mk = () => {
      const d = document.createElement('div');
      d.className = 'view';
      host.appendChild(d);
      return d;
    };
    this.cells = [mk(), mk(), mk(), mk()];
    this.front = new ProjectionCanvas(this.cells[0], ProjectionPlane.Y0);
    this.side = new ProjectionCanvas(this.cells[1], ProjectionPlane.X0);
    this.top = new ProjectionCanvas(this.cells[2], ProjectionPlane.Z0);
    this.over = new ProjectionCanvas(this.cells[3], ProjectionPlane.Overview);
    for (const v of this.all) v.sceneProvider = scene;
  }

  get all(): ProjectionCanvas[] { return [this.front, this.side, this.top, this.over]; }

  setMarkers(markers: Marker3D[]): void { for (const v of this.all) v.markers = markers; }
  invalidate(): void { for (const v of this.all) v.invalidate(); }
  fitAll(): void { for (const v of this.all) v.fitToScene(40); }

  setMode(mode: 'all' | ProjectionPlane, showOverview: boolean): void {
    const [f, s, t, o] = this.cells;
    const place = (el: HTMLElement, area: string, visible: boolean) => {
      el.style.gridArea = area;
      el.style.display = visible ? '' : 'none';
    };
    if (mode === 'all') {
      place(f, '1 / 1 / 2 / 2', true);
      place(s, '1 / 2 / 2 / 3', true);
      place(t, '2 / 1 / 3 / 2', true);
      place(o, '2 / 2 / 3 / 3', showOverview);
    } else {
      const only = mode === ProjectionPlane.Z0 ? t : mode === ProjectionPlane.Y0 ? f : s;
      for (const c of this.cells) place(c, '1 / 1 / 3 / 3', c === only);
    }
    requestAnimationFrame(() => requestAnimationFrame(() => this.fitAll()));
  }
}
