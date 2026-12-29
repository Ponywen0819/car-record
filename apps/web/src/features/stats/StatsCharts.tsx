import './chartSetup';
import { Bar, Line } from 'react-chartjs-2';
import { Meter } from '@ponywen0819/ui-kit';
import type { FuelType } from '@car-record/shared';
import { formatMoney, formatNumber } from '../../lib/format';
import { economyUnit } from '../dashboard/dashboardModel';
import { CATEGORY_COLORS, type StatsResult } from './statsModel';

const MAIN = '#2a9390';
const color = (category: string) => CATEGORY_COLORS[category] ?? '#9ca3af';

function Summary({ stats, fuelType }: { stats: StatsResult; fuelType: FuelType }) {
  const unit = economyUnit(fuelType);
  return (
    <div className="block">
      <dl className="ui-dl ui-dl-strip">
        <dt>總花費</dt>
        <dd>{formatMoney(stats.totalCost)}</dd>
        <dt>每公里成本</dt>
        <dd>{stats.costPerKm !== null ? `$${formatNumber(stats.costPerKm, 2)}` : '—'}</dd>
        <dt>行駛里程</dt>
        <dd>{formatNumber(stats.totalDistance)} km</dd>
        <dt>平均{fuelType === 'ev' ? '電耗' : '油耗'}</dt>
        <dd>{stats.averageEconomy !== null ? `${formatNumber(stats.averageEconomy, 1)} ${unit}` : '—'}</dd>
      </dl>
    </div>
  );
}

function EconomyTrend({ stats, unit }: { stats: StatsResult; unit: string }) {
  return (
    <section>
      <h2>油耗趨勢（{unit}）</h2>
      {stats.economy.length > 0 ? (
        <div className="chart-box" role="img" aria-label="油耗趨勢圖">
          <Line
            data={{
              labels: stats.economy.map((p) => p.date.slice(5).replace('-', '/')),
              datasets: [
                {
                  label: unit,
                  data: stats.economy.map((p) => Math.round(p.kmPerUnit * 10) / 10),
                  borderColor: MAIN,
                  backgroundColor: MAIN,
                  tension: 0.3,
                  pointRadius: 4,
                  pointHoverRadius: 6,
                },
                ...(stats.averageEconomy !== null
                  ? [
                      {
                        label: '平均',
                        data: stats.economy.map(() => Math.round(stats.averageEconomy! * 10) / 10),
                        borderColor: '#8e8e93',
                        backgroundColor: '#8e8e93',
                        borderDash: [6, 4],
                        pointRadius: 0,
                        borderWidth: 1,
                      },
                    ]
                  : []),
              ],
            }}
            options={{ plugins: { legend: { display: false } }, scales: { y: { beginAtZero: false } } }}
          />
        </div>
      ) : (
        <p className="empty">這段期間沒有兩次加滿的紀錄。</p>
      )}
    </section>
  );
}

function MonthlyCostChart({ stats }: { stats: StatsResult }) {
  return (
    <section>
      <h2>每月花費</h2>
      <div className="chart-box" role="img" aria-label="每月花費圖">
        <Bar
          data={{
            labels: stats.monthLabels,
            datasets: stats.categories.map((c) => ({
              label: c.label,
              data: stats.monthlyCosts.map((m) => m.byCategory[c.category] ?? 0),
              backgroundColor: color(c.category),
              stack: 'cost',
              borderRadius: 3,
            })),
          }}
          options={{
            plugins: { legend: { position: 'bottom', labels: { boxWidth: 10 } } },
            scales: { x: { stacked: true }, y: { stacked: true, beginAtZero: true } },
          }}
        />
      </div>
    </section>
  );
}

function CostBreakdown({ stats }: { stats: StatsResult }) {
  return (
    <section>
      <h2>花費分布</h2>
      {stats.categories.length > 0 ? (
        <div className="block">
          <table className="ui-table" aria-label="花費分布">
            <thead>
              <tr>
                <th scope="col">類別</th>
                <th scope="col">金額</th>
                <th scope="col">比例</th>
              </tr>
            </thead>
            <tbody>
              {stats.categories.map((c) => (
                <tr key={c.category}>
                  <th scope="row">{c.label}</th>
                  <td>{formatMoney(c.total)}</td>
                  <td>
                    <Meter value={stats.totalCost > 0 ? c.total / stats.totalCost : null} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="empty">這段期間沒有花費紀錄。</p>
      )}
    </section>
  );
}

function MonthlyDistanceChart({ stats }: { stats: StatsResult }) {
  return (
    <section>
      <h2>每月行駛距離（km）</h2>
      <div className="chart-box" role="img" aria-label="每月行駛距離圖">
        <Bar
          data={{
            labels: stats.monthLabels,
            datasets: [
              {
                label: 'km',
                data: stats.distance.map((d) => Math.round(d.km)),
                backgroundColor: MAIN,
                borderRadius: 3,
              },
            ],
          }}
          options={{ plugins: { legend: { display: false } }, scales: { y: { beginAtZero: true } } }}
        />
      </div>
    </section>
  );
}

export default function StatsCharts({ stats, fuelType }: { stats: StatsResult; fuelType: FuelType }) {
  return (
    <>
      <Summary stats={stats} fuelType={fuelType} />
      <div className="chart-grid">
        <EconomyTrend stats={stats} unit={economyUnit(fuelType)} />
        <MonthlyCostChart stats={stats} />
        <CostBreakdown stats={stats} />
        <MonthlyDistanceChart stats={stats} />
      </div>
    </>
  );
}
