import React, { useCallback, useEffect, useState } from "react";
import { Download, Eye, History, RotateCcw, Search, XCircle } from "lucide-react";
import { Badge, Button, Card, ConfirmModal, EmptyState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch, getExportUrl } from "@/lib/api";
import { formatDateTimeEC, formatUSD } from "@/lib/format";
import { Sale } from "@/types";

export function SalesHistoryPage() {
  const { selectedStoreId, user } = useAuth();
  const { toast } = useToast();

  const [sales, setSales] = useState<Sale[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [source, setSource] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [page, setPage] = useState(1);
  const [count, setCount] = useState(0);

  const [selectedSale, setSelectedSale] = useState<Sale | null>(null);
  const [actionModal, setActionModal] = useState<{
    sale: Sale;
    type: "void" | "return";
  } | null>(null);
  const [reason, setReason] = useState("");

  const buildQuery = useCallback(() => {
    const params = new URLSearchParams();
    if (selectedStoreId) params.set("store_id", selectedStoreId);
    if (search.trim()) params.set("search", search.trim());
    if (source) params.set("source", source);
    if (paymentMethod) params.set("payment_method", paymentMethod);
    if (dateFrom) params.set("date_from", dateFrom);
    if (dateTo) params.set("date_to", dateTo);
    params.set("page", String(page));
    return params.toString();
  }, [selectedStoreId, search, source, paymentMethod, dateFrom, dateTo, page]);

  const loadSales = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiFetch<{ count: number; results: Sale[] }>(
        `/sales/?${buildQuery()}`
      );
      setSales(data.results || []);
      setCount(data.count || 0);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error cargando ventas", "error");
    } finally {
      setLoading(false);
    }
  }, [buildQuery, toast]);

  useEffect(() => {
    loadSales();
  }, [loadSales]);

  const handleVoidOrReturn = async () => {
    if (!actionModal || !reason.trim()) {
      toast("Debes indicar un motivo obligatorio", "error");
      return;
    }
    try {
      await apiFetch(`/sales/${actionModal.sale.id}/${actionModal.type}/`, {
        method: "POST",
        body: JSON.stringify({ reason }),
      });
      toast(
        actionModal.type === "void"
          ? "Venta anulada y stock restaurado"
          : "Devolución registrada y stock restaurado"
      );
      setActionModal(null);
      setReason("");
      loadSales();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error procesando solicitud", "error");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Historial de ventas</h1>
          <p className="text-sm text-slate-500">
            Diferencia tickets generados en el POS de registros históricos importados.
          </p>
        </div>
        {!user?.is_cashier && (
          <a href={getExportUrl(`/sales/export/?${buildQuery()}`)}>
            <Button variant="outline">
              <Download className="h-4 w-4" /> Exportar Excel
            </Button>
          </a>
        )}
      </div>

      <Card className="p-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div className="relative">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              placeholder="Ticket o producto..."
              value={search}
              onChange={(e) => {
                setPage(1);
                setSearch(e.target.value);
              }}
              className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm"
            />
          </div>
          <select
            value={source}
            onChange={(e) => {
              setPage(1);
              setSource(e.target.value);
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="">Todos los orígenes</option>
            <option value="pos">Ticket POS</option>
            <option value="excel_import">Histórico Excel</option>
          </select>
          <select
            value={paymentMethod}
            onChange={(e) => {
              setPage(1);
              setPaymentMethod(e.target.value);
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          >
            <option value="">Todos los métodos</option>
            <option value="cash">Efectivo</option>
            <option value="card">Tarjeta</option>
            <option value="transfer">Transferencia</option>
            <option value="historical">Histórico</option>
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => {
              setPage(1);
              setDateFrom(e.target.value);
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => {
              setPage(1);
              setDateTo(e.target.value);
            }}
            className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
          />
        </div>
      </Card>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : sales.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={History}
              title="Sin transacciones"
              description="No se encontraron ventas con los filtros aplicados."
            />
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="bg-slate-50 text-xs text-slate-500">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Comprobante</th>
                    <th className="px-4 py-2.5 font-medium">Origen</th>
                    <th className="px-4 py-2.5 font-medium">Tienda</th>
                    <th className="px-4 py-2.5 font-medium">Fecha</th>
                    <th className="px-4 py-2.5 font-medium">Método</th>
                    <th className="px-4 py-2.5 font-medium">Estado</th>
                    <th className="px-4 py-2.5 font-medium text-right">Total</th>
                    <th className="px-4 py-2.5 font-medium text-right">Acciones</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sales.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50">
                      <td className="px-4 py-2.5 font-mono text-xs">{s.ticket_number}</td>
                      <td className="px-4 py-2.5">
                        <Badge variant={s.source === "pos" ? "success" : "neutral"}>
                          {s.source_display}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5">{s.store_code}</td>
                      <td className="px-4 py-2.5 text-xs text-slate-500">
                        {formatDateTimeEC(s.sold_at)}
                      </td>
                      <td className="px-4 py-2.5 text-xs">{s.payment_method_display}</td>
                      <td className="px-4 py-2.5">
                        <Badge
                          variant={
                            s.status === "completed"
                              ? "success"
                              : s.status === "voided"
                              ? "danger"
                              : "warning"
                          }
                        >
                          {s.status_display}
                        </Badge>
                      </td>
                      <td className="px-4 py-2.5 text-right font-semibold">
                        {formatUSD(s.total)}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setSelectedSale(s)}
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </Button>
                          {!user?.is_cashier &&
                            s.source === "pos" &&
                            s.status === "completed" && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setActionModal({ sale: s, type: "return" })}
                                  title="Devolución"
                                >
                                  <RotateCcw className="h-3.5 w-3.5 text-amber-600" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  onClick={() => setActionModal({ sale: s, type: "void" })}
                                  title="Anular"
                                >
                                  <XCircle className="h-3.5 w-3.5 text-red-600" />
                                </Button>
                              </>
                            )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-xs text-slate-500">
              <span>Total: {count} registros</span>
              <div className="flex gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Anterior
                </Button>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page * 25 >= count}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Siguiente
                </Button>
              </div>
            </div>
          </>
        )}
      </Card>

      {selectedSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <Card className="w-full max-w-md p-5">
            <h3 className="text-base font-semibold text-slate-900">
              Detalle · {selectedSale.ticket_number}
            </h3>
            <p className="text-xs text-slate-500">
              {selectedSale.store_name} · {formatDateTimeEC(selectedSale.sold_at)}
            </p>
            <div className="my-4 divide-y divide-slate-100 text-sm">
              {selectedSale.items.map((it) => (
                <div key={it.id} className="flex justify-between py-2">
                  <span>
                    {it.quantity} × {it.product_name}
                  </span>
                  <span className="font-medium">{formatUSD(it.line_total)}</span>
                </div>
              ))}
            </div>
            <div className="border-t border-slate-200 pt-3 flex justify-between font-bold text-sm">
              <span>Total</span>
              <span>{formatUSD(selectedSale.total)}</span>
            </div>
            {selectedSale.void_reason && (
              <p className="mt-2 text-xs text-red-600">
                Motivo: {selectedSale.void_reason}
              </p>
            )}
            <div className="mt-4 flex justify-end">
              <Button onClick={() => setSelectedSale(null)}>Cerrar</Button>
            </div>
          </Card>
        </div>
      )}

      <ConfirmModal
        open={Boolean(actionModal)}
        title={
          actionModal?.type === "void"
            ? "Anular venta POS"
            : "Registrar devolución de venta"
        }
        description="Esta operación restaurará el inventario y quedará registrada en auditoría."
        confirmLabel="Confirmar"
        onCancel={() => {
          setActionModal(null);
          setReason("");
        }}
        onConfirm={handleVoidOrReturn}
      >
        <input
          type="text"
          required
          placeholder="Motivo obligatorio..."
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
        />
      </ConfirmModal>
    </div>
  );
}
