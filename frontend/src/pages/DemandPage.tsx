import React, { useCallback, useEffect, useState } from "react";
import { Info, TrendingUp } from "lucide-react";
import { Badge, Card, EmptyState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch } from "@/lib/api";

interface DemandItem {
  store_code: string;
  sku: string;
  name: string;
  current_stock: string;
  lead_time_days: number;
  avg_daily_demand: string | null;
  weekly_trend_pct: string | null;
  days_of_coverage: string | null;
  lead_time_demand: string | null;
  recommended_reorder_qty: string | null;
  stockout_risk: "high" | "medium" | "low" | "insufficient_data";
  data_sufficient: boolean;
  active_days: number;
}

export function DemandPage() {
  const { selectedStoreId } = useAuth();
  const { toast } = useToast();
  const [items, setItems] = useState<DemandItem[]>([]);
  const [methodology, setMethodology] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const q = selectedStoreId ? `?store_id=${selectedStoreId}` : "";
      const res = await apiFetch<{
        methodology: Record<string, string>;
        items: DemandItem[];
      }>(`/analytics/demand/${q}`);
      setItems(res.items);
      setMethodology(res.methodology);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error cargando análisis", "error");
    } finally {
      setLoading(false);
    }
  }, [selectedStoreId, toast]);

  useEffect(() => {
    load();
  }, [load]);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Análisis de demanda y reposición</h1>
        <p className="text-sm text-slate-500">
          Cálculo estadístico transparente basado en medias móviles de los últimos 30 días.
        </p>
      </div>

      <Card className="p-4 bg-slate-50/70">
        <div className="flex items-start gap-2.5 text-xs text-slate-600">
          <Info className="h-4 w-4 text-emerald-600 shrink-0 mt-0.5" />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {Object.entries(methodology).map(([k, v]) => (
              <div key={k}>
                <span className="font-semibold text-slate-800">{k}: </span>
                <span>{v}</span>
              </div>
            ))}
          </div>
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={TrendingUp}
              title="Sin datos suficientes"
              description="Se requieren al menos 3 días con ventas registradas para calcular recomendaciones."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Tienda</th>
                  <th className="px-4 py-2.5 font-medium">Producto</th>
                  <th className="px-4 py-2.5 font-medium text-right">Stock</th>
                  <th className="px-4 py-2.5 font-medium text-right">Prom. diario</th>
                  <th className="px-4 py-2.5 font-medium text-right">Tendencia 7d</th>
                  <th className="px-4 py-2.5 font-medium text-right">Cobertura</th>
                  <th className="px-4 py-2.5 font-medium text-right">Sugerido pedir</th>
                  <th className="px-4 py-2.5 font-medium">Riesgo</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((it, idx) => (
                  <tr key={idx} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs">{it.store_code}</td>
                    <td className="px-4 py-2.5">
                      <span className="font-mono text-xs text-slate-400 mr-1.5">{it.sku}</span>
                      <span className="font-medium">{it.name}</span>
                    </td>
                    <td className="px-4 py-2.5 text-right">{it.current_stock}</td>
                    <td className="px-4 py-2.5 text-right">
                      {it.avg_daily_demand ?? "Insuficiente"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {it.weekly_trend_pct !== null ? `${it.weekly_trend_pct}%` : "No disponible"}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {it.days_of_coverage !== null ? `${it.days_of_coverage} d` : "—"}
                    </td>
                    <td className="px-4 py-2.5 text-right font-semibold text-emerald-700">
                      {it.recommended_reorder_qty ?? "—"}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          it.stockout_risk === "high"
                            ? "danger"
                            : it.stockout_risk === "medium"
                            ? "warning"
                            : it.stockout_risk === "low"
                            ? "success"
                            : "neutral"
                        }
                      >
                        {it.stockout_risk === "high"
                          ? "Alto"
                          : it.stockout_risk === "medium"
                          ? "Medio"
                          : it.stockout_risk === "low"
                          ? "Bajo"
                          : "Datos insuf."}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
