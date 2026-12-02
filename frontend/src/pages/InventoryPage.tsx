import React, { useCallback, useEffect, useState } from "react";
import { Boxes, Download, PackagePlus, SlidersHorizontal } from "lucide-react";
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch, getExportUrl } from "@/lib/api";
import { formatUSD } from "@/lib/format";

interface StockRow {
  id: number;
  store: number;
  store_code: string;
  product: number;
  product_sku: string;
  product_name: string;
  category_name: string;
  unit: string;
  quantity: string;
  min_stock: string | null;
  cost_price: string;
  inventory_value: string;
  status: "ok" | "low_stock" | "out_of_stock";
}

export function InventoryPage() {
  const { selectedStoreId, stores } = useAuth();
  const { toast } = useToast();
  const [rows, setRows] = useState<StockRow[]>([]);
  const [catalogProducts, setCatalogProducts] = useState<{ id: number; sku: string; name: string }[]>([]);
  const [loading, setLoading] = useState(true);
  const [modal, setModal] = useState<"purchase" | "adjustment" | null>(null);

  const defaultStore =
    selectedStoreId && selectedStoreId !== "all"
      ? selectedStoreId
      : stores[0]
      ? String(stores[0].id)
      : "";

  const [formStore, setFormStore] = useState(defaultStore);
  const [formProduct, setFormProduct] = useState("");
  const [formQty, setFormQty] = useState("");
  const [formCost, setFormCost] = useState("");
  const [formType, setFormType] = useState<"adjustment_in" | "adjustment_out" | "loss">("adjustment_in");
  const [formReason, setFormReason] = useState("");

  const loadStock = useCallback(async () => {
    setLoading(true);
    try {
      const q = selectedStoreId ? `?store_id=${selectedStoreId}` : "";
      const [data, prodList] = await Promise.all([
        apiFetch<StockRow[]>(`/inventory/stock/${q}`),
        apiFetch<{ id: number; sku: string; name: string }[]>("/products/?active=true"),
      ]);
      setRows(data);
      setCatalogProducts(prodList);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error cargando inventario", "error");
    } finally {
      setLoading(false);
    }
  }, [selectedStoreId, toast]);

  useEffect(() => {
    loadStock();
  }, [loadStock]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (modal === "purchase") {
        await apiFetch("/inventory/purchases/", {
          method: "POST",
          body: JSON.stringify({
            store_id: Number(formStore || defaultStore),
            product_id: Number(formProduct),
            quantity: formQty,
            unit_cost: formCost || undefined,
            reason: formReason || "Compra a proveedor",
          }),
        });
        toast("Compra registrada en inventario");
      } else {
        await apiFetch("/inventory/adjustments/", {
          method: "POST",
          body: JSON.stringify({
            store_id: Number(formStore || defaultStore),
            product_id: Number(formProduct),
            movement_type: formType,
            quantity: formQty,
            reason: formReason,
          }),
        });
        toast("Ajuste registrado con auditoría");
      }
      setModal(null);
      setFormQty("");
      setFormReason("");
      loadStock();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error procesando movimiento", "error");
    }
  };

  const uniqueProducts = catalogProducts;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Inventario</h1>
          <p className="text-sm text-slate-500">
            Existencias independientes por tienda, compras, ajustes y bajas auditables.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              setFormStore(defaultStore);
              setFormProduct(uniqueProducts[0]?.id ? String(uniqueProducts[0].id) : "");
              setModal("adjustment");
            }}
          >
            <SlidersHorizontal className="h-4 w-4" /> Ajuste / Baja
          </Button>
          <Button
            onClick={() => {
              setFormStore(defaultStore);
              setFormProduct(uniqueProducts[0]?.id ? String(uniqueProducts[0].id) : "");
              setModal("purchase");
            }}
          >
            <PackagePlus className="h-4 w-4" /> Registrar compra
          </Button>
          <a href={getExportUrl(`/inventory/export/?store_id=${selectedStoreId || "all"}`)}>
            <Button variant="outline">
              <Download className="h-4 w-4" /> Excel
            </Button>
          </a>
        </div>
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : rows.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Boxes}
              title="Sin existencias"
              description="No hay registros de inventario para la tienda seleccionada."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Tienda</th>
                  <th className="px-4 py-2.5 font-medium">SKU</th>
                  <th className="px-4 py-2.5 font-medium">Producto</th>
                  <th className="px-4 py-2.5 font-medium text-right">Stock actual</th>
                  <th className="px-4 py-2.5 font-medium text-right">Mínimo</th>
                  <th className="px-4 py-2.5 font-medium text-right">Valorizado</th>
                  <th className="px-4 py-2.5 font-medium">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs">{r.store_code}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{r.product_sku}</td>
                    <td className="px-4 py-2.5 font-medium">{r.product_name}</td>
                    <td className="px-4 py-2.5 text-right font-semibold">{r.quantity}</td>
                    <td className="px-4 py-2.5 text-right text-slate-500">{r.min_stock ?? "—"}</td>
                    <td className="px-4 py-2.5 text-right">{formatUSD(r.inventory_value)}</td>
                    <td className="px-4 py-2.5">
                      <Badge
                        variant={
                          r.status === "ok"
                            ? "success"
                            : r.status === "low_stock"
                            ? "warning"
                            : "danger"
                        }
                      >
                        {r.status === "ok"
                          ? "OK"
                          : r.status === "low_stock"
                          ? "Stock bajo"
                          : "Agotado"}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <Card className="w-full max-w-md p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-4">
              {modal === "purchase" ? "Registrar compra" : "Registrar ajuste o baja"}
            </h3>
            <form onSubmit={handleSubmit} className="space-y-3">
              <div>
                <label className="text-xs font-medium text-slate-700">Tienda</label>
                <select
                  value={formStore}
                  onChange={(e) => setFormStore(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  {stores.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.code} · {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Producto</label>
                <select
                  value={formProduct}
                  onChange={(e) => setFormProduct(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                >
                  {uniqueProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.sku} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
              {modal === "adjustment" && (
                <div>
                  <label className="text-xs font-medium text-slate-700">Tipo</label>
                  <select
                    value={formType}
                    onChange={(e) =>
                      setFormType(e.target.value as "adjustment_in" | "adjustment_out" | "loss")
                    }
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  >
                    <option value="adjustment_in">Ajuste positivo (+)</option>
                    <option value="adjustment_out">Ajuste negativo (-)</option>
                    <option value="loss">Baja por daño o vencimiento (-)</option>
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-medium text-slate-700">Cantidad</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0.01"
                    required
                    value={formQty}
                    onChange={(e) => setFormQty(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                {modal === "purchase" && (
                  <div>
                    <label className="text-xs font-medium text-slate-700">Costo unit. (USD)</label>
                    <input
                      type="number"
                      step="0.0001"
                      min="0"
                      value={formCost}
                      onChange={(e) => setFormCost(e.target.value)}
                      placeholder="Actual"
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                    />
                  </div>
                )}
              </div>
              <div>
                <label className="text-xs font-medium text-slate-700">Motivo / Referencia</label>
                <input
                  required={modal === "adjustment"}
                  value={formReason}
                  onChange={(e) => setFormReason(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setModal(null)}>
                  Cancelar
                </Button>
                <Button type="submit">Guardar</Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
