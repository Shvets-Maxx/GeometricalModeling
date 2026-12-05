import { fmt } from './format';

/** Точка / вектор на площині. Незмінний (кожна операція повертає новий об'єкт). */
export class Vec2 {
  constructor(public readonly x: number, public readonly y: number) {}

  add(b: Vec2): Vec2 { return new Vec2(this.x + b.x, this.y + b.y); }
  sub(b: Vec2): Vec2 { return new Vec2(this.x - b.x, this.y - b.y); }
  mul(k: number): Vec2 { return new Vec2(this.x * k, this.y * k); }
  div(k: number): Vec2 { return new Vec2(this.x / k, this.y / k); }
  neg(): Vec2 { return new Vec2(-this.x, -this.y); }

  get length(): number { return Math.sqrt(this.x * this.x + this.y * this.y); }

  normalized(): Vec2 {
    const l = this.length;
    return l < 1e-12 ? new Vec2(0, 0) : new Vec2(this.x / l, this.y / l);
  }

  rotated(angleRad: number): Vec2 {
    const c = Math.cos(angleRad), s = Math.sin(angleRad);
    return new Vec2(this.x * c - this.y * s, this.x * s + this.y * c);
  }

  static dot(a: Vec2, b: Vec2): number { return a.x * b.x + a.y * b.y; }
  static cross(a: Vec2, b: Vec2): number { return a.x * b.y - a.y * b.x; }
  static lerp(a: Vec2, b: Vec2, t: number): Vec2 {
    return new Vec2(a.x + (b.x - a.x) * t, a.y + (b.y - a.y) * t);
  }
  static dist(a: Point, b: Point): number { return Math.hypot(a.x - b.x, a.y - b.y); }

  toString(): string { return `(${fmt(this.x)}; ${fmt(this.y)})`; }
}

export interface Point { x: number; y: number; }
