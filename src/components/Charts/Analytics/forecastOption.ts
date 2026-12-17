import type { EChartsCoreOption } from 'echarts/core';
import type { ForecastResponse } from '../../../service/srag/sragAnalytics';
import type { ChartTheme } from './chartTheme';

/** "07/12" a partir de "2025-12-07", sem passar por Date (evita deslocar o dia pelo fuso). */
export function shortDate(iso: string): string {
  const [, month, day] = iso.split('-');
  return `${day}/${month}`;
}

const BLUE = '#3C50E0';
const AMBER = '#F59E0B';

/** Série observada + previsão tracejada com faixa de 80%, na mesma linha do tempo. */
export function buildForecastOption(data: ForecastResponse, theme: ChartTheme): EChartsCoreOption {
  const { history } = data;
  const future = data.forecast.weeks;
  const labels = [...history.map((p) => p.week_start), ...future.map((w) => w.week_start)];
  const pad = (n: number) => new Array<null>(n).fill(null);
  const last = history[history.length - 1];

  const observed = [...history.map((p) => p.cases), ...pad(future.length)];
  // A previsão parte do último ponto observado para a linha não ficar solta.
  const predicted = [
    ...pad(history.length - 1),
    last ? last.cases : null,
    ...future.map((w) => w.forecast),
  ];
  const lowBand = [
    ...pad(history.length - 1),
    last ? last.cases : null,
    ...future.map((w) => w.low),
  ];
  const widthBand = [
    ...pad(history.length - 1),
    0,
    ...future.map((w) => Math.max(0, w.high - w.low)),
  ];

  return {
    legend: {
      top: 0,
      data: ['Casos observados', 'Previsão', 'Faixa de 80%'],
      textStyle: { color: theme.text },
    },
    grid: { left: 48, right: 16, top: 44, bottom: 40 },
    tooltip: {
      trigger: 'axis',
      backgroundColor: theme.tooltipBg,
      borderColor: theme.grid,
      textStyle: { color: theme.tooltipText },
      formatter: (raw: unknown) => {
        const [first] = raw as { dataIndex: number }[];
        if (!first) return '';
        const i = first.dataIndex;
        const start = labels[i] ?? '';
        const lines = [`<b>Semana de ${shortDate(start)}</b>`];
        const forecast = future[i - history.length];
        if (forecast) {
          lines.push(
            `Previsão: <b>${forecast.forecast.toLocaleString('pt-BR')}</b> casos`,
            `Faixa de 80%: ${forecast.low.toLocaleString('pt-BR')} a ${forecast.high.toLocaleString('pt-BR')}`,
            `SE ${forecast.epi_week}/${forecast.epi_year}`,
          );
        } else if (history[i]) {
          lines.push(`Casos: <b>${history[i].cases.toLocaleString('pt-BR')}</b>`);
        }
        return lines.join('<br/>');
      },
    },
    xAxis: {
      type: 'category',
      // Rótulo só a cada 8 semanas, contando do fim (a última semana prevista sempre aparece).
      data: labels.map((day, i) => ((labels.length - 1 - i) % 8 === 0 ? shortDate(day) : '')),
      boundaryGap: false,
      axisTick: { show: false },
      axisLine: { lineStyle: { color: theme.grid } },
      axisLabel: { color: theme.muted, interval: 0 },
    },
    yAxis: {
      type: 'value',
      min: 0,
      axisLabel: { color: theme.muted },
      splitLine: { lineStyle: { color: theme.grid } },
    },
    series: [
      {
        name: 'base',
        type: 'line',
        stack: 'faixa',
        symbol: 'none',
        silent: true,
        lineStyle: { width: 0 },
        data: lowBand,
      },
      {
        name: 'Faixa de 80%',
        type: 'line',
        stack: 'faixa',
        symbol: 'none',
        silent: true,
        lineStyle: { width: 0 },
        itemStyle: { color: AMBER },
        areaStyle: { color: AMBER, opacity: 0.3 },
        data: widthBand,
      },
      {
        name: 'Casos observados',
        type: 'line',
        symbol: 'none',
        lineStyle: { width: 2.5, color: BLUE },
        itemStyle: { color: BLUE },
        data: observed,
      },
      {
        name: 'Previsão',
        type: 'line',
        symbolSize: 6,
        lineStyle: { width: 2.5, type: 'dashed', color: AMBER },
        itemStyle: { color: AMBER },
        data: predicted,
      },
    ],
  };
}
