/**
 * Ponte entre o SQLite do app e o motor de desempenho. Monta a carteira
 * no formato do motor e guarda saldos, movimentos e índices do BCB.
 */
import { randomUUID } from "node:crypto";
import type Database from "better-sqlite3";
import { AppError } from "@/lib/http";
import type { Mode } from "@/lib/types";
import {
  CDI,
  fetchSeries,
  IPCA,
  SERIES,
  type MonthlySeries,
  type SeriesCode,
} from "./indicators";
import {
  addMovement,
  closeInvestment,
  emptyPortfolio,
  isIsoDate,
  registerInvestment,
  setPosition,
  todayBrasilia,
  type MovementKind,
  type Portfolio,
} from "./model";

export type PositionRow = {
  investmentId: string;
  month: string;
  date: string;
  balance: number;
  note: string;
};
export type MovementRow = {
  id: string;
  investmentId: string;
  kind: MovementKind;
  date: string;
  value: number;
  targetId: string | null;
  note: string;
};
export type HoldingRow = {
  id: string;
  name: string;
  institution: string;
  balance: number;
};

export function listHoldings(database: Database.Database, mode: Mode) {
  return database
    .prepare(
      "SELECT id,name,institution,balance FROM investments WHERE mode=? ORDER BY balance DESC",
    )
    .all(mode) as HoldingRow[];
}

export function listPositions(database: Database.Database, mode: Mode) {
  return database
    .prepare(
      `SELECT investment_id AS investmentId, month, date, balance, note
       FROM investment_positions WHERE mode=? ORDER BY date`,
    )
    .all(mode) as PositionRow[];
}

export function listMovements(database: Database.Database, mode: Mode) {
  return database
    .prepare(
      `SELECT id, investment_id AS investmentId, kind, date, value,
              target_id AS targetId, note
       FROM investment_movements WHERE mode=? ORDER BY date, id`,
    )
    .all(mode) as MovementRow[];
}

/**
 * O primeiro saldo de cada aplicação vira a abertura (base = saldo), como
 * no cadastro do Carteira-Local. Um saldo final zero encerra a aplicação.
 */
export function buildPortfolio(
  holdings: HoldingRow[],
  positions: PositionRow[],
  movements: MovementRow[],
) {
  let data: Portfolio = emptyPortfolio();
  const issues: string[] = [];
  const byInvestment = new Map<string, PositionRow[]>();
  for (const row of positions)
    byInvestment.set(row.investmentId, [
      ...(byInvestment.get(row.investmentId) ?? []),
      row,
    ]);
  for (const holding of holdings) {
    const rows = byInvestment.get(holding.id);
    if (!rows?.length) continue;
    const [first, ...rest] = rows;
    data = registerInvestment(data, {
      id: holding.id,
      product: holding.name,
      institution: holding.institution,
      baseDate: first.date,
      opening: first.date,
      base: first.balance,
      balance: first.balance,
    });
    for (const row of rest)
      data = setPosition(data, holding.id, row.date, row.balance);
  }
  const known = new Set(data.investments.map((item) => item.id));
  for (const row of movements) {
    if (
      !known.has(row.investmentId) ||
      (row.targetId && !known.has(row.targetId))
    ) {
      issues.push(
        `Movimento de ${row.date} ignorado: aplicação sem saldo registrado.`,
      );
      continue;
    }
    try {
      data = addMovement(data, {
        key: row.id,
        kind: row.kind,
        id: row.investmentId,
        date: row.date,
        value: row.value,
        target: row.targetId,
      });
    } catch (error) {
      issues.push(
        `Movimento de ${row.date} ignorado: ${(error as Error).message}`,
      );
    }
  }
  for (const item of data.investments) {
    const rows = byInvestment.get(item.id)!;
    const last = rows[rows.length - 1];
    if (rows.length > 1 && last.balance === 0)
      data = closeInvestment(data, item.id, last.date);
  }
  return { data, issues };
}

export function loadPortfolio(database: Database.Database, mode: Mode) {
  const holdings = listHoldings(database, mode),
    positions = listPositions(database, mode),
    movements = listMovements(database, mode);
  return {
    holdings,
    positions,
    movements,
    ...buildPortfolio(holdings, positions, movements),
  };
}

function requireHolding(database: Database.Database, mode: Mode, id: unknown) {
  if (typeof id !== "string" || !id) throw new AppError("Escolha a aplicação.");
  const row = database
    .prepare("SELECT id FROM investments WHERE id=? AND mode=?")
    .get(id, mode);
  if (!row) throw new AppError("Aplicação não encontrada.", 404);
  return id;
}

function requireDate(value: unknown) {
  if (!isIsoDate(value)) throw new AppError("Informe uma data válida.");
  if (value > todayBrasilia())
    throw new AppError("A data não pode ser futura.");
  return value;
}

function requireCents(value: unknown, positive = false) {
  if (
    typeof value !== "number" ||
    !Number.isSafeInteger(value) ||
    value < (positive ? 1 : 0) ||
    value > 100_000_000_000
  )
    throw new AppError("Informe um valor válido.");
  return value;
}

/** Recalcula a carteira com a alteração para recusar estados inválidos. */
function assertConsistent(database: Database.Database, mode: Mode) {
  const { issues } = loadPortfolio(database, mode);
  if (issues.length) throw new AppError(issues[0].replace(/ ignorado:/, ":"));
}

export function savePosition(
  database: Database.Database,
  mode: Mode,
  body: Record<string, unknown>,
) {
  const investmentId = requireHolding(database, mode, body.investmentId);
  const date = requireDate(body.date);
  const balance = requireCents(body.balance);
  const note = typeof body.note === "string" ? body.note.slice(0, 200) : "";
  database.transaction(() => {
    if (
      typeof body.previousMonth === "string" &&
      body.previousMonth !== date.slice(0, 7)
    )
      database
        .prepare(
          "DELETE FROM investment_positions WHERE mode=? AND investment_id=? AND month=?",
        )
        .run(mode, investmentId, body.previousMonth);
    database
      .prepare(
        `INSERT INTO investment_positions(mode, investment_id, month, date, balance, note)
         VALUES(?,?,?,?,?,?)
         ON CONFLICT(mode, investment_id, month) DO UPDATE SET
           date=excluded.date, balance=excluded.balance, note=excluded.note,
           updated_at=CURRENT_TIMESTAMP`,
      )
      .run(mode, investmentId, date.slice(0, 7), date, balance, note);
    assertConsistent(database, mode);
  })();
  return { investmentId, month: date.slice(0, 7) };
}

export function deletePosition(
  database: Database.Database,
  mode: Mode,
  body: Record<string, unknown>,
) {
  const investmentId = requireHolding(database, mode, body.investmentId);
  if (typeof body.month !== "string") throw new AppError("Informe o mês.");
  database.transaction(() => {
    const result = database
      .prepare(
        "DELETE FROM investment_positions WHERE mode=? AND investment_id=? AND month=?",
      )
      .run(mode, investmentId, body.month);
    if (!result.changes) throw new AppError("Saldo não encontrado.", 404);
    assertConsistent(database, mode);
  })();
  return { ok: true };
}

const KINDS: MovementKind[] = [
  "contribution",
  "withdrawal",
  "income",
  "transfer",
  "reinvestment",
];

export function saveMovement(
  database: Database.Database,
  mode: Mode,
  body: Record<string, unknown>,
) {
  const investmentId = requireHolding(database, mode, body.investmentId);
  if (!KINDS.includes(body.kind as MovementKind))
    throw new AppError("Tipo de movimento inválido.");
  const kind = body.kind as MovementKind;
  const paired = kind === "transfer" || kind === "reinvestment";
  const targetId = paired
    ? requireHolding(database, mode, body.targetId)
    : null;
  const date = requireDate(body.date);
  const value = requireCents(body.value, true);
  const note = typeof body.note === "string" ? body.note.slice(0, 200) : "";
  const id =
    typeof body.id === "string" && body.id ? body.id : `mov-${randomUUID()}`;
  database.transaction(() => {
    database
      .prepare(
        `INSERT INTO investment_movements(id, mode, investment_id, kind, date, value, target_id, note)
         VALUES(?,?,?,?,?,?,?,?)
         ON CONFLICT(id) DO UPDATE SET investment_id=excluded.investment_id,
           kind=excluded.kind, date=excluded.date, value=excluded.value,
           target_id=excluded.target_id, note=excluded.note
         WHERE investment_movements.mode=excluded.mode`,
      )
      .run(id, mode, investmentId, kind, date, value, targetId, note);
    assertConsistent(database, mode);
  })();
  return { id };
}

export function deleteMovement(
  database: Database.Database,
  mode: Mode,
  body: Record<string, unknown>,
) {
  const result = database
    .prepare("DELETE FROM investment_movements WHERE id=? AND mode=?")
    .run(body.id, mode);
  if (!result.changes) throw new AppError("Movimento não encontrado.", 404);
  return { ok: true };
}

const STALE_MS = 12 * 3_600_000;

export type IndicatorState = {
  cdi: MonthlySeries;
  ipca: MonthlySeries;
  updatedAt: string | null;
  error: string | null;
};

/** Exclui observações obtidas enquanto o mês ainda estava em curso. */
function completedValues(database: Database.Database, code: SeriesCode) {
  const rows = database
    .prepare(
      "SELECT reference, value, fetched_at AS fetchedAt FROM indicator_observations WHERE code=?",
    )
    .all(code) as { reference: string; value: string; fetchedAt: string }[];
  const result: MonthlySeries = {};
  for (const row of rows)
    if (row.reference < todayBrasilia(new Date(row.fetchedAt)).slice(0, 7))
      result[row.reference] = Number(row.value);
  return result;
}

/**
 * Consulta o SGS do Banco Central no máximo a cada 12 horas. Falhas
 * preservam o cache anterior. INDICATORS_OFFLINE=true desliga a consulta.
 */
export async function refreshIndicators(
  database: Database.Database,
  fetcher: typeof fetch = fetch,
): Promise<IndicatorState> {
  const offline = process.env.INDICATORS_OFFLINE === "true";
  let error: string | null = null;
  for (const code of Object.keys(SERIES).map(Number) as SeriesCode[]) {
    const attempt = database
      .prepare(
        "SELECT attempted_at AS attemptedAt FROM indicator_attempts WHERE code=?",
      )
      .get(code) as { attemptedAt: string | null } | undefined;
    if (offline) break;
    if (
      attempt?.attemptedAt &&
      Date.now() - Date.parse(attempt.attemptedAt) < STALE_MS
    )
      continue;
    const instant = new Date().toISOString();
    try {
      const values = await fetchSeries(code, fetcher);
      database.transaction(() => {
        const upsert = database.prepare(
          `INSERT INTO indicator_observations(code, reference, value, fetched_at) VALUES(?,?,?,?)
           ON CONFLICT(code, reference) DO UPDATE SET value=excluded.value, fetched_at=excluded.fetched_at`,
        );
        for (const [reference, value] of values)
          upsert.run(code, reference, value, instant);
        database
          .prepare(
            `INSERT INTO indicator_attempts(code, attempted_at, success_at, error) VALUES(?,?,?,NULL)
             ON CONFLICT(code) DO UPDATE SET attempted_at=excluded.attempted_at,
               success_at=excluded.success_at, error=NULL`,
          )
          .run(code, instant, instant);
      })();
    } catch (failure) {
      // Sem caminhos ou detalhes da rede no cache: só o tipo do erro.
      const name = failure instanceof Error ? failure.name : "Erro";
      error = `Não foi possível atualizar ${SERIES[code].name} (${name}).`;
      database
        .prepare(
          `INSERT INTO indicator_attempts(code, attempted_at, error) VALUES(?,?,?)
           ON CONFLICT(code) DO UPDATE SET attempted_at=excluded.attempted_at, error=excluded.error`,
        )
        .run(code, instant, name);
    }
  }
  const success = database
    .prepare("SELECT max(success_at) AS at FROM indicator_attempts")
    .get() as { at: string | null };
  return {
    cdi: completedValues(database, CDI),
    ipca: completedValues(database, IPCA),
    updatedAt: success.at,
    error: offline
      ? "Consulta ao Banco Central desligada (INDICATORS_OFFLINE)."
      : error,
  };
}
