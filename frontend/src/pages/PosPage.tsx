import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Banknote,
  CreditCard,
  Landmark,
  Minus,
  Package,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Star,
  Trash2,
  Wallet,
} from "lucide-react";
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch } from "@/lib/api";
import { formatDateTimeEC, formatUSD } from "@/lib/format";
import { CashRegisterSession, PosCatalogItem, Sale } from "@/types";

interface CartLine {
  product: PosCatalogItem;
  quantity: number;
}

export function PosPage() {
  const { selectedStoreId, stores, brand, user } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const activeStoreId =
    selectedStoreId && selectedStoreId !== "all"
      ? selectedStoreId
      : stores[0]
      ? String(stores[0].id)
      : "";

  const [catalog, setCatalog] = useState<PosCatalogItem[]>([]);
  const [cashSession, setCashSession] = useState<CashRegisterSession | null>(null);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [tabFilter, setTabFilter] = useState<"all" | "favorites" | "frequent">("all");
  const [cart, setCart] = useState<CartLine[]>([]);
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "transfer">("cash");
  const [amountReceived, setAmountReceived] = useState<string>("");
  const [discountAmount, setDiscountAmount] = useState<string>("0");
  const [submitting, setSubmitting] = useState(false);
  const [receiptSale, setReceiptSale] = useState<Sale | null>(null);
  const [openCashModal, setOpenCashModal] = useState(false);
  const [openingAmount, setOpeningAmount] = useState("20.00");
  const [openingCashSubmitting, setOpeningCashSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    const handleQuickOpenCash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStoreId) return;
    setOpeningCashSubmitting(true);
    try {
      const opened = await apiFetch<CashRegisterSession>("/cash-register/open/", {
        method: "POST",
        body: JSON.stringify({
          store_id: Number(activeStoreId),
          opening_amount: openingAmount || "0.00",
          opening_notes: "Apertura rápida desde POS",
        }),
      });
      setCashSession(opened);
      setOpenCashModal(false);
      toast("Caja abierta. Ya puedes cobrar ventas.");
    } catch (err) {
      toast(err instanceof Error ? err.message : "No se pudo abrir la caja", "error");
    } finally {
      setOpeningCashSubmitting(false);
    }
  };

  if (!activeStoreId) {
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [catData, cashData] = await Promise.all([
        apiFetch<PosCatalogItem[]>(`/products/pos-catalog/?store_id=${activeStoreId}`),
        apiFetch<{ open_session: CashRegisterSession | null }>(
          `/cash-register/current/?store_id=${activeStoreId}`
        ),
      ]);
      setCatalog(catData);
      setCashSession(cashData.open_session);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error cargando POS", "error");
    } finally {
      setLoading(false);
    }
  }, [activeStoreId, toast]);

  useEffect(() => {
    loadData();
    setCart([]);
  }, [loadData]);

  const categories = useMemo(() => {
    const map = new Map<number, string>();
    catalog.forEach((p) => map.set(p.category_id, p.category_name));
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [catalog]);

  const filteredCatalog = useMemo(() => {
    let list = catalog;
    if (tabFilter === "favorites") {
      list = list.filter((p) => p.is_favorite);
    } else if (tabFilter === "frequent") {
      list = [...list].sort((a, b) => parseFloat(b.sales_volume) - parseFloat(a.sales_volume));
    }
    if (categoryFilter !== "all") {
      list = list.filter((p) => String(p.category_id) === categoryFilter);
    }
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      list = list.filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.sku.toLowerCase().includes(q) ||
          (p.barcode && p.barcode.toLowerCase().includes(q))
      );
    }
    return list;
  }, [catalog, tabFilter, categoryFilter, search]);

  const addToCart = (product: PosCatalogItem) => {
    const avail = parseFloat(product.stock);
    if (avail <= 0) {
      toast("Producto agotado en esta tienda", "error");
      return;
    }
    setCart((prev) => {
      const existing = prev.find((l) => l.product.id === product.id);
      if (existing) {
        if (existing.quantity + 1 > avail) {
          toast(`Stock máximo disponible: ${avail}`, "error");
          return prev;
        }
        return prev.map((l) =>
          l.product.id === product.id ? { ...l, quantity: l.quantity + 1 } : l
        );
      }
      return [...prev, { product, quantity: 1 }];
    });
  };

  const updateQty = (productId: number, delta: number) => {
    setCart((prev) =>
      prev
        .map((l) => {
          if (l.product.id !== productId) return l;
          const next = l.quantity + delta;
          if (next <= 0) return null;
          const avail = parseFloat(l.product.stock);
          if (next > avail) {
            toast(`Stock máximo disponible: ${avail}`, "error");
            return l;
          }
          return { ...l, quantity: next };
        })
        .filter(Boolean) as CartLine[]
    );
  };

  const subtotal = useMemo(
    () =>
      cart.reduce(
        (acc, line) => acc + parseFloat(line.product.sale_price) * line.quantity,
        0
      ),
    [cart]
  );

  const discountVal = Math.max(0, parseFloat(discountAmount || "0") || 0);
  const total = Math.max(0, subtotal - discountVal);
  const receivedVal = parseFloat(amountReceived || "0") || 0;
  const change = paymentMethod === "cash" ? Math.max(0, receivedVal - total) : 0;
  const canConfirm =
    Boolean(cashSession) &&
    cart.length > 0 &&
    total >= 0 &&
    !submitting &&
    (paymentMethod !== "cash" || receivedVal >= total);

  const handleCheckout = async () => {
    if (!canConfirm || !activeStoreId) return;
    setSubmitting(true);
    const idempotencyKey =
      typeof crypto !== "undefined" && crypto.randomUUID
        ? crypto.randomUUID()
        : `${Date.now()}-${Math.random()}`;
    try {
      const sale = await apiFetch<Sale>("/sales/pos/", {
        method: "POST",
        body: JSON.stringify({
          store_id: Number(activeStoreId),
          payment_method: paymentMethod,
          discount_amount: discountVal.toFixed(2),
          amount_received: paymentMethod === "cash" ? receivedVal.toFixed(2) : null,
          idempotency_key: idempotencyKey,
          items: cart.map((l) => ({
            product_id: l.product.id,
            quantity: l.quantity,
          })),
        }),
      });
      setCart([]);
      setAmountReceived("");
      setDiscountAmount("0");
      setReceiptSale(sale);
      toast(`Venta ${sale.ticket_number} registrada`);
      loadData();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error al registrar la venta", "error");
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickOpenCash = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeStoreId) return;
    setOpeningCashSubmitting(true);
    try {
      const opened = await apiFetch<CashRegisterSession>("/cash-register/open/", {
        method: "POST",
        body: JSON.stringify({
          store_id: Number(activeStoreId),
          opening_amount: openingAmount || "0.00",
          opening_notes: "Apertura rápida desde POS",
        }),
      });
      setCashSession(opened);
      setOpenCashModal(false);
      toast("Caja abierta. Ya puedes cobrar ventas.");
    } catch (err) {
      toast(err instanceof Error ? err.message : "No se pudo abrir la caja", "error");
    } finally {
      setOpeningCashSubmitting(false);
    }
  };

  if (!activeStoreId) {
    return (
      <EmptyState
        icon={ShoppingBag}
        title="Sin tienda asignada"
        description="Solicita a un administrador que te asigne al menos una tienda activa."
      />
    );
  }

  return (
    <div className="space-y-4">
      {!loading && !cashSession && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <div className="flex items-center gap-2">
            <Wallet className="h-4 w-4 text-amber-700" />
            <span>La caja está cerrada en esta tienda. Ábrela para comenzar a cobrar.</span>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" onClick={() => setOpenCashModal(true)}>
              Abrir caja ahora
            </Button>
            <Button size="sm" variant="outline" onClick={() => navigate("/cash-register")}>
              Ir a Caja
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Catálogo a la izquierda (~65%) */}
        <div className="lg:col-span-8 space-y-4">
          <Card className="p-3.5 space-y-3">
            <div className="flex flex-col sm:flex-row gap-2.5">
              <div className="relative flex-1">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar por nombre, SKU o código de barras..."
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pl-9 pr-3 text-sm focus:border-emerald-500 focus:bg-white focus:outline-none"
                />
              </div>
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-700 focus:border-emerald-500 focus:outline-none"
              >
                <option value="all">Todas las categorías</option>
                {categories.map((c) => (
                  <option key={c.id} value={String(c.id)}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-1.5">
              {[
                { key: "all", label: "Todos" },
                { key: "frequent", label: "Frecuentes" },
                { key: "favorites", label: "Favoritos" },
              ].map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTabFilter(t.key as "all" | "favorites" | "frequent")}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                    tabFilter === t.key
                      ? "bg-slate-900 text-white"
                      : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </Card>

          {loading ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {Array.from({ length: 8 }).map((_, i) => (
                <Skeleton key={i} className="h-36" />
              ))}
            </div>
          ) : filteredCatalog.length === 0 ? (
            <EmptyState
              icon={Package}
              title="Sin productos"
              description="No hay productos que coincidan con tu búsqueda."
            />
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 xl:grid-cols-4 gap-3">
              {filteredCatalog.map((p) => (
                <button
                  key={p.id}
                  onClick={() => addToCart(p)}
                  disabled={p.is_out_of_stock}
                  className={`group flex flex-col justify-between rounded-xl border p-3 text-left transition-all ${
                    p.is_out_of_stock
                      ? "border-slate-200 bg-slate-50 opacity-60 cursor-not-allowed"
                      : "border-slate-200 bg-white hover:border-emerald-500 hover:shadow-sm"
                  }`}
                >
                  <div>
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-slate-100 text-slate-400">
                        {p.image_url ? (
                          <img
                            src={p.image_url}
                            alt={p.name}
                            className="h-10 w-10 rounded-lg object-cover"
                          />
                        ) : (
                          <Package className="h-5 w-5" />
                        )}
                      </div>
                      {p.is_favorite && (
                        <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" />
                      )}
                    </div>
                    <p className="text-xs font-mono text-slate-400">{p.sku}</p>
                    <p className="mt-0.5 text-sm font-medium text-slate-900 line-clamp-2">
                      {p.name}
                    </p>
                  </div>

                  <div className="mt-3 flex items-end justify-between">
                    <span className="text-sm font-semibold text-emerald-700">
                      {formatUSD(p.sale_price)}
                    </span>
                    <Badge variant={p.is_out_of_stock ? "danger" : "neutral"}>
                      {p.is_out_of_stock ? "Agotado" : `Stock: ${p.stock}`}
                    </Badge>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Carrito y cobro a la derecha (~35%) */}
        <div className="lg:col-span-4">
          <Card className="flex flex-col p-4 sticky top-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <h2 className="text-sm font-semibold text-slate-900">Carrito de venta</h2>
                <p className="text-xs text-slate-500">
                  {cart.reduce((s, l) => s + l.quantity, 0)} unidades
                </p>
              </div>
              {cart.length > 0 && (
                <Button variant="ghost" size="sm" onClick={() => setCart([])}>
                  <Trash2 className="h-3.5 w-3.5" /> Vaciar
                </Button>
              )}
            </div>

            <div className="my-3 max-h-64 overflow-y-auto divide-y divide-slate-100">
              {cart.length === 0 ? (
                <p className="py-8 text-center text-xs text-slate-400">
                  Haz clic en un producto del catálogo para agregarlo.
                </p>
              ) : (
                cart.map((line) => (
                  <div key={line.product.id} className="flex items-center justify-between py-2.5 gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-slate-900 truncate">
                        {line.product.name}
                      </p>
                      <p className="text-xs text-slate-500">
                        {formatUSD(line.product.sale_price)} c/u
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => updateQty(line.product.id, -1)}
                        className="rounded-md border border-slate-200 p-1 hover:bg-slate-100"
                        aria-label="Disminuir"
                      >
                        <Minus className="h-3 w-3" />
                      </button>
                      <span className="w-7 text-center text-xs font-semibold">
                        {line.quantity}
                      </span>
                      <button
                        onClick={() => updateQty(line.product.id, 1)}
                        className="rounded-md border border-slate-200 p-1 hover:bg-slate-100"
                        aria-label="Aumentar"
                      >
                        <Plus className="h-3 w-3" />
                      </button>
                    </div>
                    <span className="w-16 text-right text-sm font-semibold text-slate-900">
                      {formatUSD(parseFloat(line.product.sale_price) * line.quantity)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-2 border-t border-slate-200 pt-3 text-sm">
              <div className="flex justify-between text-slate-600">
                <span>Subtotal</span>
                <span>{formatUSD(subtotal)}</span>
              </div>
              {(!user?.is_cashier || parseFloat(brand.max_cashier_discount_pct) > 0) && (
                <div className="flex items-center justify-between text-slate-600">
                  <span>Descuento (USD)</span>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(e.target.value)}
                    className="w-24 rounded-md border border-slate-200 px-2 py-1 text-right text-xs"
                  />
                </div>
              )}
              <div className="flex justify-between text-base font-bold text-slate-900 pt-1">
                <span>Total a pagar</span>
                <span className="text-emerald-700">{formatUSD(total)}</span>
              </div>
            </div>

            {/* Método de pago */}
            <div className="mt-4 space-y-3 border-t border-slate-200 pt-3">
              <p className="text-xs font-medium text-slate-700">Método de pago</p>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: "cash", label: "Efectivo", icon: Banknote },
                  { id: "card", label: "Tarjeta", icon: CreditCard },
                  { id: "transfer", label: "Transfer.", icon: Landmark },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPaymentMethod(m.id as "cash" | "card" | "transfer")}
                    className={`flex flex-col items-center gap-1 rounded-lg border py-2 text-xs font-medium transition-colors ${
                      paymentMethod === m.id
                        ? "border-emerald-600 bg-emerald-50 text-emerald-700"
                        : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                    }`}
                  >
                    <m.icon className="h-4 w-4" />
                    {m.label}
                  </button>
                ))}
              </div>

              {paymentMethod === "cash" && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs text-slate-600">Efectivo recibido</label>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={amountReceived}
                      onChange={(e) => setAmountReceived(e.target.value)}
                      placeholder="0.00"
                      className="w-28 rounded-lg border border-slate-200 px-2.5 py-1.5 text-right text-sm font-semibold focus:border-emerald-500 focus:outline-none"
                    />
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {[1, 5, 10, 20].map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setAmountReceived(String(v))}
                        className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium hover:bg-slate-100"
                      >
                        ${v}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setAmountReceived(total.toFixed(2))}
                      className="rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100"
                    >
                      Exacto
                    </button>
                  </div>
                  <div className="flex justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm">
                    <span className="text-slate-600">Cambio</span>
                    <span className="font-semibold text-slate-900">{formatUSD(change)}</span>
                  </div>
                </div>
              )}

              <Button
                className="w-full"
                size="lg"
                disabled={!canConfirm}
                onClick={handleCheckout}
              >
                {submitting ? "Procesando..." : `Confirmar cobro (${formatUSD(total)})`}
              </Button>
            </div>
          </Card>
        </div>
      </div>

      {/* Modal apertura rápida de caja */}
      {openCashModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <Card className="w-full max-w-sm p-6">
            <h3 className="text-base font-semibold text-slate-900">Abrir caja</h3>
            <p className="mt-1 text-xs text-slate-500">
              Ingresa el fondo inicial en efectivo para iniciar el turno.
            </p>
            <form onSubmit={handleQuickOpenCash} className="mt-4 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Monto inicial (USD)
                </label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  autoFocus
                  value={openingAmount}
                  onChange={(e) => setOpeningAmount(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setOpenCashModal(false)}
                >
                  Cancelar
                </Button>
                <Button type="submit" disabled={openingCashSubmitting}>
                  {openingCashSubmitting ? "Abriendo..." : "Abrir caja"}
                </Button>
              </div>
            </form>
          </Card>
        </div>
      )}

      {/* Comprobante no fiscal */}
      {receiptSale && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <Card className="w-full max-w-md p-6">
            <div className="text-center border-b border-slate-200 pb-4">
              <p className="text-base font-bold text-slate-900">{brand.app_name}</p>
              <p className="text-xs text-slate-500">
                {receiptSale.store_code} · {receiptSale.store_name}
              </p>
              <p className="mt-1 text-xs font-mono text-slate-600">
                {receiptSale.ticket_number}
              </p>
              <p className="text-xs text-slate-400">
                {formatDateTimeEC(receiptSale.sold_at)}
              </p>
            </div>

            <div className="my-4 space-y-2 text-xs">
              {receiptSale.items.map((it) => (
                <div key={it.id} className="flex justify-between">
                  <span>
                    {it.quantity} × {it.product_name}
                  </span>
                  <span className="font-medium">{formatUSD(it.line_total)}</span>
                </div>
              ))}
            </div>

            <div className="border-t border-slate-200 pt-3 space-y-1 text-sm">
              <div className="flex justify-between font-bold">
                <span>Total pagado ({receiptSale.payment_method_display})</span>
                <span>{formatUSD(receiptSale.total)}</span>
              </div>
              {receiptSale.amount_received && (
                <div className="flex justify-between text-xs text-slate-500">
                  <span>Recibido / Cambio</span>
                  <span>
                    {formatUSD(receiptSale.amount_received)} /{" "}
                    {formatUSD(receiptSale.change_given)}
                  </span>
                </div>
              )}
            </div>

            <p className="mt-4 text-center text-[11px] text-slate-400">
              {brand.receipt_footer_note}
            </p>

            <div className="mt-5 flex justify-end gap-2 no-print">
              <Button variant="outline" onClick={() => window.print()}>
                <Printer className="h-4 w-4" /> Imprimir
              </Button>
              <Button onClick={() => setReceiptSale(null)}>Listo</Button>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}
