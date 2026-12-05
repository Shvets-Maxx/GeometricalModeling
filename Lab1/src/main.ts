import './common/style.css';
import { $, input, readNum, showMessage, tryRun, onClick, onEnter, InputError } from './common/ui';
import { fmt } from './common/format';
import { Mat3 } from './common/mat3';
import { Vec2 } from './common/vec2';
import { buildPart, defaultParameters, LineKind, ParamDescriptors, ParamKey, PartParameters, Primitive, validate } from './model';
import { CoordinateSystemMode, PartCanvas } from './partCanvas';

const view = new PartCanvas($('canvas'));
let parameters: PartParameters = defaultParameters();
const paramBoxes = new Map<ParamKey, HTMLInputElement>();
const status = $('status');

function buildParamsPanel(): void {
  const host = $('params');
  host.innerHTML = '';
  for (const [key, label] of ParamDescriptors) {
    const row = document.createElement('div');
    row.className = 'param-row';
    const l = document.createElement('label');
    l.textContent = label;
    const box = document.createElement('input');
    box.value = fmt(parameters[key]);
    l.htmlFor = box.id = 'param-' + key;
    onEnter(box, applyParams);
    row.append(l, box);
    host.appendChild(row);
    paramBoxes.set(key, box);
  }
}

function applyParams(): void {
  const candidate = { ...parameters };
  try {
    for (const [key, box] of paramBoxes) candidate[key] = readNum(box, key);
  } catch (e) {
    if (e instanceof InputError) { showMessage(e.message); return; }
    throw e;
  }
  const errors = validate(candidate);
  if (errors.length > 0) {
    showMessage('Деталь з такими розмірами побудувати не можна:\n• ' + errors.join('\n• '), 'Некоректні розміри');
    return;
  }
  parameters = candidate;
  rebuildPart();
  status.textContent = 'Деталь перебудовано';
}

function rebuildPart(): void {
  const selectedName = view.selected?.name ?? null;
  view.primitives = buildPart(parameters);
  view.selected = view.primitives.find((p) => p.name === selectedName) ?? null;
  for (const [key, box] of paramBoxes) box.value = fmt(parameters[key]);
  refreshElementsList();
  view.invalidate();
}

function refreshElementsList(): void {
  const list = $('elements');
  list.innerHTML = '';
  for (const p of view.primitives) {
    if (p.kind === LineKind.Axis) continue;
    const li = document.createElement('li');
    li.textContent = p.name + ':  ' + p.describe();
    if (p === view.selected) li.className = 'selected';
    li.addEventListener('click', () => {
      view.selected = p;
      view.invalidate();
      refreshElementsList();
      focusParam(p);
    });
    list.appendChild(li);
    if (p === view.selected) requestAnimationFrame(() => li.scrollIntoView({ block: 'nearest' }));
  }
}

function focusParam(p: Primitive): void {
  status.textContent = p.name + ' – ' + p.describe();
  const box = p.paramKey ? paramBoxes.get(p.paramKey) : undefined;
  if (box) { box.focus(); box.select(); }
}

view.onPrimitiveClicked = (p) => { refreshElementsList(); focusParam(p); };

onClick('rebuild', applyParams);
onClick('resetParams', () => { parameters = defaultParameters(); rebuildPart(); });

function run(action: () => void): void {
  if (tryRun(action)) view.invalidate();
}

const readPivot = () => new Vec2(readNum(input('pivotX'), 'Опорна точка X'), readNum(input('pivotY'), 'Опорна точка Y'));

function applyToPart(m: Mat3, message: string): void {
  view.placement = m.mul(view.placement);
  status.textContent = message;
}

function showPivot(): void {
  view.markerPoint = readPivot();
  view.invalidate();
}

onClick('move', () => run(() => {
  const dx = readNum(input('moveX'), 'dX'), dy = readNum(input('moveY'), 'dY');
  applyToPart(Mat3.translation(dx, dy), `Зсув на (${fmt(dx)}; ${fmt(dy)})`);
}));

onClick('rotate', () => run(() => {
  const c = readPivot();
  const a = readNum(input('rotateAngle'), 'Кут');
  applyToPart(Mat3.rotation(a, c.x, c.y), `Обертання на ${fmt(a)}° навколо ${c}`);
  showPivot();
}));

onClick('symmetry', () => run(() => {
  const c = readPivot();
  applyToPart(Mat3.pointSymmetry(c.x, c.y), `Симетрія відносно точки ${c}`);
  showPivot();
}));

onClick('scale', () => run(() => {
  const c = readPivot();
  const kx = readNum(input('scaleKx'), 'kX'), ky = readNum(input('scaleKy'), 'kY');
  if (Math.abs(kx) < 1e-9 || Math.abs(ky) < 1e-9) throw new InputError('Коефіцієнт масштабу не може бути 0');
  applyToPart(Mat3.scaling(kx, ky, c.x, c.y), `Масштабування (${fmt(kx)}; ${fmt(ky)}) відносно ${c}`);
  showPivot();
}));

onClick('affinePart', () => run(() => {
  const r = (id: string, n: string) => readNum(input(id), n);
  const m = new Mat3(r('affA', 'a'), r('affB', 'b'), r('affC', 'c'), r('affD', 'd'), r('affE', 'e'), r('affF', 'f'), 0, 0, 1);
  const det = m.m00 * m.m11 - m.m01 * m.m10;
  if (Math.abs(det) < 1e-9) throw new InputError('Визначник a·e − b·d = 0: перетворення вироджене');
  applyToPart(m, 'Афінне перетворення деталі застосовано');
}));

onClick('resetPlacement', () => {
  view.placement = Mat3.identity;
  view.invalidate();
  status.textContent = 'Положення деталі скинуто';
});

onClick('showPivot', () => run(showPivot));

view.onRightClick = (pt) => {
  if (view.mode !== CoordinateSystemMode.Euclidean) return;
  const w = view.viewport.toWorld(pt);
  input('pivotX').value = fmt(w.x, 2);
  input('pivotY').value = fmt(w.y, 2);
  showPivot();
};

function applySystem(): void {
  run(() => {
    const r = (id: string, n: string) => readNum(input(id), n);
    if (input('modeAffine').checked) {
      // x' = X0 + Xx·x + Yx·y;  y' = Y0 + Xy·x + Yy·y
      view.systemMatrix = new Mat3(
        r('aXx', 'Xx'), r('aYx', 'Yx'), r('aX0', 'X0'),
        r('aXy', 'Xy'), r('aYy', 'Yy'), r('aY0', 'Y0'),
        0, 0, 1);
      view.mode = CoordinateSystemMode.Affine;
      status.textContent = 'Афінна система координат';
    } else if (input('modeProj').checked) {
      const x0 = r('pX0', 'X0'), y0 = r('pY0', 'Y0'), w0 = r('pW0', 'w0');
      const xx = r('pXx', 'Xx'), xy = r('pXy', 'Xy'), wx = r('pWx', 'wx');
      const yx = r('pYx', 'Yx'), yy = r('pYy', 'Yy'), wy = r('pWy', 'wy');
      view.systemMatrix = new Mat3(xx * wx, yx * wy, x0 * w0, xy * wx, yy * wy, y0 * w0, wx, wy, w0);
      view.mode = CoordinateSystemMode.Projective;
      status.textContent = 'Проективна система координат';
    } else {
      view.mode = CoordinateSystemMode.Euclidean;
      status.textContent = 'Декартова система координат';
    }
  });
}

for (const id of ['modeEuclid', 'modeAffine', 'modeProj']) input(id).addEventListener('change', applySystem);
onClick('applySystem', applySystem);

const updateScaleText = () => { $('scaleText').textContent = `Масштаб: ${fmt(view.viewport.scale, 2)} пікс/мм`; };
view.onViewChanged = updateScaleText;
view.onPointerMove = (p) => {
  const w = view.viewport.toWorld(p);
  $('cursor').textContent = `x = ${w.x.toFixed(1)}; y = ${w.y.toFixed(1)}`;
};

onClick('fit', () => view.fitToContent());
onClick('zoomIn', () => view.zoomAtCenter(1.2));
onClick('zoomOut', () => view.zoomAtCenter(1 / 1.2));
input('gridCheck').addEventListener('change', () => { view.showGrid = input('gridCheck').checked; view.invalidate(); });

buildParamsPanel();
rebuildPart();
updateScaleText();
