import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { ToastProvider } from "@/components/ui/Toast";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { AppLayout } from "@/layouts/AppLayout";
import { CashRegisterPage } from "@/pages/CashRegisterPage";
import { DashboardPage } from "@/pages/DashboardPage";
import { DemandPage } from "@/pages/DemandPage";
import { EmployeesPage } from "@/pages/EmployeesPage";
import { InventoryPage } from "@/pages/InventoryPage";
import { LoginPage } from "@/pages/LoginPage";
import { PosPage } from "@/pages/PosPage";
import { ProductsPage } from "@/pages/ProductsPage";
import { ReportsPage } from "@/pages/ReportsPage";
import { SalesHistoryPage } from "@/pages/SalesHistoryPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { StoresPage } from "@/pages/StoresPage";
import { SuppliersPage } from "@/pages/SuppliersPage";

function ProtectedRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50 text-sm text-slate-500">
        Cargando POS Manager...
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <Routes>
      <Route element={<AppLayout />}>
        <Route path="/pos" element={<PosPage />} />
        <Route path="/sales" element={<SalesHistoryPage />} />
        <Route path="/cash-register" element={<CashRegisterPage />} />

        {!user.is_cashier && (
          <>
            <Route path="/dashboard" element={<DashboardPage />} />
            <Route path="/products" element={<ProductsPage />} />
            <Route path="/inventory" element={<InventoryPage />} />
            <Route path="/suppliers" element={<SuppliersPage />} />
            <Route path="/demand" element={<DemandPage />} />
            <Route path="/employees" element={<EmployeesPage />} />
            <Route path="/stores" element={<StoresPage />} />
            <Route path="/reports" element={<ReportsPage />} />
          </>
        )}

        {user.is_superadmin && <Route path="/settings" element={<SettingsPage />} />}

        <Route
          path="*"
          element={<Navigate to={user.is_cashier ? "/pos" : "/dashboard"} replace />}
        />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/*" element={<ProtectedRoutes />} />
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </ToastProvider>
  );
}

export default App;
