import React, { useCallback, useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Info } from "lucide-react";
import { Card, EmptyState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch } from "@/lib/api";
import { formatUSD } from "@/lib/format";

interface DashboardData {
  date_from: string;
  date_to: string;
  kpis: {
    revenue: string;
    cogs: string;
    gross_profit: string;
    gross_margin_pct: string | null;
    units_sold: string;
    real_transactions_count: number;
    historical_records_count: number;
    average_ticket: string | null;
    active_products_count: number;
    available_products_count: number;
    out_of_stock_count: number;
    low_stock_count: number;
    inventory_value: string;
    cash_differences_total: string;
  };
  charts: {
    daily_series: {
      date: string;
      revenue: number;
      cogs: number;
      gross_profit: number;
      purchases: number;
    }[];
    weekly_series: { week: string; revenue: number }[];
    sales_by_category: { category: string; revenue: number; units: number }[];
    top_products: { sku: string; name: string; units: number; revenue: number; gross_profit: number }[];
    bottom_products: { sku: string; name: string; units: number; revenue: number }[];
    most_profitable_products: { sku: string; name: string; gross_profit: number }[];
    store_comparison: { store_code: string; store_name: string; revenue: number; transactions: number }[];
    payment_methods: { method: string; label: string; total: number; count: number }[];
  };
}

export function DashboardPage() {
  const { selectedStoreId } = useAuth();
  const { toast } = useToast();
  const [preset, setPreset] = useState("auto");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (selectedStoreId) params.set("store_id", selectedStoreId);
      params.set("preset", preset);
      if (preset === "custom" && dateFrom && dateTo) {
        params.set("date_from", dateFrom);
        params.set("date_to", dateTo);
      }
      const res = await apiFetch<DashboardData>(
        `/analytics/dashboard/?${params.toString()}`
      );
      setData(res);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error cargando analítica", "error");
    } finally {
      setLoading(false);
    }
  }, [selectedStoreId, preset, dateFrom, dateTo, toast]);

  useEffect(() => {
    if (preset === "custom" && (!dateFrom || !dateTo)) return;
    loadDashboard();
  }, [loadDashboard, preset, dateFrom, dateTo]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">
            Dashboard comercial
          </h1>
          <p className="text-sm text-slate-500">
            {data
              ? `Período analizado: ${data.date_from} al ${data.date_to}`
              : "Indicadores reales en USD"}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={preset}
            onChange={(e) => setPreset(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm"
          >
            <option value="auto">Último período con ventas</option>
            <option value="today">Hoy</option>
            <option value="last_7_days">Últimos 7 días</option>
            <option value="last_30_days">Últimos 30 días</option>
            <option value="current_month">Mes actual</option>
            <option value="previous_month">Mes anterior</option>
            <option value="custom">Rango personalizado</option>
          </select>
          {preset === "custom" && (
            <>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm"
              />
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm"
              />
            </>
          )}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <Skeleton key={i} className="h-24" />
          ))}
        </div>
      ) : !data ? (
        <EmptyState
          icon={BarChart3}
          title="Sin datos disponibles"
          description="No se pudieron cargar los indicadores del período seleccionado."
        />
      ) : (
        <>
          {/* KPIs principales */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3.5">
            {[
              {
                label: "Ingresos totales",
                value: formatUSD(data.kpis.revenue),
                sub: `${data.kpis.real_transactions_count} tickets POS · ${data.kpis.historical_records_count} reg. hist.`,
              },
              {
                label: "Ganancia bruta",
                value: formatUSD(data.kpis.gross_profit),
                sub: `Costo vendido: ${formatUSD(data.kpis.cogs)}`,
                accent: true,
              },
              {
                label: "Margen de ganancia",
                value:
                  data.kpis.gross_margin_pct !== null
                    ? `${data.kpis.gross_margin_pct}%`
                    : "No disponible",
                sub: "Ganancia bruta / Ingresos",
              },
              {
                label: "Unidades vendidas",
                value: data.kpis.units_sold,
                sub:
                  data.kpis.average_ticket !== null
                    ? `Ticket prom. POS: ${formatUSD(data.kpis.average_ticket)}`
                    : "Ticket prom.: No disponible",
              },
              {
                label: "Productos disponibles",
                value: String(data.kpis.available_products_count),
                sub: `${data.kpis.active_products_count} activos en catálogo`,
              },
              {
                label: "Productos agotados",
                value: String(data.kpis.out_of_stock_count),
                sub: `${data.kpis.low_stock_count} con stock bajo`,
              },
              {
                label: "Valor del inventario",
                value: formatUSD(data.kpis.inventory_value),
                sub: "Calculado a costo de adquisición",
              },
              {
                label: "Diferencias de caja",
                value: formatUSD(data.kpis.cash_differences_total),
                sub: "Arqueos cerrados del período",
              },
            ].map((k) => (
              <Card key={k.label} className="p-4">
                <p className="text-xs font-medium text-slate-500">{k.label}</p>
                <p
                  className={`mt-1 text-xl font-semibold ${
                    k.accent ? "text-emerald-700" : "text-slate-900"
                  }`}
                >
                  {k.value}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">{k.sub}</p>
              </Card>
            ))}
          </div>

          {/* Nota metodológica */}
          <div className="flex items-start gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600">
            <Info className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
            <span>
              Las ventas del POS conservan el costo unitario exacto del momento de la venta.
              En registros históricos del Excel con venta por unidad sobre cajas (ej. huevos),
              el costo unitario corresponde a la proporción estimada por unidad.
            </span>
          </div>

          {/* Gráficos principales */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card className="p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Evolución de ventas durante el período
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Tendencia diaria de ingresos totales y ganancia bruta.
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.charts.daily_series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: number) => formatUSD(v)} />
                    <Legend />
                    <Line
                      type="monotone"
                      dataKey="revenue"
                      name="Ingresos ($)"
                      stroke="#0f172a"
                      strokeWidth={2}
                      dot={false}
                    />
                    <Line
                      type="monotone"
                      dataKey="gross_profit"
                      name="Ganancia bruta ($)"
                      stroke="#10b981"
                      strokeWidth={2}
                      dot={false}
                    />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Evolución semanal de ingresos
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Ingresos agrupados por semana calendario.
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.weekly_series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="week" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: number) => formatUSD(v)} />
                    <Bar
                      dataKey="revenue"
                      name="Ingresos semanales ($)"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Ingresos frente a costos
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Comparación diaria entre ventas netas y costo de lo vendido.
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.daily_series}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: number) => formatUSD(v)} />
                    <Legend />
                    <Bar dataKey="revenue" name="Ingresos ($)" fill="#0f172a" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="cogs" name="Costos ($)" fill="#94a3b8" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Ventas por categoría
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                ¿Qué categorías generan mayores ingresos?
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.sales_by_category}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: number) => formatUSD(v)} />
                    <Bar
                      dataKey="revenue"
                      name="Ingresos ($)"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Comparación entre tiendas
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                ¿Qué sucursal tiene mejores resultados en el período?
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.store_comparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis dataKey="store_code" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: number) => formatUSD(v)} />
                    <Bar
                      dataKey="revenue"
                      name="Ingresos ($)"
                      fill="#0f172a"
                      radius={[6, 6, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Productos más rentables
              </h3>
              <p className="text-xs text-slate-500 mb-4">
                Top 5 por ganancia bruta generada (USD).
              </p>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.most_profitable_products} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                    <XAxis type="number" tick={{ fontSize: 11 }} />
                    <YAxis dataKey="name" type="category" width={120} tick={{ fontSize: 11 }} />
                    <Tooltip formatter={(v: number) => formatUSD(v)} />
                    <Bar
                      dataKey="gross_profit"
                      name="Ganancia bruta ($)"
                      fill="#10b981"
                      radius={[0, 6, 6, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Rankings: más vendidos y menos vendidos */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <Card className="p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-1">
                Productos más vendidos
              </h3>
              <p className="text-xs text-slate-500 mb-3">
                Mayor rotación por unidades vendidas.
              </p>
              <div className="divide-y divide-slate-100 text-sm">
                {data.charts.top_products.map((p) => (
                  <div key={p.sku} className="flex justify-between py-2">
                    <span>
                      <span className="font-mono text-xs text-slate-400 mr-2">
                        {p.sku}
                      </span>
                      {p.name}
                    </span>
                    <span className="font-semibold">
                      {p.units} u. · {formatUSD(p.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>

            <Card className="p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-1">
                Productos menos vendidos
              </h3>
              <p className="text-xs text-slate-500 mb-3">
                Menor rotación en el período seleccionado.
              </p>
              <div className="divide-y divide-slate-100 text-sm">
                {data.charts.bottom_products.map((p) => (
                  <div key={p.sku} className="flex justify-between py-2">
                    <span>
                      <span className="font-mono text-xs text-slate-400 mr-2">
                        {p.sku}
                      </span>
                      {p.name}
                    </span>
                    <span className="font-medium text-slate-600">
                      {p.units} u. · {formatUSD(p.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
