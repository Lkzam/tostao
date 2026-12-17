/**
 * Modelo de carteira do motor de desempenho, portado do Carteira-Local
 * (finance.py e workflow.py). Valores em centavos inteiros, datas ISO.
 */
export type MovementKind =
  | "contribution" // Aporte externo
  | "withdrawal" // Resgate externo
  | "income" // Provento externo
  | "transfer" // Transferência entre aplicações
  | "reinvestment"; // Provento reinvestido em outra aplicação

export const EXTERNAL_KINDS: MovementKind[] = [
  "contribution",
  "withdrawal",
  "income",
];
export const PAIRED_KINDS: MovementKind[] = ["transfer", "reinvestment"];

export const MOVEMENT_LABELS: Record<MovementKind, string> = {
  contribution: "Aporte",
  withdrawal: "Resgate",
  income: "Provento",
  transfer: "Transferência",
  reinvestment: "Reinvestimento",
};

export type PortfolioInvestment = {
  id: string;
  product: string;
  institution: string;
  /** Data do capital de abertura. */
  baseDate: string;
  /** Data em que a aplicação entra na carteira. */
  start: string;
  /** Corte: movimentos só valem depois desta data. */
  cutoff: string;
  base: number;
  withdrawals: number;
  income: number;
  manual?: boolean;
  closed?: string | null;
};

export type PortfolioPosition = {
  id: string;
  month: string;
  date: string;
  balance: number;
  legacy?: { base: number; withdrawals: number; income: number };
};

export type PortfolioMovement = {
  key: string;
  kind: MovementKind;
  id: string;
  date: string;
  value: number;
  target?: string | null;
};

export type Portfolio = {
  investments: PortfolioInvestment[];
  positions: PortfolioPosition[];
  movements: PortfolioMovement[];
};

/** Avaliações (antes, depois) do fluxo em cada data, em centavos. */
export type Valuations = Record<string, readonly [number, number]>;

export const emptyPortfolio = (): Portfolio => ({
  investments: [],
  positions: [],
  movements: [],
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ISO_MONTH = /^\d{4}-\d{2}$/;

export function isIsoDate(value: unknown): value is string {
  if (typeof value !== "string" || !ISO_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
  );
}

export function isIsoMonth(value: unknown): value is string {
  return (
    typeof value === "string" &&
    ISO_MONTH.test(value) &&
    isIsoDate(`${value}-01`) &&
    value !== "0000-00"
  );
}

/** Data civil em Brasília (UTC−3), como no original. */
export function todayBrasilia(now = new Date()) {
  return new Date(now.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
}

export function lastDayOfMonth(month: string) {
  const [year, number] = month.split("-").map(Number);
  const day = new Date(Date.UTC(year, number, 0)).getUTCDate();
  return `${month}-${String(day).padStart(2, "0")}`;
}

export function addDays(day: string, delta: number) {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

export function daysBetween(from: string, to: string) {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) /
      86_400_000,
  );
}

export function shiftMonth(month: string, delta: number) {
  const [year, number] = month.split("-").map(Number);
  const date = new Date(Date.UTC(year, number - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}

export function monthsBetween(start: string, end: string) {
  if (!isIsoMonth(start) || !isIsoMonth(end))
    throw new RangeError("Use meses no formato AAAA-MM.");
  if (start > end) throw new RangeError("Período invertido.");
  const result: string[] = [];
  for (let month = start; month <= end; month = shiftMonth(month, 1)) {
    result.push(month);
    if (result.length > 1200) throw new RangeError("Período muito longo.");
  }
  return result;
}

function cents(value: number) {
  if (!Number.isSafeInteger(value) || value < 0 || value > 9_000_000_000_000)
    throw new RangeError(
      "Valor inválido: use centavos inteiros não negativos.",
    );
  return value;
}

/**
 * Cadastra uma aplicação com a posição de abertura (workflow.register).
 * A base é o capital de abertura: não registre aporte do mesmo dinheiro.
 */
export function registerInvestment(
  data: Portfolio,
  input: {
    id: string;
    product: string;
    institution: string;
    baseDate: string;
    opening: string;
    base: number;
    balance: number;
  },
): Portfolio {
  if (!input.product.trim() || !input.institution.trim())
    throw new RangeError("Produto e instituição são obrigatórios.");
  if (!isIsoDate(input.baseDate) || !isIsoDate(input.opening))
    throw new RangeError("Data inválida.");
  if (input.baseDate > input.opening)
    throw new RangeError("Data base não pode ser posterior à abertura.");
  cents(input.base);
  cents(input.balance);
  return {
    ...data,
    investments: [
      ...data.investments,
      {
        id: input.id,
        product: input.product.trim(),
        institution: input.institution.trim(),
        baseDate: input.baseDate,
        start: input.opening,
        cutoff: input.opening,
        base: input.base,
        withdrawals: 0,
        income: 0,
        manual: true,
      },
    ],
    positions: [
      ...data.positions,
      {
        id: input.id,
        month: input.opening.slice(0, 7),
        date: input.opening,
        balance: input.balance,
        legacy: { base: input.base, withdrawals: 0, income: 0 },
      },
    ],
  };
}

export function setPosition(
  data: Portfolio,
  id: string,
  date: string,
  balance: number,
): Portfolio {
  if (!isIsoDate(date)) throw new RangeError("Data inválida.");
  cents(balance);
  const investment = data.investments.find((item) => item.id === id);
  if (!investment) throw new RangeError("Aplicação não encontrada.");
  if (date <= investment.cutoff)
    throw new RangeError("Saldo na data de abertura ou anterior.");
  const month = date.slice(0, 7);
  const old = data.positions.find((p) => p.id === id && p.month === month);
  if (old?.legacy) throw new RangeError("O mês contém a posição de abertura.");
  return {
    ...data,
    positions: [
      ...data.positions.filter((p) => p !== old),
      { id, month, date, balance },
    ],
  };
}

export function addMovement(
  data: Portfolio,
  movement: Omit<PortfolioMovement, "key"> & { key?: string },
): Portfolio {
  if (!isIsoDate(movement.date)) throw new RangeError("Data inválida.");
  if (cents(movement.value) === 0) throw new RangeError("Movimento sem valor.");
  const paired = PAIRED_KINDS.includes(movement.kind);
  if (paired && !movement.target) throw new RangeError("Falta contraparte.");
  if (!paired && movement.target)
    throw new RangeError("Movimento externo não recebe contraparte.");
  if (movement.kind === "transfer" && movement.id === movement.target)
    throw new RangeError("Transferência exige aplicações distintas.");
  for (const id of [movement.id, movement.target].filter(Boolean)) {
    const investment = data.investments.find((item) => item.id === id);
    if (!investment) throw new RangeError("Aplicação do movimento não existe.");
    if (movement.date <= investment.cutoff)
      throw new RangeError(
        "Movimento na data de abertura ou anterior: ajuste o saldo de abertura.",
      );
    if (investment.closed && movement.date > investment.closed)
      throw new RangeError("Movimento posterior ao encerramento.");
  }
  const key =
    movement.key ?? `MOV-${data.movements.length + 1}-${movement.date}`;
  return {
    ...data,
    movements: [...data.movements, { ...movement, key }],
  };
}

/** Encerramento exige posição final zero na mesma data. */
export function closeInvestment(
  data: Portfolio,
  id: string,
  date: string,
): Portfolio {
  if (
    !data.positions.some(
      (p) => p.id === id && p.date === date && p.balance === 0,
    )
  )
    throw new RangeError("Encerramento exige posição final zero.");
  return {
    ...data,
    investments: data.investments.map((item) =>
      item.id === id ? { ...item, closed: date } : item,
    ),
  };
}
