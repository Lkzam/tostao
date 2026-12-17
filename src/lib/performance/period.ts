/**
 * Resultado monetário e TWR entre datas de extrato (performance.py).
 * Movimentos valem no intervalo (início, fim]; valores em centavos.
 */
import {
  addDays,
  isIsoDate,
  isIsoMonth,
  lastDayOfMonth,
  todayBrasilia,
  type Portfolio,
  type PortfolioInvestment,
  type PortfolioPosition,
  type Valuations,
} from "./model";
import { Q } from "./rational";

/** Faltam evidências para calcular o período solicitado. */
export class Unavailable extends Error {
  constructor(message: string) {
    super(message);
    this.name = "Unavailable";
  }
}

type FlowCategory =
  | "openings"
  | "contributions"
  | "withdrawals"
  | "income"
  | "incoming"
  | "outgoing";

export type Flow = { day: string; category: FlowCategory; amount: number };

const INFLOWS: FlowCategory[] = ["openings", "contributions", "incoming"];
export const signed = (flow: Flow) =>
  INFLOWS.includes(flow.category) ? flow.amount : -flow.amount;

export type Period = {
  start: string;
  end: string;
  initial: number;
  final: number;
  openings: number;
  contributions: number;
  withdrawals: number;
  income: number;
  incoming: number;
  outgoing: number;
  change: number;
  netFlow: number;
  gain: number;
};

function balanceAt(
  investment: PortfolioInvestment,
  positions: Map<string, PortfolioPosition>,
  day: string,
) {
  if (investment.start > day) return 0; // Ainda fora da carteira.
  if (investment.closed && investment.closed <= day) return 0;
  const row = positions.get(`${investment.id}|${day.slice(0, 7)}`);
  if (!row)
    throw new Unavailable(
      `${investment.product} sem saldo em ${day.slice(0, 7)}.`,
    );
  if (row.date !== day)
    throw new Unavailable(
      `${investment.product} avaliado em ${row.date}, data necessária ${day}.`,
    );
  return row.balance;
}

function* flowsOf(
  data: Portfolio,
  selected: Map<string, PortfolioInvestment>,
  start: string,
  end: string,
): Generator<Flow> {
  for (const item of selected.values())
    if (item.start > start && item.base)
      yield { day: item.baseDate, category: "openings", amount: item.base };
  for (const event of data.movements) {
    if (!(start < event.date && event.date <= end)) continue;
    const source = selected.has(event.id);
    let category: FlowCategory | undefined;
    if (event.target) {
      const target = selected.has(event.target);
      if (source === target) continue; // Par interno se anula.
      category = target ? "incoming" : "outgoing";
    } else if (source) {
      category = (
        {
          contribution: "contributions",
          withdrawal: "withdrawals",
          income: "income",
        } as const
      )[event.kind as "contribution" | "withdrawal" | "income"];
      if (!category) throw new Unavailable("Tipo de movimento desconhecido.");
    } else continue;
    yield { day: event.date, category, amount: event.value };
  }
}

function periodOf(
  data: Portfolio,
  start: string,
  end: string,
  institution?: string | null,
) {
  if (!isIsoDate(start) || !isIsoDate(end))
    throw new RangeError("Use datas AAAA-MM-DD.");
  if (start >= end)
    throw new RangeError("A data inicial deve preceder a final.");
  const selected = new Map(
    data.investments
      .filter(
        (item) =>
          item.start <= end &&
          (institution == null || item.institution === institution),
      )
      .map((item) => [item.id, item] as const),
  );
  if (![...selected.values()].some((item) => item.start <= start))
    throw new Unavailable("Sem carteira inicial no filtro escolhido.");
  const positions = new Map(
    data.positions
      .filter((p) => selected.has(p.id))
      .map((p) => [`${p.id}|${p.month}`, p] as const),
  );
  let initial = 0,
    final = 0;
  for (const item of selected.values()) {
    if (item.start > start) {
      // Uma base anterior ao intervalo pode conter ganhos anteriores à entrada.
      if (!item.manual || item.baseDate <= start)
        throw new Unavailable(
          `${item.product} sem abertura com base dentro do período.`,
        );
    } else if (item.cutoff > start) {
      throw new Unavailable(
        `${item.product} tem abertura em ${item.cutoff}, posterior ao início.`,
      );
    }
    initial += balanceAt(item, positions, start);
    final += balanceAt(item, positions, end);
  }
  const flows = [...flowsOf(data, selected, start, end)].sort((a, b) =>
    a.day < b.day ? -1 : a.day > b.day ? 1 : 0,
  );
  const totals = {
    openings: 0,
    contributions: 0,
    withdrawals: 0,
    income: 0,
    incoming: 0,
    outgoing: 0,
  };
  for (const flow of flows) totals[flow.category] += flow.amount;
  const change = final - initial,
    netFlow =
      totals.openings +
      totals.contributions +
      totals.incoming -
      totals.withdrawals -
      totals.income -
      totals.outgoing;
  const period: Period = {
    start,
    end,
    initial,
    final,
    ...totals,
    change,
    netFlow,
    gain: change - netFlow,
  };
  return { period, flows };
}

/** Decomposição monetária, independente da disponibilidade da TWR. */
export function calculate(
  data: Portfolio,
  start: string,
  end: string,
  institution?: string | null,
) {
  return periodOf(data, start, end, institution).period;
}

function returnPeriod(
  data: Portfolio,
  start: string,
  end: string,
  institution: string | null | undefined,
  today = todayBrasilia(),
) {
  const result = periodOf(data, start, end, institution);
  if (end > today)
    throw new Unavailable("O período solicitado ainda não terminou.");
  return result;
}

/** Fluxos líquidos por data, sob a ótica do investidor (entrada negativa). */
export function investorFlows(
  data: Portfolio,
  start: string,
  end: string,
  institution?: string | null,
): [string, number][] {
  const { period, flows } = returnPeriod(data, start, end, institution);
  const values = new Map<string, number>([
    [start, -period.initial],
    [end, period.final],
  ]);
  for (const flow of flows)
    values.set(flow.day, (values.get(flow.day) ?? 0) - signed(flow));
  return [...values.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .filter(([, value]) => value !== 0);
}

/** TWR em fração exata. Exige avaliação antes e depois de cada fluxo. */
export function cumulative(
  data: Portfolio,
  start: string,
  end: string,
  institution?: string | null,
  valuations: Valuations = {},
): Q {
  const { period, flows } = returnPeriod(data, start, end, institution);
  if (!period.initial)
    throw new Unavailable(
      "Saldo inicial zero impede calcular a rentabilidade.",
    );
  for (let i = 1; i < flows.length; i++)
    if (flows[i - 1].day === flows[i].day)
      throw new Unavailable(
        `Vários fluxos em ${flows[i].day} sem ordem intradiária.`,
      );
  let factor = Q.ONE,
    capital = period.initial;
  for (const flow of flows) {
    const marks = valuations[flow.day];
    if (!marks)
      throw new Unavailable(
        `Faltam avaliações antes e depois do fluxo de ${flow.day}.`,
      );
    const [before, after] = marks;
    if ([before, after].some((v) => !Number.isSafeInteger(v) || v < 0))
      throw new RangeError(
        "Avaliações exigem centavos inteiros não negativos.",
      );
    if (after - before !== signed(flow))
      throw new Unavailable(
        `Avaliações não conciliam com o fluxo de ${flow.day}.`,
      );
    factor = factor.mul(new Q(before, capital));
    capital = after;
    if (!capital) {
      if (flow.day === end && period.final === 0) return factor.sub(1);
      throw new Unavailable(
        `Capital zerado em ${flow.day} antes do fim do intervalo.`,
      );
    }
  }
  return factor.mul(new Q(period.final, capital)).sub(1);
}

/** Mês civil completo: do último dia do mês anterior ao último dia do mês. */
export function monthly(
  data: Portfolio,
  month: string,
  institution?: string | null,
  valuations?: Valuations,
) {
  if (!isIsoMonth(month)) throw new RangeError("Use mês AAAA-MM.");
  return cumulative(
    data,
    addDays(`${month}-01`, -1),
    lastDayOfMonth(month),
    institution,
    valuations,
  );
}

/** Ano civil completo, sem anualizar períodos parciais. */
export function annual(
  data: Portfolio,
  year: number,
  institution?: string | null,
  valuations?: Valuations,
) {
  return cumulative(
    data,
    `${year - 1}-12-31`,
    `${year}-12-31`,
    institution,
    valuations,
  );
}
