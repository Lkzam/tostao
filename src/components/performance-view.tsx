"use client";
/**
 * Tela Desempenho: o motor do Carteira-Local (TWR, TIR, CDI/IPCA, risco e
 * ranking) sobre os investimentos do app.
 */
import {
  useEffect,
  useMemo,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import {
  ChartLineUp,
  Info,
  PencilSimple,
  Plus,
  Trash,
} from "@/components/icons";
import { PrivateValue } from "@/components/finance-privacy";
import { MotionSegmentedControl } from "@/components/finance-motion";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field as FormField, FieldLabel } from "@/components/ui/field";
import { FieldSelect } from "@/components/ui/field-select";
import { FinanceSurface } from "@/components/ui/finance-surface";
import { Input } from "@/components/ui/input";
import { MoneyInput } from "@/components/ui/money-input";
import { StatCard } from "@/components/ui/stat-card";
import { ShellHeader } from "@/components/ui/surface";
import { formatMoneyInput, money, monthLabel, parseMoney } from "@/lib/format";
import {
  lastDayOfMonth,
  MOVEMENT_LABELS,
  type MovementKind,
} from "@/lib/performance/model";
import type { PerformanceReport } from "@/lib/performance/report";
import type {
  HoldingRow,
  MovementRow,
  PositionRow,
} from "@/lib/performance/store";
import type { FinanceData } from "@/lib/types";

type Payload = {
  report: PerformanceReport | null;
  reason: string | null;
  lastClosed: string;
  institutions: string[];
  holdings: HoldingRow[];
  positions: PositionRow[];
  movements: MovementRow[];
  issues: string[];
  indicators: {
    source: "bcb" | "demo";
    updatedAt: string | null;
    error: string | null;
  };
};

const RANGES = ["3M", "6M", "1A", "3A", "5A", "Tudo"] as const;

const percent = (value: number | null | undefined, signed = true) =>
  value == null || !Number.isFinite(value)
    ? "—"
    : `${signed && value > 0 ? "+" : ""}${value.toFixed(2).replace(".", ",").replace("-", "−")}%`;
const tone = (value: number | null | undefined) =>
  value == null
    ? undefined
    : value > 0
      ? "positive"
      : value < 0
        ? "negative"
        : undefined;
const shortMonth = (month: string) => {
  const label = monthLabel(month);
  return label.length > 12
    ? `${label.slice(0, 3)}/${month.slice(2, 4)}`
    : label;
};

export function PerformanceView({
  data,
  mode,
}: {
  data: FinanceData;
  mode: "demo" | "personal";
}) {
  const [range, setRange] = useState<string>("1A");
  const [institution, setInstitution] = useState("");
  const [payload, setPayload] = useState<Payload | null>(null);
  const [error, setError] = useState("");
  const [refresh, setRefresh] = useState(0);
  const [dialog, setDialog] = useState<
    | { type: "position"; row?: PositionRow }
    | { type: "movement"; row?: MovementRow }
    | null
  >(null);

  useEffect(() => {
    const controller = new AbortController();
    const query = new URLSearchParams({ mode, range });
    if (institution) query.set("institution", institution);
    fetch(`/api/performance?${query}`, { signal: controller.signal })
      .then(async (response) => {
        const body = await response.json();
        if (!response.ok)
          throw new Error(body.error || "Falha ao calcular o desempenho.");
        setPayload(body);
        setError("");
      })
      .catch((failure) => {
        if (!controller.signal.aborted) setError(failure.message);
      });
    return () => controller.abort();
  }, [mode, range, institution, refresh, data.updatedAt]);

  async function send(
    resource: string,
    body: Record<string, unknown>,
    method: string,
  ) {
    const response = await fetch(`/api/performance/${resource}?mode=${mode}`, {
      method,
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    setRefresh((value) => value + 1);
    toast.success(method === "DELETE" ? "Registro excluído." : "Salvo.");
  }

  const report = payload?.report ?? null;
  const demo = mode === "demo";
  const names = useMemo(
    () => new Map(payload?.holdings.map((item) => [item.id, item.name]) ?? []),
    [payload],
  );

  if (error) return <p className="performance-error">{error}</p>;
  if (!payload)
    return <p className="performance-loading">Calculando o desempenho…</p>;

  const comparison = report?.comparison;
  return (
    <div className="performance-page">
      <div className="performance-toolbar">
        <MotionSegmentedControl
          label="Período"
          value={range}
          onChange={setRange}
          options={RANGES.map((item) => [item, item] as const)}
        />
        {payload.institutions.length > 1 && (
          <FieldSelect
            aria-label="Filtrar por instituição"
            value={institution}
            onValueChange={setInstitution}
            triggerClassName="category-filter-select"
            options={[
              { value: "", label: "Todas as instituições" },
              ...payload.institutions.map((item) => ({
                value: item,
                label: item,
              })),
            ]}
          />
        )}
        {report && (
          <span className="performance-window">
            {shortMonth(report.start)} a {shortMonth(report.end)} · meses
            encerrados
          </span>
        )}
      </div>

      {report && comparison ? (
        <>
          <div className="summary-grid performance-summary">
            <StatCard
              label="Rentabilidade (TWR)"
              value={
                <span className={tone(comparison.nominal)}>
                  {percent(comparison.nominal)}
                </span>
              }
              hint={
                comparison.cdiPercent != null
                  ? `${comparison.cdiPercent.toFixed(0)}% do CDI`
                  : "Sem comparação com o CDI"
              }
            />
            <StatCard
              label="CDI no período"
              value={percent(comparison.cdi)}
              hint={
                comparison.cdiGapPp != null
                  ? `Diferença de ${comparison.cdiGapPp.toFixed(2).replace(".", ",")} p.p.`
                  : undefined
              }
            />
            <StatCard
              label="IPCA no período"
              value={percent(comparison.ipca)}
              hint={
                comparison.real != null
                  ? `Retorno real ${percent(comparison.real)}`
                  : undefined
              }
            />
            <StatCard
              label="Ganho no período"
              value={
                report.period ? (
                  <PrivateValue className={tone(report.period.gain)}>
                    {money(report.period.gain)}
                  </PrivateValue>
                ) : (
                  "—"
                )
              }
              hint={
                report.irr
                  ? `TIR ${percent(report.irr.annualRate)} ao ano`
                  : "TIR indisponível"
              }
            />
            <StatCard
              label="Queda máxima"
              value={
                <span className={tone(report.risk.maxDrawdown)}>
                  {percent(report.risk.maxDrawdown)}
                </span>
              }
              hint={
                report.risk.annualVolatility != null
                  ? `Volatilidade ${percent(report.risk.annualVolatility, false)} ao ano`
                  : undefined
              }
            />
          </div>

          <EvolutionChart report={report} />

          <div className="performance-grid">
            <FinanceSurface
              render={<section />}
              className="finance-card"
              header={
                <ShellHeader
                  as="h2"
                  title="Meses"
                  subtitle="TWR de cada mês encerrado"
                />
              }
            >
              <table className="transactions-table performance-table">
                <thead>
                  <tr>
                    <th>Mês</th>
                    <th>Retorno</th>
                    <th>Acumulado</th>
                    <th>Queda do pico</th>
                  </tr>
                </thead>
                <tbody>
                  {[...report.risk.months].reverse().map((row) => (
                    <tr key={row.month} title={row.reason || undefined}>
                      <td>{monthLabel(row.month)}</td>
                      <td className={tone(row.rate)}>
                        {row.rate == null ? "×" : percent(row.rate)}
                      </td>
                      <td>{percent(row.index)}</td>
                      <td>{percent(row.drawdown, false)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </FinanceSurface>

            <FinanceSurface
              render={<section />}
              className="finance-card"
              header={
                <ShellHeader
                  as="h2"
                  title="Ranking"
                  subtitle="Aplicações com cobertura mensal completa"
                />
              }
            >
              <table className="transactions-table performance-table">
                <thead>
                  <tr>
                    <th>Pos.</th>
                    <th>Aplicação</th>
                    <th>TWR</th>
                    <th>Queda máx.</th>
                    <th>Volat. anual</th>
                  </tr>
                </thead>
                <tbody>
                  {report.ranking.map((row) => (
                    <tr key={row.id} title={row.risk.note || undefined}>
                      <td>{row.rank ?? "—"}</td>
                      <td>
                        <span className="performance-product">
                          {row.product}
                        </span>
                        <small>{row.institution}</small>
                      </td>
                      <td className={tone(row.risk.cumulative)}>
                        {percent(row.risk.cumulative)}
                      </td>
                      <td>{percent(row.risk.maxDrawdown, false)}</td>
                      <td>{percent(row.risk.annualVolatility, false)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </FinanceSurface>
          </div>

          {report.notes.length > 0 && (
            <ul className="performance-notes" aria-label="Avisos do cálculo">
              {report.notes.map((note) => (
                <li key={note}>
                  <Info size={14} aria-hidden="true" />
                  {note}
                </li>
              ))}
            </ul>
          )}
        </>
      ) : (
        <FinanceSurface className="finance-card performance-empty">
          <ChartLineUp size={22} aria-hidden="true" />
          <h2>Desempenho indisponível</h2>
          <p>{payload.reason}</p>
          <p>
            Registre o saldo de cada aplicação no último dia de cada mês. Com
            dois fechamentos seguidos, a TWR, a TIR e a comparação com CDI e
            IPCA aparecem aqui.
          </p>
        </FinanceSurface>
      )}

      <FinanceSurface
        render={<section />}
        className="finance-card"
        header={
          <ShellHeader
            as="h2"
            title="Saldos e movimentos"
            subtitle={
              demo
                ? "Exemplo fictício gerado em memória. Use seus dados para registrar."
                : "Saldo de fim de mês, aportes, resgates e proventos"
            }
            aside={
              !demo &&
              payload.holdings.length > 0 && (
                <div className="performance-actions">
                  <Button
                    variant="outline"
                    onClick={() => setDialog({ type: "movement" })}
                  >
                    <Plus size={15} />
                    Movimento
                  </Button>
                  <Button
                    className="add-button"
                    onClick={() => setDialog({ type: "position" })}
                  >
                    <Plus size={15} />
                    Saldo do mês
                  </Button>
                </div>
              )
            }
          />
        }
      >
        {demo ? null : payload.positions.length + payload.movements.length ===
          0 ? (
          <p className="performance-hint">
            {payload.holdings.length
              ? "O primeiro saldo de cada aplicação é a abertura. Aportes feitos antes dele já estão incluídos nesse valor."
              : "Cadastre um investimento na tela Investimentos para começar."}
          </p>
        ) : (
          <ul className="performance-records">
            {[
              ...payload.positions.map((row) => ({
                key: `p-${row.investmentId}-${row.month}`,
                date: row.date,
                title: `Saldo · ${names.get(row.investmentId) ?? "Aplicação"}`,
                value: row.balance,
                note: row.note,
                edit: () => setDialog({ type: "position", row }),
                remove: () =>
                  send(
                    "positions",
                    { investmentId: row.investmentId, month: row.month },
                    "DELETE",
                  ),
              })),
              ...payload.movements.map((row) => ({
                key: `m-${row.id}`,
                date: row.date,
                title: `${MOVEMENT_LABELS[row.kind]} · ${names.get(row.investmentId) ?? "Aplicação"}${
                  row.targetId
                    ? ` → ${names.get(row.targetId) ?? "Aplicação"}`
                    : ""
                }`,
                value: row.value,
                note: row.note,
                edit: () => setDialog({ type: "movement", row }),
                remove: () => send("movements", { id: row.id }, "DELETE"),
              })),
            ]
              .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
              .slice(0, 40)
              .map((item) => (
                <li key={item.key}>
                  <span className="performance-record-date">
                    {item.date.split("-").reverse().join("/")}
                  </span>
                  <span className="performance-record-title">
                    {item.title}
                    {item.note ? <small>{item.note}</small> : null}
                  </span>
                  <PrivateValue>{money(item.value)}</PrivateValue>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Editar registro"
                    onClick={item.edit}
                  >
                    <PencilSimple size={15} />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label="Excluir registro"
                    onClick={() =>
                      item
                        .remove()
                        .catch((failure: Error) => toast.error(failure.message))
                    }
                  >
                    <Trash size={15} />
                  </Button>
                </li>
              ))}
          </ul>
        )}
        {payload.issues.map((issue) => (
          <p key={issue} className="performance-hint">
            {issue}
          </p>
        ))}
      </FinanceSurface>

      <p className="view-footnote">
        {payload.indicators.source === "demo"
          ? "CDI e IPCA fictícios. Cálculos do motor do Carteira-Local."
          : (payload.indicators.error ??
            `CDI e IPCA mensais do Banco Central (SGS 4391 e 433)${
              payload.indicators.updatedAt
                ? `, consultados em ${new Date(payload.indicators.updatedAt).toLocaleString("pt-BR")}`
                : ""
            }. Nenhum dado da carteira é enviado.`)}
      </p>

      {dialog?.type === "position" && (
        <PositionDialog
          holdings={payload.holdings}
          lastClosed={payload.lastClosed}
          row={dialog.row}
          onClose={() => setDialog(null)}
          onSave={(body) => send("positions", body, "POST")}
        />
      )}
      {dialog?.type === "movement" && (
        <MovementDialog
          holdings={payload.holdings}
          row={dialog.row}
          onClose={() => setDialog(null)}
          onSave={(body) =>
            send("movements", body, dialog.row ? "PUT" : "POST")
          }
        />
      )}
    </div>
  );
}

const SERIES = [
  { id: "portfolio", label: "Carteira", color: "var(--foreground)" },
  { id: "cdi", label: "CDI", color: "var(--chart-2)" },
  { id: "ipca", label: "IPCA", color: "var(--chart-4)" },
] as const;

function EvolutionChart({ report }: { report: PerformanceReport }) {
  const [view, setView] = useState("cumulative");
  const [active, setActive] = useState<number | null>(null);
  const width = 720,
    height = 220,
    pad = { top: 14, right: 14, bottom: 26, left: 46 };
  const labels =
    view === "cumulative"
      ? report.dates
      : report.risk.months.map((m) => m.month);
  const series =
    view === "cumulative"
      ? SERIES.map((item) => ({ ...item, values: report.curves[item.id] }))
      : [
          {
            ...SERIES[0],
            values: report.risk.months.map((m) =>
              view === "monthly" ? m.rate : m.drawdown,
            ),
          },
        ];
  const all = series
    .flatMap((item) => item.values)
    .filter((v): v is number => v != null);
  const min = Math.min(0, ...all),
    max = Math.max(0, ...all);
  const span = max - min || 1;
  const x = (i: number) =>
    pad.left +
    (labels.length < 2
      ? 0
      : (i * (width - pad.left - pad.right)) / (labels.length - 1));
  const y = (v: number) =>
    pad.top + ((max - v) * (height - pad.top - pad.bottom)) / span;
  const ticks = [min, min + span / 2, max];
  const barWidth = Math.max(
    4,
    ((width - pad.left - pad.right) / labels.length) * 0.6,
  );

  const path = (values: (number | null)[]) =>
    values
      .map((v, i) =>
        v == null
          ? null
          : `${i && values[i - 1] != null ? "L" : "M"}${x(i).toFixed(1)},${y(v).toFixed(1)}`,
      )
      .filter(Boolean)
      .join(" ");

  return (
    <FinanceSurface
      render={<section />}
      className="finance-card performance-chart"
      header={
        <ShellHeader
          as="h2"
          icon={ChartLineUp}
          title="Evolução"
          subtitle={
            view === "cumulative"
              ? "Retorno acumulado desde o fechamento de referência"
              : view === "monthly"
                ? "Retorno de cada mês"
                : "Distância do maior nível já atingido"
          }
          aside={
            <MotionSegmentedControl
              label="Tipo de gráfico"
              value={view}
              onChange={(next) => {
                setView(next);
                setActive(null);
              }}
              options={[
                ["cumulative", "Acumulado"],
                ["monthly", "Mensal"],
                ["drawdown", "Queda"],
              ]}
            />
          }
        />
      }
    >
      <div className="performance-chart-body">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="Gráfico de desempenho"
          onPointerLeave={() => setActive(null)}
          onPointerMove={(event) => {
            const box = event.currentTarget.getBoundingClientRect();
            const px = ((event.clientX - box.left) / box.width) * width;
            const step =
              (width - pad.left - pad.right) / Math.max(1, labels.length - 1);
            setActive(
              Math.max(
                0,
                Math.min(labels.length - 1, Math.round((px - pad.left) / step)),
              ),
            );
          }}
        >
          {ticks.map((tick) => (
            <g key={tick}>
              <line
                x1={pad.left}
                x2={width - pad.right}
                y1={y(tick)}
                y2={y(tick)}
                className="performance-grid-line"
              />
              <text
                x={pad.left - 8}
                y={y(tick) + 3}
                textAnchor="end"
                className="performance-axis"
              >
                {percent(tick, false)}
              </text>
            </g>
          ))}
          <line
            x1={pad.left}
            x2={width - pad.right}
            y1={y(0)}
            y2={y(0)}
            className="performance-zero"
          />
          {labels.map((label, i) =>
            i % Math.ceil(labels.length / 8) === 0 ||
            i === labels.length - 1 ? (
              <text
                key={label}
                x={x(i)}
                y={height - 6}
                textAnchor={
                  i === 0 ? "start" : i === labels.length - 1 ? "end" : "middle"
                }
                className="performance-axis"
              >
                {shortMonth(label)}
              </text>
            ) : null,
          )}
          {view === "monthly"
            ? series[0].values.map((v, i) =>
                v == null ? (
                  <text
                    key={i}
                    x={x(i)}
                    y={y(0) + 4}
                    textAnchor="middle"
                    className="performance-gap"
                  >
                    ×
                  </text>
                ) : (
                  <rect
                    key={i}
                    x={x(i) - barWidth / 2}
                    width={barWidth}
                    y={Math.min(y(v), y(0))}
                    height={Math.max(1, Math.abs(y(v) - y(0)))}
                    rx={2}
                    className={
                      v >= 0
                        ? "performance-bar positive"
                        : "performance-bar negative"
                    }
                    opacity={active === null || active === i ? 1 : 0.45}
                  />
                ),
              )
            : series.map((item) => (
                <path
                  key={item.id}
                  d={path(item.values)}
                  fill="none"
                  stroke={item.color}
                  strokeWidth={item.id === "portfolio" ? 2.2 : 1.6}
                  strokeDasharray={item.id === "portfolio" ? undefined : "4 3"}
                  strokeLinejoin="round"
                />
              ))}
          {active !== null && (
            <line
              x1={x(active)}
              x2={x(active)}
              y1={pad.top}
              y2={height - pad.bottom}
              className="performance-cursor"
            />
          )}
        </svg>
        <div className="performance-legend">
          {active !== null && <strong>{monthLabel(labels[active])}</strong>}
          {series.map((item) => (
            <span key={item.id}>
              <i style={{ background: item.color }} aria-hidden="true" />
              {item.label}
              {active !== null && (
                <b className={tone(item.values[active])}>
                  {" "}
                  {percent(item.values[active])}
                </b>
              )}
            </span>
          ))}
        </div>
      </div>
    </FinanceSurface>
  );
}

function Field({
  title,
  name,
  children,
}: {
  title: string;
  name: string;
  children: ReactNode;
}) {
  return (
    <FormField className="form-field">
      <div className="form-field-label-row">
        <FieldLabel htmlFor={name}>{title}</FieldLabel>
      </div>
      {children}
    </FormField>
  );
}

function RecordDialog({
  title,
  description,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  description: string;
  onClose: () => void;
  onSubmit: (form: FormData) => Promise<void>;
  children: ReactNode;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await onSubmit(new FormData(event.currentTarget));
      onClose();
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="finance-dialog sm:max-w-[460px] p-7">
        <form onSubmit={submit} className="finance-form">
          <DialogHeader>
            <DialogTitle className="text-[24px] font-semibold tracking-tight">
              {title}
            </DialogTitle>
            <DialogDescription>{description}</DialogDescription>
          </DialogHeader>
          {children}
          {error && <p className="form-error">{error}</p>}
          <div className="form-actions">
            <Button type="button" variant="ghost" onClick={onClose}>
              Cancelar
            </Button>
            <Button type="submit" disabled={busy}>
              {busy ? "Salvando…" : "Salvar"}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function PositionDialog({
  holdings,
  lastClosed,
  row,
  onClose,
  onSave,
}: {
  holdings: HoldingRow[];
  lastClosed: string;
  row?: PositionRow;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const [investmentId, setInvestmentId] = useState(
    row?.investmentId ?? holdings[0]?.id ?? "",
  );
  return (
    <RecordDialog
      title={row ? "Editar saldo" : "Saldo do mês"}
      description="Use o saldo do extrato no último dia do mês. Um saldo por aplicação em cada mês."
      onClose={onClose}
      onSubmit={async (form) => {
        const balance = parseMoney(String(form.get("balance") ?? ""));
        if (!Number.isFinite(balance)) throw new Error("Informe o saldo.");
        await onSave({
          investmentId,
          date: form.get("date"),
          balance,
          note: form.get("note"),
          previousMonth: row?.month,
        });
      }}
    >
      <Field title="Aplicação" name="investmentId">
        <FieldSelect
          id="investmentId"
          value={investmentId}
          onValueChange={setInvestmentId}
          disabled={Boolean(row)}
          options={holdings.map((item) => ({
            value: item.id,
            label: `${item.name} · ${item.institution}`,
          }))}
        />
      </Field>
      <div className="form-row">
        <Field title="Data do extrato" name="date">
          <Input
            id="date"
            name="date"
            type="date"
            required
            defaultValue={row?.date ?? lastDayOfMonth(lastClosed)}
          />
        </Field>
        <Field title="Saldo (R$)" name="balance">
          <MoneyInput
            id="balance"
            name="balance"
            required
            placeholder="0,00"
            defaultValue={row ? formatMoneyInput(row.balance) : ""}
            autoFocus
          />
        </Field>
      </div>
      <Field title="Observação" name="note">
        <Input
          id="note"
          name="note"
          maxLength={200}
          defaultValue={row?.note ?? ""}
        />
      </Field>
    </RecordDialog>
  );
}

function MovementDialog({
  holdings,
  row,
  onClose,
  onSave,
}: {
  holdings: HoldingRow[];
  row?: MovementRow;
  onClose: () => void;
  onSave: (body: Record<string, unknown>) => Promise<void>;
}) {
  const [kind, setKind] = useState<MovementKind>(row?.kind ?? "contribution");
  const [investmentId, setInvestmentId] = useState(
    row?.investmentId ?? holdings[0]?.id ?? "",
  );
  const [targetId, setTargetId] = useState(
    row?.targetId ??
      holdings.find((item) => item.id !== investmentId)?.id ??
      "",
  );
  const paired = kind === "transfer" || kind === "reinvestment";
  const options = holdings.map((item) => ({
    value: item.id,
    label: `${item.name} · ${item.institution}`,
  }));
  return (
    <RecordDialog
      title={row ? "Editar movimento" : "Novo movimento"}
      description="Aportes e resgates não contam como ganho. Sem o saldo antes e depois do movimento, o mês fica sem TWR, mas o ganho e a TIR continuam calculados."
      onClose={onClose}
      onSubmit={async (form) => {
        const value = parseMoney(String(form.get("value") ?? ""));
        if (!Number.isFinite(value) || value <= 0)
          throw new Error("Informe o valor.");
        await onSave({
          id: row?.id,
          kind,
          investmentId,
          targetId: paired ? targetId : null,
          date: form.get("date"),
          value,
          note: form.get("note"),
        });
      }}
    >
      <Field title="Tipo" name="kind">
        <FieldSelect
          id="kind"
          value={kind}
          onValueChange={(value) => setKind(value as MovementKind)}
          options={Object.entries(MOVEMENT_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
        />
      </Field>
      <Field title={paired ? "Origem" : "Aplicação"} name="investmentId">
        <FieldSelect
          id="investmentId"
          value={investmentId}
          onValueChange={setInvestmentId}
          options={options}
        />
      </Field>
      {paired && (
        <Field title="Destino" name="targetId">
          <FieldSelect
            id="targetId"
            value={targetId}
            onValueChange={setTargetId}
            options={options}
          />
        </Field>
      )}
      <div className="form-row">
        <Field title="Data" name="date">
          <Input
            id="date"
            name="date"
            type="date"
            required
            defaultValue={row?.date ?? ""}
          />
        </Field>
        <Field title="Valor (R$)" name="value">
          <MoneyInput
            id="value"
            name="value"
            required
            placeholder="0,00"
            defaultValue={row ? formatMoneyInput(row.value) : ""}
          />
        </Field>
      </div>
      <Field title="Observação" name="note">
        <Input
          id="note"
          name="note"
          maxLength={200}
          defaultValue={row?.note ?? ""}
        />
      </Field>
    </RecordDialog>
  );
}
