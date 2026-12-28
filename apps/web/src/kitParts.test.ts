// @vitest-environment node
// Parts that moved into @ponywen0819/ui-kit 0.4: the local copies (and their CSS) must stay gone.
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const src = join(__dirname);
const read = (rel: string) => readFileSync(join(src, rel), 'utf8');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name) ? [p] : [];
  });
}

const css = read('theme/global.css').replace(/\/\*[\s\S]*?\*\//g, '');
const rel = (f: string) => f.slice(src.length + 1).replace(/\\/g, '/');

describe('ui-kit 0.4 parts replace local copies', () => {
  it('ChipSelect comes from the kit', () => {
    expect(existsSync(join(src, 'components/ChipSelect.tsx'))).toBe(false);
    const offenders = sources(src).filter((f) => /components\/ChipSelect['"]/.test(readFileSync(f, 'utf8')));
    expect(offenders.map(rel)).toEqual([]);
  });

  it('form fields use the kit Field (no local FieldShell)', () => {
    const offenders = sources(src).filter((f) => /\bFieldShell\b/.test(readFileSync(f, 'utf8')));
    expect(offenders.map(rel)).toEqual([]);
  });

  it('controls use the kit input class', () => {
    const offenders = sources(src).filter((f) => /className=["'{`]+input\b/.test(readFileSync(f, 'utf8')));
    expect(offenders.map(rel)).toEqual([]);
  });

  it('the tab bar ＋ is the kit TabBarAction', () => {
    expect(read('app/AddTabButton.tsx')).toMatch(/\bTabBarAction\b/);
  });

  it('the desktop nav is built from the kit SiteHeader and MenuButton', () => {
    const nav = read('app/TopNav.tsx');
    for (const part of ['SiteHeader', 'MenuButton']) {
      expect(nav).toMatch(new RegExp(`import[^;]*\\b${part}\\b[^;]*from '@ponywen0819/ui-kit'`));
    }
  });

  it('global.css no longer styles what the kit now styles', () => {
    const gone = [
      '.add-tab-button',
      '.add-circle',
      '.field-suffix',
      '.field-error',
      '.field-hint',
      '.chip-select',
      '.chip-dot',
      '.side-nav',
      '.card',
      '.tile',
      '.section-title',
      '.plain-button',
      '.more-button',
      '.danger-link',
    ];
    const left = gone.filter((sel) => new RegExp(`${sel.replace('.', '\\.')}(?![\\w-])`).test(css));
    expect(left).toEqual([]);
    expect(css).not.toMatch(/(^|[\s,}])\.input(?![\w-])/);
    expect(css).not.toMatch(/(^|[\s,}])\.textarea(?![\w-])/);
  });
});
