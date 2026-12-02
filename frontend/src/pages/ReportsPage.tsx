import React, { useCallback, useEffect, useState } from "react";
import { Download, FileSpreadsheet } from "lucide-react";
import { Badge, Button, Card, Skeleton } from "@/components/ui/Primitives";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch, getExportUrl } from "@/lib/api";
import { formatDateTimeEC } from "@/lib/format";

interface AuditEntry {
  id: number;
  username: string;
  store_code: string;
  action_display: string;
  entity_type: string;
  description: string;
  created_at: string;
}

export function ReportsPage() {
  const { selectedStoreId } = useAuth();
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const loadLogs = useCallback(async () => {
    setLoading(true);
    try {
      const q = selectedStoreId ? `?store_id=${selectedStoreId}` : "";
      const res = await apiFetch<{ results: AuditEntry[] }>(`/audit/logs/${q}`);
      setLogs(res.results || []);
    } finally {
      setLoading(false);
    }
  }, [selectedStoreId]);

  useEffect(() => {
    loadLogs();
  }, [loadLogs]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Reportes y auditoría</h1>
        <p className="text-sm text-slate-500">
          Exportaciones reales a Excel y trazabilidad de operaciones sensibles.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <Card className="p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="h-6 w-6 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Reporte de ventas</p>
              <p className="text-xs text-slate-500">Tickets POS e históricos en .xlsx</p>
            </div>
          </div>
          <a href={getExportUrl(`/sales/export/?store_id=${selectedStoreId || "all"}`)}>
            <Button variant="outline" size="sm">
              <Download className="h-4 w-4" /> Descargar
            </Button>
          </a>
        </Card>

        <Card className="p-5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <FileSpreadsheet className="h-6 w-6 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-slate-900">Reporte de inventario</p>
              <p className="text-xs text-slate-500">Stock actual y valorización en .xlsx</p>
            </div>
          </div>
          <a href={getExportUrl(`/inventory/export/?store_id=${selectedStoreId || "all"}`)}>
            <Button variant="outline" size="sm">
              <Download className="h-4 w-4" /> Descargar
            </Button>
          </a>
        </Card>
      </div>

      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">Bitácora de auditoría</h3>
        </div>
        {loading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-9" />
            ))}
          </div>
        ) : (
          <div className="divide-y divide-slate-100 text-sm">
            {logs.map((l) => (
              <div key={l.id} className="px-5 py-3 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2">
                    <Badge variant="neutral">{l.action_display}</Badge>
                    <span className="font-medium text-slate-800">{l.description}</span>
                  </div>
                  <p className="text-xs text-slate-400 mt-0.5">
                    {l.username} {l.store_code ? `· ${l.store_code}` : ""} ·{" "}
                    {formatDateTimeEC(l.created_at)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
