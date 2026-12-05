import './common/style.css';
import { $, input, readNum, readInt, showMessage, onClick, isChecked, typingInField, InputError } from './common/ui';
import { fmt, parseNum } from './common/format';
import { Vec2 } from './common/vec2';
import { Fractal } from './fractal';
import { LSystem } from './lsystem';
import { FractalCanvas } from './fractalCanvas';

const view = new FractalCanvas($('canvas'));
const status = $('status');
const iterSlider = input('iterations');
const rulesBox = $<HTMLTextAreaElement>('rules');

function guard(action: () => void): boolean {
  try {
    action();
    return true;
  } catch (e) {
    showMessage(e instanceof Error ? e.message : String(e));
    return false;
  }
}

function readLSystem(): LSystem {
  const axiom = input('axiom').value.trim();
  if (!axiom) throw new InputError('Аксіома не може бути порожньою.');
  const angle = readNum(input('angle'), 'Кут повороту');
  return new LSystem(axiom, LSystem.parseRules(rulesBox.value), angle);
}

function readSize(): number {
  const size = readNum(input('size'), 'Довжина сторони');
  if (size <= 0) throw new InputError('Довжина сторони має бути додатньою.');
  return size;
}

const currentIterations = () => Math.round(Number(iterSlider.value));

function buildFractal(): void {
  guard(() => {
    const system = readLSystem();
    const size = readSize();
    const heading = readNum(input('heading'), 'Початковий напрямок');
    view.rebuild(system, currentIterations(), size, heading);
    updateInfo();
    status.textContent = `Фрактал побудовано (n = ${currentIterations()})`;
  });
}

function updateInfo(): void {
  const f = view.fractal;
  $('info').textContent = [
    `Ітерація n           : ${f.iterations}`,
    `Довжина рядка команд : ${f.commandLength}`,
    `Кількість відрізків  : ${f.segmentCount}`,
    `Довжина відрізка     : ${fmt(f.segmentLength, 5)}`,
    `Периметр 3a(4/3)^n   : ${fmt(f.perimeter)}`,
    `Площа                : ${fmt(f.kochArea)}`,
    `Фракт. розмірність   : ln4/ln3 = ${fmt(Fractal.kochDimension, 4)}`,
  ].join('\n');
}

function updateViewControls(): void {
  const vp = view.viewport;
  input('scaleValue').value = fmt(vp.scale, 2);
  input('offsetX').value = fmt(vp.offsetX, 2);
  input('offsetY').value = fmt(vp.offsetY, 2);
  $('scaleStatus').textContent = `Scale: ${fmt(vp.scale, 1)} px/unit`;
}

function updatePivotControls(): void {
  input('pivotX').value = fmt(view.pivot.x);
  input('pivotY').value = fmt(view.pivot.y);
}

view.onViewChanged = updateViewControls;
view.onPivotChanged = updatePivotControls;

onClick('build', () => { stopAnimation(); buildFractal(); });

onClick('defaults', () => {
  stopAnimation();
  input('axiom').value = 'F++F++F';
  rulesBox.value = 'F -> F-F++F-F';
  input('angle').value = '60';
  input('heading').value = '0';
  input('size').value = '15';
  iterSlider.value = '4';
  $('iterValue').textContent = '4';
  buildFractal();
});

iterSlider.addEventListener('input', () => {
  $('iterValue').textContent = String(currentIterations());
  if (timer === null) buildFractal();
});

for (const id of ['fillCheck', 'gridCheck', 'pivotCheck'])
  input(id).addEventListener('change', () => {
    view.fill = isChecked('fillCheck');
    view.showGrid = isChecked('gridCheck');
    view.showPivot = isChecked('pivotCheck');
    view.invalidate();
  });

let timer: number | null = null;
let animSystem: LSystem;
let animSize = 0, animBaseHeading = 0, animMaxIter = 0, animFramesPerIter = 0, animRotateStep = 0;
let animIter = 0, animFrame = 0, animAngle = 0;

onClick('anim', () => {
  if (timer !== null) { stopAnimation(); return; }
  const ok = guard(() => {
    animSystem = readLSystem();
    animSize = readSize();
    animBaseHeading = readNum(input('heading'), 'Початковий напрямок');
    animMaxIter = readInt(input('animMaxIter'), 'Макс. ітерація');
    animFramesPerIter = readInt(input('animFrames'), 'Кадрів на ітерацію');
    animRotateStep = readNum(input('animRotate'), 'Поворот за кадр');
    if (animMaxIter < 0 || animMaxIter > 7) throw new InputError('Макс. ітерація має бути в межах 0..7.');
    if (animFramesPerIter < 1) throw new InputError('Кадрів на ітерацію має бути ≥ 1.');
  });
  if (!ok) return;

  animIter = 0;
  animFrame = 0;
  animAngle = 0;
  $('anim').textContent = 'Стоп анімації';
  view.rebuild(animSystem, animIter, animSize, animBaseHeading);
  updateInfo();
  timer = window.setInterval(tick, 30);
});

function stopAnimation(): void {
  if (timer === null) return;
  clearInterval(timer);
  timer = null;
  iterSlider.value = String(animIter);
  $('iterValue').textContent = String(animIter);
  $('anim').textContent = 'Старт анімації';
  updateInfo();
  status.textContent = 'Анімацію зупинено';
}

function tick(): void {
  animAngle += animRotateStep;
  animFrame++;
  let iterationChanged = false;
  if (animFrame >= animFramesPerIter) {
    animFrame = 0;
    animIter = animIter >= animMaxIter ? 0 : animIter + 1;
    iterationChanged = true;
  }
  try {
    if (iterationChanged || animRotateStep !== 0) view.rebuild(animSystem, animIter, animSize, animBaseHeading + animAngle);
  } catch (e) {
    stopAnimation();
    showMessage(e instanceof Error ? e.message : String(e));
    return;
  }
  if (iterationChanged) {
    $('iterValue').textContent = String(animIter);
    updateInfo();
  }
  status.textContent = `Анімація: n = ${animIter}, кут = ${fmt(animAngle % 360, 1)}°`;
}

onClick('move', () => guard(() => {
  view.fractal.translate(readNum(input('moveX'), 'Зсув dX'), readNum(input('moveY'), 'Зсув dY'));
  view.invalidate();
}));

onClick('setPivot', () => guard(() => {
  view.pivot = new Vec2(readNum(input('pivotX'), 'Pivot X'), readNum(input('pivotY'), 'Pivot Y'));
  view.invalidate();
}));

onClick('pivotCenter', () => {
  const c = view.fractal.getCenter();
  view.pivot = new Vec2(c.x, c.y);
  updatePivotControls();
  view.invalidate();
});

onClick('rotate', () => guard(() => {
  view.fractal.rotate(view.pivot.x, view.pivot.y, readNum(input('rotateAngle'), 'Кут обертання'));
  view.invalidate();
}));

window.addEventListener('keydown', (e) => {
  if (typingInField() || e.metaKey || e.ctrlKey || e.altKey) return;
  const step = 0.5, angleStep = 5;
  const f = view.fractal, p = view.pivot;
  switch (e.code) {
    case 'KeyA': f.translate(-step, 0); break;
    case 'KeyD': f.translate(step, 0); break;
    case 'KeyW': f.translate(0, step); break;
    case 'KeyS': f.translate(0, -step); break;
    case 'KeyQ': f.rotate(p.x, p.y, angleStep); break;
    case 'KeyE': f.rotate(p.x, p.y, -angleStep); break;
    default: return;
  }
  view.invalidate();
  e.preventDefault();
});

onClick('setScale', () => {
  const s = parseNum(input('scaleValue').value);
  if (s === null || s <= 0) { showMessage('Масштаб має бути додатнім числом.'); return; }
  view.viewport.scale = s; // як в оригіналі: початок координат лишається на місці
  view.markViewChangedByUser();
  view.invalidate();
  updateViewControls();
});

onClick('zoomIn', () => view.zoomAtCenter(1.2));
onClick('zoomOut', () => view.zoomAtCenter(1 / 1.2));

onClick('applyOffset', () => {
  const ox = parseNum(input('offsetX').value), oy = parseNum(input('offsetY').value);
  if (ox === null || oy === null) { showMessage('Невірні значення зміщення.'); return; }
  view.viewport.offsetX = ox;
  view.viewport.offsetY = oy;
  view.markViewChangedByUser();
  view.invalidate();
  updateViewControls();
});

onClick('resetView', () => view.resetView());

updateInfo();
updatePivotControls();
updateViewControls();
