import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { StatsResult } from './statsModel';
import StatsCharts from './StatsCharts';

// Chart.js needs a real canvas 2d context, which jsdom does not have — stub the
// chart components; the test is about the accessibility wrapper around them.
vi.mock('react-chartjs-2', async () => {
  const React = await import('react');
  const stub = () => React.createElement('div', { 'data-chart': 'stub' });
  return { Line: stub, Bar: stub };
});

const stats: StatsResult = {
  months: ['2026-11'],
  monthLabels: ['11月'],
  range: { from: '2026-11-01', to: '2026-11-23' },
  economy: [
    { recordId: 'f1', date: '2026-11-10', odometer: 52000, distanceKm: 400, amount: 32, kmPerUnit: 12.5 },
  ],
  averageEconomy: 12.5,
  monthlyCosts: [{ month: '2026-11', total: 1000, byCategory: { fuel: 600, maintenance: 400 } }],
  categories: [
    { category: 'fuel', label: '油錢', total: 600 },
    { category: 'maintenance', label: '保養維修', total: 400 },
  ],
  totalCost: 1000,
  costPerKm: 5,
  distance: [{ month: '2026-11', km: 400 }],
  totalDistance: 400,
};

describe('StatsCharts', () => {
  it('gives every chart an accessible role and label', () => {
    render(<StatsCharts stats={stats} fuelType="gasoline" />);
    const charts = screen.getAllByRole('img');
    expect(charts.map((c) => c.getAttribute('aria-label'))).toEqual([
      '油耗趨勢圖',
      '每月花費圖',
      '每月行駛距離圖',
    ]);
  });

  it('lists cost shares as a table', () => {
    render(<StatsCharts stats={stats} fuelType="gasoline" />);
    const row = screen.getByRole('row', { name: /油錢/ });
    expect(row).toHaveTextContent('600');
    expect(row).toHaveTextContent('60%');
  });
});
