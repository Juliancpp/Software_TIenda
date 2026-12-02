import React, { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  BarChart3,
  Boxes,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  FileSpreadsheet,
  History,
  LogOut,
  Menu,
  Package,
  Settings,
  ShoppingCart,
  Store as StoreIcon,
  TrendingUp,
  Truck,
  Users,
  Wallet,
} from "lucide-react";
import { useAuth } from "@/hooks/useAuth";
import { cn } from "@/lib/format";

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: ("superadmin" | "store_admin" | "cashier")[];
}

const OPERATIONS_NAV: NavItem[] = [
  { to: "/pos", label: "Punto de venta", icon: ShoppingCart, roles: ["superadmin", "store_admin", "cashier"] },
  { to: "/sales", label: "Historial de ventas", icon: History, roles: ["superadmin", "store_admin", "cashier"] },
  { to: "/cash-register", label: "Caja", icon: Wallet, roles: ["superadmin", "store_admin", "cashier"] },
];

const ADMIN_NAV: NavItem[] = [
  { to: "/dashboard", label: "Dashboard", icon: BarChart3, roles: ["superadmin", "store_admin"] },
  { to: "/products", label: "Productos", icon: Package, roles: ["superadmin", "store_admin"] },
  { to: "/inventory", label: "Inventario", icon: Boxes, roles: ["superadmin", "store_admin"] },
  { to: "/suppliers", label: "Proveedores", icon: Truck, roles: ["superadmin", "store_admin"] },
  { to: "/demand", label: "Análisis de demanda", icon: TrendingUp, roles: ["superadmin", "store_admin"] },
  { to: "/employees", label: "Empleados", icon: Users, roles: ["superadmin", "store_admin"] },
  { to: "/stores", label: "Tiendas", icon: StoreIcon, roles: ["superadmin", "store_admin"] },
  { to: "/reports", label: "Reportes", icon: FileSpreadsheet, roles: ["superadmin", "store_admin"] },
  { to: "/settings", label: "Configuración", icon: Settings, roles: ["superadmin"] },
];

export function AppLayout() {
  const { user, stores, selectedStoreId, setSelectedStoreId, brand, logout } = useAuth();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const navigate = useNavigate();

  if (!user) return null;

  const userRole = user.is_superadmin ? "superadmin" : user.role;
  const opsItems = OPERATIONS_NAV.filter((i) => i.roles.includes(userRole));
  const adminItems = ADMIN_NAV.filter((i) => i.roles.includes(userRole));

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const renderLinks = (items: NavItem[]) =>
    items.map((item) => (
      <NavLink
        key={item.to}
        to={item.to}
        onClick={() => setMobileOpen(false)}
        className={({ isActive }) =>
          cn(
            "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors",
            isActive
              ? "bg-emerald-50 text-emerald-700"
              : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
          )
        }
      >
        <item.icon className="h-4 w-4 shrink-0" />
        {!collapsed && <span className="truncate">{item.label}</span>}
      </NavLink>
    ));

  return (
    <div className="flex min-h-screen bg-slate-50">
      {/* Mobile overlay */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-30 bg-slate-900/30 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-40 flex flex-col border-r border-slate-200 bg-white transition-all duration-200 lg:static",
          collapsed ? "w-16" : "w-60",
          mobileOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0"
        )}
      >
        <div className="flex h-14 items-center justify-between border-b border-slate-200 px-3">
          <div className="flex items-center gap-2 overflow-hidden">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-600 text-white font-semibold text-sm">
              {brand.app_name.slice(0, 2).toUpperCase()}
            </div>
            {!collapsed && (
              <div className="truncate">
                <p className="text-sm font-semibold text-slate-900 truncate">{brand.app_name}</p>
                <p className="text-[11px] text-slate-500 truncate">USD · Ecuador</p>
              </div>
            )}
          </div>
          <button
            onClick={() => setCollapsed((c) => !c)}
            className="hidden lg:inline-flex rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Colapsar menú"
          >
            {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-2.5 py-4 space-y-5">
          <div>
            {!collapsed && (
              <p className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Operaciones
              </p>
            )}
            <div className="space-y-0.5">{renderLinks(opsItems)}</div>
          </div>

          {adminItems.length > 0 && (
            <div>
              {!collapsed && (
                <p className="px-2.5 mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                  Administración
                </p>
              )}
              <div className="space-y-0.5">{renderLinks(adminItems)}</div>
            </div>
          )}
        </nav>

        <div className="border-t border-slate-200 p-2.5">
          {!collapsed && (
            <div className="mb-2 px-2 py-1">
              <p className="text-xs font-medium text-slate-900 truncate">
                {user.first_name || user.username}
              </p>
              <p className="text-[11px] text-slate-500 truncate">
                {user.is_superadmin
                  ? "Superadministrador"
                  : user.is_store_admin
                  ? "Administrador de tienda"
                  : "Cajero"}
              </p>
            </div>
          )}
          <button
            onClick={handleLogout}
            className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium text-slate-600 hover:bg-red-50 hover:text-red-700 transition-colors"
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!collapsed && <span>Cerrar sesión</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex flex-1 flex-col min-w-0">
        <header className="no-print flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:px-6">
          <div className="flex items-center gap-3">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden rounded-md p-1.5 text-slate-600 hover:bg-slate-100"
              aria-label="Abrir menú"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="flex items-center gap-2">
              <StoreIcon className="h-4 w-4 text-slate-400" />
              <select
                value={selectedStoreId}
                onChange={(e) => setSelectedStoreId(e.target.value)}
                aria-label="Seleccionar tienda"
                className="rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-800 focus:border-emerald-500 focus:outline-none"
              >
                {user.is_superadmin && <option value="all">Todas las tiendas</option>}
                {stores.map((s) => (
                  <option key={s.id} value={String(s.id)}>
                    {s.code} · {s.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500">
            <ClipboardList className="h-3.5 w-3.5 hidden sm:inline" />
            <span className="hidden sm:inline">America/Guayaquil · USD</span>
          </div>
        </header>

        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
