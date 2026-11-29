import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';

/**
 * The host runs Podman. Its boot-time `podman-restart.service` only starts containers whose
 * restart policy is `always`; `unless-stopped` containers stay down after a reboot (this took the
 * service offline after raspi rebooted on 2026-11-29).
 */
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
