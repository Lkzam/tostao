/**
 * Relatório de desempenho em memória (performance_report.py), já no
 * formato JSON que a interface consome: frações viram números no fim.
 */
import { compare, type Comparison } from "./benchmarks";
import { accumulated, type MonthlySeries } from "./indicators";
import {
  addDays,
  lastDayOfMonth,
  monthsBetween,
  registerInvestment,
  setPosition,
  shiftMonth,
  emptyPortfolio,
  todayBrasilia,
  type Portfolio,
} from "./model";
import { calculate, Unavailable, type Period } from "./period";
import { measure, ranking, type Risk } from "./risk";
import { xirr, type Rate } from "./xirr";

const pct = (value: { toNumber(): number } | null) =>
  value === null ? null : value.toNumber() * 100;

export type RiskJson = {
  coverage: number;
  cumulative: number | null;
  maxDrawdown: number | null;
  peak: string | null;
  trough: string | null;
  monthlyVolatility: number | null;
  annualVolatility: number | null;
  note: string;
  months: {
    month: string;
    rate: number | null;
    index: number | null;
    drawdown: number | null;
    reason: string;
  }[];
};

export type PerformanceReport = {
  start: string;
  end: string;
  comparison: Comparison;
  period: Period | null;
  irr: Omit<Rate, "flows"> | null;
  risk: RiskJson;
  ranking: {
    id: string;
    product: string;
    institution: string;
    rank: number | null;
    risk: RiskJson;
  }[];
  /** Mês de referência seguido dos meses da janela. */
  dates: string[];
  /** Acumulado em % desde a referência: carteira, CDI e IPCA. */
  curves: {
    portfolio: (number | null)[];
    cdi: (number | null)[];
    ipca: (number | null)[];
  };
  notes: string[];
};

function riskJson(risk: Risk): RiskJson {
  return {
    coverage: risk.coverage,
    cumulative: pct(risk.cumulative),
    maxDrawdown: pct(risk.maxDrawdown),
    peak: risk.peak,
    trough: risk.trough,
    monthlyVolatility:
      risk.monthlyVolatility === null ? null : risk.monthlyVolatility * 100,
    annualVolatility:
      risk.annualVolatility === null ? null : risk.annualVolatility * 100,
    note: risk.note,
    months: risk.observations.map((p) => ({
      month: p.month,
      rate: pct(p.rate),
      index: p.index === null ? null : (p.index.toNumber() - 1) * 100,
      drawdown: pct(p.drawdown),
      reason: p.reason,
    })),
  };
}

/** Mês do saldo mais recente no filtro, limitado ao último mês encerrado. */
export function latestMonth(
  data: Portfolio,
  institution: string | null,
  today = todayBrasilia(),
) {
  const ids = new Set(
    data.investments
      .filter((i) => institution === null || i.institution === institution)
      .map((i) => i.id),
  );
  const last = data.positions
    .filter((p) => ids.has(p.id))
    .map((p) => p.month)
    .sort()
    .pop();
  const closed = shiftMonth(today.slice(0, 7), -1);
  return last && last < closed ? last : closed;
}

/** Reserva um fechamento inicial. Não antecipa nem preenche o último saldo. */
export function performanceWindow(
  data: Portfolio,
  month: string,
  limit: number,
  institution: string | null,
  today = todayBrasilia(),
) {
  const end = [month, shiftMonth(today.slice(0, 7), -1)].sort()[0];
  const ids = new Set(
    data.investments
      .filter((i) => institution === null || i.institution === institution)
      .map((i) => i.id),
  );
  const first = data.positions
    .filter((p) => ids.has(p.id))
    .map((p) => p.month)
    .sort()[0];
  if (!first)
    throw new Unavailable(
      "Sem saldos no filtro. Registre o saldo de fim de mês das aplicações.",
    );
  if (first >= end)
    throw new Unavailable(
      "Ainda não há um mês encerrado depois do primeiro saldo registrado.",
    );
  const months = monthsBetween(first, end).slice(1);
  return {
    start: months[limit ? Math.max(0, months.length - limit) : 0],
    end,
  };
}

function curve(values: MonthlySeries, months: string[], today: string) {
  const points: (number | null)[] = [0];
  for (const month of months) {
    const last = points[points.length - 1];
    if (last === null) {
      points.push(null);
      continue;
    }
    try {
      const rate = accumulated(values, month, month, today);
      points.push((100 + last) * (1 + rate / 100) - 100);
    } catch {
      points.push(null);
    }
  }
  return points;
}

export function buildReport(
  data: Portfolio,
  start: string,
  end: string,
  cdi: MonthlySeries,
  ipca: MonthlySeries,
  institution: string | null = null,
  today = todayBrasilia(),
): PerformanceReport {
  const comparison = compare(data, start, end, cdi, ipca, institution, {
    today,
  });
  const opening = addDays(`${start}-01`, -1),
    closing = lastDayOfMonth(end);
  const notes = [...comparison.issues].sort(
    (a, b) =>
      Number(!a.startsWith("Carteira")) - Number(!b.startsWith("Carteira")),
  );
  let period: Period | null = null,
    irr: Rate | null = null;
  try {
    period = calculate(data, opening, closing, institution);
    irr = xirr(data, opening, closing, institution);
    if (irr.warning) notes.push(irr.warning);
  } catch (error) {
    if (!(error instanceof Unavailable)) throw error;
    notes.push(`${period ? "TIR" : "Resultado e TIR"} · ${error.message}`);
  }
  const metrics = measure(data, start, end, institution, { today });
  if (metrics.note) notes.push(metrics.note);
  const rows = ranking(data, start, end, institution, { today });
  const months = metrics.observations.map((p) => p.month);
  const risk = riskJson(metrics);
  return {
    start,
    end,
    comparison,
    period,
    irr: irr && {
      annualRate: irr.annualRate * 100,
      days: irr.days,
      warning: irr.warning,
    },
    risk,
    ranking: rows.map((row) => ({
      id: row.id,
      product: row.product,
      institution: row.institution,
      rank: row.rank,
      risk: riskJson(row.risk),
    })),
    dates: [opening.slice(0, 7), ...months],
    curves: {
      portfolio: [0, ...risk.months.map((m) => m.index)],
      cdi: curve(cdi, months, today),
      ipca: curve(ipca, months, today),
    },
    notes,
  };
}

/**
 * Exemplo fictício com 18 meses de retornos, inspirado no demo() do
 * Carteira-Local. Índices também fictícios e nunca gravados em cache.
 */
export function demoPortfolio(
  holdings: {
    id: string;
    product: string;
    institution: string;
    balance: number;
  }[],
  today = todayBrasilia(),
) {
  const last = shiftMonth(today.slice(0, 7), -1);
  const first = shiftMonth(last, -17);
  const months = monthsBetween(first, last);
  const opening = addDays(`${first}-01`, -1);
  const patterns = [
    [84, 87, 89, 87, 91, 95],
    [120, 107, 131, 86, 104, 99],
    [450, -180, 620, -720, 260, 530, 320, -110],
    [-230, 510, 280, -420, 690, -230, 340],
    [215, -210, 75, 190, 170, 240, -110],
  ];
  let data = emptyPortfolio();
  holdings.forEach((holding, n) => {
    const rates = patterns[n % patterns.length];
    // Parte do saldo atual e volta no tempo para fechar no valor exibido.
    let factor = 1;
    months.forEach((_, i) => (factor *= 1 + rates[i % rates.length] / 10000));
    let balance = Math.max(100, Math.round(holding.balance / factor));
    data = registerInvestment(data, {
      id: holding.id,
      product: holding.product,
      institution: holding.institution,
      baseDate: opening,
      opening,
      base: balance,
      balance,
    });
    months.forEach((month, i) => {
      balance = Math.floor(
        (balance * (10000 + rates[i % rates.length]) + 5000) / 10000,
      );
      data = setPosition(data, holding.id, lastDayOfMonth(month), balance);
    });
  });
  const cdi: MonthlySeries = {},
    ipca: MonthlySeries = {};
  months.forEach((month, i) => {
    cdi[month] = (78 + (i % 7) * 3) / 100;
    ipca[month] = [42, 71, 24, -8, 39, 32][i % 6] / 100;
  });
  return { data, cdi, ipca };
}
