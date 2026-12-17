import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { apiError, modeOf } from "@/lib/http";
import { isIsoMonth, shiftMonth, todayBrasilia } from "@/lib/performance/model";
import { Unavailable } from "@/lib/performance/period";
import {
  buildReport,
  demoPortfolio,
  latestMonth,
  performanceWindow,
} from "@/lib/performance/report";
import {
  listHoldings,
  loadPortfolio,
  refreshIndicators,
} from "@/lib/performance/store";

export const dynamic = "force-dynamic";

const RANGES: Record<string, number> = {
  "3M": 3,
  "6M": 6,
  "1A": 12,
  "3A": 36,
  "5A": 60,
  Tudo: 0,
};

export async function GET(request: NextRequest) {
  try {
    const mode = modeOf(request);
    const params = request.nextUrl.searchParams;
    const today = todayBrasilia();
    const lastClosed = shiftMonth(today.slice(0, 7), -1);
    const month = params.get("month");
    const range = params.get("range") ?? "1A";
    const institution = params.get("institution") || null;
    const database = db();

    let state;
    if (mode === "demo") {
      // Exemplo fictício: 18 meses gerados em memória, nada é gravado.
      const holdings = listHoldings(database, "demo").slice(0, 5);
      const demo = demoPortfolio(
        holdings.map((item) => ({
          id: item.id,
          product: item.name,
          institution: item.institution,
          balance: item.balance,
        })),
        today,
      );
      state = {
        data: demo.data,
        holdings,
        positions: [],
        movements: [],
        issues: [] as string[],
        indicators: {
          source: "demo" as const,
          updatedAt: null,
          error: null,
        },
        cdi: demo.cdi,
        ipca: demo.ipca,
      };
    } else {
      const portfolio = loadPortfolio(database, mode);
      const indicators = await refreshIndicators(database);
      state = {
        ...portfolio,
        indicators: {
          source: "bcb" as const,
          updatedAt: indicators.updatedAt,
          error: indicators.error,
        },
        cdi: indicators.cdi,
        ipca: indicators.ipca,
      };
    }

    const institutions = [
      ...new Set(state.data.investments.map((item) => item.institution)),
    ].sort((a, b) => a.localeCompare(b, "pt-BR"));
    let report = null,
      reason: string | null = null;
    try {
      const window = performanceWindow(
        state.data,
        isIsoMonth(month) ? month : latestMonth(state.data, institution, today),
        RANGES[range] ?? 12,
        institution,
        today,
      );
      report = buildReport(
        state.data,
        window.start,
        window.end,
        state.cdi,
        state.ipca,
        institution,
        today,
      );
    } catch (error) {
      if (!(error instanceof Unavailable)) throw error;
      reason = error.message;
    }

    return NextResponse.json(
      {
        report,
        reason,
        lastClosed,
        institutions,
        holdings: state.holdings,
        positions: state.positions,
        movements: state.movements,
        issues: state.issues,
        indicators: state.indicators,
      },
      { headers: { "Cache-Control": "no-store" } },
    );
  } catch (error) {
    return apiError(error);
  }
}
