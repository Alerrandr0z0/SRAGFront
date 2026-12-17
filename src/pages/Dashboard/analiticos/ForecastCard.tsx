import { useEffect, useMemo, useState } from 'react';
import ChartCard from '../../../components/Charts/Analytics/ChartCard';
import { chartTheme } from '../../../components/Charts/Analytics/chartTheme';
import EChartView from '../../../components/Charts/Analytics/EChartView';
import { buildForecastOption } from '../../../components/Charts/Analytics/forecastOption';
import useIsDark from '../../../hooks/useIsDark';
import { getForecast } from '../../../service/srag/sragAnalytics';
import type { SragFilters } from '../../../service/srag/sragFilters';
import {
  FORECAST_POLL_MS,
  forecastHeadline,
  forecastMissingHistory,
  forecastReliability,
  isBaseline,
  isForecastComputing,
  reliabilityNote,
} from './forecast';
import { formatCount } from './Kpi';
import useAnalyticsData, { isRefreshing, toCardStatus } from './useAnalyticsData';

const fetchForecast = (filters: SragFilters) => getForecast(filters);

const pct = (value: number) => `${value.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`;

export default function ForecastCard({ filters }: { filters: SragFilters }) {
  // `attempt` só serve para repetir a consulta enquanto o backend ainda está calculando.
  const [attempt, setAttempt] = useState(0);
  const slice = useAnalyticsData(fetchForecast, filters, String(attempt));
  const theme = chartTheme(useIsDark());
  const data = slice.data;
  const computing = isForecastComputing(data);
  const ready = !computing && data?.enough_history === true && data.forecast.weeks.length > 0;

  useEffect(() => {
    if (!computing || slice.status !== 'ready') return;
    const timer = setTimeout(() => setAttempt((current) => current + 1), FORECAST_POLL_MS);
    return () => clearTimeout(timer);
  }, [computing, slice.status]);

  const option = useMemo(
    () => (data && ready ? buildForecastOption(data, theme) : null),
    [data, ready, theme],
  );
  const headline = data && ready ? forecastHeadline(data) : null;
  const weak = data ? forecastReliability(data) === 'weak' : false;
  const note = data && ready ? reliabilityNote(data) : null;

  return (
    <ChartCard
      title="Previsão de casos: o que esperar nas próximas semanas"
      subtitle="Casos por semana observados e previstos para as próximas 4 semanas."
      help="Cada modelo é treinado só com o que já era conhecido em cada semana e testado na semana seguinte (validação walk-forward), sem olhar o futuro. A previsão usa o modelo de menor erro. A faixa de 80% vem dos erros passados do próprio modelo. O ganho compara o erro com o de repetir a última semana: perto de 0% ou negativo significa que o modelo não acrescenta nada. As duas últimas semanas ficam de fora, porque ainda estão incompletas por atraso de notificação. O filtro de ano não recorta este gráfico."
      status={toCardStatus(
        slice,
        (current) => current.history_weeks === 0 && !isForecastComputing(current),
      )}
      refreshing={isRefreshing(slice)}
    >
      {computing && (
        <p className="rounded border border-stroke px-4 py-6 text-sm text-body dark:border-strokedark dark:text-bodydark">
          Calculando a previsão: os modelos estão sendo treinados e validados. Isso leva alguns
          segundos na primeira vez e depois fica guardado por 30 minutos.
        </p>
      )}
      {data && !computing && !ready && (
        <p className="rounded border border-stroke px-4 py-6 text-sm text-body dark:border-strokedark dark:text-bodydark">
          {forecastMissingHistory(data)}
        </p>
      )}
      {data && ready && (
        <>
          {headline && (
            <p className="mb-2 text-base font-medium text-black dark:text-white">{headline}</p>
          )}
          {note && (
            <p
              className={`mb-3 rounded px-3 py-2 text-xs ${
                weak
                  ? 'bg-amber-50 text-amber-800 dark:bg-amber-500/10 dark:text-amber-300'
                  : 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-300'
              }`}
            >
              {note}
            </p>
          )}
          <EChartView
            option={option}
            height={320}
            ariaLabel="Casos semanais observados e previsão das próximas semanas"
          />
          <h4 className="mb-2 mt-5 text-sm font-medium text-black dark:text-white">
            Validação dos modelos ({formatCount(data.validated_points ?? 0)} semanas testadas)
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="text-body dark:text-bodydark">
                <tr className="border-b border-stroke dark:border-strokedark">
                  <th className="py-1.5 pr-2 font-medium">Modelo</th>
                  <th className="px-2 py-1.5 text-right font-medium">Erro médio</th>
                  <th className="hidden px-2 py-1.5 text-right font-medium sm:table-cell">
                    Erro %
                  </th>
                  <th className="px-2 py-1.5 text-right font-medium">Ganho</th>
                  <th className="hidden py-1.5 pl-2 text-right font-medium sm:table-cell">
                    Faixa acertou
                  </th>
                </tr>
              </thead>
              <tbody className="text-black dark:text-white">
                {data.models.map((model) => {
                  const chosen = model.model === data.forecast.model;
                  return (
                    <tr
                      key={model.model}
                      className={`border-b border-stroke last:border-0 dark:border-strokedark ${chosen ? 'font-semibold' : ''}`}
                    >
                      <td className="py-1.5 pr-2">
                        {model.label}
                        {chosen && (
                          <span className="ml-2 rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                            usado
                          </span>
                        )}
                        {isBaseline(model.model) && (
                          <span className="ml-2 text-[10px] font-normal text-body dark:text-bodydark">
                            referência
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {model.mae.toLocaleString('pt-BR')} casos
                      </td>
                      <td className="hidden px-2 py-1.5 text-right sm:table-cell">
                        {pct(model.wape)}
                      </td>
                      <td className="px-2 py-1.5 text-right">{pct(model.skill)}</td>
                      <td className="hidden py-1.5 pl-2 text-right sm:table-cell">
                        {model.coverage === null ? '—' : pct(model.coverage)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <p className="mt-2 text-xs text-body dark:text-bodydark">
            Erro médio = diferença média, em casos por semana, entre o previsto e o real. Ganho =
            quanto o erro é menor que o de repetir a última semana. Em telas maiores: Erro % e Faixa
            acertou (% das semanas reais dentro da faixa de 80%; o ideal é perto de 80%).
          </p>
        </>
      )}
    </ChartCard>
  );
}
