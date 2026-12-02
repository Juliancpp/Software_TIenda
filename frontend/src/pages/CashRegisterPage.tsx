import React, { useCallback, useEffect, useState } from "react";
import { ArrowDownCircle, ArrowUpCircle, Lock, Printer, Unlock, Wallet } from "lucide-react";
import { Badge, Button, Card, ConfirmModal, EmptyState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch } from "@/lib/api";
import { formatDateTimeEC, formatUSD } from "@/lib/format";
import { CashRegisterSession } from "@/types";

export function CashRegisterPage() {
  const { selectedStoreId, stores } = useAuth();
  const { toast } = useToast();
  const activeStoreId =
    selectedStoreId && selectedStoreId !== "all"
      ? selectedStoreId
      : stores[0]
      ? String(stores[0].id)
      : "";

  const [openSession, setOpenSession] = useState<CashRegisterSession | null>(null);
  const [sessions, setSessions] = useState<CashRegisterSession[]>([]);
  const [loading, setLoading] = useState(true);

  const [openingAmount, setOpeningAmount] = useState("0.00");
  const [openingNotes, setOpeningNotes] = useState("");
  const [movType, setMovType] = useState<"cash_in" | "cash_out">("cash_in");
  const [movAmount, setMovAmount] = useState("");
  const [movReason, setMovReason] = useState("");
  const [countedCash, setCountedCash] = useState("");
  const [closingNotes, setClosingNotes] = useState("");
  const [closeModalOpen, setCloseModalOpen] = useState(false);

  const loadData = useCallback(async () => {
    if (!activeStoreId) return;
    setLoading(true);
    try {
      const [curr, list] = await Promise.all([
        apiFetch<{ open_session: CashRegisterSession | null }>(
          `/cash-register/current/?store_id=${activeStoreId}`
        ),
        apiFetch<{ results: CashRegisterSession[] }>(
          `/cash-register/sessions/?store_id=${activeStoreId}`
        ),
      ]);
      setOpenSession(curr.open_session);
      setSessions(list.results || []);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error cargando caja", "error");
    } finally {
      setLoading(false);
    }
  }, [activeStoreId, toast]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleOpen = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch("/cash-register/open/", {
        method: "POST",
        body: JSON.stringify({
          store_id: Number(activeStoreId),
          opening_amount: openingAmount,
          opening_notes: openingNotes,
        }),
      });
      toast("Caja abierta correctamente");
      setOpeningNotes("");
      loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error al abrir caja", "error");
    }
  };

  const handleMovement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!openSession) return;
    try {
      await apiFetch(`/cash-register/sessions/${openSession.id}/movements/`, {
        method: "POST",
        body: JSON.stringify({
          movement_type: movType,
          amount: movAmount,
          reason: movReason,
        }),
      });
      toast("Movimiento registrado");
      setMovAmount("");
      setMovReason("");
      loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error registrando movimiento", "error");
    }
  };

  const handleClose = async () => {
    if (!openSession) return;
    try {
      await apiFetch(`/cash-register/sessions/${openSession.id}/close/`, {
        method: "POST",
        body: JSON.stringify({
          counted_cash: countedCash,
          closing_notes: closingNotes,
        }),
      });
      toast("Caja cerrada correctamente");
      setCloseModalOpen(false);
      setCountedCash("");
      setClosingNotes("");
      loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error al cerrar caja", "error");
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-44" />
        <Skeleton className="h-64" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Gestión de caja</h1>
          <p className="text-sm text-slate-500">
            Control de apertura, movimientos de efectivo y arqueo de cierre.
          </p>
        </div>
        {openSession && (
          <Button variant="outline" onClick={() => window.print()} className="no-print">
            <Printer className="h-4 w-4" /> Imprimir resumen
          </Button>
        )}
      </div>

      {!openSession ? (
        <Card className="p-6 max-w-lg">
          <div className="flex items-center gap-2 mb-4">
            <Unlock className="h-5 w-5 text-emerald-600" />
            <h2 className="text-base font-semibold text-slate-900">Abrir nueva sesión de caja</h2>
          </div>
          <form onSubmit={handleOpen} className="space-y-4">
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Monto inicial en efectivo (USD)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                required
                value={openingAmount}
                onChange={(e) => setOpeningAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-700 mb-1">
                Observaciones (opcional)
              </label>
              <input
                type="text"
                value={openingNotes}
                onChange={(e) => setOpeningNotes(e.target.value)}
                placeholder="Fondo de caja inicial..."
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <Button type="submit">Abrir caja</Button>
          </form>
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
          <Card className="lg:col-span-2 p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-base font-semibold text-slate-900">
                    Caja #{openSession.id} · {openSession.store_code}
                  </h2>
                  <Badge variant="success">Abierta</Badge>
                </div>
                <p className="text-xs text-slate-500">
                  Abierta por {openSession.opened_by_name} el{" "}
                  {formatDateTimeEC(openSession.opened_at)}
                </p>
              </div>
              <Button variant="danger" onClick={() => setCloseModalOpen(true)}>
                <Lock className="h-4 w-4" /> Cerrar caja
              </Button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {[
                { label: "Monto inicial", value: formatUSD(openSession.summary.opening_amount) },
                { label: "Ventas efectivo", value: formatUSD(openSession.summary.cash_sales_total) },
                { label: "Ventas tarjeta", value: formatUSD(openSession.summary.card_sales_total) },
                { label: "Transferencias", value: formatUSD(openSession.summary.transfer_sales_total) },
                { label: "Ingresos extra", value: formatUSD(openSession.summary.cash_in_total) },
                { label: "Retiros", value: formatUSD(openSession.summary.cash_out_total) },
                { label: "Total vendido", value: formatUSD(openSession.summary.total_sales) },
                {
                  label: "Efectivo esperado",
                  value: formatUSD(openSession.summary.expected_cash),
                  highlight: true,
                },
              ].map((kpi) => (
                <div
                  key={kpi.label}
                  className={`rounded-lg border p-3 ${
                    kpi.highlight
                      ? "border-emerald-200 bg-emerald-50"
                      : "border-slate-200 bg-slate-50"
                  }`}
                >
                  <p className="text-[11px] text-slate-500">{kpi.label}</p>
                  <p className="mt-1 text-base font-semibold text-slate-900">{kpi.value}</p>
                </div>
              ))}
            </div>

            {openSession.movements.length > 0 && (
              <div>
                <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Movimientos de efectivo del turno
                </h3>
                <div className="divide-y divide-slate-100 text-sm">
                  {openSession.movements.map((m) => (
                    <div key={m.id} className="flex items-center justify-between py-2">
                      <div className="flex items-center gap-2">
                        {m.movement_type === "cash_in" ? (
                          <ArrowUpCircle className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <ArrowDownCircle className="h-4 w-4 text-red-500" />
                        )}
                        <div>
                          <p className="font-medium text-slate-800">{m.reason}</p>
                          <p className="text-xs text-slate-400">
                            {m.created_by_name} · {formatDateTimeEC(m.created_at)}
                          </p>
                        </div>
                      </div>
                      <span className="font-semibold">
                        {m.movement_type === "cash_in" ? "+" : "-"}
                        {formatUSD(m.amount)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </Card>

          <Card className="p-5">
            <h3 className="text-sm font-semibold text-slate-900 mb-3">
              Registrar ingreso o retiro
            </h3>
            <form onSubmit={handleMovement} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setMovType("cash_in")}
                  className={`rounded-lg border py-2 text-xs font-medium ${
                    movType === "cash_in"
                      ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                      : "border-slate-200 text-slate-600"
                  }`}
                >
                  Ingreso (+)
                </button>
                <button
                  type="button"
                  onClick={() => setMovType("cash_out")}
                  className={`rounded-lg border py-2 text-xs font-medium ${
                    movType === "cash_out"
                      ? "border-red-600 bg-red-50 text-red-700"
                      : "border-slate-200 text-slate-600"
                  }`}
                >
                  Retiro (-)
                </button>
              </div>
              <input
                type="number"
                step="0.01"
                min="0.01"
                required
                placeholder="Monto (USD)"
                value={movAmount}
                onChange={(e) => setMovAmount(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                type="text"
                required
                placeholder="Motivo autorizado..."
                value={movReason}
                onChange={(e) => setMovReason(e.target.value)}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <Button type="submit" className="w-full">
                Registrar movimiento
              </Button>
            </form>
          </Card>
        </div>
      )}

      {/* Historial de cierres */}
      <Card className="overflow-hidden">
        <div className="border-b border-slate-200 px-5 py-3.5">
          <h3 className="text-sm font-semibold text-slate-900">Historial de sesiones de caja</h3>
        </div>
        {sessions.length === 0 ? (
          <div className="p-6">
            <EmptyState
              icon={Wallet}
              title="Sin sesiones registradas"
              description="Aquí aparecerán las aperturas y cierres de caja de esta tienda."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Sesión</th>
                  <th className="px-4 py-2.5 font-medium">Responsable</th>
                  <th className="px-4 py-2.5 font-medium">Apertura</th>
                  <th className="px-4 py-2.5 font-medium">Cierre</th>
                  <th className="px-4 py-2.5 font-medium">Esperado</th>
                  <th className="px-4 py-2.5 font-medium">Contado</th>
                  <th className="px-4 py-2.5 font-medium">Diferencia</th>
                  <th className="px-4 py-2.5 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sessions.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs">#{s.id}</td>
                    <td className="px-4 py-2.5">{s.opened_by_name}</td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">
                      {formatDateTimeEC(s.opened_at)}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-500">
                      {formatDateTimeEC(s.closed_at)}
                    </td>
                    <td className="px-4 py-2.5">{formatUSD(s.expected_cash ?? s.summary.expected_cash)}</td>
                    <td className="px-4 py-2.5">{formatUSD(s.counted_cash)}</td>
                    <td className="px-4 py-2.5 font-medium">
                      {s.difference !== null ? (
                        <span
                          className={
                            parseFloat(s.difference) < 0
                              ? "text-red-600"
                              : parseFloat(s.difference) > 0
                              ? "text-amber-600"
                              : "text-emerald-600"
                          }
                        >
                          {formatUSD(s.difference)}
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={s.status === "open" ? "success" : "neutral"}>
                        {s.status === "open" ? "Abierta" : "Cerrada"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <ConfirmModal
        open={closeModalOpen}
        title="Confirmar cierre de caja"
        description="El cierre es definitivo y no podrá editarse posteriormente."
        confirmLabel="Confirmar cierre"
        onCancel={() => setCloseModalOpen(false)}
        onConfirm={handleClose}
      >
        <div className="space-y-3">
          <div className="rounded-lg bg-slate-50 p-3 text-xs flex justify-between">
            <span className="text-slate-600">Efectivo físico esperado:</span>
            <span className="font-semibold text-slate-900">
              {openSession ? formatUSD(openSession.summary.expected_cash) : "$0.00"}
            </span>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Efectivo contado en caja (USD)
            </label>
            <input
              type="number"
              step="0.01"
              min="0"
              required
              value={countedCash}
              onChange={(e) => setCountedCash(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          {openSession && countedCash !== "" && (
            <div className="rounded-lg bg-slate-50 p-3 text-xs flex justify-between">
              <span className="text-slate-600">Diferencia calculada:</span>
              <span className="font-semibold">
                {formatUSD(
                  parseFloat(countedCash) - parseFloat(openSession.summary.expected_cash)
                )}
              </span>
            </div>
          )}
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1">
              Observaciones de cierre
            </label>
            <input
              type="text"
              value={closingNotes}
              onChange={(e) => setClosingNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
        </div>
      </ConfirmModal>
    </div>
  );
}
