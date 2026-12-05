import { LSystem } from './lsystem';

export interface MPoint { x: number; y: number; }

interface TurtleState { x: number; y: number; heading: number; }

/**
 * Фрактал, побудований методом L-system (черепашача графіка).
 * Символи:
 *   F, G – крок вперед з малюванням лінії;
 *   f    – крок вперед без малювання;
 *   +    – поворот проти годинникової стрілки на кут angle;
 *   -    – поворот за годинниковою стрілкою на кут angle;
 *   [ ]  – збереження / відновлення стану черепахи;
 *   інші символи (X, Y, ...) – ігноруються при малюванні.
 */
export class Fractal {
  readonly segmentLength: number;
  readonly polylines: MPoint[][];
  segmentCount = 0;
  readonly commandLength: number;

  constructor(
    readonly grammar: LSystem,
    readonly iterations: number,
    readonly size: number,
    startHeading = 0,
  ) {
    if (iterations < 0) throw new Error("Кількість ітерацій не може бути від'ємною.");
    if (size <= 0) throw new Error('Розмір має бути додатнім.');

    // Кожна ітерація правила F -> F-F++F-F зменшує відрізок у 3 рази,
    // тому щоб загальний розмір фігури не змінювався, ділимо на 3^n.
    this.segmentLength = size / Math.pow(Fractal.scaleDivisor(grammar), iterations);

    const commands = grammar.generate(iterations);
    this.commandLength = commands.length;
    this.polylines = Fractal.interpret(commands, grammar.angle, this.segmentLength, startHeading);
    this.centerAtOrigin();
  }

  /**
   * Визначає, у скільки разів зменшується довжина відрізка за одну ітерацію:
   * рахуємо, на яку відстань "зміщує" черепаху правило для F (для Коха це 3).
   */
  private static scaleDivisor(system: LSystem): number {
    const rule = system.rules.get('F');
    if (!rule) return 1;
    let x = 0, y = 0, heading = 0;
    const step = (system.angle * Math.PI) / 180;
    const stack: TurtleState[] = [];
    for (const c of rule) {
      switch (c) {
        case 'F': case 'G': case 'f':
          x += Math.cos(heading);
          y += Math.sin(heading);
          break;
        case '+': heading += step; break;
        case '-': heading -= step; break;
        case '[': stack.push({ x, y, heading }); break;
        case ']': {
          const s = stack.pop();
          if (s) ({ x, y, heading } = s);
          break;
        }
      }
    }
    const d = Math.hypot(x, y);
    return d > 1e-9 ? d : 1;
  }

  private static interpret(commands: string, angleDegrees: number, length: number, startHeading: number): MPoint[][] {
    const polylines: MPoint[][] = [];
    const stack: TurtleState[] = [];
    const angle = (angleDegrees * Math.PI) / 180;
    let x = 0, y = 0;
    let heading = (startHeading * Math.PI) / 180;
    let current: MPoint[] | null = null;

    for (const c of commands) {
      switch (c) {
        case 'F': case 'G':
          if (!current) {
            current = [{ x, y }];
            polylines.push(current);
          }
          x += length * Math.cos(heading);
          y += length * Math.sin(heading);
          current.push({ x, y });
          break;
        case 'f':
          x += length * Math.cos(heading);
          y += length * Math.sin(heading);
          current = null;
          break;
        case '+': heading += angle; break;
        case '-': heading -= angle; break;
        case '[': stack.push({ x, y, heading }); break;
        case ']': {
          const s = stack.pop();
          if (s) ({ x, y, heading } = s);
          current = null;
          break;
        }
      }
    }
    return polylines;
  }

  private bounds(): { minX: number; minY: number; maxX: number; maxY: number } | null {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const line of this.polylines)
      for (const p of line) {
        if (p.x < minX) minX = p.x;
        if (p.x > maxX) maxX = p.x;
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
    return minX <= maxX ? { minX, minY, maxX, maxY } : null;
  }

  private centerAtOrigin(): void {
    this.segmentCount = this.polylines.reduce((n, l) => n + Math.max(0, l.length - 1), 0);
    if (this.segmentCount === 0) return;
    const b = this.bounds()!;
    this.translate(-(b.minX + b.maxX) / 2, -(b.minY + b.maxY) / 2);
  }

  getCenter(): MPoint {
    const b = this.bounds();
    return b ? { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 } : { x: 0, y: 0 };
  }

  /** Периметр сніжинки Коха: P = 3a(4/3)^n. */
  get perimeter(): number { return this.segmentCount * this.segmentLength; }

  /** Площа сніжинки Коха: S = (√3/4)a² · (8/5 − 3/5·(4/9)^n). */
  get kochArea(): number {
    const a0 = (Math.sqrt(3) / 4) * this.size * this.size;
    return a0 * (8 / 5 - (3 / 5) * Math.pow(4 / 9, this.iterations));
  }

  /** Фрактальна розмірність D = ln4 / ln3 ≈ 1.2619. */
  static readonly kochDimension = Math.log(4) / Math.log(3);

  translate(dx: number, dy: number): void {
    for (const line of this.polylines)
      for (const p of line) { p.x += dx; p.y += dy; }
  }

  rotate(cx: number, cy: number, angleDegrees: number): void {
    const a = (angleDegrees * Math.PI) / 180;
    const cos = Math.cos(a), sin = Math.sin(a);
    for (const line of this.polylines)
      for (const p of line) {
        const dx = p.x - cx, dy = p.y - cy;
        p.x = cx + dx * cos - dy * sin;
        p.y = cy + dx * sin + dy * cos;
      }
  }
}
