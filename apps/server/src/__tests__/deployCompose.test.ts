import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

const compose = fs.readFileSync(
  fileURLToPath(new URL('../../../../deploy/docker-compose.yml', import.meta.url)),
  'utf8',
);

describe('deploy/docker-compose.yml', () => {
  it('uses restart: always so Podman restarts the app after a host reboot', () => {
    const policies = [...compose.matchAll(/^\s*restart:\s*(\S+)/gm)].map((m) => m[1]);
    expect(policies.length).toBeGreaterThan(0);
    expect(policies.every((p) => p === 'always')).toBe(true);
  });
});
