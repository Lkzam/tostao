/**
 * Séries públicas do Banco Central (indicators.py). Só códigos e datas
 * saem da máquina: nenhuma posição da carteira é enviada.
 */
import { monthsBetween, todayBrasilia } from "./model";

export const SERIES = {
  433: { name: "IPCA mensal", unit: "% no mês" },
  4391: { name: "CDI mensal", unit: "% no mês" },
} as const;
export type SeriesCode = keyof typeof SERIES;
export const CDI = 4391 as const;
export const IPCA = 433 as const;

/** Taxas mensais em % por mês AAAA-MM. */
export type MonthlySeries = Record<string, number>;

const LIMIT = 2_000_000;

export function endpoint(code: SeriesCode, today = todayBrasilia()) {
  const end = new Date(`${today}T00:00:00Z`);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - 760);
  start.setUTCDate(1);
  const br = (date: Date) =>
    `${String(date.getUTCDate()).padStart(2, "0")}/${String(date.getUTCMonth() + 1).padStart(2, "0")}/${date.getUTCFullYear()}`;
  const query = new URLSearchParams({
    formato: "json",
    dataInicial: br(start),
    dataFinal: br(end),
  });
  return `https://api.bcb.gov.br/dados/serie/bcdata.sgs.${code}/dados?${query}`;
}

/** Valida a resposta do SGS e devolve pares [AAAA-MM, valor]. */
export function parseSeries(raw: string, today = todayBrasilia()) {
  if (raw.length > LIMIT) throw new RangeError("Resposta excede o limite.");
  const records = JSON.parse(raw.replace(/^﻿/, "")) as unknown;
  if (!Array.isArray(records) || !records.length || records.length > 3000)
    throw new RangeError("Resposta vazia ou inválida.");
  const output = new Map<string, string>();
  for (const item of records as { data?: unknown; valor?: unknown }[]) {
    const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(String(item.data ?? ""));
    if (!match) throw new RangeError("Data inválida na fonte.");
    const reference = `${match[3]}-${match[2]}-${match[1]}`;
    const value = Number(String(item.valor ?? "").replace(",", "."));
    if (
      reference > today ||
      !Number.isFinite(value) ||
      !(-100 < value && value < 1000)
    )
      throw new RangeError("Data/valor inválido na fonte.");
    const key = reference.slice(0, 7);
    if (output.has(key) && output.get(key) !== String(value))
      throw new RangeError("Referência duplicada com valores diferentes.");
    output.set(key, String(value));
  }
  return [...output.entries()].sort(([a], [b]) => (a < b ? -1 : 1));
}

export async function fetchSeries(
  code: SeriesCode,
  fetcher: typeof fetch = fetch,
  today = todayBrasilia(),
) {
  const response = await fetcher(endpoint(code, today), {
    headers: { Accept: "application/json", "User-Agent": "Tostao/0.1" },
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return parseSeries(await response.text(), today);
}

/** Acumula taxas mensais compostas de meses encerrados, em %. */
export function accumulated(
  values: MonthlySeries,
  start: string,
  end: string,
  today = todayBrasilia(),
) {
  if (end >= today.slice(0, 7))
    throw new RangeError(
      "Use somente meses encerrados; o mês atual pode estar parcial.",
    );
  const needed = monthsBetween(start, end);
  const missing = needed.filter((month) => !(month in values));
  if (missing.length)
    throw new RangeError("Série incompleta: " + missing.join(", "));
  let factor = 1;
  for (const month of needed) {
    const rate = values[month];
    if (!Number.isFinite(rate) || !(-100 < rate && rate < 1000))
      throw new RangeError("Taxa inválida em " + month);
    factor *= 1 + rate / 100;
  }
  return (factor - 1) * 100;
}
