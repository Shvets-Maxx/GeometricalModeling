import { Vec3 } from './vec3';
import { fmt } from './format';

/** Матриця 4x4 для однорідних координат у просторі (вектор-стовпчик: p' = M·p). */
export class Mat4 {
  readonly m: readonly number[];

  constructor(...m: number[]) {
    if (m.length !== 16) throw new Error('Потрібно 16 елементів');
    this.m = m;
  }

  at(r: number, c: number): number { return this.m[r * 4 + c]; }

  static readonly identity = new Mat4(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);

  static translation(dx: number, dy: number, dz: number): Mat4 {
    return new Mat4(1, 0, 0, dx, 0, 1, 0, dy, 0, 0, 1, dz, 0, 0, 0, 1);
  }

  static scaling(sx: number, sy: number, sz: number): Mat4 {
    return new Mat4(sx, 0, 0, 0, 0, sy, 0, 0, 0, 0, sz, 0, 0, 0, 0, 1);
  }

  static rotationX(deg: number): Mat4 {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return new Mat4(1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1);
  }

  static rotationY(deg: number): Mat4 {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return new Mat4(c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, 0, 0, 0, 1);
  }

  static rotationZ(deg: number): Mat4 {
    const a = (deg * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
    return new Mat4(c, -s, 0, 0, s, c, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
  }

  /** Обертання навколо осей X, Y, Z (послідовно), що проходять через точку center. */
  static rotationAbout(center: Vec3, ax: number, ay: number, az: number): Mat4 {
    return Mat4.translation(center.x, center.y, center.z)
      .mul(Mat4.rotationZ(az)).mul(Mat4.rotationY(ay)).mul(Mat4.rotationX(ax))
      .mul(Mat4.translation(-center.x, -center.y, -center.z));
  }

  mul(b: Mat4): Mat4 {
    const r: number[] = new Array(16);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 4; j++) {
        let s = 0;
        for (let k = 0; k < 4; k++) s += this.m[i * 4 + k] * b.m[k * 4 + j];
        r[i * 4 + j] = s;
      }
    return new Mat4(...r);
  }

  transform(p: Vec3): Vec3 {
    const M = this.m;
    const x = M[0] * p.x + M[1] * p.y + M[2] * p.z + M[3];
    const y = M[4] * p.x + M[5] * p.y + M[6] * p.z + M[7];
    const z = M[8] * p.x + M[9] * p.y + M[10] * p.z + M[11];
    let w = M[12] * p.x + M[13] * p.y + M[14] * p.z + M[15];
    if (Math.abs(w) < 1e-12) w = 1e-12;
    return new Vec3(x / w, y / w, z / w);
  }

  format(maxDec = 2): string {
    const rows: string[] = [];
    for (let i = 0; i < 4; i++) {
      const cells = [0, 1, 2, 3].map((j) => fmt(this.m[i * 4 + j], maxDec).padStart(6));
      rows.push('| ' + cells.join(' ') + ' |');
    }
    return rows.join('\n');
  }
}
