/**
 * Casos portados da suíte do Carteira-Local (test_returns, test_xirr,
 * test_risk e test_benchmarks). Valores fictícios em centavos.
 */
// Os casos desestruturam [carteira, id]: a carteira muda e o id não.
/* eslint-disable prefer-const */
import test from "node:test";
import assert from "node:assert/strict";
import { compare } from "../src/lib/performance/benchmarks";
import { accumulated, parseSeries } from "../src/lib/performance/indicators";
import {
  addMovement,
  closeInvestment,
  emptyPortfolio,
  registerInvestment,
  setPosition,
  type Portfolio,
} from "../src/lib/performance/model";
import {
  annual,
  calculate,
  cumulative,
  investorFlows,
  monthly,
  Unavailable,
} from "../src/lib/performance/period";
import { Q } from "../src/lib/performance/rational";
import {
  buildReport,
  demoPortfolio,
  performanceWindow,
} from "../src/lib/performance/report";
import { measure, ranking } from "../src/lib/performance/risk";
import { xirr } from "../src/lib/performance/xirr";

let counter = 0;
function register(
  data: Portfolio,
  product: string,
  institution: string,
  baseDate: string,
  opening: string,
  base: number,
  balance: number,
) {
  const id = `INV-${String(++counter).padStart(4, "0")}`;
  return [
    registerInvestment(data, {
      id,
      product,
      institution,
      baseDate,
      opening,
      base,
      balance,
    }),
    id,
  ] as const;
}
const opening = (value = 10000, day = "2024-12-31") =>
  register(emptyPortfolio(), "Exemplo", "A", day, day, value, value);
const q = (n: number, d = 1) => new Q(n, d);
const unavailable = (pattern: RegExp) => (error: unknown) =>
  error instanceof Unavailable && pattern.test(error.message);

test("TWR compõe meses e respeita o calendário", () => {
  let [data, key] = opening();
  data = setPosition(data, key, "2025-01-31", 11000);
  data = setPosition(data, key, "2025-02-28", 9900);
  data = setPosition(data, key, "2025-12-31", 9900);
  const jan = monthly(data, "2025-01"),
    feb = monthly(data, "2025-02");
  assert.ok(jan.eq(q(1, 10)) && feb.eq(q(-1, 10)));
  assert.ok(annual(data, 2025).eq(q(-1, 100)));
  assert.throws(() => monthly(data, "2025-03"), unavailable(/2025-03/));
});

test("ano bissexto e ano parcial", () => {
  let [data, key] = opening(10000, "2024-01-31");
  data = setPosition(data, key, "2024-02-29", 10500);
  assert.ok(monthly(data, "2024-02").eq(q(1, 20)));
  assert.throws(() => annual(data, 2024), Unavailable);
});

test("usa somente a data real do extrato", () => {
  let [data, key] = opening();
  data = setPosition(data, key, "2025-01-08", 9000);
  assert.throws(() => monthly(data, "2025-01"), unavailable(/2025-01-31/));
  assert.ok(cumulative(data, "2024-12-31", "2025-01-08").eq(q(-1, 10)));
});

test("aporte não vira ganho e exige avaliações", () => {
  let [data, key] = opening();
  data = addMovement(data, {
    kind: "contribution",
    id: key,
    date: "2025-01-15",
    value: 5000,
  });
  data = setPosition(data, key, "2025-01-31", 15000);
  assert.equal(calculate(data, "2024-12-31", "2025-01-31").gain, 0);
  assert.throws(() => monthly(data, "2025-01"), unavailable(/2025-01-15/));
  assert.ok(
    monthly(data, "2025-01", null, { "2025-01-15": [10000, 15000] }).isZero(),
  );
  assert.throws(
    () => monthly(data, "2025-01", null, { "2025-01-15": [10000, 14999] }),
    unavailable(/conciliam/),
  );
});

test("dois fluxos e três fatores", () => {
  let [data, key] = opening();
  data = addMovement(data, {
    kind: "withdrawal",
    id: key,
    date: "2025-01-20",
    value: 2400,
  });
  data = addMovement(data, {
    kind: "contribution",
    id: key,
    date: "2025-01-05",
    value: 5000,
  });
  data = setPosition(data, key, "2025-01-31", 12600);
  const marks = {
    "2025-01-05": [11000, 16000],
    "2025-01-20": [14400, 12000],
  } as const;
  // 1,10 × 0,90 × 1,05 = 1,0395
  assert.ok(monthly(data, "2025-01", null, marks).eq(q(395, 10000)));
});

test("transferência interna se anula e externa exige avaliação", () => {
  let [data, a] = opening();
  let b: string;
  [data, b] = register(data, "Destino", "B", "2024-12-31", "2024-12-31", 0, 0);
  data = addMovement(data, {
    kind: "transfer",
    id: a,
    date: "2025-01-10",
    value: 3000,
    target: b,
  });
  data = setPosition(data, a, "2025-01-31", 7000);
  data = setPosition(data, b, "2025-01-31", 3000);
  assert.ok(monthly(data, "2025-01").isZero());
  assert.throws(() => monthly(data, "2025-01", "A"), unavailable(/avaliações/));
  assert.throws(() => monthly(data, "2025-01", "B"), unavailable(/zero/));
});

test("fluxos no mesmo dia não são compensados", () => {
  let [data, key] = opening();
  for (const kind of ["withdrawal", "contribution"] as const)
    data = addMovement(data, {
      kind,
      id: key,
      date: "2025-01-15",
      value: 1000,
    });
  data = setPosition(data, key, "2025-01-31", 10000);
  assert.throws(
    () => monthly(data, "2025-01", null, { "2025-01-15": [10000, 10000] }),
    unavailable(/ordem/),
  );
});

test("perda total e resgate final", () => {
  let [data, key] = opening();
  data = setPosition(data, key, "2025-01-31", 0);
  assert.ok(monthly(data, "2025-01").eq(-1));
  data = addMovement(data, {
    kind: "withdrawal",
    id: key,
    date: "2025-01-31",
    value: 11000,
  });
  data = closeInvestment(data, key, "2025-01-31");
  const marks = { "2025-01-31": [11000, 0] } as const;
  assert.ok(monthly(data, "2025-01", null, marks).eq(q(1, 10)));
  assert.throws(() => annual(data, 2025, null, marks), unavailable(/zerado/));
  assert.throws(
    () => cumulative(data, "2024-12-31", "9999-12-31", null, marks),
    unavailable(/ainda não terminou/),
  );
});

test("TIR confere com a referência do Excel", () => {
  let [data, key] = opening(1000000, "2008-01-01");
  for (const [date, value] of [
    ["2008-03-01", 275000],
    ["2008-10-30", 425000],
    ["2009-02-15", 325000],
  ] as const)
    data = addMovement(data, { kind: "withdrawal", id: key, date, value });
  data = setPosition(data, key, "2009-04-01", 275000);
  const rate = xirr(data, "2008-01-01", "2009-04-01");
  assert.ok(Math.abs(rate.annualRate - 0.373362535) < 1e-8);
  assert.equal(rate.warning, "");
});

test("TIR em 365 dias, bissexto e limites", () => {
  const [data, key] = opening(10000, "2021-01-01");
  for (const [final, expected] of [
    [11000, 0.1],
    [8000, -0.2],
    [10000, 0],
  ])
    assert.ok(
      Math.abs(
        xirr(
          setPosition(data, key, "2022-01-01", final),
          "2021-01-01",
          "2022-01-01",
        ).annualRate - expected,
      ) < 1e-9,
    );
  let [leap, k2] = opening(10000, "2024-01-01");
  leap = setPosition(leap, k2, "2025-01-01", 11000);
  assert.ok(
    Math.abs(
      xirr(leap, "2024-01-01", "2025-01-01").annualRate -
        (1.1 ** (365 / 366) - 1),
    ) < 1e-9,
  );
  let [tiny, k3] = opening(1, "2021-01-31");
  tiny = setPosition(tiny, k3, "2021-02-01", 10000);
  assert.throws(
    () => xirr(tiny, "2021-01-31", "2021-02-01"),
    unavailable(/faixa numérica/),
  );
});

test("TIR recusa raízes múltiplas, repetidas ou inexistentes", () => {
  const [data, key] = opening(10000, "2021-01-01");
  for (const [middle, last, reason] of [
    [23000, 13200, /Múltiplas/],
    [20000, 10000, /repetida/],
    [5000, 10000, /Nenhuma/],
  ] as const) {
    let state = addMovement(data, {
      kind: "withdrawal",
      id: key,
      date: "2022-01-01",
      value: middle,
    });
    state = addMovement(state, {
      kind: "contribution",
      id: key,
      date: "2023-01-01",
      value: last,
    });
    state = setPosition(state, key, "2023-01-01", 0);
    assert.throws(
      () => xirr(state, "2021-01-01", "2023-01-01"),
      unavailable(reason),
    );
  }
});

test("TIR com muitas alternâncias de sinal", () => {
  let [data, key] = opening(10000, "2021-01-01");
  for (let day = 2; day < 16; day++)
    data = addMovement(data, {
      kind: day % 2 ? "contribution" : "withdrawal",
      id: key,
      date: `2021-01-${String(day).padStart(2, "0")}`,
      value: 100,
    });
  data = setPosition(data, key, "2021-02-01", 10000);
  assert.throws(
    () => xirr(data, "2021-01-01", "2021-02-01"),
    unavailable(/alternâncias/),
  );
});

test("fluxos do investidor com abertura manual", () => {
  let [data, key] = opening(10000, "2021-01-01");
  data = addMovement(data, {
    kind: "contribution",
    id: key,
    date: "2021-02-01",
    value: 1000,
  });
  data = setPosition(data, key, "2021-02-01", 11000);
  [data] = register(data, "Novo", "A", "2021-03-02", "2021-03-31", 3000, 3100);
  data = setPosition(data, key, "2021-03-31", 11000);
  assert.deepEqual(investorFlows(data, "2021-02-01", "2021-03-31"), [
    ["2021-02-01", -11000],
    ["2021-03-02", -3000],
    ["2021-03-31", 14100],
  ]);
});

function add(data: Portfolio, balances: (number | null)[], bank = "A") {
  let key: string;
  [data, key] = register(
    data,
    "Mesmo nome",
    bank,
    "2024-12-31",
    "2024-12-31",
    10000,
    10000,
  );
  ["2025-01-31", "2025-02-28", "2025-03-31", "2025-04-30"].forEach((day, i) => {
    if (balances[i] != null) data = setPosition(data, key, day, balances[i]!);
  });
  return [data, key] as const;
}

test("risco: pico, recuperação e queda máxima", () => {
  const [data] = add(emptyPortfolio(), [12000, 9000, 10500, 13000]);
  const r = measure(data, "2025-01", "2025-04");
  assert.deepEqual([r.peak, r.trough], ["2025-01", "2025-02"]);
  assert.ok(r.maxDrawdown!.eq(q(-1, 4)));
  assert.ok(r.observations[2].drawdown!.eq(q(-1, 8)));
  assert.ok(r.observations[3].drawdown!.isZero());
  assert.ok(r.observations[3].index!.eq(q(13, 10)));
});

test("risco: volatilidade amostral e amostra curta", () => {
  const [data] = add(emptyPortfolio(), [11000, 9900]);
  const r = measure(data, "2025-01", "2025-02");
  assert.ok(r.cumulative!.eq(q(-1, 100)));
  assert.ok(Math.abs(r.monthlyVolatility! - Math.sqrt(0.02)) < 1e-12);
  assert.ok(Math.abs(r.annualVolatility! - Math.sqrt(0.24)) < 1e-12);
  assert.match(r.note, /curta/);
});

test("risco: lacunas nunca são preenchidas", () => {
  const [data] = add(emptyPortfolio(), [10000, null, 11000, 12100]);
  const r = measure(data, "2025-01", "2025-04");
  assert.equal(r.coverage, 2);
  assert.equal(r.cumulative, null);
  assert.ok(r.observations[3].rate!.eq(q(1, 10)));
  assert.equal(r.observations[3].index, null);
  assert.match(r.note, /2025-02/);
});

test("ranking: empates usam a mesma posição", () => {
  let [data] = add(emptyPortfolio(), [11000]);
  [data] = add(data, [11000]);
  [data] = add(data, [9000]);
  assert.deepEqual(
    ranking(data, "2025-01", "2025-01").map((row) => row.rank),
    [1, 1, 3],
  );
});

test("ranking: entrada tardia fica sem posição", () => {
  let [data] = add(emptyPortfolio(), [11000, 12000]);
  let key: string;
  [data, key] = register(
    data,
    "Novo",
    "A",
    "2025-01-31",
    "2025-01-31",
    10000,
    10000,
  );
  data = setPosition(data, key, "2025-02-28", 20000);
  const rows = ranking(data, "2025-01", "2025-02");
  assert.equal(rows[rows.length - 1].rank, null);
  assert.equal(rows[rows.length - 1].risk.coverage, 1);
});

test("CDI e IPCA: acumulado, % do CDI e retorno real", () => {
  const [base, key] = opening();
  let data = setPosition(base, key, "2025-01-31", 10200);
  data = setPosition(data, key, "2025-02-28", 10404);
  const cdi = { "2025-01": 1, "2025-02": 1 },
    ipca = { "2025-01": 0.5, "2025-02": 0.5 };
  const result = compare(data, "2025-01", "2025-02", cdi, ipca, null, {
    today: "2026-12-17",
  });
  assert.ok(Math.abs(result.nominal! - 4.04) < 1e-9);
  assert.ok(Math.abs(result.cdi! - 2.01) < 1e-9);
  assert.ok(Math.abs(result.cdiPercent! - (4.04 * 100) / 2.01) < 1e-9);
  assert.ok(Math.abs(result.real! - ((4.04 - 1.0025) * 100) / 101.0025) < 1e-9);
  const partial = compare(
    data,
    "2025-01",
    "2025-02",
    { "2025-01": 1 },
    ipca,
    null,
    { today: "2026-12-17" },
  );
  assert.equal(partial.cdi, null);
  assert.match(partial.issues.join(" "), /CDI sem dado confirmado em 2025-02/);
});

test("índices: rejeita o mês corrente e lê o formato do SGS", () => {
  assert.throws(() =>
    accumulated({ "2026-12": 1 }, "2026-12", "2026-12", "2026-12-17"),
  );
  assert.deepEqual(
    parseSeries(
      '[{"data":"01/10/2026","valor":"0.85"},{"data":"01/11/2026","valor":"0,79"}]',
      "2026-12-17",
    ),
    [
      ["2026-10", "0.85"],
      ["2026-11", "0.79"],
    ],
  );
});

test("relatório de demonstração fecha no saldo atual", () => {
  const holdings = [
    { id: "a", product: "Reserva", institution: "Banco A", balance: 8500000 },
    {
      id: "b",
      product: "Fundo global",
      institution: "Banco B",
      balance: 6200000,
    },
  ];
  const { data, cdi, ipca } = demoPortfolio(holdings, "2026-12-17");
  const window = performanceWindow(data, "2026-11", 12, null, "2026-12-17");
  assert.deepEqual(window, { start: "2025-12", end: "2026-11" });
  const report = buildReport(
    data,
    window.start,
    window.end,
    cdi,
    ipca,
    null,
    "2026-12-17",
  );
  assert.equal(report.risk.coverage, 12);
  assert.equal(report.ranking.length, 2);
  assert.equal(report.dates.length, 13);
  assert.notEqual(report.comparison.cdiPercent, null);
  assert.ok(report.irr);
  const final = data.positions.filter((p) => p.month === "2026-11");
  for (const holding of holdings) {
    const balance = final.find((p) => p.id === holding.id)!.balance;
    assert.ok(Math.abs(balance - holding.balance) / holding.balance < 0.001);
  }
});
