/**
 * Comparação da TWR com CDI e IPCA em meses civis encerrados
 * (benchmarks.py). Taxas em %, diferença em pontos percentuais.
 */
import { accumulated, type MonthlySeries } from "./indicators";
import {
  addDays,
  isIsoMonth,
  lastDayOfMonth,
  monthsBetween,
  todayBrasilia,
  type Portfolio,
  type Valuations,
} from "./model";
import { cumulative, Unavailable } from "./period";

export type Comparison = {
  start: string;
  end: string;
  nominal: number | null;
  cdi: number | null;
  ipca: number | null;
  real: number | null;
  cdiPercent: number | null;
  cdiGapPp: number | null;
  issues: string[];
};

export function compare(
  data: Portfolio,
  start: string,
  end: string,
  cdi: MonthlySeries,
  ipca: MonthlySeries,
  institution?: string | null,
  options: { valuations?: Valuations; today?: string } = {},
): Comparison {
  const today = options.today ?? todayBrasilia();
  if (!isIsoMonth(start) || !isIsoMonth(end))
    throw new RangeError("Use meses no formato AAAA-MM.");
  if (end >= today.slice(0, 7))
    throw new RangeError("Use apenas meses encerrados.");
  const months = monthsBetween(start, end);
  const issues: string[] = [];

  const index = (name: string, values: MonthlySeries) => {
    const missing = months.filter((month) => !(month in values));
    if (missing.length) {
      const extra = missing.length > 1 ? ` e mais ${missing.length - 1}` : "";
      issues.push(`${name} sem dado confirmado em ${missing[0]}${extra}.`);
      return null;
    }
    try {
      const rate = accumulated(values, start, end, today);
      if (rate <= -100)
        throw new RangeError("Acumulado fora da precisão disponível.");
      return rate;
    } catch (error) {
      issues.push(`${name} · ${(error as Error).message}`);
      return null;
    }
  };

  const benchmark = index("CDI", cdi);
  const inflation = index("IPCA", ipca);
  let nominal: number | null = null,
    real: number | null = null,
    ratio: number | null = null,
    gap: number | null = null;
  try {
    nominal =
      cumulative(
        data,
        addDays(`${start}-01`, -1),
        lastDayOfMonth(end),
        institution,
        options.valuations,
      ).toNumber() * 100;
  } catch (error) {
    if (!(error instanceof Unavailable)) throw error;
    issues.push(`Carteira · ${error.message}`);
  }
  if (nominal !== null) {
    if (inflation !== null)
      real = ((nominal - inflation) * 100) / (100 + inflation);
    if (benchmark !== null) {
      gap = nominal - benchmark;
      if (benchmark > 0) ratio = (nominal * 100) / benchmark;
      else
        issues.push("Percentual do CDI indisponível com CDI zero ou negativo.");
    }
  }
  return {
    start,
    end,
    nominal,
    cdi: benchmark,
    ipca: inflation,
    real,
    cdiPercent: ratio,
    cdiGapPp: gap,
    issues,
  };
}
