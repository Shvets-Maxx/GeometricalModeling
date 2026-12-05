import { Vec2 } from './vec2';
import { Mat3 } from './mat3';
import { BezierContour } from './bezierContour';

/**
 * Контур №16 «Дельфін» (варіант 15), обведений 15 кубічними кривими Безьє.
 * Координати знято з малюнка завдання (пікселі, вісь Y вниз).
 */
const Segments: number[][] = [
  [40, 322, 55, 280, 70, 230, 95, 185],
  [95, 185, 125, 110, 190, 70, 265, 63],
  [265, 63, 300, 45, 330, 5, 385, 2],
  [385, 2, 370, 20, 358, 50, 365, 75],
  [365, 75, 375, 120, 440, 165, 470, 215],
  [470, 215, 495, 260, 490, 340, 500, 390],
  [500, 390, 515, 420, 550, 450, 550, 485],
  [550, 485, 530, 460, 500, 440, 485, 438],
  [485, 438, 460, 455, 410, 450, 392, 468],
  [392, 468, 395, 430, 450, 400, 450, 360],
  [450, 360, 445, 310, 390, 245, 330, 240],
  [330, 240, 338, 245, 342, 255, 340, 262],
  [340, 262, 300, 275, 240, 272, 210, 262],
  [210, 262, 170, 262, 130, 275, 95, 295],
  [95, 295, 70, 310, 50, 325, 40, 322],
];

/** Вузли-злами (гострі кути): ніс, вершина й основа спинного плавця, кінчики хвоста, виїмка, грудний плавець. */
export const DolphinBreakNodes = [0, 3, 4, 7, 8, 9, 11, 12, 13];

export function createDolphin(scale = 1 / 25, cx = 300, cy = 280): BezierContour {
  const segs = Segments.map((s) => {
    const p: Vec2[] = [];
    for (let k = 0; k < 4; k++) p.push(new Vec2((s[2 * k] - cx) * scale, (cy - s[2 * k + 1]) * scale));
    return p;
  });
  return BezierContour.fromSegments(segs, new Set(DolphinBreakNodes));
}

/** Контур у параметричних координатах (u, v) ∈ [0; 1]² – для нанесення на поверхню (ЛР №6). */
export function createDolphinUV(margin = 0.1): BezierContour {
  const w = 550 - 40, h = 485 - 2, size = Math.max(w, h);
  const k = (1 - 2 * margin) / size;
  const c = createDolphin(k, 40 + w / 2, 2 + h / 2);
  c.transform(Mat3.translation(0.5, 0.5));
  return c;
}
