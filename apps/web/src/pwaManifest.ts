import type { ManifestOptions } from 'vite-plugin-pwa';

const shortcutIcon = [{ src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' }];

export const manifest: Partial<ManifestOptions> = {
  id: '/',
  name: '車輛記錄',
  short_name: '車記',
  description: '加油、保養、費用與到期提醒的車輛記錄',
  lang: 'zh-Hant-TW',
  start_url: '/',
  scope: '/',
  display: 'standalone',
  background_color: '#f5f5f3',
  theme_color: '#1f6feb',
  launch_handler: { client_mode: ['navigate-existing', 'auto'] },
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
  shortcuts: [
    { name: '記一筆加油／充電', short_name: '加油', url: '/add/fuel', icons: shortcutIcon },
    { name: '記一筆保養維修', short_name: '保養', url: '/add/maintenance', icons: shortcutIcon },
    { name: '記一筆其他費用', short_name: '費用', url: '/add/expense', icons: shortcutIcon },
  ],
};
