import { Vec3 } from './common/vec3';

export type PatchKey = 'W00' | 'W10' | 'W01' | 'W11' | 'P00z' | 'P10z' | 'P01z' | 'P11z';

/**
 * Білінійна порція поверхні в дробово-раціональному вигляді (варіант 15):
 *
 *            Σ Σ wij · Pij · Bi(u) · Bj(v)
 *   r(u,v) = ─────────────────────────────,   B0(t) = 1 − t,  B1(t) = t,   u, v ∈ [0; 1]
 *            Σ Σ wij · Bi(u) · Bj(v)
 *
 * Pij – кутові точки порції, wij – їх ваги (при всіх wij = 1 – звичайна білінійна порція).
 */
export class RationalBilinearPatch {
  P00 = new Vec3(0, 0, 0);
  P10 = new Vec3(120, 0, 60);
  P01 = new Vec3(0, 120, 60);
  P11 = new Vec3(120, 120, 0);
  W00 = 1;
  W10 = 1;
  W01 = 1;
  W11 = 3;

  clone(): RationalBilinearPatch { return Object.assign(new RationalBilinearPatch(), this); }

  point(u: number, v: number): Vec3 {
    const b00 = (1 - u) * (1 - v) * this.W00;
    const b10 = u * (1 - v) * this.W10;
    const b01 = (1 - u) * v * this.W01;
    const b11 = u * v * this.W11;
    let den = b00 + b10 + b01 + b11;
    if (Math.abs(den) < 1e-12) den = 1e-12;
    return this.P00.mul(b00).add(this.P10.mul(b10)).add(this.P01.mul(b01)).add(this.P11.mul(b11)).div(den);
  }

  /** Для u, v ∈ [0; 1] знаменник – білінійна інтерполяція ваг, тому достатньо, щоб усі ваги були > 0. */
  weightsValid(): boolean {
    return this.W00 > 0 && this.W10 > 0 && this.W01 > 0 && this.W11 > 0;
  }

  get(key: PatchKey): number {
    switch (key) {
      case 'P00z': return this.P00.z;
      case 'P10z': return this.P10.z;
      case 'P01z': return this.P01.z;
      case 'P11z': return this.P11.z;
      default: return this[key];
    }
  }

  set(key: PatchKey, v: number): void {
    const withZ = (p: Vec3) => new Vec3(p.x, p.y, v);
    switch (key) {
      case 'P00z': this.P00 = withZ(this.P00); break;
      case 'P10z': this.P10 = withZ(this.P10); break;
      case 'P01z': this.P01 = withZ(this.P01); break;
      case 'P11z': this.P11 = withZ(this.P11); break;
      default: this[key] = v;
    }
  }
}
