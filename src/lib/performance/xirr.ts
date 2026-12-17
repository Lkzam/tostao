/**
 * TIR anualizada ACT/365 fixa (xirr.py). Isola cada raiz por intervalos
 * monótonos (teorema de Rolle) e só devolve uma taxa quando ela é única.
 */
import { daysBetween, type Portfolio } from "./model";
import { investorFlows, Unavailable } from "./period";

export type Rate = {
  annualRate: number;
  days: number;
  flows: [string, number][];
  warning: string;
};

type Term = [number, number]; // [dia relativo, valor]

/** Soma de Neumaier, equivalente prático ao math.fsum. */
function fsum(values: number[]) {
  let sum = 0,
    compensation = 0;
  for (const value of values) {
    const total = sum + value;
    compensation +=
      Math.abs(sum) >= Math.abs(value)
        ? sum - total + value
        : value - total + sum;
    sum = total;
  }
  return sum + compensation;
}

function value(terms: Term[], x: number) {
  // x = log do fator diário de desconto. Escala positiva evita overflow.
  if (x === 0)
    return (
      terms.reduce((n, [, v]) => n + v, 0) /
      terms.reduce((n, [, v]) => n + Math.abs(v), 0)
    );
  const anchor = x > 0 ? terms[terms.length - 1][0] : terms[0][0];
  const values = terms.map(([day, v]) => v * Math.exp((day - anchor) * x));
  return fsum(values) / fsum(values.map(Math.abs));
}

function bisect(
  terms: Term[],
  left: number,
  right: number,
  negativeLeft: boolean,
) {
  for (let i = 0; i < 110; i++) {
    const mid = (left + right) / 2,
      current = value(terms, mid);
    if (current === 0 || mid === left || mid === right) {
      if (Math.abs(current) > 1e-10) break;
      return mid;
    }
    if (current < 0 === negativeLeft) left = mid;
    else right = mid;
  }
  throw new Unavailable("A TIR não convergiu com precisão suficiente.");
}

function roots(terms: Term[], depth = 0): number[] {
  const switches = terms
    .slice(1)
    .filter((term, i) => terms[i][1] * term[1] < 0)
    .map(([day]) => day);
  if (!switches.length) return [];
  if (depth >= 12)
    throw new Unavailable(
      "Muitas alternâncias de sinal para verificar a unicidade da TIR.",
    );
  const bound = 1 + Math.log(terms.reduce((n, [, v]) => n + Math.abs(v), 0));
  let critical: number[] = [];
  if (switches.length > 1) {
    // Dividir por exp(pivot·x) preserva as raízes; a derivada perde uma
    // troca de sinal e delimita intervalos monótonos.
    const pivot = switches[0];
    const derivative: Term[] = terms
      .filter(([day]) => day !== pivot)
      .map(([day, v]) => [day - pivot, v * (day - pivot)]);
    critical = roots(derivative, depth + 1).filter(
      (x) => -bound < x && x < bound,
    );
  }
  const found: number[] = [];
  let left = -bound,
    negative = terms[0][1] < 0;
  for (const right of [...critical, bound]) {
    const current = value(terms, right);
    if (Math.abs(current) < 1e-12)
      throw new Unavailable(
        "Raiz repetida ou taxas muito próximas para distinguir com segurança.",
      );
    if (negative !== current < 0)
      found.push(bisect(terms, left, right, negative));
    left = right;
    negative = current < 0;
  }
  return found;
}

/** Fluxos já líquidos por data, sob a ótica do investidor. */
export function xirrOfFlows(flows: [string, number][]): Rate {
  if (!flows.length)
    throw new Unavailable("Fluxos líquidos nulos. A taxa é indeterminada.");
  const first = flows[0][0];
  const terms: Term[] = flows.map(([day, v]) => [daysBetween(first, day), v]);
  const values = terms.map(([, v]) => v);
  if (!(Math.min(...values) < 0 && 0 < Math.max(...values)))
    throw new Unavailable(
      "A TIR exige fluxos líquidos positivos e negativos em datas distintas.",
    );
  const found = roots(terms);
  if (!found.length)
    throw new Unavailable("Nenhuma TIR real acima de −100% para estes fluxos.");
  if (found.length !== 1)
    throw new Unavailable(
      "Múltiplas taxas satisfazem os fluxos. Não há TIR única.",
    );
  const rate = Math.expm1(-365 * found[0]);
  if (!Number.isFinite(rate))
    throw new Unavailable("Taxa anualizada fora da faixa numérica.");
  if (rate <= -1)
    throw new Unavailable("Taxa anualizada indistinguível de −100%.");
  const days = terms[terms.length - 1][0];
  return {
    annualRate: rate === 0 ? 0 : rate,
    days,
    flows,
    warning:
      days < 365
        ? `Taxa anualizada a partir de ${days} dias. Não representa o ganho do período.`
        : "",
  };
}

export function xirr(
  data: Portfolio,
  start: string,
  end: string,
  institution?: string | null,
) {
  return xirrOfFlows(investorFlows(data, start, end, institution));
}
