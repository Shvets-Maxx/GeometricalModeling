import './common/style.css';
import { $, input, readNum, readInt, showMessage, tryRun, onClick, isChecked, InputError } from './common/ui';
import { fmt } from './common/format';
import { Mat4 } from './common/mat4';
import { Vec3 } from './common/vec3';
import { pen } from './common/draw';
import { Marker3D, Polyline3D, ProjectionPlane, projectionMatrix } from './common/projection';
import { ProjectionViews } from './common/projectionCanvas';
import { AnimKey, defaultPencil, PencilParams, Polyhedron, validatePencil } from './pencil';

const EdgePen = pen('rgb(20,60,170)', 2);
const AxisPen = pen('rgb(220,120,0)', 1);

let prms: PencilParams = defaultPencil();
let placement = Mat4.identity;              // положення тіла у просторі
let localMesh = Polyhedron.buildPencil(prms); // тіло в локальних координатах

const status = $('status');
const views = new ProjectionViews($('views'), buildScene);

const localCenter = () => localMesh.centroid();
const worldCenter = () => placement.transform(localCenter());

function buildScene(): Polyline3D[] {
  const w = localMesh.vertices.map((v) => placement.transform(v));
  const scene: Polyline3D[] = localMesh.edges.map(([a, b]) => ({ points: [w[a], w[b]], pen: EdgePen }));
  if (isChecked('pivotCheck')) {
    // власна вісь тіла (вісь Z тіла) через центр
    const h = (prms.Height + prms.TipHeight) * prms.Scale * 0.65;
    const c = localCenter();
    scene.push({ points: [placement.transform(c.add(new Vec3(0, 0, -h))), placement.transform(c.add(new Vec3(0, 0, h)))], pen: AxisPen });
  }
  return scene;
}

function updateMarkers(): void {
  const markers: Marker3D[] = [];
  if (isChecked('pivotCheck')) markers.push({ p: worldCenter(), color: 'orangered', label: 'C' });
  if (isChecked('labelsCheck'))
    localMesh.vertices.forEach((v, i) => markers.push({ p: placement.transform(v), color: 'steelblue', label: String(i) }));
  views.setMarkers(markers);
  $('pivotText').textContent = `Центр тіла C = ${worldCenter()}`;
}

function redraw(): void {
  updateMarkers();
  views.invalidate();
}

$('matrixText').textContent =
  'на x = 0:\n' + projectionMatrix(ProjectionPlane.X0).format(0) + '\n' +
  'на y = 0:\n' + projectionMatrix(ProjectionPlane.Y0).format(0) + '\n' +
  'на z = 0:\n' + projectionMatrix(ProjectionPlane.Z0).format(0);

function readParams(): PencilParams | null {
  let p: PencilParams;
  try {
    p = {
      Sides: readInt(input('sidesBox'), 'Граней'),
      Scale: readNum(input('scaleBox'), 'Масштаб'),
      Width: readNum(input('widthBox'), 'Ширина'),
      Depth: readNum(input('depthBox'), 'Глибина'),
      Height: readNum(input('heightBox'), 'Висота'),
      TipHeight: readNum(input('tipBox'), 'Загострення'),
    };
  } catch (e) {
    if (e instanceof InputError) { showMessage(e.message); return null; }
    throw e;
  }
  const err = validatePencil(p);
  if (err) { showMessage(err); return null; }
  return p;
}

function setParams(p: PencilParams): void {
  // зберігаємо світове положення власного центру, щоб тіло не «стрибало» при зміні розмірів
  const oldCenter = worldCenter();
  prms = p;
  localMesh = Polyhedron.buildPencil(prms);
  const newCenter = worldCenter();
  placement = Mat4.translation(oldCenter.x - newCenter.x, oldCenter.y - newCenter.y, oldCenter.z - newCenter.z).mul(placement);
  redraw();
}

onClick('build', () => { const p = readParams(); if (p) setParams(p); });

onClick('defaults', () => {
  stopAnimation();
  prms = defaultPencil();
  const set = (id: string, v: string) => (input(id).value = v);
  set('sidesBox', '6'); set('scaleBox', '1'); set('widthBox', '40'); set('depthBox', '40'); set('heightBox', '100'); set('tipBox', '40');
  localMesh = Polyhedron.buildPencil(prms);
  placement = Mat4.identity;
  redraw();
  views.fitAll();
});

function syncParamBoxes(): void {
  input('scaleBox').value = fmt(prms.Scale);
  input('widthBox').value = fmt(prms.Width);
  input('depthBox').value = fmt(prms.Depth);
  input('heightBox').value = fmt(prms.Height);
  input('tipBox').value = fmt(prms.TipHeight);
}

const move = (dx: number, dy: number, dz: number) => { placement = Mat4.translation(dx, dy, dz).mul(placement); };
const rotateOwn = (ax: number, ay: number, az: number) => { placement = Mat4.rotationAbout(worldCenter(), ax, ay, az).mul(placement); };
const r = (id: string, name: string) => readNum(input(id), name);
const readMove = () => move(r('moveX', 'dX'), r('moveY', 'dY'), r('moveZ', 'dZ'));
const readRotate = () => rotateOwn(r('rotX', 'X'), r('rotY', 'Y'), r('rotZ', 'Z'));

onClick('move', () => tryRun(() => { readMove(); redraw(); }));
onClick('rotate', () => tryRun(() => { readRotate(); redraw(); }));
onClick('moveRotate', () => tryRun(() => { readMove(); readRotate(); redraw(); }));
onClick('resetPlacement', () => { placement = Mat4.identity; redraw(); });

let timer: number | null = null;
let animKey: AnimKey = 'Height';
let animMin = 0, animMax = 0, animStep = 0, animValue = 0, animDir = 1;
let aDx = 0, aDy = 0, aDz = 0, aRx = 0, aRy = 0, aRz = 0;

onClick('anim', () => {
  if (timer !== null) { stopAnimation(); return; }
  try {
    animKey = $<HTMLSelectElement>('animParam').value as AnimKey;
    animMin = r('animMin', 'min');
    animMax = r('animMax', 'max');
    animStep = Math.abs(r('animStep', 'крок'));
    aDx = r('animDx', 'dX'); aDy = r('animDy', 'dY'); aDz = r('animDz', 'dZ');
    aRx = r('animRx', '∠X'); aRy = r('animRy', '∠Y'); aRz = r('animRz', '∠Z');
  } catch (e) {
    if (e instanceof InputError) { showMessage(e.message); return; }
    throw e;
  }
  if (animMin >= animMax || animStep <= 0) { showMessage('Потрібно min < max і крок > 0'); return; }
  if (animMin < 0 || (animKey !== 'TipHeight' && animMin <= 0)) { showMessage('Мінімальне значення параметра має бути додатнім'); return; }

  animValue = Math.max(animMin, Math.min(animMax, prms[animKey]));
  animDir = 1;
  $('anim').textContent = 'Стоп анімації';
  timer = window.setInterval(tick, 30);
});

function stopAnimation(): void {
  if (timer === null) return;
  clearInterval(timer);
  timer = null;
  $('anim').textContent = 'Старт анімації';
  syncParamBoxes();
}

function tick(): void {
  animValue += animDir * animStep;
  if (animValue >= animMax) { animValue = animMax; animDir = -1; }
  if (animValue <= animMin) { animValue = animMin; animDir = 1; }
  setParams({ ...prms, [animKey]: animValue });
  move(aDx, aDy, aDz);
  rotateOwn(aRx, aRy, aRz);
  redraw();
  const sel = $<HTMLSelectElement>('animParam');
  status.textContent = `${sel.options[sel.selectedIndex].text} = ${fmt(animValue, 2)};  центр ${worldCenter()}`;
}

function applyViewMode(): void {
  const v = (document.querySelector('input[name="viewMode"]:checked') as HTMLInputElement).value;
  const mode = v === 'all' ? 'all' : v === 'z0' ? ProjectionPlane.Z0 : v === 'y0' ? ProjectionPlane.Y0 : ProjectionPlane.X0;
  views.setMode(mode, isChecked('overviewCheck'));
}
document.querySelectorAll('input[name="viewMode"]').forEach((el) => el.addEventListener('change', applyViewMode));
input('overviewCheck').addEventListener('change', applyViewMode);
input('labelsCheck').addEventListener('change', redraw);
input('pivotCheck').addEventListener('change', redraw);

onClick('overviewOk', () => tryRun(() => {
  views.over.overviewYaw = r('yawBox', 'азимут');
  views.over.overviewPitch = r('pitchBox', 'нахил');
  views.over.fitToScene(40);
}));

onClick('fit', () => views.fitAll());

applyViewMode();
redraw();
