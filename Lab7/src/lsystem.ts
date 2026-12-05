import { InputError } from './common/ui';

/**
 * L-система: аксіома + набір правил підстановки + кут повороту.
 * Варіант 15 – «Сніжинка Коха»:
 *     axiom = F++F++F
 *     F -> F-F++F-F
 *     angle = 60
 */
export class LSystem {
  static readonly MaxLength = 5_000_000;

  constructor(public axiom: string, public rules: Map<string, string>, public angle: number) {}

  static kochSnowflake(): LSystem {
    return new LSystem('F++F++F', new Map([['F', 'F-F++F-F']]), 60);
  }

  /** Розбирає правила у форматі "F -> F-F++F-F" (по одному на рядок або через «;»). */
  static parseRules(text: string): Map<string, string> {
    const rules = new Map<string, string>();
    for (const raw of text.split(/[\r\n;]+/)) {
      const line = raw.trim();
      if (!line) continue;
      let arrow = line.indexOf('->');
      let sepLength = 2;
      if (arrow < 0) { arrow = line.indexOf('='); sepLength = 1; }
      if (arrow < 0) throw new InputError(`Невірне правило: "${line}". Очікується формат F -> ...`);
      const left = line.slice(0, arrow).trim();
      const right = line.slice(arrow + sepLength).replace(/ /g, '');
      if (left.length !== 1) throw new InputError(`Ліва частина правила має бути одним символом: "${line}"`);
      rules.set(left, right);
    }
    return rules;
  }

  generate(iterations: number): string {
    let current = this.axiom.replace(/ /g, '');
    for (let i = 0; i < iterations; i++) {
      const parts: string[] = [];
      let length = 0;
      for (const c of current) {
        const piece = this.rules.get(c) ?? c;
        parts.push(piece);
        length += piece.length;
        if (length > LSystem.MaxLength)
          throw new InputError(`Рядок L-системи занадто довгий (> ${LSystem.MaxLength} символів). Зменшіть кількість ітерацій.`);
      }
      current = parts.join('');
    }
    return current;
  }
}
