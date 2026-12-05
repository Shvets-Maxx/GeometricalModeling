import { fmt } from './format';

/** Точка / вектор у просторі (незмінний). */
export class Vec3 {
  constructor(public readonly x: number, public readonly y: number, public readonly z: number) {}

  add(b: Vec3): Vec3 { return new Vec3(this.x + b.x, this.y + b.y, this.z + b.z); }
  sub(b: Vec3): Vec3 { return new Vec3(this.x - b.x, this.y - b.y, this.z - b.z); }
  mul(k: number): Vec3 { return new Vec3(this.x * k, this.y * k, this.z * k); }
  div(k: number): Vec3 { return new Vec3(this.x / k, this.y / k, this.z / k); }

  get length(): number { return Math.sqrt(this.x * this.x + this.y * this.y + this.z * this.z); }

  static lerp(a: Vec3, b: Vec3, t: number): Vec3 { return a.add(b.sub(a).mul(t)); }

  toString(): string { return `(${fmt(this.x, 2)}; ${fmt(this.y, 2)}; ${fmt(this.z, 2)})`; }
}
