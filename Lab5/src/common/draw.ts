import { Point } from './vec2';

/**
 * «Перо» – аналог WPF Pen. Довжини штрихів dash задаються, як у WPF,
 * у товщинах лінії (dash [6, 4] при товщині 2 = 12 px штрих, 8 px проміжок).
 */
export interface Pen {
  color: string;
  width: number;
  dash?: number[];
  round?: boolean;
}

export function pen(color: string, width: number, dash?: number[], round = true): Pen {
  return { color, width, dash, round };
}

export function applyPen(ctx: CanvasRenderingContext2D, p: Pen): void {
  ctx.strokeStyle = p.color;
  ctx.lineWidth = p.width;
  ctx.setLineDash(p.dash ? p.dash.map((d) => d * p.width) : []);
  ctx.lineCap = p.round ? 'round' : 'butt';
  ctx.lineJoin = 'round';
}

export function line(ctx: CanvasRenderingContext2D, p: Pen, a: Point, b: Point): void {
  applyPen(ctx, p);
  ctx.beginPath();
  ctx.moveTo(a.x, a.y);
  ctx.lineTo(b.x, b.y);
  ctx.stroke();
}

/** Ламана; null у масиві розриває лінію (точка «за горизонтом» проективного перетворення). */
export function polyline(ctx: CanvasRenderingContext2D, p: Pen, pts: (Point | null)[], closed = false): void {
  applyPen(ctx, p);
  ctx.beginPath();
  let open = false;
  for (const s of pts) {
    if (!s) { open = false; continue; }
    if (!open) { ctx.moveTo(s.x, s.y); open = true; } else ctx.lineTo(s.x, s.y);
  }
  if (closed) ctx.closePath();
  ctx.stroke();
}

export function circle(ctx: CanvasRenderingContext2D, c: Point, r: number, fill: string | null, stroke: Pen | null): void {
  ctx.beginPath();
  ctx.arc(c.x, c.y, r, 0, Math.PI * 2);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (stroke) { applyPen(ctx, stroke); ctx.stroke(); }
}

export function text(ctx: CanvasRenderingContext2D, s: string, x: number, y: number, size: number, color: string, bold = false): void {
  ctx.font = `${bold ? '600 ' : ''}${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  ctx.fillStyle = color;
  ctx.textBaseline = 'top';
  ctx.textAlign = 'left';
  ctx.fillText(s, x, y);
}

export function crosshair(ctx: CanvasRenderingContext2D, c: Point, r = 5, arm = 9, color = 'magenta'): void {
  const p = pen(color, 1.5);
  circle(ctx, c, r, null, p);
  line(ctx, p, { x: c.x - arm, y: c.y }, { x: c.x + arm, y: c.y });
  line(ctx, p, { x: c.x, y: c.y - arm }, { x: c.x, y: c.y + arm });
}
