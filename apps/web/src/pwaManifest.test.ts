import { describe, expect, it } from 'vitest';
import { manifest } from './pwaManifest';

describe('PWA manifest', () => {
  it('keeps the existing identity', () => {
    expect(manifest).toMatchObject({
      name: '車輛記錄',
      short_name: '車記',
      lang: 'zh-Hant-TW',
      start_url: '/',
      scope: '/',
      display: 'standalone',
      theme_color: '#1f6feb',
    });
  });

  it('has a stable id so a desktop install survives start_url changes', () => {
    expect(manifest.id).toBe('/');
  });

  it('does not lock the orientation (desktop windows, tablets in landscape)', () => {
    expect(manifest).not.toHaveProperty('orientation');
  });

  it('reuses one window when launched again', () => {
    expect(manifest.launch_handler).toEqual({ client_mode: ['navigate-existing', 'auto'] });
  });

  it('offers app shortcuts to the existing /add/:kind deep links', () => {
    expect(manifest.shortcuts?.map((s) => [s.short_name, s.url])).toEqual([
      ['加油', '/add/fuel'],
      ['保養', '/add/maintenance'],
      ['費用', '/add/expense'],
    ]);
    for (const s of manifest.shortcuts ?? []) {
      expect(s.icons?.[0]).toMatchObject({ src: '/icons/icon-192.png', sizes: '192x192' });
    }
  });

  it('keeps the install icons, including the maskable one', () => {
    expect(manifest.icons).toEqual([
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ]);
  });
});
