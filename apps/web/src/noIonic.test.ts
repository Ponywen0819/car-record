// @vitest-environment node
// Ionic has been replaced by @ponywen0819/ui-kit: nothing may import it again.
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const root = join(__dirname, '..');

function sources(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) return sources(p);
    return /\.(tsx?|css)$/.test(name) && !name.endsWith('noIonic.test.ts') ? [p] : [];
  });
}

describe('no Ionic', () => {
  it('package.json has no Ionic dependencies', () => {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    const deps = Object.keys({ ...pkg.dependencies, ...pkg.devDependencies });
    expect(deps.filter((d) => d.startsWith('@ionic/') || d === 'ionicons')).toEqual([]);
    expect(deps).toContain('@ponywen0819/ui-kit');
  });

  it('no source file imports Ionic or uses its elements / variables', () => {
    const offenders = sources(join(root, 'src')).filter((f) =>
      /@ionic\/|ionicons|\bIon[A-Z]\w+|useIon[A-Z]|<ion-|--ion-|\bion-[a-z]/.test(readFileSync(f, 'utf8')),
    );
    expect(offenders.map((f) => f.slice(root.length + 1))).toEqual([]);
  });
});
