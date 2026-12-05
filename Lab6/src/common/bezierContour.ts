import { Vec2 } from './vec2';
import { Mat3 } from './mat3';

export type HandleKind = 'anchor' | 'in' | 'out';

/**
 * Вузол контуру: точка стику двох сусідніх кривих (anchor) та дві реперні точки –
 * in (третя точка характеристичного багатокутника попереднього сегмента)
 * і out (друга точка характеристичного багатокутника наступного сегмента).
 */
export class BezierNode {
  constructor(
    public anchor: Vec2,
    public in_: Vec2,
    public out: Vec2,
    /** true – вузлова точка з гладкістю 1-го порядку, false – точка зламу. */
    public smooth: boolean,
  ) {}

  clone(): BezierNode { return new BezierNode(this.anchor, this.in_, this.out, this.smooth); }

  get(k: HandleKind): Vec2 { return k === 'anchor' ? this.anchor : k === 'in' ? this.in_ : this.out; }

  set(k: HandleKind, p: Vec2): void {
    if (k === 'anchor') this.anchor = p;
    else if (k === 'in') this.in_ = p;
    else this.out = p;
  }
}

/**
 * Замкнений криволінійний контур із кубічних кривих Безьє (метод 2).
 * Сегмент i: P0 = nodes[i].anchor, P1 = nodes[i].out, P2 = nodes[i+1].in, P3 = nodes[i+1].anchor.
 * Для кожного сегмента можна задати ваги w1, w2 проміжних точок (раціональна крива Безьє;
 * при w1 = w2 = 1 – звичайна кубічна крива Безьє).
 */
export class BezierContour {
  nodes: BezierNode[] = [];
  w1: number[] = [];
  w2: number[] = [];

  get segmentCount(): number { return this.nodes.length; }

  clone(): BezierContour {
    const c = new BezierContour();
    c.nodes = this.nodes.map((n) => n.clone());
    c.w1 = [...this.w1];
    c.w2 = [...this.w2];
    return c;
  }

  static fromSegments(segs: Vec2[][], breakNodes: Set<number> | null): BezierContour {
    const c = new BezierContour();
    const n = segs.length;
    for (let i = 0; i < n; i++) {
      const cur = segs[i], prev = segs[(i - 1 + n) % n];
      c.nodes.push(new BezierNode(cur[0], prev[2], cur[1], !breakNodes || !breakNodes.has(i)));
      c.w1.push(1);
      c.w2.push(1);
    }
    return c;
  }

  getSegment(i: number): [Vec2, Vec2, Vec2, Vec2] {
    const a = this.nodes[i], b = this.nodes[(i + 1) % this.nodes.length];
    return [a.anchor, a.out, b.in_, b.anchor];
  }

  /** Точка сегмента i при параметрі t ∈ [0; 1] (базис Бернштейна, раціональна форма). */
  evaluate(i: number, t: number): Vec2 {
    const [p0, p1, p2, p3] = this.getSegment(i);
    const w1 = this.w1[i], w2 = this.w2[i];
    const s = 1 - t;
    const b0 = s * s * s, b1 = 3 * s * s * t * w1, b2 = 3 * s * t * t * w2, b3 = t * t * t;
    const den = b0 + b1 + b2 + b3;
    return new Vec2(
      (p0.x * b0 + p1.x * b1 + p2.x * b2 + p3.x * b3) / den,
      (p0.y * b0 + p1.y * b1 + p2.y * b2 + p3.y * b3) / den,
    );
  }

  sampleSegment(i: number, steps: number): Vec2[] {
    const pts: Vec2[] = [];
    for (let k = 0; k <= steps; k++) pts.push(this.evaluate(i, k / steps));
    return pts;
  }

  sample(stepsPerSegment: number): Vec2[] {
    const pts: Vec2[] = [];
    for (let i = 0; i < this.segmentCount; i++) {
      const s = this.sampleSegment(i, stepsPerSegment);
      if (i > 0) s.shift();
      pts.push(...s);
    }
    return pts;
  }

  allPoints(): Vec2[] {
    return this.nodes.flatMap((n) => [n.anchor, n.in_, n.out]);
  }

  centroid(): Vec2 {
    let sx = 0, sy = 0;
    for (const n of this.nodes) { sx += n.anchor.x; sy += n.anchor.y; }
    return new Vec2(sx / this.nodes.length, sy / this.nodes.length);
  }

  transform(m: Mat3): void {
    for (const n of this.nodes) {
      n.anchor = m.transform(n.anchor);
      n.in_ = m.transform(n.in_);
      n.out = m.transform(n.out);
    }
  }

  signedArea(): number {
    const p = this.sample(16);
    let s = 0;
    for (let i = 0; i < p.length; i++) {
      const a = p[i], b = p[(i + 1) % p.length];
      s += a.x * b.y - b.x * a.y;
    }
    return s / 2;
  }

  /**
   * Після переміщення реперної точки moved вузла index коригує протилежну реперну точку,
   * щоб вона лежала на одній прямій з вузлом (G1). equalLengths = true → ще й рівні довжини (C1).
   */
  enforceSmoothness(index: number, moved: HandleKind, equalLengths: boolean): void {
    const n = this.nodes[index];
    if (!n.smooth || moved === 'anchor') return;
    const movedVec = n.get(moved).sub(n.anchor);
    if (movedVec.length < 1e-9) return;
    const opposite: HandleKind = moved === 'in' ? 'out' : 'in';
    let len = equalLengths ? movedVec.length : n.get(opposite).sub(n.anchor).length;
    if (len < 1e-9) len = movedVec.length;
    n.set(opposite, n.anchor.sub(movedVec.normalized().mul(len)));
  }

  /** Вирівнює реперні точки вузла вздовж спільної дотичної (при перетворенні зламу на гладкий вузол). */
  alignNode(index: number): void {
    const n = this.nodes[index];
    const a = n.out.sub(n.anchor), b = n.anchor.sub(n.in_);
    let dir = a.normalized().add(b.normalized()).normalized();
    if (dir.length < 1e-9) dir = a.normalized();
    if (dir.length < 1e-9) return;
    n.out = n.anchor.add(dir.mul(a.length));
    n.in_ = n.anchor.sub(dir.mul(b.length));
  }

  /** Кут між напрямками дотичних у вузлі (0° – гладкий стик). */
  kinkAngle(index: number): number {
    const n = this.nodes[index];
    const a = n.anchor.sub(n.in_).normalized(), b = n.out.sub(n.anchor).normalized();
    if (a.length < 1e-9 || b.length < 1e-9) return 0;
    const c = Math.max(-1, Math.min(1, Vec2.dot(a, b)));
    return (Math.acos(c) * 180) / Math.PI;
  }

  static lerp(a: BezierContour, b: BezierContour, t: number): BezierContour {
    const c = a.clone();
    for (let i = 0; i < c.nodes.length; i++) {
      c.nodes[i].anchor = Vec2.lerp(a.nodes[i].anchor, b.nodes[i].anchor, t);
      c.nodes[i].in_ = Vec2.lerp(a.nodes[i].in_, b.nodes[i].in_, t);
      c.nodes[i].out = Vec2.lerp(a.nodes[i].out, b.nodes[i].out, t);
      c.w1[i] = a.w1[i] + (b.w1[i] - a.w1[i]) * t;
      c.w2[i] = a.w2[i] + (b.w2[i] - a.w2[i]) * t;
    }
    return c;
  }

  private shapeFrame(): { n: number; c: Vec2; radius: number; dir: number; a0: number; step: number } {
    const n = this.segmentCount;
    const c = this.centroid();
    let radius = 0;
    for (const node of this.nodes) radius += node.anchor.sub(c).length;
    radius /= n;
    const dir = this.signedArea() >= 0 ? 1 : -1;
    const first = this.nodes[0].anchor.sub(c);
    return { n, c, radius, dir, a0: Math.atan2(first.y, first.x), step: ((2 * Math.PI) / n) * dir };
  }

  static makeCircle(like: BezierContour): BezierContour {
    const { n, c, radius, dir, a0, step } = like.shapeFrame();
    const k = (4 / 3) * Math.tan(Math.abs(step) / 4) * radius;
    const res = like.clone();
    for (let i = 0; i < n; i++) {
      const a = a0 + step * i;
      const p = new Vec2(c.x + radius * Math.cos(a), c.y + radius * Math.sin(a));
      const tg = new Vec2(-Math.sin(a), Math.cos(a)).mul(dir);
      res.nodes[i].anchor = p;
      res.nodes[i].out = p.add(tg.mul(k));
      res.nodes[i].in_ = p.sub(tg.mul(k));
      res.w1[i] = 1;
      res.w2[i] = 1;
    }
    return res;
  }

  static makeStar(like: BezierContour): BezierContour {
    const { n, c, radius, a0, step } = like.shapeFrame();
    const res = like.clone();
    for (let i = 0; i < n; i++) {
      const a = a0 + step * i;
      const rr = i % 2 === 0 ? radius * 1.25 : radius * 0.55;
      res.nodes[i].anchor = new Vec2(c.x + rr * Math.cos(a), c.y + rr * Math.sin(a));
      res.w1[i] = 1;
      res.w2[i] = 1;
    }
    for (let i = 0; i < n; i++) {
      const p = res.nodes[i].anchor, prev = res.nodes[(i - 1 + n) % n].anchor, next = res.nodes[(i + 1) % n].anchor;
      res.nodes[i].out = Vec2.lerp(p, next, 1 / 3);
      res.nodes[i].in_ = Vec2.lerp(p, prev, 1 / 3);
    }
    return res;
  }
}
