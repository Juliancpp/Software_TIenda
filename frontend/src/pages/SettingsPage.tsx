import React, { useEffect, useState } from "react";
import { Button, Card, Skeleton } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { apiFetch } from "@/lib/api";

interface SettingsPayload {
  app_name: string;
  tagline: string;
  primary_color: string;
  logo_url: string;
  allow_negative_stock: boolean;
  max_cashier_discount_pct: string;
  receipt_footer_note: string;
}

export function SettingsPage() {
  const { refreshMe } = useAuth();
  const { toast } = useToast();
  const [form, setForm] = useState<SettingsPayload | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    apiFetch<SettingsPayload>("/stores/settings/").then(setForm);
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      await apiFetch("/stores/settings/", {
        method: "PATCH",
        body: JSON.stringify(form),
      });
      await refreshMe();
      toast("Configuración guardada");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Error guardando configuración", "error");
    } finally {
      setSaving(false);
    }
  };

  if (!form) return <Skeleton className="h-64" />;

  return (
    <div className="space-y-5 max-w-2xl">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Configuración general</h1>
        <p className="text-sm text-slate-500">
          Identidad de marca centralizada y reglas operativas del sistema.
        </p>
      </div>

      <Card className="p-6">
        <form onSubmit={handleSave} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-700">Nombre del sistema</label>
              <input
                required
                value={form.app_name}
                onChange={(e) => setForm({ ...form, app_name: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="text-xs font-medium text-slate-700">Color de acento (HEX)</label>
              <input
                value={form.primary_color}
                onChange={(e) => setForm({ ...form, primary_color: e.target.value })}
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-700">Subtítulo</label>
            <input
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="text-xs font-medium text-slate-700">
                Descuento máximo permitido a cajeros (%)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                max="100"
                value={form.max_cashier_discount_pct}
                onChange={(e) =>
                  setForm({ ...form, max_cashier_discount_pct: e.target.value })
                }
                className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
              />
            </div>
          </div>
          <div>
            <label className="text-xs font-medium text-slate-700">
              Nota legal en comprobante no fiscal
            </label>
            <input
              value={form.receipt_footer_note}
              onChange={(e) => setForm({ ...form, receipt_footer_note: e.target.value })}
              className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm"
            />
          </div>
          <label className="flex items-center gap-2 text-xs text-slate-700">
            <input
              type="checkbox"
              checked={form.allow_negative_stock}
              onChange={(e) => setForm({ ...form, allow_negative_stock: e.target.checked })}
            />
            Permitir ventas con inventario negativo (no recomendado)
          </label>
          <div className="pt-2">
            <Button type="submit" disabled={saving}>
              {saving ? "Guardando..." : "Guardar cambios"}
            </Button>
          </div>
        </form>
      </Card>
    </div>
  );
}
