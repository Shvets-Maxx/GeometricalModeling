import './common/style.css';
import { $, input, readNum, readInt, showMessage, tryRun, onClick, isChecked, InputError } from './common/ui';
import { fmt } from './common/format';
import { Mat3 } from './common/mat3';
import { Mat4 } from './common/mat4';
import { Vec2 } from './common/vec2';
import { Vec3 } from './common/vec3';
import { pen, Pen } from './common/draw';
import { Marker3D, Polyline3D, ProjectionPlane } from './common/projection';
import { ProjectionViews } from './common/projectionCanvas';
import { createDolphinUV } from './common/dolphin';
import { PatchKey, RationalBilinearPatch } from './patch';

const GridPen = pen('rgb(90,130,200)', 1);
const BorderPen = pen('rgb(20,50,150)', 2.2);
const NetPen = pen('rgb(150,150,150)', 1, [5, 4]);
const ContourPen = pen('rgb(220,30,30)', 2.6);
const ContourPolyPen = pen('rgb(40,160,60)', 1, [3, 3]);

let patch = new RationalBilinearPatch();
let placement = Mat4.identity;            // евклідове положення поверхні
let contourUV = createDolphinUV(0.15);    // контур у параметричних координатах (u, v)
let nu = 12, nv = 12;

const status = $('status');
const views = new ProjectionViews($('views'), buildScene);

const surfacePoint = (u: number, v: number) => placement.transform(patch.point(u, v));
const surfaceCenter = () => surfacePoint(0.5, 0.5);

function buildScene(): Polyline3D[] {
  const scene: Polyline3D[] = [];
  const samples = 40;

  // UV-сітка: лінії u = const та v = const
  for (let i = 0; i <= nu; i++) {
    const u = i / nu;
    const points: Vec3[] = [];
    for (let k = 0; k <= samples; k++) points.push(surfacePoint(u, k / samples));
    scene.push({ points, pen: i === 0 || i === nu ? BorderPen : GridPen });
  }
  for (let j = 0; j <= nv; j++) {
    const v = j / nv;
    const points: Vec3[] = [];
    for (let k = 0; k <= samples; k++) points.push(surfacePoint(k / samples, v));
    scene.push({ points, pen: j === 0 || j === nv ? BorderPen : GridPen });
  }

  if (isChecked('netCheck'))
    scene.push({ points: [patch.P00, patch.P10, patch.P11, patch.P01].map((p) => placement.transform(p)), pen: NetPen, closed: true });

  if (isChecked('contourCheck')) {
    if (isChecked('contourPolyCheck'))
      for (let i = 0; i < contourUV.segmentCount; i++) addMapped(scene, contourUV.getSegment(i), ContourPolyPen, 8);
    addMapped(scene, contourUV.sample(30), ContourPen, 1);
  }
  return scene;
}

/**
 * Наносить плоску (u, v)-ламану на поверхню: кожна точка (u, v) → r(u, v).
 * Частини, що виходять за межі порції [0; 1]², не малюються.
 */
function addMapped(scene: Polyline3D[], uv: Vec2[], p: Pen, subdivide: number): void {
  let cur: Polyline3D | null = null;
  for (let i = 0; i < uv.length; i++) {
    const steps = i === 0 ? 1 : subdivide;
    for (let s = 1; s <= steps; s++) {
      const q = i === 0 ? uv[0] : Vec2.lerp(uv[i - 1], uv[i], s / steps);
      const inside = q.x >= -1e-9 && q.x <= 1 + 1e-9 && q.y >= -1e-9 && q.y <= 1 + 1e-9;
      if (!inside) { cur = null; continue; }
      if (!cur) { cur = { points: [], pen: p }; scene.push(cur); }
      cur.points.push(surfacePoint(q.x, q.y));
    }
  }
}

function updateMarkers(): void {
  const m: Marker3D[] = [
    { p: placement.transform(patch.P00), color: 'dimgray', label: 'P00' },
    { p: placement.transform(patch.P10), color: 'dimgray', label: 'P10' },
    { p: placement.transform(patch.P01), color: 'dimgray', label: 'P01' },
    { p: placement.transform(patch.P11), color: 'dimgray', label: 'P11' },
    { p: surfaceCenter(), color: 'orangered', label: 'C' },
  ];
  const c = contourUV.centroid();
  if (isChecked('contourCheck') && c.x >= 0 && c.x <= 1 && c.y >= 0 && c.y <= 1)
    m.push({ p: surfacePoint(c.x, c.y), color: 'darkmagenta', label: 'pivot' });
  views.setMarkers(m);
  $('contourInfo').textContent = `Pivot-point контуру (центр) у UV: ${c}`;
}

function redraw(): void {
  updateMarkers();
  views.invalidate();
}

const Corners = ['00', '10', '01', '11'] as const;

function writePatchBoxes(): void {
  for (const k of Corners) {
    const p = patch[`P${k}`];
    input(`P${k}x`).value = fmt(p.x);
    input(`P${k}y`).value = fmt(p.y);
    input(`P${k}z`).value = fmt(p.z);
    input(`W${k}`).value = fmt(patch[`W${k}`]);
  }
  input('nuBox').value = String(nu);
  input('nvBox').value = String(nv);
}

onClick('build', () => {
  const p = patch.clone();
  let newNu: number, newNv: number;
  try {
    for (const k of Corners) {
      p[`P${k}`] = new Vec3(readNum(input(`P${k}x`), `P${k}.x`), readNum(input(`P${k}y`), `P${k}.y`), readNum(input(`P${k}z`), `P${k}.z`));
      p[`W${k}`] = readNum(input(`W${k}`), `w${k}`);
    }
    newNu = readInt(input('nuBox'), 'ліній по u');
    newNv = readInt(input('nvBox'), 'ліній по v');
  } catch (e) {
    if (e instanceof InputError) { showMessage(e.message); return; }
    throw e;
  }
  if (!p.weightsValid()) { showMessage('Усі ваги мають бути додатними (інакше знаменник може стати нулем).'); return; }
  if (newNu < 1 || newNu > 100 || newNv < 1 || newNv > 100) { showMessage('Кількість ліній сітки: 1..100'); return; }
  patch = p; nu = newNu; nv = newNv;
  redraw();
});

onClick('defaults', () => {
  stopAnimation();
  patch = new RationalBilinearPatch();
  nu = 12; nv = 12;
  placement = Mat4.identity;
  contourUV = createDolphinUV(0.15);
  writePatchBoxes();
  redraw();
  views.fitAll();
});

let timer: number | null = null;
let animKey: PatchKey = 'W11';
let animMin = 0, animMax = 0, animStep = 0, animValue = 0, animDir = 1;
const r = (id: string, name: string) => readNum(input(id), name);

onClick('anim', () => {
  if (timer !== null) { stopAnimation(); return; }
  try {
    animKey = $<HTMLSelectElement>('animParam').value as PatchKey;
    animMin = r('animMin', 'min');
    animMax = r('animMax', 'max');
    animStep = Math.abs(r('animStep', 'крок'));
  } catch (e) {
    if (e instanceof InputError) { showMessage(e.message); return; }
    throw e;
  }
  if (animMin >= animMax || animStep <= 0) { showMessage('Потрібно min < max і крок > 0'); return; }
  if (animKey.startsWith('W') && animMin <= 0) { showMessage('Для ваги min має бути > 0'); return; }

  animValue = Math.max(animMin, Math.min(animMax, patch.get(animKey)));
  animDir = 1;
  $('anim').textContent = 'Стоп анімації';
  timer = window.setInterval(tick, 30);
});

function stopAnimation(): void {
  if (timer === null) return;
  clearInterval(timer);
  timer = null;
  $('anim').textContent = 'Старт анімації';
  writePatchBoxes();
}

function tick(): void {
  animValue += animDir * animStep;
  if (animValue >= animMax) { animValue = animMax; animDir = -1; }
  if (animValue <= animMin) { animValue = animMin; animDir = 1; }
  patch.set(animKey, animValue);
  const sel = $<HTMLSelectElement>('animParam');
  status.textContent = `${sel.options[sel.selectedIndex].text} = ${fmt(animValue)}`;
  redraw();
}

onClick('move', () => tryRun(() => {
  placement = Mat4.translation(r('moveX', 'dX'), r('moveY', 'dY'), r('moveZ', 'dZ')).mul(placement);
  redraw();
}));

onClick('rotate', () => tryRun(() => {
  placement = Mat4.rotationAbout(surfaceCenter(), r('rotX', 'X'), r('rotY', 'Y'), r('rotZ', 'Z')).mul(placement);
  redraw();
}));

onClick('resetPlacement', () => { placement = Mat4.identity; redraw(); });

onClick('contourMove', () => tryRun(() => {
  contourUV.transform(Mat3.translation(r('du', 'du'), r('dv', 'dv')));
  redraw();
}));

onClick('contourRotate', () => tryRun(() => {
  const c = contourUV.centroid();
  contourUV.transform(Mat3.rotation(r('cAngle', 'кут'), c.x, c.y));
  redraw();
}));

onClick('contourScale', () => tryRun(() => {
  const k = r('cScale', 'масштаб');
  if (k <= 0) throw new InputError('Масштаб має бути > 0');
  const c = contourUV.centroid();
  contourUV.transform(Mat3.scaling(k, k, c.x, c.y));
  redraw();
}));

onClick('contourReset', () => { contourUV = createDolphinUV(0.15); redraw(); });

function applyViewMode(): void {
  const v = (document.querySelector('input[name="viewMode"]:checked') as HTMLInputElement).value;
  const mode = v === 'all' ? 'all' : v === 'z0' ? ProjectionPlane.Z0 : v === 'y0' ? ProjectionPlane.Y0 : ProjectionPlane.X0;
  views.setMode(mode, isChecked('overviewCheck'));
}
document.querySelectorAll('input[name="viewMode"]').forEach((el) => el.addEventListener('change', applyViewMode));
input('overviewCheck').addEventListener('change', applyViewMode);
for (const id of ['contourCheck', 'contourPolyCheck', 'netCheck']) input(id).addEventListener('change', redraw);

onClick('overviewOk', () => tryRun(() => {
  views.over.overviewYaw = r('yawBox', 'азимут');
  views.over.overviewPitch = r('pitchBox', 'нахил');
  views.over.fitToScene(40);
}));

onClick('fit', () => views.fitAll());

writePatchBoxes();
applyViewMode();
redraw();
