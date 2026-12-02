import React, { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  AlertCircle,
  BarChart3,
  Eye,
  EyeOff,
  Lock,
  Mail,
  ShieldCheck,
  ShoppingCart,
  TrendingUp,
} from "lucide-react";
import { Button } from "@/components/ui/Primitives";
import { useToast } from "@/components/ui/Toast";
import { useAuth } from "@/hooks/useAuth";
import { DEFAULT_BRAND } from "@/lib/brand";

const DEMO_ENABLED =
  import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === "true";

export function LoginPage() {
  const { user, loading, login } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  if (!loading && user) {
    return <Navigate to={user.is_cashier ? "/pos" : "/dashboard"} replace />;
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);
    try {
      const logged = await login(email.trim(), password);
      toast(`Bienvenido, ${logged.first_name || logged.username}`);
      navigate(logged.is_cashier ? "/pos" : "/dashboard", { replace: true });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "No se pudo iniciar sesión.";
      setErrorMsg(msg);
      toast(msg, "error");
    } finally {
      setSubmitting(false);
    }
  };

  const fillDemo = (demoEmail: string, demoPass: string) => {
    setErrorMsg("");
    setEmail(demoEmail);
    setPassword(demoPass);
  };

  return (
    <div className="min-h-screen grid grid-cols-1 lg:grid-cols-2 bg-white">
      {/* Lado izquierdo: Identidad y composición visual */}
      <div className="hidden lg:flex flex-col justify-between border-r border-slate-200 bg-slate-50 p-10 xl:p-14">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white font-semibold text-sm shadow-sm">
            PM
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-900">
              {DEFAULT_BRAND.app_name}
            </p>
            <p className="text-xs text-slate-500">Multitienda · USD</p>
          </div>
        </div>

        <div className="max-w-md space-y-6">
          <div className="space-y-3">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700">
              <TrendingUp className="h-3.5 w-3.5" /> Plataforma comercial integral
            </span>
            <h1 className="text-3xl font-semibold tracking-tight text-slate-900">
              Tu negocio, bajo control.
            </h1>
            <p className="text-sm leading-relaxed text-slate-600">
              Centraliza tus ventas en punto de venta, controla el inventario por
              sucursal en tiempo real y analiza la rentabilidad real de cada
              producto.
            </p>
          </div>

          {/* Composición visual elegante de estadísticas comerciales */}
          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-medium text-slate-500">
                  Punto de venta
                </span>
                <ShoppingCart className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-lg font-semibold text-slate-900">
                Cobro ágil
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Descuento atómico de stock y arqueo de caja
              </p>
            </div>

            <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-sm">
              <div className="flex items-center justify-between text-slate-400">
                <span className="text-xs font-medium text-slate-500">
                  Rentabilidad
                </span>
                <BarChart3 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-2 text-lg font-semibold text-slate-900">
                Márgenes reales
              </p>
              <p className="mt-0.5 text-xs text-slate-500">
                Costos históricos y reposición inteligente
              </p>
            </div>
          </div>
        </div>

        <p className="text-xs text-slate-400">
          Zona horaria America/Guayaquil · Moneda USD ($)
        </p>
      </div>

      {/* Lado derecho: Formulario de inicio de sesión */}
      <div className="flex items-center justify-center p-6 sm:p-10 bg-white">
        <div className="w-full max-w-sm space-y-6">
          <div className="lg:hidden flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-600 text-white font-semibold text-sm">
              PM
            </div>
            <div>
              <p className="text-sm font-semibold text-slate-900">
                {DEFAULT_BRAND.app_name}
              </p>
              <p className="text-xs text-slate-500">Tu negocio, bajo control.</p>
            </div>
          </div>

          <div>
            <h2 className="text-xl font-semibold text-slate-900">
              Iniciar sesión
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Ingresa con tu correo electrónico y contraseña.
            </p>
          </div>

          {errorMsg && (
            <div className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-xs text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Correo electrónico
              </label>
              <div className="relative">
                <Mail className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type="email"
                  required
                  autoFocus
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="correo@ejemplo.com"
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-slate-700">
                Contraseña
              </label>
              <div className="relative">
                <Lock className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-10 text-sm text-slate-900 focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-2.5 top-2 rounded p-0.5 text-slate-400 hover:text-slate-600"
                  aria-label={
                    showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
                  }
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" />
                  ) : (
                    <Eye className="h-4 w-4" />
                  )}
                </button>
              </div>
            </div>

            <Button
              type="submit"
              className="w-full"
              size="lg"
              disabled={submitting}
            >
              {submitting ? "Verificando..." : "Iniciar sesión"}
            </Button>
          </form>

          {DEMO_ENABLED && (
            <div className="border-t border-slate-200 pt-4 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-400 uppercase tracking-wider">
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Acceso de demostración</span>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => fillDemo("admin@gmail.com", "admin123")}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Acceso administrador
                </button>
                <button
                  type="button"
                  onClick={() => fillDemo("empleado@gmail.com", "empleado123")}
                  className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
                >
                  Acceso empleado
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
