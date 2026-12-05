import { Point, Vec2 } from './vec2';

/** Перетворення світових координат (вісь Y вгору) в екранні (пікселі, Y вниз). */
export class Viewport2D {
  scale = 20; // пікселів на одиницю
  offsetX = 0; // екранна позиція світового (0,0)
  offsetY = 0;

  toScreen(x: number, y: number): Point;
  toScreen(p: Vec2): Point;
  toScreen(a: number | Vec2, b?: number): Point {
    const x = typeof a === 'number' ? a : a.x;
    const y = typeof a === 'number' ? b! : a.y;
    return { x: this.offsetX + x * this.scale, y: this.offsetY - y * this.scale };
  }

  toWorld(screen: Point): Vec2 {
    return new Vec2((screen.x - this.offsetX) / this.scale, (this.offsetY - screen.y) / this.scale);
  }

  centerOn(worldX: number, worldY: number, width: number, height: number): void {
    this.offsetX = width / 2 - worldX * this.scale;
    this.offsetY = height / 2 + worldY * this.scale;
  }

  zoomAt(factor: number, anchor: Point): void {
    const newScale = this.scale * factor;
    if (newScale < 0.01 || newScale > 5000) return;
    this.offsetX = anchor.x - (anchor.x - this.offsetX) * factor;
    this.offsetY = anchor.y - (anchor.y - this.offsetY) * factor;
    this.scale = newScale;
  }

  fit(minX: number, minY: number, maxX: number, maxY: number, width: number, height: number, margin = 40): void {
    const w = Math.max(maxX - minX, 1e-6);
    const h = Math.max(maxY - minY, 1e-6);
    const s = Math.min((width - 2 * margin) / w, (height - 2 * margin) / h);
    if (s > 0 && Number.isFinite(s)) this.scale = s;
    this.centerOn((minX + maxX) / 2, (minY + maxY) / 2, width, height);
  }
}
