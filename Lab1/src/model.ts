import { Vec2 } from './common/vec2';
import { fmt } from './common/format';

export enum LineKind {
  Contour, // основна (суцільна товста) лінія
  Hidden,  // невидимий контур (штрихова)
  Axis,    // осьова (штрих-пунктирна)
}

export abstract class Primitive {
  constructor(
    public name: string,
    public paramKey: ParamKey | null = null,
    public kind: LineKind = LineKind.Contour,
  ) {}

  /** Точки ламаної, якою апроксимується примітив (у системі координат деталі). */
  abstract sample(): Vec2[];
  abstract describe(): string;
}

export class Segment extends Primitive {
  constructor(name: string, public a: Vec2, public b: Vec2, paramKey: ParamKey | null = null, kind = LineKind.Contour) {
    super(name, paramKey, kind);
  }

  get length(): number { return this.b.sub(this.a).length; }

  sample(): Vec2[] {
    // Відрізок ділимо на кілька частин, щоб він коректно викривлявся у проективному перетворенні
    const n = 16;
    const pts: Vec2[] = [];
    for (let i = 0; i <= n; i++) pts.push(Vec2.lerp(this.a, this.b, i / n));
    return pts;
  }

  describe(): string { return 'L = ' + fmt(this.length); }
}

export class Arc extends Primitive {
  constructor(
    name: string, public center: Vec2, public radius: number,
    public startDeg: number, public sweepDeg: number, // sweep > 0 – проти годинникової стрілки
    paramKey: ParamKey | null = null,
  ) {
    super(name, paramKey);
  }

  pointAt(deg: number): Vec2 {
    const a = (deg * Math.PI) / 180;
    return new Vec2(this.center.x + this.radius * Math.cos(a), this.center.y + this.radius * Math.sin(a));
  }

  sample(): Vec2[] {
    const n = Math.max(8, Math.ceil(Math.abs(this.sweepDeg) / 2));
    const pts: Vec2[] = [];
    for (let i = 0; i <= n; i++) pts.push(this.pointAt(this.startDeg + (this.sweepDeg * i) / n));
    return pts;
  }

  describe(): string {
    return 'R = ' + fmt(this.radius) + ', кут = ' + fmt(Math.abs(this.sweepDeg), 1) + '°';
  }
}

export class Circle extends Arc {
  constructor(name: string, center: Vec2, radius: number, paramKey: ParamKey | null = null) {
    super(name, center, radius, 0, 360, paramKey);
  }
  describe(): string { return 'Ø = ' + fmt(this.radius * 2); }
}

/**
 * Параметри деталі (варіант 15). Усі розміри – у мм, як на кресленні.
 * Центр нижньої дуги R35 – початок координат, центр верхньої – (0; L).
 */
export interface PartParameters {
  R: number;         // радіус зовнішніх дуг (R35)
  L: number;         // відстань між центрами дуг = довжина бічних відрізків (60)
  HoleD: number;     // діаметр центрального отвору (Ø20)
  SmallD: number;    // діаметр малих отворів (Ø10, 2 отв.)
  SmallDist: number; // відстань між малими отворами (50)
  SlotW: number;     // ширина нижнього паза (20)
  SlotTop: number;   // відстань від осі малих отворів до дна паза (10)
  FrameW: number;    // ширина П-подібного елемента (40)
  FrameH: number;    // висота П-подібного елемента без ніжок (50)
  FrameTop: number;  // відстань від центру верхньої дуги до верхнього краю елемента
  LegW: number;      // ширина ніжки (5)
  LegH: number;      // висота ніжки (16)
}

export type ParamKey = keyof PartParameters;

export function defaultParameters(): PartParameters {
  return { R: 35, L: 60, HoleD: 20, SmallD: 10, SmallDist: 50, SlotW: 20, SlotTop: 10, FrameW: 40, FrameH: 50, FrameTop: 25, LegW: 5, LegH: 16 };
}

export const ParamDescriptors: [ParamKey, string][] = [
  ['R', 'Радіус дуг R'],
  ['L', 'Відстань між центрами дуг (бічні відрізки)'],
  ['HoleD', 'Діаметр центрального отвору'],
  ['SmallD', 'Діаметр малих отворів'],
  ['SmallDist', 'Відстань між малими отворами'],
  ['SlotW', 'Ширина паза'],
  ['SlotTop', 'Відстань від осі отворів до дна паза'],
  ['FrameW', 'Ширина П-подібного елемента'],
  ['FrameH', 'Висота П-подібного елемента'],
  ['FrameTop', 'Відступ верху елемента від центру дуги'],
  ['LegW', 'Ширина ніжки'],
  ['LegH', 'Висота ніжки'],
];

export function validate(p: PartParameters): string[] {
  const errors: string[] = [];
  for (const [k, label] of ParamDescriptors) if (p[k] <= 0) errors.push(label + ' має бути > 0');
  if (errors.length > 0) return errors;

  if (p.SlotW >= 2 * p.R) errors.push('Ширина паза має бути меншою за 2R');
  else if (p.SlotTop >= Math.sqrt(p.R * p.R - (p.SlotW * p.SlotW) / 4)) errors.push('Дно паза виходить за межі нижньої дуги');
  if (p.SmallDist / 2 + p.SmallD / 2 >= p.R) errors.push('Малі отвори виходять за контур деталі');
  if (p.SmallDist / 2 - p.SmallD / 2 <= p.SlotW / 2 && p.SlotTop < p.SmallD / 2) errors.push('Малі отвори перетинаються з пазом');
  if (p.FrameW >= 2 * p.R) errors.push('П-подібний елемент ширший за деталь');
  if (2 * p.LegW >= p.FrameW) errors.push('Ніжки ширші за сам елемент');
  if (p.HoleD >= p.FrameW) errors.push('Центральний отвір ширший за П-подібний елемент');
  const top = p.L + p.FrameTop;
  const half = p.FrameW / 2;
  if (half < p.R && top > p.L + Math.sqrt(p.R * p.R - half * half)) errors.push('Верх П-подібного елемента виходить за верхню дугу');
  const legBottom = top - p.FrameH - p.LegH;
  const holeR = p.SmallD / 2, holeX = p.SmallDist / 2;
  const xOverlap = half > holeX - holeR && half - p.LegW < holeX + holeR;
  if (xOverlap && legBottom < holeR) errors.push('Ніжки П-подібного елемента перетинаються з малими отворами');
  if (legBottom < -p.SlotTop) errors.push('Ніжки П-подібного елемента опускаються нижче дна паза');
  if (p.L + p.HoleD / 2 > top || p.L - p.HoleD / 2 < top - p.FrameH) errors.push('Центральний отвір виходить за межі П-подібного елемента');
  return errors;
}

const deg = (rad: number) => (rad * 180) / Math.PI;

/**
 * Будує деталь (варіант 15) з параметрів. Усі точки стику обчислюються з розмірів,
 * тому при зміні будь-якого розміру сусідні елементи автоматично з'єднуються з новими краями.
 */
export function buildPart(p: PartParameters): Primitive[] {
  const list: Primitive[] = [];
  const c1 = new Vec2(0, 0);   // центр нижньої дуги
  const c2 = new Vec2(0, p.L); // центр верхньої дуги

  // Зовнішній контур ("стадіон" з пазом знизу)
  const s = p.SlotW / 2;
  const h = Math.sqrt(Math.max(p.R * p.R - s * s, 0)); // точка перетину стінки паза з дугою: (±s; -h)
  const aLeft = deg(Math.atan2(-h, -s)) + 360;
  const aRight = deg(Math.atan2(-h, s)) + 360;

  list.push(new Segment('Правий бічний відрізок', new Vec2(p.R, 0), new Vec2(p.R, p.L), 'L'));
  list.push(new Arc('Верхня дуга R', c2, p.R, 0, 180, 'R'));
  list.push(new Segment('Лівий бічний відрізок', new Vec2(-p.R, p.L), new Vec2(-p.R, 0), 'L'));
  list.push(new Arc('Нижня дуга R (ліва частина)', c1, p.R, 180, aLeft - 180, 'R'));
  list.push(new Segment('Ліва стінка паза', new Vec2(-s, -h), new Vec2(-s, -p.SlotTop), 'SlotTop'));
  list.push(new Segment('Дно паза', new Vec2(-s, -p.SlotTop), new Vec2(s, -p.SlotTop), 'SlotW'));
  list.push(new Segment('Права стінка паза', new Vec2(s, -p.SlotTop), new Vec2(s, -h), 'SlotTop'));
  list.push(new Arc('Нижня дуга R (права частина)', c1, p.R, aRight, 360 - aRight, 'R'));

  // Отвори
  list.push(new Circle('Центральний отвір', c2, p.HoleD / 2, 'HoleD'));
  list.push(new Circle('Лівий малий отвір', new Vec2(-p.SmallDist / 2, 0), p.SmallD / 2, 'SmallD'));
  list.push(new Circle('Правий малий отвір', new Vec2(p.SmallDist / 2, 0), p.SmallD / 2, 'SmallD'));

  // П-подібний елемент з ніжками
  const hw = p.FrameW / 2;
  const yT = p.L + p.FrameTop;
  const yB = yT - p.FrameH;
  const yLeg = yB - p.LegH;
  const xi = hw - p.LegW;

  list.push(new Segment('Верх елемента', new Vec2(-hw, yT), new Vec2(hw, yT), 'FrameW'));
  list.push(new Segment('Права сторона елемента', new Vec2(hw, yT), new Vec2(hw, yLeg), 'FrameH'));
  list.push(new Segment('Низ правої ніжки', new Vec2(hw, yLeg), new Vec2(xi, yLeg), 'LegW'));
  list.push(new Segment('Внутрішня сторона правої ніжки', new Vec2(xi, yLeg), new Vec2(xi, yB), 'LegH'));
  list.push(new Segment('Низ елемента між ніжками', new Vec2(xi, yB), new Vec2(-xi, yB), 'FrameW'));
  list.push(new Segment('Внутрішня сторона лівої ніжки', new Vec2(-xi, yB), new Vec2(-xi, yLeg), 'LegH'));
  list.push(new Segment('Низ лівої ніжки', new Vec2(-xi, yLeg), new Vec2(-hw, yLeg), 'LegW'));
  list.push(new Segment('Ліва сторона елемента', new Vec2(-hw, yLeg), new Vec2(-hw, yT), 'FrameH'));

  // Невидимі лінії (проекція отвору Ø20 на П-подібний елемент)
  const hr = p.HoleD / 2;
  list.push(new Segment('Невидима лінія отвору (ліва)', new Vec2(-hr, yT), new Vec2(-hr, yB), 'HoleD', LineKind.Hidden));
  list.push(new Segment('Невидима лінія отвору (права)', new Vec2(hr, yT), new Vec2(hr, yB), 'HoleD', LineKind.Hidden));

  // Осьові лінії
  const ext = 6;
  list.push(new Segment('Вертикальна вісь', new Vec2(0, -p.R - ext), new Vec2(0, p.L + p.R + ext), null, LineKind.Axis));
  list.push(new Segment('Вісь верхньої дуги', new Vec2(-p.R - ext, p.L), new Vec2(p.R + ext, p.L), null, LineKind.Axis));
  list.push(new Segment('Вісь малих отворів', new Vec2(-p.R - ext, 0), new Vec2(p.R + ext, 0), null, LineKind.Axis));
  const sr = p.SmallD / 2 + 3;
  for (const k of [-1, 1]) {
    const cx = (k * p.SmallDist) / 2;
    list.push(new Segment('Вісь малого отвору', new Vec2(cx, -sr), new Vec2(cx, sr), null, LineKind.Axis));
  }
  return list;
}
