# Documentación de API (`API.md`)

Base URL: `/api/` · Autenticación: Sesión Django + `X-CSRFToken` en métodos mutables.

## Autenticación y Usuarios (`accounts`)
- `GET /api/auth/csrf/` (Público): obtiene cookie `csrftoken`.
- `POST /api/auth/login/` (Público): `{ "username", "password" }` -> datos de usuario y roles.
- `POST /api/auth/logout/` (Autenticado): cierra sesión.
- `GET /api/auth/me/` (Autenticado): perfil actual, `assigned_stores` y configuración `brand`.
- `GET/POST /api/auth/users/` (Admin/Superadmin): lista o crea usuarios.
- `PATCH /api/auth/users/<id>/` (Admin/Superadmin): actualiza rol, estado y tiendas.
- `POST /api/auth/users/<id>/change-password/` (Superadmin): `{ "password" }`.

## Tiendas y Configuración (`stores`)
- `GET /api/stores/` (Autenticado): tiendas autorizadas para el usuario.
- `POST/PATCH /api/stores/` (Superadmin): crear/editar tiendas.
- `GET/PATCH /api/stores/settings/` (GET Autenticado, PATCH Superadmin): marca y reglas globales.

## Productos y Proveedores (`products`, `suppliers`)
- `GET /api/products/pos-catalog/?store_id=<id>` (Autenticado): catálogo rápido con stock y precio efectivo (sin costos ni márgenes).
- `GET/POST /api/products/` y `PATCH /api/products/<id>/` (Admin/Superadmin para escribir; Cajero solo lectura sin costos).
- `GET /api/products/<id>/price-history/` (Admin/Superadmin).
- `PUT /api/products/<id>/store-price/` (Admin/Superadmin): `{ "store_id", "sale_price" }`.
- `GET/POST/PATCH /api/suppliers/` (Admin/Superadmin).

## Inventario (`inventory`)
- `GET /api/inventory/stock/?store_id=<id|all>` (Autenticado).
- `POST /api/inventory/purchases/` (Admin/Superadmin): `{ "store_id", "product_id", "quantity", "unit_cost", "reason" }`.
- `POST /api/inventory/adjustments/` (Admin/Superadmin): `{ "store_id", "product_id", "movement_type": "adjustment_in|adjustment_out|loss", "quantity", "reason" }`.
- `GET /api/inventory/export/?store_id=<id|all>` (Admin/Superadmin): descarga `.xlsx`.

## Caja (`cash_register`)
- `GET /api/cash-register/current/?store_id=<id>` (Autenticado).
- `POST /api/cash-register/open/` (Autenticado): `{ "store_id", "opening_amount", "opening_notes" }`.
- `POST /api/cash-register/sessions/<id>/movements/` (Autenticado): `{ "movement_type": "cash_in|cash_out", "amount", "reason" }`.
- `POST /api/cash-register/sessions/<id>/close/` (Autenticado): `{ "counted_cash", "closing_notes" }`.

## Ventas (`sales`)
- `POST /api/sales/pos/` (Autenticado):
  ```json
  {
    "store_id": 1,
    "payment_method": "cash",
    "amount_received": "10.00",
    "discount_amount": "0.00",
    "idempotency_key": "uuid-v4",
    "items": [{ "product_id": 1, "quantity": 2 }]
  }
  ```
- `GET /api/sales/?store_id=<id|all>&source=&payment_method=&date_from=&date_to=&search=` (Autenticado).
- `POST /api/sales/<id>/void/` y `POST /api/sales/<id>/return/` (Admin/Superadmin): `{ "reason": "..." }`.
- `GET /api/sales/export/` (Admin/Superadmin): descarga `.xlsx`.

## Analítica y Auditoría (`analytics`, `audit`)
- `GET /api/analytics/dashboard/?store_id=<id|all>&preset=last_30_days` (Admin/Superadmin).
- `GET /api/analytics/demand/?store_id=<id|all>` (Admin/Superadmin).
- `GET /api/audit/logs/?store_id=<id|all>` (Admin/Superadmin).
