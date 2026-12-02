# AGENTS.md — Guía para OpenAI Codex

## Restricción crítica de ejecución
- **PROHIBIDO ejecutar pruebas, linters, builds o comandos de validación en terminal por parte de Codex.** Codex debe implementar código fuente y archivos de pruebas; el usuario ejecutará manualmente los comandos de validación en su entorno local.

## Arquitectura del proyecto
Monolito modular Django + DRF (`backend/`) y SPA React + TypeScript + Vite (`frontend/`).
- `backend/config/`: settings (`America/Guayaquil`, `USD`, sesiones + CSRF), URLs, `BRAND_CONFIG`.
- `backend/accounts/`: modelo `User` (`superadmin`, `store_admin`, `cashier`), `assigned_stores`, permisos e helper `resolve_authorized_store_ids`.
- `backend/stores/`: `Store` y `SystemSettings` (marca y reglas globales).
- `backend/suppliers/`: `Supplier`.
- `backend/products/`: `Category`, `Product`, `StoreProductPrice`, `PriceHistory`.
- `backend/inventory/`: `StoreStock`, `InventoryMovement`, `StockoutRecord`, comando `import_excel_pilot`.
- `backend/cash_register/`: `CashRegisterSession`, `CashMovement`.
- `backend/sales/`: `Sale`, `SaleItem`.
- `backend/analytics/`: KPIs de dashboard y pronóstico simple por medias móviles.
- `backend/audit/`: `AuditLog` y `log_audit()`.
- `backend/tests/`: pruebas de lógica comercial.

## Reglas de negocio y seguridad
1. **Valores monetarios**: usar siempre `Decimal` / `DecimalField`. Prohibido `float` en cálculos financieros.
2. **Aislamiento multitienda**: validar siempre en backend con `resolve_authorized_store_ids(request.user, store_id)`.
3. **Permisos**: los cajeros (`cashier`) nunca deben recibir `cost_price`, `gross_margin_pct`, `markup_pct` ni acceder a analítica/configuración.
4. **Ventas POS**:
   - Exigen `CashRegisterSession` abierta en la tienda.
   - El backend recalcula precios, costos y totales (nunca confiar en importes del frontend).
   - Usar `transaction.atomic()` + `select_for_update()` sobre `StoreStock`.
   - Soportar `idempotency_key` para evitar ventas duplicadas por doble clic o reintentos.
   - No permitir stock negativo salvo `SystemSettings.allow_negative_stock = True`.
5. **Trazabilidad**: no eliminar físicamente productos ni ventas con historial; desactivar o anular/devolver con motivo obligatorio y `AuditLog`.
6. **Privacidad (LOPDP Ecuador)**: no exponer contraseñas ni datos personales innecesarios; no subir `.xlsx` ni `.env` a Git.

## Convenciones
- Toda la interfaz de usuario y mensajes de error deben estar en español.
- Moneda: USD (`$`). Zona horaria: `America/Guayaquil`.
- Comprobantes POS son internos no fiscales (no implementar SRI en esta versión).
