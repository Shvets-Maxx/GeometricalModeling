import '../common/style.css';
import { $, input, readNum, readInt, showMessage, tryRun, onClick, isChecked, typingInField, InputError } from '../common/ui';
import { fmt } from '../common/format';
import { Mat3 } from '../common/mat3';
import { Vec2 } from '../common/vec2';
import { BezierContour } from '../common/bezierContour';
import { createDolphin, DolphinBreakNodes } from '../common/dolphin';
import { ContourCanvas } from './contourCanvas';

/**
 * Спільний застосунок для ЛР №3 (криволінійний контур) і ЛР №4 (гладкий контур).
 * smooth = true вмикає режим гладкості 1-го порядку та відповідну панель.
 */
export function startContourApp(smooth: boolean): void {
  const view = new ContourCanvas($('canvas'));
  const status = $('status');

  let timer: number | null = null;
  let animSource: BezierContour | null = null;
  let animTarget: BezierContour | null = null;
  let animFrame = 0, animFrames = 0;
  const animating = () => timer !== null;

  /** Дельфін, у якого всі вузли, крім кутів малюнка, вирівняні до гладкості 1-го порядку. */
  function createContour(): BezierContour {
    const c = createDolphin();
    if (smooth) c.nodes.forEach((n, i) => { if (n.smooth) c.alignNode(i); });
    return c;
  }

  view.smoothMode = smooth;
  view.contour = createContour();
  view.pivot = view.contour.centroid();

  function updatePivotBoxes(): void {
    input('pivotX').value = fmt(view.pivot.x, 2);
    input('pivotY').value = fmt(view.pivot.y, 2);
  }
  updatePivotBoxes();

  function updateSelectionInfo(): void {
    const c = view.contour;
    const n = view.selectedNode;
    if (n >= 0) {
      const kind = view.selectedKind === 'anchor' ? 'вузол (точка стику сегментів)'
        : view.selectedKind === 'in' ? 'реперна точка P2 сегмента ' + ((n - 1 + c.segmentCount) % c.segmentCount)
        : 'реперна точка P1 сегмента ' + n;
      const p = c.nodes[n].get(view.selectedKind);
      $('selInfo').textContent = `Вузол ${n}: ${kind}  ${p}`;
      input('selX').value = fmt(p.x);
      input('selY').value = fmt(p.y);
    } else $('selInfo').textContent = '—';

    const s = view.selectedSegment;
    if (s >= 0) {
      const [p0, p1, p2, p3] = c.getSegment(s);
      $('segInfo').textContent = `Сегмент ${s}:  P0${p0}  P1${p1}  P2${p2}  P3${p3}`;
      input('w1Box').value = fmt(c.w1[s]);
      input('w2Box').value = fmt(c.w2[s]);
    } else $('segInfo').textContent = 'Сегмент не вибрано (клікніть по кривій)';

    if (smooth) {
      if (n >= 0) {
        const node = c.nodes[n];
        $('nodeInfo').textContent = `Вузол ${n}: ` + (node.smooth ? 'вузлова точка (гладкий стик)' : 'точка зламу') +
          `, кут між дотичними = ${fmt(c.kinkAngle(n), 2)}°`;
      } else $('nodeInfo').textContent = 'Вузол не вибрано';
    }
  }

  view.onSelectionChanged = updateSelectionInfo;
  view.onContourEdited = updateSelectionInfo;
  view.onRightClick = (pt) => {
    view.pivot = view.viewport.toWorld(pt);
    updatePivotBoxes();
    view.invalidate();
  };
  view.onPointerMove = (p) => {
    const w = view.viewport.toWorld(p);
    $('cursor').textContent = `x = ${w.x.toFixed(2)}; y = ${w.y.toFixed(2)}`;
  };

  for (const id of ['polyCheck', 'pointsCheck', 'gridCheck'])
    input(id).addEventListener('change', () => {
      view.showPolygon = isChecked('polyCheck');
      view.showPoints = isChecked('pointsCheck');
      view.showGrid = isChecked('gridCheck');
      view.invalidate();
    });

  onClick('setPoint', () => {
    if (view.selectedNode < 0 || animating()) return;
    tryRun(() => {
      view.movePoint(view.selectedNode, view.selectedKind, new Vec2(readNum(input('selX'), 'X'), readNum(input('selY'), 'Y')));
      updateSelectionInfo();
      view.invalidate();
    });
  });

  onClick('setWeights', () => {
    const s = view.selectedSegment;
    if (s < 0 || animating()) { showMessage('Спочатку виберіть сегмент (клік по кривій).'); return; }
    tryRun(() => {
      const w1 = readNum(input('w1Box'), 'w1'), w2 = readNum(input('w2Box'), 'w2');
      if (w1 <= 0 || w2 <= 0) throw new InputError('Ваги мають бути додатними');
      view.contour.w1[s] = w1;
      view.contour.w2[s] = w2;
      view.invalidate();
    });
  });

  onClick('setSteps', () => tryRun(() => {
    const n = readInt(input('stepsBox'), 'Точок на сегмент');
    if (n < 2 || n > 500) throw new InputError('Кількість точок: 2..500');
    view.stepsPerSegment = n;
    view.invalidate();
  }));

  onClick('resetWeights', () => {
    if (animating()) return;
    view.contour.w1.fill(1);
    view.contour.w2.fill(1);
    updateSelectionInfo();
    view.invalidate();
  });

  onClick('resetContour', () => {
    stopAnimation(false);
    view.contour = createContour();
    view.clearSelection();
    view.pivot = view.contour.centroid();
    updatePivotBoxes();
    view.fitToContent();
  });

  onClick('anim', () => {
    if (animating()) { stopAnimation(true); return; }
    const frames = parseInt(input('framesBox').value, 10);
    if (!Number.isFinite(frames) || frames < 5) { showMessage('Кадрів: ціле число ≥ 5'); return; }
    animFrames = frames;
    animFrame = 0;
    animSource = view.contour.clone();
    animTarget = $<HTMLSelectElement>('targetCombo').value === 'circle'
      ? BezierContour.makeCircle(animSource) : BezierContour.makeStar(animSource);
    view.editable = false;
    $('anim').textContent = 'Стоп анімації';
    timer = window.setInterval(tick, 25);
  });

  function stopAnimation(restore: boolean): void {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
    view.editable = true;
    $('anim').textContent = 'Старт анімації';
    if (restore && animSource) view.contour = animSource;
    view.invalidate();
  }

  function tick(): void {
    animFrame++;
    // фаза 0 → 1 → 0 (туди і назад), плавний старт і зупинка
    let phase = (animFrame % (2 * animFrames)) / animFrames;
    if (phase > 1) phase = 2 - phase;
    const s = (1 - Math.cos(Math.PI * phase)) / 2;
    view.contour = BezierContour.lerp(animSource!, animTarget!, s);
    status.textContent = `Морфінг: ${Math.round(s * 100)}%`;
    view.invalidate();
  }

  function applyTransform(m: Mat3): void {
    if (animating()) { animSource!.transform(m); animTarget!.transform(m); }
    else view.contour.transform(m);
    updateSelectionInfo();
    view.invalidate();
  }

  onClick('move', () => tryRun(() => applyTransform(Mat3.translation(readNum(input('moveX'), 'dX'), readNum(input('moveY'), 'dY')))));

  onClick('rotate', () => tryRun(() => {
    const c = new Vec2(readNum(input('pivotX'), 'X'), readNum(input('pivotY'), 'Y'));
    view.pivot = c;
    applyTransform(Mat3.rotation(readNum(input('rotAngle'), 'Кут'), c.x, c.y));
  }));

  onClick('pivotCenter', () => {
    view.pivot = view.contour.centroid();
    updatePivotBoxes();
    view.invalidate();
  });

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
    if (!m) return;
    // при зсуві разом з контуром зсуваємо і центр обертання ("власна вісь")
    if (['KeyA', 'KeyD', 'KeyW', 'KeyS'].includes(e.code)) {
      view.pivot = m.transform(view.pivot);
      updatePivotBoxes();
    }
    applyTransform(m);
    e.preventDefault();
  });

  onClick('fit', () => view.fitToContent());

  if (smooth) {
    const toggleNode = (index: number) => {
      if (animating() || index < 0) return;
      const n = view.contour.nodes[index];
      n.smooth = !n.smooth;
      if (n.smooth) view.contour.alignNode(index);
      status.textContent = `Вузол ${index}: ` + (n.smooth ? 'вузлова точка' : 'точка зламу');
      updateSelectionInfo();
      view.invalidate();
    };
    view.onNodeDoubleClicked = toggleNode;

    onClick('toggleNode', () => {
      if (view.selectedNode < 0) { showMessage('Спочатку виберіть вузол (клік по точці стику).'); return; }
      toggleNode(view.selectedNode);
    });

    const setNodes = (isSmooth: (i: number) => boolean) => {
      if (animating()) return;
      const c = view.contour;
      c.nodes.forEach((n, i) => {
        n.smooth = isSmooth(i);
        if (n.smooth) c.alignNode(i);
      });
      updateSelectionInfo();
      view.invalidate();
    };
    onClick('allSmooth', () => setNodes(() => true));
    onClick('allBreak', () => setNodes(() => false));
    const breaks = new Set(DolphinBreakNodes);
    onClick('defaultNodes', () => setNodes((i) => !breaks.has(i)));

    input('equalLen').addEventListener('change', () => { view.equalLengths = isChecked('equalLen'); });
  }

  updateSelectionInfo();
}
