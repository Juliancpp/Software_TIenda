import React, { useCallback, useEffect, useState } from "react";
import { Plus, Truck } from "lucide-react";
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { apiFetch } from "@/lib/api";

interface Supplier {
  id: number;
  code: string;
  name: string;
  contact_name: string;
  phone: string;
  visit_days: string;
  delivery_days: number;
  payment_terms: string;
  is_active: boolean;
  products_count: number;
}

export function SuppliersPage() {
  const { toast } = useToast();
  const [items, setItems] = useState<Supplier[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<Partial<Supplier> | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setItems(await apiFetch<Supplier[]>("/suppliers/"));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error cargando proveedores", "error");
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    load();
  }, [load]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      if (editing.id) {
        await apiFetch(`/suppliers/${editing.id}/`, {
          method: "PATCH",
          body: JSON.stringify(editing),
        });
        toast("Proveedor actualizado");
      } else {
        await apiFetch("/suppliers/", {
          method: "POST",
          body: JSON.stringify(editing),
        });
        toast("Proveedor creado");
      }
      setEditing(null);
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error guardando proveedor", "error");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Proveedores</h1>
          <p className="text-sm text-slate-500">
            Frecuencias de visita, tiempos de entrega y productos suministrados.
          </p>
        </div>
        <Button onClick={() => setEditing({ code: "", name: "", delivery_days: 1, is_active: true })}>
          <Plus className="h-4 w-4" /> Nuevo proveedor
        </Button>
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 5 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : items.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Truck}
              title="Sin proveedores"
              description="Registra tus proveedores para planificar reposiciones."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Código</th>
                  <th className="px-4 py-2.5 font-medium">Nombre</th>
                  <th className="px-4 py-2.5 font-medium">Días de visita</th>
                  <th className="px-4 py-2.5 font-medium">Entrega</th>
                  <th className="px-4 py-2.5 font-medium">Productos</th>
                  <th className="px-4 py-2.5 font-medium">Estado</th>
                  <th className="px-4 py-2.5 font-medium text-right">Acción</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((s) => (
                  <tr key={s.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs">{s.code}</td>
                    <td className="px-4 py-2.5 font-medium">{s.name}</td>
                    <td className="px-4 py-2.5 text-slate-600">{s.visit_days || "—"}</td>
                    <td className="px-4 py-2.5">{s.delivery_days} día(s)</td>
                    <td className="px-4 py-2.5">{s.products_count}</td>
                    <td className="px-4 py-2.5">
                      <Badge variant={s.is_active ? "success" : "neutral"}>
                        {s.is_active ? "Activo" : "Inactivo"}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <Button variant="ghost" size="sm" onClick={() => setEditing(s)}>
                        Editar
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <Card className="w-full max-w-md p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-4">
              {editing.id ? `Editar ${editing.code}` : "Nuevo proveedor"}
            </h3>
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Código (ej. PV12)"
                  value={editing.code || ""}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Nombre"
                  value={editing.name || ""}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <input
                placeholder="Días de visita (ej. lunes y jueves)"
                value={editing.visit_days || ""}
                onChange={(e) => setEditing({ ...editing, visit_days: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  type="number"
                  min="1"
                  placeholder="Entrega (días)"
                  value={editing.delivery_days || 1}
                  onChange={(e) => setEditing({ ...editing, delivery_days: Number(e.target.value) })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  placeholder="Teléfono"
                  value={editing.phone || ""}
                  onChange={(e) => setEditing({ ...editing, phone: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div className="pt-3 flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setEditing(null)}>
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
