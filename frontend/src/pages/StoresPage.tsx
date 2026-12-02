import React, { useState } from "react";
import { Plus, Store as StoreIcon } from "lucide-react";
import { Badge, Button, Card } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch } from "@/lib/api";
import { Store } from "@/types";

export function StoresPage() {
  const { stores, user, refreshMe } = useAuth();
  const { toast } = useToast();
  const [editing, setEditing] = useState<Partial<Store> | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      if (editing.id) {
        await apiFetch(`/stores/${editing.id}/`, {
          method: "PATCH",
          body: JSON.stringify(editing),
        });
        toast("Tienda actualizada");
      } else {
        await apiFetch("/stores/", {
          method: "POST",
          body: JSON.stringify(editing),
        });
        toast("Tienda creada");
      }
      setEditing(null);
      await refreshMe();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error guardando tienda", "error");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Tiendas</h1>
          <p className="text-sm text-slate-500">
            Sucursales activas, horarios y aislamiento operativo.
          </p>
        </div>
        {user?.is_superadmin && (
          <Button onClick={() => setEditing({ code: "", name: "", is_active: true })}>
            <Plus className="h-4 w-4" /> Nueva tienda
          </Button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {stores.map((s) => (
          <Card key={s.id} className="p-5 flex flex-col justify-between">
            <div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <StoreIcon className="h-4 w-4 text-emerald-600" />
                  <span className="font-mono text-xs text-slate-500">{s.code}</span>
                </div>
                <Badge variant={s.is_active ? "success" : "neutral"}>
                  {s.is_active ? "Activa" : "Inactiva"}
                </Badge>
              </div>
              <h3 className="mt-2 text-base font-semibold text-slate-900">{s.name}</h3>
              <p className="text-xs text-slate-500 mt-1">{s.neighborhood || s.address || "—"}</p>
              <p className="text-xs text-slate-400 mt-1">Horario: {s.schedule || "No definido"}</p>
            </div>
            {user?.is_superadmin && (
              <div className="mt-4 pt-3 border-t border-slate-100 flex justify-end">
                <Button variant="ghost" size="sm" onClick={() => setEditing(s)}>
                  Editar
                </Button>
              </div>
            )}
          </Card>
        ))}
      </div>

      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <Card className="w-full max-w-md p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-4">
              {editing.id ? `Editar ${editing.code}` : "Nueva tienda"}
            </h3>
            <form onSubmit={handleSave} className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <input
                  required
                  placeholder="Código (ej. T05)"
                  value={editing.code || ""}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  required
                  placeholder="Nombre comercial"
                  value={editing.name || ""}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <input
                placeholder="Barrio / Sector"
                value={editing.neighborhood || ""}
                onChange={(e) => setEditing({ ...editing, neighborhood: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <input
                placeholder="Horario (ej. 08:00-20:00)"
                value={editing.schedule || ""}
                onChange={(e) => setEditing({ ...editing, schedule: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={Boolean(editing.is_active)}
                  onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                />
                Tienda activa
              </label>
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
