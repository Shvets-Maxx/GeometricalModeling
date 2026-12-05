import { parseNum } from './format';

export class InputError extends Error {}

export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Елемент #${id} не знайдено`);
  return el as T;
}

export const input = (id: string) => $<HTMLInputElement>(id);

export function readNum(box: HTMLInputElement, name: string): number {
  const v = parseNum(box.value);
  if (v === null) throw new InputError(`Невірне числове значення: "${name}"`);
  return v;
}

export function readInt(box: HTMLInputElement, name: string): number {
  const t = box.value.trim();
  if (!/^[-+]?\d+$/.test(t)) throw new InputError(`Невірне ціле значення: "${name}"`);
  return parseInt(t, 10);
}

export function showMessage(message: string, title = 'Помилка'): void {
  const dlg = document.createElement('dialog');
  dlg.className = 'msg';
  const h = document.createElement('h3');
  h.textContent = title;
  const p = document.createElement('p');
  p.textContent = message;
  const ok = document.createElement('button');
  ok.textContent = 'OK';
  ok.autofocus = true;
  ok.addEventListener('click', () => dlg.close());
  dlg.append(h, p, ok);
  dlg.addEventListener('close', () => dlg.remove());
  document.body.appendChild(dlg);
  dlg.showModal();
}

export function tryRun(action: () => void): boolean {
  try {
    action();
    return true;
  } catch (e) {
    if (e instanceof InputError) {
      showMessage(e.message);
      return false;
    }
    throw e;
  }
}

export function onClick(id: string, handler: () => void): void {
  $(id).addEventListener('click', handler);
}

export function onEnter(box: HTMLElement, handler: () => void): void {
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      handler();
    }
  });
}

export function isChecked(id: string): boolean {
  return input(id).checked;
}

export function typingInField(): boolean {
  const a = document.activeElement;
  return a instanceof HTMLInputElement || a instanceof HTMLTextAreaElement || a instanceof HTMLSelectElement;
}
