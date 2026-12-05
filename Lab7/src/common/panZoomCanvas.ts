import { Viewport2D } from './viewport';
import { drawGrid } from './grid';
import { Point } from './vec2';

/**
 * Базове полотно: координатна сітка, панорамування (середня / права кнопка миші,
 * або ліва – якщо нащадок не перехопив натискання) і масштабування колесом / тачпадом.
 * Аналог PanZoomCanvas з C#-версії, але поверх HTML <canvas>.
 */
export abstract class PanZoomCanvas {
  readonly canvas: HTMLCanvasElement;
  protected readonly ctx: CanvasRenderingContext2D;
  readonly viewport = new Viewport2D();
  showGrid = true;

  width = 0;
  height = 0;

  onViewChanged: (() => void) | null = null;
  onRightClick: ((p: Point) => void) | null = null;
  onPointerMove: ((p: Point) => void) | null = null;

  private userMovedView = false;
  private renderPending = false;
  private panning = false;
  private leftCaptured = false;
  private lastPos: Point = { x: 0, y: 0 };
  private rightDownPos: Point = { x: 0, y: 0 };
  private panButton = -1;

  constructor(host: HTMLElement) {
    this.canvas = document.createElement('canvas');
    this.canvas.className = 'pz-canvas';
    this.canvas.tabIndex = 0;
    host.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d')!;

    new ResizeObserver(() => this.resize()).observe(host);
    window.matchMedia(`(resolution: ${window.devicePixelRatio}dppx)`).addEventListener?.('change', () => this.resize());

    this.canvas.addEventListener('pointerdown', (e) => this.handleDown(e));
    this.canvas.addEventListener('pointermove', (e) => this.handleMove(e));
    this.canvas.addEventListener('pointerup', (e) => this.handleUp(e));
    this.canvas.addEventListener('pointercancel', () => this.cancelDrag());
    this.canvas.addEventListener('wheel', (e) => this.handleWheel(e), { passive: false });
    this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.canvas.addEventListener('auxclick', (e) => e.preventDefault());
  }

  private resize(): void {
    const host = this.canvas.parentElement!;
    const w = host.clientWidth, h = host.clientHeight;
    if (w <= 0 || h <= 0) return;
    const dpr = window.devicePixelRatio || 1;
    this.width = w;
    this.height = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.canvas.style.width = w + 'px';
    this.canvas.style.height = h + 'px';
    // Поки користувач не рухав вигляд, вписуємо вміст при кожній зміні розміру.
    if (!this.userMovedView) this.fitInitial();
    this.renderNow();
    this.onViewChanged?.();
  }

  protected fitInitial(): void {
    this.viewport.centerOn(0, 0, this.width, this.height);
  }

  markViewChangedByUser(): void { this.userMovedView = true; }

  invalidate(): void {
    if (this.renderPending) return;
    this.renderPending = true;
    requestAnimationFrame(() => {
      this.renderPending = false;
      this.renderNow();
    });
  }

  private renderNow(): void {
    if (this.width <= 0) return;
    const ctx = this.ctx;
    const dpr = this.canvas.width / this.width;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = 'white';
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, this.width, this.height);
    ctx.clip();
    if (this.showGrid) this.drawGrid(ctx);
    this.renderContent(ctx);
    ctx.restore();
  }

  protected drawGrid(ctx: CanvasRenderingContext2D): void {
    drawGrid(ctx, this.viewport, this.width, this.height);
  }

  protected abstract renderContent(ctx: CanvasRenderingContext2D): void;

  protected onLeftDown(_p: Point): boolean { return false; }
  protected onLeftDrag(_p: Point): void {}
  protected onLeftUp(_p: Point): void {}

  zoomAtCenter(factor: number): void {
    this.viewport.zoomAt(factor, { x: this.width / 2, y: this.height / 2 });
    this.userMovedView = true;
    this.invalidate();
    this.onViewChanged?.();
  }

  protected pos(e: MouseEvent): Point {
    const r = this.canvas.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  }

  private handleDown(e: PointerEvent): void {
    this.canvas.focus();
    const p = this.pos(e);
    if (e.button === 0 && !e.ctrlKey) {
      if (this.onLeftDown(p)) {
        this.leftCaptured = true;
        this.canvas.setPointerCapture(e.pointerId);
        e.preventDefault();
        return;
      }
      this.startPan(p, e);
    } else if (e.button === 1) {
      this.startPan(p, e);
    } else if (e.button === 2 || (e.button === 0 && e.ctrlKey)) {
      this.rightDownPos = p;
      this.startPan(p, e);
      this.panButton = 2;
    }
  }

  private startPan(p: Point, e: PointerEvent): void {
    this.panning = true;
    this.panButton = e.button;
    this.lastPos = p;
    this.canvas.setPointerCapture(e.pointerId);
    this.canvas.style.cursor = 'move';
    e.preventDefault();
  }

  private handleMove(e: PointerEvent): void {
    const p = this.pos(e);
    this.onPointerMove?.(p);
    if (this.leftCaptured) {
      this.onLeftDrag(p);
      return;
    }
    if (!this.panning) return;
    const dx = p.x - this.lastPos.x, dy = p.y - this.lastPos.y;
    this.viewport.offsetX += dx;
    this.viewport.offsetY += dy;
    this.lastPos = p;
    if (dx !== 0 || dy !== 0) this.userMovedView = true;
    this.invalidate();
    this.onViewChanged?.();
  }

  private handleUp(e: PointerEvent): void {
    const p = this.pos(e);
    if (this.leftCaptured && e.button === 0) {
      this.leftCaptured = false;
      this.canvas.releasePointerCapture(e.pointerId);
      this.onLeftUp(p);
      return;
    }
    if (this.panning) {
      const wasRight = this.panButton === 2;
      this.panning = false;
      this.panButton = -1;
      this.canvas.releasePointerCapture(e.pointerId);
      this.canvas.style.cursor = '';
      if (wasRight && Math.hypot(p.x - this.rightDownPos.x, p.y - this.rightDownPos.y) < 4)
        this.onRightClick?.(p);
    }
  }

  private cancelDrag(): void {
    this.panning = false;
    this.leftCaptured = false;
    this.canvas.style.cursor = '';
  }

  private handleWheel(e: WheelEvent): void {
    e.preventDefault();
    // Колесо миші дає ~100 px за «клік», тачпад – дрібні значення; масштаб пропорційний дельті.
    let dy = e.deltaY;
    if (e.deltaMode === 1) dy *= 33;
    else if (e.deltaMode === 2) dy *= 400;
    const steps = Math.max(-3, Math.min(3, -dy / 100));
    if (Math.abs(steps) < 1e-6) return;
    this.viewport.zoomAt(Math.pow(1.1, steps), this.pos(e));
    this.userMovedView = true;
    this.invalidate();
    this.onViewChanged?.();
  }
}
