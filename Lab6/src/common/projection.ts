import { Mat4 } from './mat4';
import { Vec3 } from './vec3';
import { Vec2 } from './vec2';
import { Pen } from './draw';

/** Вид проекції (метод 1 – ортографічне проекціювання на площини x = 0, y = 0, z = 0). */
export enum ProjectionPlane {
  Z0,       // на площину z = 0 – вид зверху (осі X, Y)
  Y0,       // на площину y = 0 – вид спереду (осі X, Z)
  X0,       // на площину x = 0 – вид збоку (осі Y, Z)
  Overview, // допоміжний загальний вигляд (не є методом варіанту, лише для наочності)
}

/** Матриця ортографічної проекції на площину (обнуляє відповідну координату). */
export function projectionMatrix(plane: ProjectionPlane): Mat4 {
  switch (plane) {
    case ProjectionPlane.X0: return new Mat4(0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    case ProjectionPlane.Y0: return new Mat4(1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
    case ProjectionPlane.Z0: return new Mat4(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1);
    default: return Mat4.identity;
  }
}

/**
 * Проекція точки: спочатку множення на матрицю проекції, потім вибір двох координат,
 * що залишились на площині, як екранних осей.
 */
export function project(p: Vec3, plane: ProjectionPlane, overviewYaw = 135, overviewPitch = 25): Vec2 {
  switch (plane) {
    case ProjectionPlane.Z0: { const q = projectionMatrix(plane).transform(p); return new Vec2(q.x, q.y); }
    case ProjectionPlane.Y0: { const q = projectionMatrix(plane).transform(p); return new Vec2(q.x, q.z); }
    case ProjectionPlane.X0: { const q = projectionMatrix(plane).transform(p); return new Vec2(q.y, q.z); }
    default: {
      // загальний вигляд: поворот навколо Z, потім нахил, потім ортопроекція
      const q = Mat4.rotationX(-90 + overviewPitch).mul(Mat4.rotationZ(-overviewYaw)).transform(p);
      return new Vec2(q.x, q.y);
    }
  }
}

export const axisH = (p: ProjectionPlane) => (p === ProjectionPlane.X0 ? 'Y' : p === ProjectionPlane.Overview ? '' : 'X');
export const axisV = (p: ProjectionPlane) => (p === ProjectionPlane.Z0 ? 'Y' : p === ProjectionPlane.Overview ? '' : 'Z');

export function projectionTitle(p: ProjectionPlane): string {
  switch (p) {
    case ProjectionPlane.Z0: return 'Проекція на площину z = 0 (вид зверху)';
    case ProjectionPlane.Y0: return 'Проекція на площину y = 0 (вид спереду)';
    case ProjectionPlane.X0: return 'Проекція на площину x = 0 (вид збоку)';
    default: return 'Загальний вигляд (допоміжний)';
  }
}

export interface Polyline3D {
  points: Vec3[];
  pen: Pen;
  closed?: boolean;
}

export interface Marker3D {
  p: Vec3;
  color: string;
  label: string;
}
