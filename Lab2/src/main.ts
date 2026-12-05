import './common/style.css';
import { $, input, readNum, readInt, showMessage, tryRun, onClick, onEnter, isChecked, typingInField, InputError } from './common/ui';
import { fmt } from './common/format';
import { Mat3 } from './common/mat3';
import { Vec2 } from './common/vec2';
import { Hypocycloid, tryRational } from './hypocycloid';
import { CurveCanvas } from './curveCanvas';

const view = new CurveCanvas($('canvas'));
const status = $('status');
const tSlider = input('tSlider');
const tBox = input('tBox');

let timer: number | null = null;
let animMode = 0;
let animMin = 0, animMax = 0, animStep = 0, animValue = 0, animDir = 1;

function setT(t: number): void {
  view.t0 = t;
  tSlider.value = String(t);
  tBox.value = fmt(t, 4);
  updatePointInfo();
  view.invalidate();
}

view.onPointPicked = (t) => setT(t);
view.onRightClick = (pt) => {
  const w = view.viewport.toWorld(pt);
  input('pivotX').value = fmt(w.x, 2);
  input('pivotY').value = fmt(w.y, 2);
  view.pivot = w;
  view.invalidate();
};
view.onPointerMove = (p) => {
  const w = view.viewport.toWorld(p);
  $('cursor').textContent = `x = ${w.x.toFixed(2)}; y = ${w.y.toFixed(2)}`;
};

function readCurve(): Hypocycloid | null {
  const c = view.curve.clone();
  try {
    c.R = readNum(input('RBox'), 'R');
    c.r = readNum(input('rBox'), 'r');
    if (isChecked('linkD')) { c.d = c.r; input('dBox').value = input('rBox').value; }
    else c.d = readNum(input('dBox'), 'd');
    c.turnsOverride = readInt(input('turnsBox'), 'Оберти');
  } catch (e) {
    if (e instanceof InputError) { showMessage(e.message); return null; }
    throw e;
  }
  const err = c.validate();
  if (err) { showMessage(err); return null; }
  return c;
}

onClick('build', () => {
  stopAnimation();
  const c = readCurve();
  if (!c) return;
  view.curve = c;
  rebuild();
});

onClick('defaults', () => {
  stopAnimation();
  input('RBox').value = '5'; input('rBox').value = '1'; input('dBox').value = '1'; input('turnsBox').value = '0';
  input('linkD').checked = true;
  view.curve = new Hypocycloid();
  view.placement = Mat3.identity;
  rebuild();
});

function rebuild(): void {
  const c = view.curve;
  tSlider.max = String(c.tMax);
  if (view.t0 > c.tMax) view.t0 = c.tMax / 7;
  view.inflections = c.inflectionPoints();
  view.cusps = c.cuspPoints();
  updateCurveInfo();
  updatePointInfo();
  view.invalidate();
}

function updateCurveInfo(): void {
  const c = view.curve;
  const lines: string[] = [];
  const pq = tryRational(c.R / c.r, 60);
  lines.push(`R/r = ${fmt(c.R / c.r, 4)}` + (pq ? `  (= ${pq[0]}/${pq[1]})` : '  (ірраціональне)'));
  lines.push(`Період: t ∈ [0; ${fmt(c.tMax)}] = ${c.turns}·2π`);
  lines.push(`Повна довжина L = ${fmt(c.arcLength(0, c.tMax, 20000), 4)}`);
  const arch = c.analyticArchLength();
  if (arch !== null && pq) lines.push(`  аналітично: ${pq[0]} арок × 8r(R−r)/R = ${fmt(pq[0] * arch, 4)}`);
  lines.push(`Площа (ф-ла Гріна) S = ${fmt(c.greenArea(), 4)}`);
  const area = c.analyticArea();
  if (area !== null) lines.push(`  аналітично (k−1)(k−2)πr² = ${fmt(area, 4)}`);
  lines.push('Асимптоти: немає – крива обмежена');
  lines.push(`  (лежить у колі радіуса R − r + d = ${fmt(c.R - c.r + c.d)})`);
  lines.push('Точки звороту (каспи): ' + (view.cusps.length > 0 ? String(view.cusps.length) : 'немає (d ≠ r)'));
  let infl = 'Точки перегину: ' + view.inflections.length;
  if (view.inflections.length > 0) {
    lines.push(infl);
    for (const t of view.inflections.slice(0, 6)) lines.push(`  t = ${fmt(t)}  ${c.point(t)}`);
    if (view.inflections.length > 6) lines.push('  …');
  } else {
    if (Math.abs(c.d - c.r) < 1e-9) infl += ' (для d = r крива всюди опукла між каспами)';
    lines.push(infl);
  }
  $('curveInfo').textContent = lines.join('\n');
}

function updatePointInfo(): void {
  const c = view.curve;
  const t = view.t0;
  const p = c.point(t), v = c.d1(t);
  const lines = [`t = ${fmt(t, 4)},  M${p}`];
  if (v.length < 1e-9) {
    lines.push("Точка звороту: дотична не визначена (r'(t) = 0)");
  } else {
    const tg = c.tangent(t), n = c.normal(t);
    lines.push(`Дотична:  напрям ${tg}, кут ${fmt((Math.atan2(tg.y, tg.x) * 180) / Math.PI, 2)}°`);
    lines.push(`  (x − ${fmt(p.x)})·${fmt(v.y)} − (y − ${fmt(p.y)})·${fmt(v.x)} = 0`);
    lines.push(`Нормаль:  напрям ${n}`);
    const rho = c.curvatureRadius(t);
    lines.push('Радіус кривини ρ = ' + (Number.isFinite(rho) ? fmt(rho, 4) : '∞'));
    if (Number.isFinite(rho)) lines.push(`Центр кривини ${c.curvatureCenter(t)}`);
  }
  lines.push(`Довжина дуги від t = 0: ${fmt(c.arcLength(0, t), 4)}`);
  $('pointInfo').textContent = lines.join('\n');
}

tSlider.addEventListener('input', () => setT(Number(tSlider.value)));
onEnter(tBox, () => {
  const t = Number(tBox.value.replace(',', '.'));
  if (!Number.isFinite(t)) return;
  setT(Math.max(0, Math.min(view.curve.tMax, t)));
});

const displayChecks: [string, (v: boolean) => void][] = [
  ['showTangent', (v) => (view.showTangent = v)],
  ['showNormal', (v) => (view.showNormal = v)],
  ['showOsc', (v) => (view.showOsculating = v)],
  ['showFixed', (v) => (view.showFixedCircle = v)],
  ['showSpecial', (v) => (view.showSpecialPoints = v)],
  ['showGrid', (v) => (view.showGrid = v)],
];
for (const [id, set] of displayChecks)
  input(id).addEventListener('change', () => { set(isChecked(id)); view.invalidate(); });

onClick('anim', () => {
  if (timer !== null) { stopAnimation(); return; }
  const c = readCurve();
  if (!c) return;
  view.curve = c;

  animMode = Number($<HTMLSelectElement>('animMode').value);
  if (animMode === 2) {
    animValue = 0;
    animStep = c.tMax / 1500;
    view.drawUntil = 0;
    view.showRollingCircle = true;
  } else {
    try {
      animMin = readNum(input('animMin'), 'min');
      animMax = readNum(input('animMax'), 'max');
      animStep = Math.abs(readNum(input('animStep'), 'крок'));
    } catch (e) {
      if (e instanceof InputError) { showMessage(e.message); return; }
      throw e;
    }
    if (animMin >= animMax || animStep <= 0) { showMessage('Потрібно: min < max, крок > 0'); return; }
    if (animMode === 0 && (animMin <= 0 || animMax >= c.R)) { showMessage('Для r потрібно 0 < min < max < R'); return; }
    if (animMode === 1 && animMin < 0) { showMessage('Для d потрібно min ≥ 0'); return; }
    animValue = animMin;
    animDir = 1;
  }
  $('anim').textContent = 'Стоп анімації';
  timer = window.setInterval(tick, 30);
});

function stopAnimation(): void {
  if (timer === null) return;
  clearInterval(timer);
  timer = null;
  $('anim').textContent = 'Старт анімації';
  view.drawUntil = null;
  view.showRollingCircle = false;
  input('rBox').value = fmt(view.curve.r, 4);
  input('dBox').value = fmt(view.curve.d, 4);
  rebuild();
}

function tick(): void {
  const c = view.curve;
  if (animMode === 2) {
    animValue += animStep;
    if (animValue > c.tMax) animValue = 0;
    view.drawUntil = animValue;
    status.textContent = `Кочення: t = ${animValue.toFixed(2)}`;
    view.invalidate();
    return;
  }
  animValue += animDir * animStep;
  if (animValue >= animMax) { animValue = animMax; animDir = -1; }
  if (animValue <= animMin) { animValue = animMin; animDir = 1; }
  if (animMode === 0) {
    c.r = animValue;
    if (isChecked('linkD')) c.d = animValue;
  } else {
    c.d = animValue;
  }
  status.textContent = (animMode === 0 ? 'r = ' : 'd = ') + fmt(animValue);
  if (view.t0 > c.tMax) view.t0 = 0;
  tSlider.max = String(c.tMax);
  updatePointInfo();
  view.invalidate();
}

onClick('move', () => tryRun(() => {
  view.placement = Mat3.translation(readNum(input('moveX'), 'dX'), readNum(input('moveY'), 'dY')).mul(view.placement);
  view.invalidate();
}));

onClick('rotate', () => tryRun(() => {
  const c = new Vec2(readNum(input('pivotX'), 'X'), readNum(input('pivotY'), 'Y'));
  view.pivot = c;
  view.placement = Mat3.rotation(readNum(input('rotAngle'), 'Кут'), c.x, c.y).mul(view.placement);
  view.invalidate();
}));

onClick('resetPlacement', () => { view.placement = Mat3.identity; view.invalidate(); });

window.addEventListener('keydown', (e) => {
  if (typingInField() || e.metaKey || e.ctrlKey || e.altKey) return;
  const step = 0.25, ang = 5;
  const c = view.pivot;
  let m: Mat3 | null = null;
  switch (e.code) {
    case 'KeyA': m = Mat3.translation(-step, 0); break;
    case 'KeyD': m = Mat3.translation(step, 0); break;
    case 'KeyW': m = Mat3.translation(0, step); break;
    case 'KeyS': m = Mat3.translation(0, -step); break;
    case 'KeyQ': m = Mat3.rotation(ang, c.x, c.y); break;
    case 'KeyE': m = Mat3.rotation(-ang, c.x, c.y); break;
  }
  if (m) {
    view.placement = m.mul(view.placement);
    view.invalidate();
    e.preventDefault();
  }
});

onClick('fit', () => {
  const ext = view.curve.R + 1;
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of [new Vec2(-ext, -ext), new Vec2(ext, -ext), new Vec2(ext, ext), new Vec2(-ext, ext)]) {
    const q = view.placement.transform(p);
    minX = Math.min(minX, q.x); maxX = Math.max(maxX, q.x);
    minY = Math.min(minY, q.y); maxY = Math.max(maxY, q.y);
  }
  view.viewport.fit(minX, minY, maxX, maxY, view.width, view.height, 30);
  view.markViewChangedByUser();
  view.invalidate();
});
onClick('zoomIn', () => view.zoomAtCenter(1.2));
onClick('zoomOut', () => view.zoomAtCenter(1 / 1.2));

rebuild();
