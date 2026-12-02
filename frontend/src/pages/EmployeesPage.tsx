import React, { useCallback, useEffect, useState } from "react";
import { KeyRound, Plus, Users } from "lucide-react";
import { Badge, Button, Card, EmptyState, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch } from "@/lib/api";
import { Store, UserRole } from "@/types";

interface ManagedUser {
  id: number;
  username: string;
  first_name: string;
  last_name: string;
  email: string;
  phone: string;
  role: UserRole;
  is_active: boolean;
  assigned_stores: Store[];
}

export function EmployeesPage() {
  const { stores, user: currentUser } = useAuth();
  const { toast } = useToast();
  const [users, setUsers] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<{
    id?: number;
    username: string;
    first_name: string;
    last_name: string;
    email: string;
    role: UserRole;
    password?: string;
    is_active: boolean;
    assigned_store_ids: number[];
  } | null>(null);
  const [pwModal, setPwModal] = useState<{ user: ManagedUser; password: string } | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setUsers(await apiFetch<ManagedUser[]>("/auth/users/"));
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error cargando empleados", "error");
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
        const { password: _pw, ...rest } = editing;
        await apiFetch(`/auth/users/${editing.id}/`, {
          method: "PATCH",
          body: JSON.stringify(rest),
        });
        toast("Empleado actualizado");
      } else {
        await apiFetch("/auth/users/", {
          method: "POST",
          body: JSON.stringify(editing),
        });
        toast("Empleado creado");
      }
      setEditing(null);
      load();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error guardando empleado", "error");
    }
  };

  const handleChangePw = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pwModal) return;
    try {
      await apiFetch(`/auth/users/${pwModal.user.id}/change-password/`, {
        method: "POST",
        body: JSON.stringify({ password: pwModal.password }),
      });
      toast("Contraseña actualizada");
      setPwModal(null);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error actualizando contraseña", "error");
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-semibold text-slate-900">Empleados y permisos</h1>
          <p className="text-sm text-slate-500">
            Asignación de roles y aislamiento de tiendas por usuario.
          </p>
        </div>
        <Button
          onClick={() =>
            setEditing({
              username: "",
              first_name: "",
              last_name: "",
              email: "",
              role: "cashier",
              password: "",
              is_active: true,
              assigned_store_ids: stores[0] ? [stores[0].id] : [],
            })
          }
        >
          <Plus className="h-4 w-4" /> Nuevo empleado
        </Button>
      </div>

      <Card className="overflow-hidden">
        {loading ? (
          <div className="p-4 space-y-2">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-10" />
            ))}
          </div>
        ) : users.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Users}
              title="Sin empleados"
              description="Crea cuentas para administradores de tienda y cajeros."
            />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-slate-50 text-xs text-slate-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">Usuario</th>
                  <th className="px-4 py-2.5 font-medium">Nombre</th>
                  <th className="px-4 py-2.5 font-medium">Rol</th>
                  <th className="px-4 py-2.5 font-medium">Tiendas asignadas</th>
                  <th className="px-4 py-2.5 font-medium">Estado</th>
                  <th className="px-4 py-2.5 font-medium text-right">Acciones</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50">
                    <td className="px-4 py-2.5 font-mono text-xs">{u.username}</td>
                    <td className="px-4 py-2.5 font-medium">
                      {u.first_name} {u.last_name}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      {u.role === "superadmin"
                        ? "Superadministrador"
                        : u.role === "store_admin"
                        ? "Admin. tienda"
                        : "Cajero"}
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-600">
                      {u.assigned_stores.map((s) => s.code).join(", ") || "Todas (Superadmin)"}
                    </td>
                    <td className="px-4 py-2.5">
                      <Badge variant={u.is_active ? "success" : "danger"}>
                        {u.is_active ? "Activo" : "Inactivo"}
                      </Badge>
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <div className="inline-flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() =>
                            setEditing({
                              id: u.id,
                              username: u.username,
                              first_name: u.first_name,
                              last_name: u.last_name,
                              email: u.email,
                              role: u.role,
                              is_active: u.is_active,
                              assigned_store_ids: u.assigned_stores.map((s) => s.id),
                            })
                          }
                        >
                          Editar
                        </Button>
                        {currentUser?.is_superadmin && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setPwModal({ user: u, password: "" })}
                            title="Cambiar contraseña"
                          >
                            <KeyRound className="h-3.5 w-3.5" />
                          </Button>
                        )}
                      </div>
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
              {editing.id ? `Editar ${editing.username}` : "Nuevo empleado"}
            </h3>
            <form onSubmit={handleSave} className="space-y-3">
              <input
                required
                disabled={Boolean(editing.id)}
                placeholder="Nombre de usuario"
                value={editing.username}
                onChange={(e) => setEditing({ ...editing, username: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="Nombre"
                  value={editing.first_name}
                  onChange={(e) => setEditing({ ...editing, first_name: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
                <input
                  placeholder="Apellido"
                  value={editing.last_name}
                  onChange={(e) => setEditing({ ...editing, last_name: e.target.value })}
                  className="rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              {!editing.id && (
                <input
                  type="password"
                  required
                  minLength={8}
                  placeholder="Contraseña inicial (mín. 8 caracteres)"
                  value={editing.password || ""}
                  onChange={(e) => setEditing({ ...editing, password: e.target.value })}
                  className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
                />
              )}
              <select
                value={editing.role}
                onChange={(e) => setEditing({ ...editing, role: e.target.value as UserRole })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              >
                <option value="cashier">Cajero</option>
                <option value="store_admin">Administrador de tienda</option>
                {currentUser?.is_superadmin && (
                  <option value="superadmin">Superadministrador</option>
                )}
              </select>
              <div>
                <p className="text-xs font-medium text-slate-700 mb-1">Tiendas asignadas</p>
                <div className="space-y-1 max-h-32 overflow-y-auto border border-slate-200 rounded-lg p-2">
                  {stores.map((s) => (
                    <label key={s.id} className="flex items-center gap-2 text-xs">
                      <input
                        type="checkbox"
                        checked={editing.assigned_store_ids.includes(s.id)}
                        onChange={(e) => {
                          const next = e.target.checked
                            ? [...editing.assigned_store_ids, s.id]
                            : editing.assigned_store_ids.filter((id) => id !== s.id);
                          setEditing({ ...editing, assigned_store_ids: next });
                        }}
                      />
                      {s.code} · {s.name}
                    </label>
                  ))}
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={editing.is_active}
                  onChange={(e) => setEditing({ ...editing, is_active: e.target.checked })}
                />
                Usuario activo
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

      {pwModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4">
          <Card className="w-full max-w-sm p-6">
            <h3 className="text-base font-semibold text-slate-900 mb-3">
              Cambiar contraseña · {pwModal.user.username}
            </h3>
            <form onSubmit={handleChangePw} className="space-y-3">
              <input
                type="password"
                required
                minLength={8}
                placeholder="Nueva contraseña"
                value={pwModal.password}
                onChange={(e) => setPwModal({ ...pwModal, password: e.target.value })}
                className="w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setPwModal(null)}>
                  Cancelar
                </Button>
                <Button type="submit">Actualizar</Button>
              </div>
            </form>
          </Card>
        </div>
      )}
    </div>
  );
}
