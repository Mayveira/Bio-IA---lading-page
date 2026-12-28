import { HttpError } from './core';
import type { Env } from './core';

export function monitoringDays(raw: string | null, fallback: number | null = null) {
  if (raw === null) return fallback;
  const days = Number(raw);
  if (![7, 30, 90, 180, 365].includes(days)) throw new HttpError(400, 'Período inválido.');
  return days;
}

export async function discoveryMonitoring(env: Env, days: number) {
  const offset = `-${days - 1} days`;
  const period = "created_at>=unixepoch(date('now','-3 hours',?),'+3 hours')";
  const [tracks, daily] = await env.DB.batch([
    env.DB.prepare(`WITH stored AS (
      SELECT track,status,email,CASE WHEN json_valid(scores) THEN
        coalesce(json_extract(scores,'$.total'),json_extract(scores,'$.overall')) END AS score
      FROM discover_reports WHERE ${period}
    ), normalized AS (
      SELECT track,status,email,CASE WHEN typeof(score) IN ('integer','real') AND score BETWEEN 0 AND 100
        THEN score END AS valid_score FROM stored
    )
    SELECT track, COUNT(*) AS reports, COUNT(DISTINCT nullif(lower(trim(email)),'')) AS people,
      COUNT(CASE WHEN status='screen_complete' THEN 1 END) AS screenComplete,
      COUNT(CASE WHEN status='screen_pending' THEN 1 END) AS screenPending,
      COUNT(valid_score) AS scored, ROUND(AVG(valid_score),1) AS scoreAverage
    FROM normalized GROUP BY track ORDER BY track`).bind(offset),
    env.DB.prepare(`SELECT date(created_at,'unixepoch','-3 hours') AS day,COUNT(*) AS reports,
      COUNT(CASE WHEN status='screen_complete' THEN 1 END) AS screenComplete,
      COUNT(CASE WHEN status='screen_pending' THEN 1 END) AS screenPending
      FROM discover_reports WHERE ${period} GROUP BY day ORDER BY day DESC`).bind(offset),
  ]);
  return { discovery: tracks.results, discoveryDaily: daily.results };
}
