import type { ForecastModelScore, ForecastResponse } from '../../../service/srag/sragAnalytics';

/** Modelos de referência: não aprendem nada, só repetem o passado. */
export const BASELINE_MODELS = ['naive', 'seasonal_naive', 'media_4s'] as const;

/** Ganho mínimo (%) sobre "repetir a última semana" para chamar a previsão de informativa. */
export const MIN_USEFUL_SKILL = 10;

const oneDecimal = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 1 });

export const isBaseline = (model: string | null | undefined) =>
  BASELINE_MODELS.some((name) => name === model);

/** Modelo escolhido para a previsão (o de menor erro na validação). */
export function chosenModel(data: ForecastResponse): ForecastModelScore | null {
  const name = data.forecast.model;
  return data.models.find((model) => model.model === name) ?? null;
}

export type ForecastReliability = 'useful' | 'weak';

/**
 * "useful" só quando o vencedor é um modelo de aprendizado e vence "repetir a última semana"
 * por margem relevante. Do contrário a previsão é um valor de referência, não uma projeção.
 */
export function forecastReliability(data: ForecastResponse): ForecastReliability {
  const model = chosenModel(data);
  if (!model) return 'weak';
  return !isBaseline(model.model) && model.skill >= MIN_USEFUL_SKILL ? 'useful' : 'weak';
}

/** Explica em uma frase o quanto confiar na previsão. */
export function reliabilityNote(data: ForecastResponse): string | null {
  const model = chosenModel(data);
  if (!model) return null;
  if (forecastReliability(data) === 'useful') {
    return `${model.label} erra ${oneDecimal(model.wape)}% em média e supera em ${oneDecimal(model.skill)}% o método mais simples (repetir a última semana).`;
  }
  return `Nenhum modelo supera de forma relevante a regra simples de repetir o passado (melhor ganho: ${oneDecimal(model.skill)}%). Com poucos casos por semana, a variação é em grande parte aleatória: use o valor como referência.`;
}

/** "Próximas 4 semanas: cerca de 7 casos por semana (entre 2 e 14)." */
export function forecastHeadline(data: ForecastResponse): string | null {
  const weeks = data.forecast.weeks;
  if (weeks.length === 0) return null;
  const mean = weeks.reduce((sum, week) => sum + week.forecast, 0) / weeks.length;
  const low = Math.min(...weeks.map((week) => week.low));
  const high = Math.max(...weeks.map((week) => week.high));
  return `Próximas ${weeks.length} semanas: cerca de ${oneDecimal(mean)} casos por semana (faixa de ${oneDecimal(low)} a ${oneDecimal(high)}).`;
}

/** Texto do estado "sem histórico": explica o que falta. */
export function forecastMissingHistory(data: ForecastResponse): string {
  return `A previsão precisa de pelo menos ${data.min_weeks} semanas de histórico (cerca de 2 anos); há ${data.history_weeks} no recorte atual.`;
}

/** Intervalo entre consultas enquanto o backend calcula a previsão. */
export const FORECAST_POLL_MS = 4000;

export const isForecastComputing = (data: ForecastResponse | null | undefined) =>
  data?.status === 'computing';
