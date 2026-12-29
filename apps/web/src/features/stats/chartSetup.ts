import {
  BarController,
  BarElement,
  CategoryScale,
  Chart,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
} from 'chart.js';

Chart.register(
  BarController,
  BarElement,
  CategoryScale,
  Legend,
  LineController,
  LineElement,
  LinearScale,
  PointElement,
  Tooltip,
);

Chart.defaults.color = '#8e8e93';
Chart.defaults.borderColor = 'rgba(142, 142, 147, 0.2)';
Chart.defaults.font.family = '-apple-system, BlinkMacSystemFont, "PingFang TC", "Noto Sans TC", sans-serif';
Chart.defaults.maintainAspectRatio = false;
Chart.defaults.interaction.mode = 'index';
Chart.defaults.interaction.intersect = false;

export { Chart };
