/**
 * Risco por fechamentos mensais (risk.py): queda máxima, volatilidade e
 * ranking por aplicação. Retornos e quedas em frações exatas.
 */
import {
  isIsoMonth,
  monthsBetween,
  shiftMonth,
  todayBrasilia,
  type Portfolio,
  type Valuations,
} from "./model";
import { monthly, Unavailable } from "./period";
import { Q } from "./rational";

export type Observation = {
  month: string;
  rate: Q | null;
  index: Q | null;
  drawdown: Q | null;
  reason: string;
};

export type Risk = {
  observations: Observation[];
  coverage: number;
  cumulative: Q | null;
  maxDrawdown: Q | null;
  peak: string | null;
  trough: string | null;
  monthlyVolatility: number | null;
  annualVolatility: number | null;
  note: string;
};

export type RankedInvestment = {
  id: string;
  product: string;
  institution: string;
  risk: Risk;
  rank: number | null;
};

function windowMonths(start: string, end: string, today = todayBrasilia()) {
  for (const month of [start, end])
    if (!isIsoMonth(month) || month === "0001-01")
      throw new RangeError("Use mês AAAA-MM com mês anterior válido.");
  if (end >= today.slice(0, 7))
    throw new RangeError("Use somente meses encerrados.");
  return monthsBetween(start, end);
}

function stdev(values: number[]) {
  const mean = values.reduce((n, v) => n + v, 0) / values.length;
  return Math.sqrt(
    values.reduce((n, v) => n + (v - mean) ** 2, 0) / (values.length - 1),
  );
}

function measureMonths(
  data: Portfolio,
  months: string[],
  institution: string | null | undefined,
  valuations?: Valuations,
): Risk {
  // A primeira referência é o fechamento imediatamente anterior à janela.
  let highMonth = shiftMonth(months[0], -1);
  let level: Q | null = Q.ONE,
    high = Q.ONE,
    worst = Q.ZERO;
  let peak: string | null = null,
    trough: string | null = null;
  const points: Observation[] = [];
  const rates: Q[] = [];
  for (const month of months) {
    let rate: Q;
    try {
      rate = monthly(data, month, institution, valuations);
    } catch (error) {
      if (!(error instanceof Unavailable)) throw error;
      points.push({
        month,
        rate: null,
        index: null,
        drawdown: null,
        reason: error.message,
      });
      level = null;
      continue;
    }
    rates.push(rate);
    // Depois de uma lacuna, ainda é possível informar taxas mensais isoladas.
    if (level === null) {
      points.push({ month, rate, index: null, drawdown: null, reason: "" });
      continue;
    }
    level = level.mul(rate.add(1));
    if (level.cmp(high) >= 0) {
      high = level;
      highMonth = month;
    }
    const fall = level.div(high).sub(1);
    if (fall.cmp(worst) < 0) {
      worst = fall;
      peak = highMonth;
      trough = month;
    }
    points.push({ month, rate, index: level, drawdown: fall, reason: "" });
  }
  const count = rates.length;
  if (level === null) {
    const first = points.find((p) => p.rate === null)!;
    return {
      observations: points,
      coverage: count,
      cumulative: null,
      maxDrawdown: null,
      peak: null,
      trough: null,
      monthlyVolatility: null,
      annualVolatility: null,
      note: `Cobertura ${count}/${months.length}. ${first.month} · ${first.reason}`,
    };
  }
  const volatility = count >= 2 ? stdev(rates.map((r) => r.toNumber())) : null;
  let note = "";
  if (count === 1) note = "Volatilidade exige ao menos dois retornos mensais.";
  else if (count < 12)
    note = `Amostra curta de ${count} meses. Volatilidade anualizada por escala.`;
  return {
    observations: points,
    coverage: count,
    cumulative: level.sub(1),
    maxDrawdown: worst,
    peak,
    trough,
    monthlyVolatility: volatility,
    annualVolatility: volatility === null ? null : volatility * Math.sqrt(12),
    note,
  };
}

/** Risco da carteira ou de uma instituição. */
export function measure(
  data: Portfolio,
  start: string,
  end: string,
  institution?: string | null,
  options: { valuations?: Valuations; today?: string } = {},
) {
  return measureMonths(
    data,
    windowMonths(start, end, options.today),
    institution,
    options.valuations,
  );
}

/** Ordena por TWR decrescente; itens sem cobertura ficam no fim, sem posição. */
export function ranking(
  data: Portfolio,
  start: string,
  end: string,
  institution?: string | null,
  options: { valuationsById?: Record<string, Valuations>; today?: string } = {},
): RankedInvestment[] {
  const months = windowMonths(start, end, options.today);
  const scopes = new Map<string, Portfolio>();
  for (const item of data.investments)
    if (
      (institution == null || item.institution === institution) &&
      item.start.slice(0, 7) <= end &&
      (!item.closed || item.closed.slice(0, 7) >= start)
    )
      scopes.set(item.id, {
        investments: [item],
        positions: [],
        movements: [],
      });
  for (const row of data.positions) scopes.get(row.id)?.positions.push(row);
  // Pares que cruzam o ID mantêm a contraparte para identificar o sentido.
  for (const event of data.movements)
    for (const key of new Set(
      [event.id, event.target].filter(Boolean) as string[],
    ))
      scopes.get(key)?.movements.push(event);

  const results = new Map(
    [...scopes].map(([key, scope]) => [
      key,
      measureMonths(scope, months, null, options.valuationsById?.[key]),
    ]),
  );
  const order = [...results.keys()].sort((a, b) => {
    const x = results.get(a)!.cumulative,
      y = results.get(b)!.cumulative;
    if (!x !== !y) return x ? -1 : 1;
    if (x && y && !x.eq(y)) return -x.cmp(y);
    return a < b ? -1 : a > b ? 1 : 0;
  });
  const rows: RankedInvestment[] = [];
  let prior: Q | null = null,
    rank: number | null = null;
  order.forEach((key, i) => {
    const item = scopes.get(key)!.investments[0],
      risk = results.get(key)!;
    if (!risk.cumulative) rank = null;
    else if (!prior || !risk.cumulative.eq(prior)) rank = i + 1;
    prior = risk.cumulative;
    rows.push({
      id: key,
      product: item.product,
      institution: item.institution,
      risk,
      rank,
    });
  });
  return rows;
}
