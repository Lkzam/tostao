/** Fluxo completo no SQLite: saldos, movimentos, validação e relatório. */
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const file = path.join(
  fs.mkdtempSync(path.join(os.tmpdir(), "tostao-")),
  "test.sqlite",
);
process.env.DATABASE_PATH = file;
process.env.INDICATORS_OFFLINE = "true";

test("saldos e movimentos alimentam o relatório e recusam estados inválidos", async () => {
  const { db } = await import("../src/lib/db");
  const store = await import("../src/lib/performance/store");
  const { buildReport, latestMonth, performanceWindow } =
    await import("../src/lib/performance/report");
  const database = db();
  database
    .prepare(
      "INSERT INTO investments(id,mode,name,institution,type,balance,invested) VALUES(?,?,?,?,?,?,?)",
    )
    .run("inv-a", "personal", "CDB", "Banco A", "FIXED_INCOME", 0, null);
  database
    .prepare(
      "INSERT INTO investments(id,mode,name,institution,type,balance,invested) VALUES(?,?,?,?,?,?,?)",
    )
    .run("inv-b", "personal", "Ações", "Banco B", "EQUITY", 0, null);

  store.savePosition(database, "personal", {
    investmentId: "inv-a",
    date: "2026-08-31",
    balance: 100000,
  });
  store.savePosition(database, "personal", {
    investmentId: "inv-a",
    date: "2026-09-30",
    balance: 101000,
  });
  store.savePosition(database, "personal", {
    investmentId: "inv-a",
    date: "2026-10-31",
    balance: 102010,
  });
  store.savePosition(database, "personal", {
    investmentId: "inv-b",
    date: "2026-08-31",
    balance: 50000,
  });
  store.savePosition(database, "personal", {
    investmentId: "inv-b",
    date: "2026-09-30",
    balance: 45000,
  });
  store.savePosition(database, "personal", {
    investmentId: "inv-b",
    date: "2026-10-31",
    balance: 60000,
  });
  store.saveMovement(database, "personal", {
    investmentId: "inv-b",
    kind: "contribution",
    date: "2026-10-15",
    value: 10000,
  });

  // Movimento na abertura ou antes dela é recusado e não fica gravado.
  assert.throws(
    () =>
      store.saveMovement(database, "personal", {
        investmentId: "inv-a",
        kind: "withdrawal",
        date: "2026-08-31",
        value: 100,
      }),
    /abertura/,
  );
  assert.equal(store.listMovements(database, "personal").length, 1);
  // Sem agosto, a abertura passa para setembro e o aporte de outubro segue válido.
  store.deletePosition(database, "personal", {
    investmentId: "inv-b",
    month: "2026-08",
  });
  // Sem setembro também, o aporte ficaria antes da abertura de outubro: recusado.
  assert.throws(
    () =>
      store.deletePosition(database, "personal", {
        investmentId: "inv-b",
        month: "2026-09",
      }),
    /abertura/,
  );
  assert.equal(store.listPositions(database, "personal").length, 5);
  store.savePosition(database, "personal", {
    investmentId: "inv-b",
    date: "2026-08-31",
    balance: 50000,
  });
  assert.throws(
    () =>
      store.savePosition(database, "personal", {
        investmentId: "inv-a",
        date: "2999-01-31",
        balance: 1,
      }),
    /futura/,
  );

  const { data, issues } = store.loadPortfolio(database, "personal");
  assert.deepEqual(issues, []);
  assert.equal(latestMonth(data, null, "2026-12-17"), "2026-10");
  const window = performanceWindow(
    data,
    latestMonth(data, null, "2026-12-17"),
    12,
    null,
    "2026-12-17",
  );
  assert.deepEqual(window, { start: "2026-09", end: "2026-10" });
  const cdi = { "2026-09": 1, "2026-10": 1 },
    ipca = { "2026-09": 0.4, "2026-10": 0.4 };
  const report = buildReport(
    data,
    window.start,
    window.end,
    cdi,
    ipca,
    null,
    "2026-12-17",
  );
  // Setembro sem fluxo: (101000 + 45000) / 150000 − 1.
  assert.ok(
    Math.abs(report.risk.months[0].rate! - (146000 / 150000 - 1) * 100) < 1e-9,
  );
  // Outubro tem aporte sem avaliação intramês: sem TWR, mas com ganho e TIR.
  assert.equal(report.risk.months[1].rate, null);
  assert.equal(report.period!.gain, 162010 - 150000 - 10000);
  assert.ok(report.irr);
  // Banco A sozinho não tem fluxo: entra no ranking com 2 meses.
  const a = report.ranking.find((row) => row.id === "inv-a")!;
  assert.equal(a.rank, 1);
  assert.ok(Math.abs(a.risk.cumulative! - 2.01) < 1e-9);

  // Excluir a aplicação apaga o histórico junto.
  database.prepare("DELETE FROM investments WHERE id='inv-a'").run();
  assert.equal(
    store
      .listPositions(database, "personal")
      .filter((p) => p.investmentId === "inv-a").length,
    0,
  );

  const indicators = await store.refreshIndicators(database);
  assert.match(indicators.error!, /desligada/);
  database.close();
});
