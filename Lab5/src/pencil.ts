import { Vec3 } from './common/vec3';

/**
 * Гранене тіло «олівець»: n-кутна призма з пірамідальним загостренням.
 * Вісь тіла – Z, основа лежить у площині z = 0 (у локальних координатах).
 */
export interface PencilParams {
  Sides: number;     // кількість граней призми
  Width: number;     // розмір по X
  Depth: number;     // розмір по Y
  Height: number;    // висота призми
  TipHeight: number; // висота загострення (піраміди)
  Scale: number;     // загальний масштаб
}

export type AnimKey = 'Width' | 'Depth' | 'Height' | 'TipHeight' | 'Scale';

export function defaultPencil(): PencilParams {
  return { Sides: 6, Width: 40, Depth: 40, Height: 100, TipHeight: 40, Scale: 1 };
}

export function validatePencil(p: PencilParams): string | null {
  if (p.Sides < 3 || p.Sides > 32) return 'Кількість граней: від 3 до 32';
  if (p.Width <= 0 || p.Depth <= 0 || p.Height <= 0 || p.Scale <= 0) return 'Ширина, глибина, висота і масштаб мають бути > 0';
  if (p.TipHeight < 0) return "Висота загострення не може бути від'ємною";
  return null;
}

export class Polyhedron {
  vertices: Vec3[] = [];
  edges: [number, number][] = [];

  centroid(): Vec3 {
    let s = new Vec3(0, 0, 0);
    for (const v of this.vertices) s = s.add(v);
    return s.div(this.vertices.length);
  }

  static buildPencil(p: PencilParams): Polyhedron {
    const m = new Polyhedron();
    const n = p.Sides;
    const rx = (p.Width / 2) * p.Scale, ry = (p.Depth / 2) * p.Scale;
    const h = p.Height * p.Scale, tip = p.TipHeight * p.Scale;

    // нижня основа: 0..n-1, верхня основа: n..2n-1, вершина піраміди: 2n
    for (let level = 0; level < 2; level++)
      for (let i = 0; i < n; i++) {
        const a = (2 * Math.PI * i) / n + Math.PI / n;
        m.vertices.push(new Vec3(rx * Math.cos(a), ry * Math.sin(a), level * h));
      }
    m.vertices.push(new Vec3(0, 0, h + tip));

    for (let i = 0; i < n; i++) {
      const j = (i + 1) % n;
      m.edges.push([i, j]);
      m.edges.push([n + i, n + j]);
      m.edges.push([i, n + i]);
      if (tip > 1e-9) m.edges.push([n + i, 2 * n]);
    }
    return m;
  }
}
