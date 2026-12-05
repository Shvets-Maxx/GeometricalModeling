import { Vec2 } from './common/vec2';

/**
 * Гіпоциклоїда (варіант 15): траєкторія точки кола радіуса r, яке котиться
 * по внутрішній стороні нерухомого кола радіуса R.
 *   x(t) = (R − r)·cos t + d·cos((R − r)/r · t)
 *   y(t) = (R − r)·sin t − d·sin((R − r)/r · t)
 * d – відстань точки від центру рухомого кола (d = r – звичайна гіпоциклоїда,
 * d ≠ r – подовжена / вкорочена гіпоциклоїда, гіпотрохоїда).
 */
export class Hypocycloid {
  R = 5;
  r = 1;
  d = 1;
  turnsOverride = 0;

  private get k(): number { return (this.R - this.r) / this.r; }

  clone(): Hypocycloid { return Object.assign(new Hypocycloid(), this); }

  point(t: number): Vec2 {
    const { R, r, d, k } = this;
    return new Vec2((R - r) * Math.cos(t) + d * Math.cos(k * t), (R - r) * Math.sin(t) - d * Math.sin(k * t));
  }

  d1(t: number): Vec2 {
    const { R, r, d, k } = this;
    return new Vec2(-(R - r) * Math.sin(t) - d * k * Math.sin(k * t), (R - r) * Math.cos(t) - d * k * Math.cos(k * t));
  }

  d2(t: number): Vec2 {
    const { R, r, d, k } = this;
    return new Vec2(-(R - r) * Math.cos(t) - d * k * k * Math.cos(k * t), -(R - r) * Math.sin(t) + d * k * k * Math.sin(k * t));
  }

  rollingCenter(t: number): Vec2 {
    return new Vec2((this.R - this.r) * Math.cos(t), (this.R - this.r) * Math.sin(t));
  }

  /** Кількість обертів, після яких крива замикається: якщо R/r = p/q (нескоротний дріб), то q обертів. */
  get turns(): number {
    if (this.turnsOverride > 0) return this.turnsOverride;
    const pq = tryRational(this.R / this.r, 60);
    return pq ? pq[1] : 20;
  }

  /** Кількість точок звороту (каспів) для d = r: p, де R/r = p/q. */
  get cuspCount(): number {
    const pq = tryRational(this.R / this.r, 60);
    return pq ? pq[0] : -1;
  }

  get tMax(): number { return 2 * Math.PI * this.turns; }

  sample(tFrom: number, tTo: number, stepsPerTurn = 720): Vec2[] {
    const n = Math.max(2, Math.ceil((Math.abs(tTo - tFrom) / (2 * Math.PI)) * stepsPerTurn));
    const pts: Vec2[] = [];
    for (let i = 0; i <= n; i++) pts.push(this.point(tFrom + ((tTo - tFrom) * i) / n));
    return pts;
  }

  tangent(t: number): Vec2 { return this.d1(t).normalized(); }

  normal(t: number): Vec2 {
    const tg = this.tangent(t);
    return new Vec2(-tg.y, tg.x); // ліва нормаль (поворот дотичної на +90°)
  }

  /** Кривина зі знаком: k = (x'y'' − y'x'') / (x'² + y'²)^(3/2). */
  curvature(t: number): number {
    const a = this.d1(t), b = this.d2(t);
    const v = a.length;
    if (v < 1e-12) return Infinity;
    return Vec2.cross(a, b) / (v * v * v);
  }

  /** Радіус кривини ρ = 1/|k| (∞ – для прямої, 0 – у точці звороту). */
  curvatureRadius(t: number): number {
    if (this.d1(t).length < 1e-9) return 0;
    const k = this.curvature(t);
    return Math.abs(k) < 1e-12 ? Infinity : 1 / Math.abs(k);
  }

  /** Центр кривини (центр дотичного кола). */
  curvatureCenter(t: number): Vec2 {
    return this.point(t).add(this.normal(t).mul(1 / this.curvature(t)));
  }

  /** Довжина дуги від t1 до t2 (метод Сімпсона). */
  arcLength(t1: number, t2: number, n = 4000): number {
    if (n % 2 === 1) n++;
    const h = (t2 - t1) / n;
    let s = this.d1(t1).length + this.d1(t2).length;
    for (let i = 1; i < n; i++) s += this.d1(t1 + i * h).length * (i % 2 === 0 ? 2 : 4);
    return (s * h) / 3;
  }

  /**
   * Площа за формулою Гріна S = ½∮(x·y' − y·x')dt (по всьому періоду).
   * Для самоперетинної кривої області, що обходяться кілька разів, враховуються з кратністю.
   */
  greenArea(): number {
    const n = 20000, T = this.tMax, h = T / n;
    let s = 0;
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) * h;
      const p = this.point(t), v = this.d1(t);
      s += p.x * v.y - p.y * v.x;
    }
    return Math.abs((s * h) / 2);
  }

  /** Аналітична площа гіпоциклоїди при d = r та цілому k = R/r: S = (k − 1)(k − 2)·π·r². */
  analyticArea(): number | null {
    const k = this.R / this.r;
    if (Math.abs(this.d - this.r) > 1e-9 || Math.abs(k - Math.round(k)) > 1e-9 || k < 3) return null;
    return (k - 1) * (k - 2) * Math.PI * this.r * this.r;
  }

  /** Аналітична довжина однієї арки при d = r: 8·r·(R − r)/R. */
  analyticArchLength(): number | null {
    if (Math.abs(this.d - this.r) > 1e-9) return null;
    return (8 * this.r * (this.R - this.r)) / this.R;
  }

  /** Точки перегину – параметри, де x'y'' − y'x'' змінює знак при ненульовій швидкості. */
  inflectionPoints(): number[] {
    const res: number[] = [];
    const n = this.turns * 3600, T = this.tMax;
    let prevT = 0, prev = this.crossAt(0);
    for (let i = 1; i <= n; i++) {
      const t = (T * i) / n;
      const cur = this.crossAt(t);
      if (Math.sign(cur) !== Math.sign(prev) && prev !== 0) {
        const root = this.bisect(prevT, t);
        if (this.d1(root).length > 1e-4 * Math.max(1, this.R)) res.push(root);
      }
      prev = cur;
      prevT = t;
    }
    return res;
  }

  /** Точки звороту (каспи): швидкість дорівнює нулю (тільки при d = r). */
  cuspPoints(): number[] {
    const res: number[] = [];
    if (Math.abs(this.d - this.r) > 1e-9) return res;
    // при d = r |r'(t)| = 2(R−r)|sin(R t / (2r))| → нулі при t = 2πr·m / R
    const step = (2 * Math.PI * this.r) / this.R;
    for (let t = 0; t < this.tMax - 1e-9; t += step) res.push(t);
    return res;
  }

  private crossAt(t: number): number { return Vec2.cross(this.d1(t), this.d2(t)); }

  private bisect(a: number, b: number): number {
    let fa = this.crossAt(a);
    for (let i = 0; i < 60; i++) {
      const m = (a + b) / 2, fm = this.crossAt(m);
      if (Math.sign(fm) === Math.sign(fa)) { a = m; fa = fm; } else b = m;
    }
    return (a + b) / 2;
  }

  validate(): string | null {
    if (this.R <= 0 || this.r <= 0) return 'Радіуси R і r мають бути додатними';
    if (this.r >= this.R) return 'Радіус рухомого кола r має бути меншим за R';
    if (this.d < 0) return "d не може бути від'ємним";
    if (this.turnsOverride < 0 || this.turnsOverride > 200) return 'Кількість обертів має бути в межах 0..200';
    return null;
  }
}

export function tryRational(x: number, maxDen: number): [number, number] | null {
  for (let q = 1; q <= maxDen; q++) {
    const pp = x * q;
    if (Math.abs(pp - Math.round(pp)) < 1e-7) return [Math.round(pp), q];
  }
  return null;
}
