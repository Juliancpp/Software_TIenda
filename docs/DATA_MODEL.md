# Modelo de Datos (`DATA_MODEL.md`)

## Entidades principales

- **`stores.Store`**: `code` (único, ej. `T01`), `name`, `neighborhood`, `address`, `schedule`, `closed_days`, `is_active`.
- **`stores.SystemSettings`**: configuración singleton de marca (`app_name`, `tagline`, `primary_color`, `logo_url`) y reglas (`allow_negative_stock`, `max_cashier_discount_pct`, `receipt_footer_note`).
- **`accounts.User`**: extiende `AbstractUser` con `role` (`superadmin`, `store_admin`, `cashier`), `phone` y `assigned_stores` (M2M con `Store`).
- **`suppliers.Supplier`**: `code` (único, ej. `PV01`), `name`, `contact_name`, `phone`, `visit_days`, `delivery_days`, `payment_terms`, `is_active`.
- **`products.Category`**: `name` (único), `slug`.
- **`products.Product`**: `sku` (único, ej. `P001`), `barcode` (opcional único), `name`, `category`, `unit`, `units_per_box`, `supplier`, `cost_price` (`Decimal(12,4)`), `sale_price` (`Decimal(12,4)`), `is_perishable`, `is_favorite`, `is_active`.
- **`products.StoreProductPrice`**: precio de venta específico por `(store, product)`.
- **`products.PriceHistory`**: historial inmutable de cambios de costo y precio.
- **`inventory.StoreStock`**: existencia por `(store, product)` con `quantity`, `min_stock`, `max_stock`, `initial_stock`, `initial_count_date`.
- **`inventory.InventoryMovement`**: `store`, `product`, `movement_type` (`purchase`, `sale`, `loss`, `adjustment_in`, `adjustment_out`, `return_in`), `quantity`, `unit_amount`, `total_amount`, `source` (`excel_import`, `pos`, `manual`), `external_key` (único para idempotencia), `movement_date`, `user`, `reason`, `sale`.
- **`inventory.StockoutRecord`**: registro diario de agotamiento por `(store, product, date)`.
- **`cash_register.CashRegisterSession`**: `store`, `opened_by`, `closed_by`, `status` (`open`, `closed`), `opening_amount`, `expected_cash`, `counted_cash`, `difference`.
- **`cash_register.CashMovement`**: `session`, `movement_type` (`cash_in`, `cash_out`), `amount`, `reason`.
- **`sales.Sale` & `sales.SaleItem`**: `ticket_number`, `idempotency_key`, `store`, `cash_session`, `cashier`, `source` (`pos`, `excel_import`), `status` (`completed`, `voided`, `returned`), `payment_method` (`cash`, `card`, `transfer`, `historical`), `subtotal`, `discount_amount`, `total`, `amount_received`, `change_given`, `sold_at`, `external_key`. Cada `SaleItem` congela `unit_price` y `unit_cost`.
- **`audit.AuditLog`**: bitácora inmutable de operaciones sensibles.
