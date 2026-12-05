import { Vec2 } from './vec2';

/**
 * Матриця 3x3 для однорідних координат на площині (вектор-стовпчик: p' = M·p).
 * Елементи зберігаються по рядках: m[0..2] – перший рядок і т.д.
 */
export class Mat3 {
  readonly m: readonly number[];

  constructor(
    m00: number, m01: number, m02: number,
    m10: number, m11: number, m12: number,
    m20: number, m21: number, m22: number,
  ) {
    this.m = [m00, m01, m02, m10, m11, m12, m20, m21, m22];
  }

  get m00() { return this.m[0]; } get m01() { return this.m[1]; } get m02() { return this.m[2]; }
  get m10() { return this.m[3]; } get m11() { return this.m[4]; } get m12() { return this.m[5]; }
  get m20() { return this.m[6]; } get m21() { return this.m[7]; } get m22() { return this.m[8]; }

  static readonly identity = new Mat3(1, 0, 0, 0, 1, 0, 0, 0, 1);

  static translation(dx: number, dy: number): Mat3 {
    return new Mat3(1, 0, dx, 0, 1, dy, 0, 0, 1);
  }

  static rotation(angleDeg: number, cx: number, cy: number): Mat3 {
    const a = (angleDeg * Math.PI) / 180;
    const c = Math.cos(a), s = Math.sin(a);
    return Mat3.translation(cx, cy).mul(new Mat3(c, -s, 0, s, c, 0, 0, 0, 1)).mul(Mat3.translation(-cx, -cy));
  }

  static scaling(kx: number, ky: number, cx: number, cy: number): Mat3 {
    return Mat3.translation(cx, cy).mul(new Mat3(kx, 0, 0, 0, ky, 0, 0, 0, 1)).mul(Mat3.translation(-cx, -cy));
  }

  static pointSymmetry(cx: number, cy: number): Mat3 {
    return Mat3.scaling(-1, -1, cx, cy);
  }

  mul(b: Mat3): Mat3 {
    const a = this.m, c = b.m;
    const r: number[] = new Array(9);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        r[i * 3 + j] = a[i * 3] * c[j] + a[i * 3 + 1] * c[3 + j] + a[i * 3 + 2] * c[6 + j];
    return new Mat3(r[0], r[1], r[2], r[3], r[4], r[5], r[6], r[7], r[8]);
  }

  transform(p: Vec2): Vec2 {
    const m = this.m;
    const x = m[0] * p.x + m[1] * p.y + m[2];
    const y = m[3] * p.x + m[4] * p.y + m[5];
    let w = m[6] * p.x + m[7] * p.y + m[8];
    if (Math.abs(w) < 1e-12) w = w < 0 ? -1e-12 : 1e-12;
    return new Vec2(x / w, y / w);
  }

  /** Знаменник (w) для точки – потрібен, щоб не малювати через «нескінченність». */
  w(p: Vec2): number {
    return this.m[6] * p.x + this.m[7] * p.y + this.m[8];
  }
}
