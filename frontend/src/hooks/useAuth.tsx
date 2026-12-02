import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { apiFetch } from "@/lib/api";
import { DEFAULT_BRAND } from "@/lib/brand";
import { BrandConfig, Store, User } from "@/types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  stores: Store[];
  selectedStoreId: string; // "all" or numeric string
  setSelectedStoreId: (id: string) => void;
  brand: BrandConfig;
  refreshMe: () => Promise<void>;
  login: (username: string, password: string) => Promise<User>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [stores, setStores] = useState<Store[]>([]);
  const [selectedStoreId, setSelectedStoreId] = useState<string>("");

  const refreshMe = useCallback(async () => {
    try {
      const me = await apiFetch<User>("/auth/me/");
      setUser(me);
      const storeList = await apiFetch<Store[]>("/stores/");
      setStores(storeList);
      setSelectedStoreId((prev) => {
        if (prev) return prev;
        if (storeList.length > 0) return String(storeList[0].id);
        return me.is_superadmin ? "all" : "";
      });
    } catch {
      setUser(null);
      setStores([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
  }, [refreshMe]);

  const login = async (email: string, password: string) => {
    const logged = await apiFetch<User>("/auth/login/", {
      method: "POST",
      body: JSON.stringify({ email, password }),
    });
    await refreshMe();
    return logged;
  };

  const logout = async () => {
    await apiFetch("/auth/logout/", { method: "POST" });
    setUser(null);
    setStores([]);
    setSelectedStoreId("");
  };

  const brand = user?.brand || DEFAULT_BRAND;

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        stores,
        selectedStoreId,
        setSelectedStoreId,
        brand,
        refreshMe,
        login,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
