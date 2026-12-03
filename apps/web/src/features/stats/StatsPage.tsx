import { lazy, Suspense, useMemo, useRef, useState } from 'react';
import { Page, PageHeader, SegmentedControl, Spinner } from '@ponywen0819/ui-kit';
import { useVehicleContext } from '../../app/vehicleContext';
import { buildStats, swipeDirection, type StatsPeriod } from './statsModel';
import { useIsDesktop } from '../../hooks/useMediaQuery';
import { hint } from '../../app/hints';

// Chart.js is loaded only when the stats tab is opened.
const StatsCharts = lazy(() => import('./StatsCharts'));

const PERIOD_OPTIONS = [
  { value: '6', label: '6 個月' },
  { value: '12', label: '12 個月' },
] as const;

export function StatsPage() {
  const { vehicle, data, today } = useVehicleContext();
  const [period, setPeriod] = useState<StatsPeriod>(6);
  const stats = useMemo(() => buildStats(data, today, period), [data, today, period]);
  const start = useRef<{ x: number; y: number } | null>(null);
  const desktop = useIsDesktop();

  return (
    <Page
      className="page-wide"
      header={
        <PageHeader title="統計">
          <SegmentedControl
            label="統計期間"
            value={String(period)}
            options={PERIOD_OPTIONS}
            onChange={(v) => setPeriod(v === '12' ? 12 : 6)}
          />
        </PageHeader>
      }
    >
      <div
        className="stats-swipe"
        onTouchStart={(e) => {
          const t = e.touches[0];
          start.current = t ? { x: t.clientX, y: t.clientY } : null;
        }}
        onTouchEnd={(e) => {
          const t = e.changedTouches[0];
          if (!start.current || !t) return;
          // Ignore swipes that started on a chart (dragging there shows values).
          const fromChart = (e.target as HTMLElement).closest?.('canvas');
          const dir = fromChart ? null : swipeDirection(t.clientX - start.current.x, t.clientY - start.current.y);
          start.current = null;
          if (dir === 'left') setPeriod(12);
          if (dir === 'right') setPeriod(6);
        }}
      >
        <Suspense
          fallback={
            <div className="empty">
              <Spinner />
            </div>
          }
        >
          <StatsCharts stats={stats} fuelType={vehicle.fuelType} />
        </Suspense>
        <div className="ui-field-hint" style={{ margin: '12px 20px 32px', textAlign: 'center' }}>
          {stats.range.from} ～ {stats.range.to} · {hint('stats', desktop)}
        </div>
      </div>
    </Page>
  );
}
