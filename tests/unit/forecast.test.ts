import { describe, expect, it } from 'vitest';
import { chartTheme } from '../../src/components/Charts/Analytics/chartTheme';
import {
  buildForecastOption,
  shortDate,
} from '../../src/components/Charts/Analytics/forecastOption';
import {
  chosenModel,
  forecastHeadline,
  forecastMissingHistory,
  forecastReliability,
  isBaseline,
  isForecastComputing,
  reliabilityNote,
} from '../../src/pages/Dashboard/analiticos/forecast';
import type { ForecastModelScore, ForecastResponse } from '../../src/service/srag/sragAnalytics';

const model = (name: string, overrides: Partial<ForecastModelScore> = {}): ForecastModelScore => ({
  model: name,
  label: name,
  mae: 2.5,
  rmse: 3.5,
  wape: 70,
  skill: 0,
  coverage: 82,
  by_horizon: [],
  ...overrides,
});

const response = (overrides: Partial<ForecastResponse> = {}): ForecastResponse => ({
  status: 'ready',
  enough_history: true,
  min_weeks: 104,
  history_weeks: 258,
  validated_points: 180,
  models: [model('media_4s', { skill: 5.9 }), model('random_forest', { skill: 0.6 })],
  forecast: {
    model: 'media_4s',
    label: 'Média das últimas 4 semanas',
    weeks: [
      {
        horizon: 1,
        week_start: '2025-12-07',
        epi_year: 2025,
        epi_week: 50,
        forecast: 4,
        low: 1,
        high: 8,
      },
      {
        horizon: 2,
        week_start: '2025-12-14',
        epi_year: 2025,
        epi_week: 51,
        forecast: 6,
        low: 2,
        high: 12,
      },
    ],
  },
  history: [
    { week_start: '2025-11-23', cases: 3 },
    { week_start: '2025-11-30', cases: 5 },
  ],
  ...overrides,
});

describe('previsão de casos', () => {
  it('reconhece os modelos de referência', () => {
    expect(isBaseline('naive')).toBe(true);
    expect(isBaseline('media_4s')).toBe(true);
    expect(isBaseline('random_forest')).toBe(false);
    expect(isBaseline(null)).toBe(false);
  });

  it('acha o modelo escolhido', () => {
    expect(chosenModel(response())?.model).toBe('media_4s');
    expect(chosenModel(response({ models: [] }))).toBeNull();
  });

  it('considera a previsão fraca quando o vencedor é uma referência ou o ganho é baixo', () => {
    expect(forecastReliability(response())).toBe('weak');
    const learned = response({
      models: [model('random_forest', { skill: 25, wape: 28 })],
      forecast: { model: 'random_forest', weeks: [] },
    });
    expect(forecastReliability(learned)).toBe('useful');
    const lowGain = response({
      models: [model('random_forest', { skill: 4 })],
      forecast: { model: 'random_forest', weeks: [] },
    });
    expect(forecastReliability(lowGain)).toBe('weak');
  });

  it('explica a confiança em uma frase', () => {
    expect(reliabilityNote(response())).toContain('Nenhum modelo supera de forma relevante');
    expect(reliabilityNote(response())).toContain('5,9%');
    const learned = response({
      models: [model('random_forest', { skill: 25, wape: 28, label: 'Random Forest' })],
      forecast: { model: 'random_forest', weeks: [] },
    });
    expect(reliabilityNote(learned)).toBe(
      'Random Forest erra 28% em média e supera em 25% o método mais simples (repetir a última semana).',
    );
    expect(reliabilityNote(response({ models: [] }))).toBeNull();
  });

  it('resume as próximas semanas', () => {
    expect(forecastHeadline(response())).toBe(
      'Próximas 2 semanas: cerca de 5 casos por semana (faixa de 1 a 12).',
    );
    expect(forecastHeadline(response({ forecast: { model: null, weeks: [] } }))).toBeNull();
  });

  it('explica a falta de histórico', () => {
    expect(forecastMissingHistory(response({ history_weeks: 60 }))).toBe(
      'A previsão precisa de pelo menos 104 semanas de histórico (cerca de 2 anos); há 60 no recorte atual.',
    );
  });

  it('detecta o cálculo em segundo plano', () => {
    expect(isForecastComputing(response({ status: 'computing' }))).toBe(true);
    expect(isForecastComputing(response())).toBe(false);
    expect(isForecastComputing(null)).toBe(false);
  });

  it('formata datas sem deslocar o dia', () => {
    expect(shortDate('2025-12-07')).toBe('07/12');
  });

  it('monta histórico e previsão na mesma linha do tempo', () => {
    const option = buildForecastOption(response(), chartTheme(false)) as {
      xAxis: { data: string[] };
      series: { name: string; data: (number | null)[] }[];
    };
    const byName = Object.fromEntries(option.series.map((s) => [s.name, s.data]));
    expect(option.xAxis.data).toEqual(['', '', '', '14/12']);
    expect(byName['Casos observados']).toEqual([3, 5, null, null]);
    expect(byName['Previsão']).toEqual([null, 5, 4, 6]);
    expect(byName.base).toEqual([null, 5, 1, 2]);
    expect(byName['Faixa de 80%']).toEqual([null, 0, 7, 10]);
  });
});
