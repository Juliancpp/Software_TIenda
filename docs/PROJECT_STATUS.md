# Estado del Proyecto (`PROJECT_STATUS.md`)

## Funcionalidades implementadas
- **Autenticación y roles**: Login por sesión, CSRF, roles `superadmin`, `store_admin`, `cashier`, aislamiento estricto de tiendas en backend.
- **Importación Excel**: Comando `import_excel_pilot` idempotente, transaccional, con `--dry-run`, normalización y reporte de inconsistencias.
- **Punto de venta (POS)**: Catálogo rápido por tienda, búsqueda por nombre/SKU/código de barras, carrito, pagos en efectivo (con cálculo de cambio), tarjeta y transferencia, protección contra doble envío (`idempotency_key`), prevención de stock negativo, comprobante imprimible no fiscal.
- **Gestión de caja**: Apertura, ingresos/retiros autorizados, cierre con arqueo y diferencia (excluyendo tarjeta/transferencia del efectivo físico esperado), historial de sesiones.
- **Historial de ventas**: Filtros múltiples, paginación, diferenciación POS vs. Histórico Excel, detalle, exportación a `.xlsx`, anulaciones y devoluciones con motivo obligatorio y restauración atómica de inventario.
- **Dashboard administrativo**: KPIs reales (ingresos, COGS, ganancia bruta, margen bruto, ticket promedio POS, diferencias de caja) y gráficos Recharts interactivos con filtros por tienda y fechas.
- **Productos, Inventario y Proveedores**: CRUD completo, cálculo de margen vs. markup, historial de precios, compras, ajustes/bajas auditables, exportación Excel.
- **Análisis de demanda**: Medias móviles a 30 días, tendencia semanal, días de cobertura, demanda en tiempo de entrega y recomendación explicable de reposición.
- **Empleados, Tiendas, Reportes/Auditoría y Configuración**: Gestión de usuarios, contraseñas, tiendas, bitácora de auditoría y marca centralizada.

## Estado real de las pruebas
- Se implementaron y reforzaron 5 suites de pruebas en `backend/tests/` cubriendo autenticación, permisos (incluyendo bloqueo de escalación de privilegios), aislamiento multitienda, importación idempotente, precios/costos históricos, ventas/stock/líneas duplicadas/idempotencia/anulaciones, caja y analítica.
- **Pendiente de ejecución manual**: No se ejecutaron `makemigrations`, `migrate`, `manage.py test`, `tsc -b` ni `npm run build` en esta fase de auditoría estática. Todas las validaciones deben ejecutarse manualmente en Fedora Linux siguiendo `README.md`.

## Correcciones aplicadas en auditoría de estabilización
- Corregido `log_audit(store=...)` en `products/views.py` (`ProductStorePriceView`) y manejo de `reason` nulo en `ProductDetailView`.
- Eliminada consulta inválida `Sum(1)` en `analytics/views.py`.
- Restringido `StoreStockListView` a `IsStoreAdminOrSuperAdmin` para no exponer `cost_price` ni `inventory_value` a cajeros.
- Corregido manejo de `unit_cost` vacío/nulo y uso de `timezone.localdate()` en `inventory/views.py`.
- Bloqueada escalación de rol a `superadmin` y asignación de tiendas ajenas en `accounts/views.py` (`UserDetailView` y `UserListCreateView`).
- Corregida validación de stock acumulado cuando el carrito repite un mismo `product_id` y manejo de `items` malformados en `sales/views.py`.
- Configurado `VITE_API_BASE_URL=/api` en `.env.example` para aprovechar el proxy de Vite en desarrollo y mantener cookies/CSRF en el mismo origen.
- Actualizado `InventoryPage.tsx` para listar todos los productos activos del catálogo al registrar compras/ajustes, incluso si aún no tienen fila en `StoreStock`.

## Limitaciones conocidas y deuda técnica
- Las migraciones (`makemigrations`) deben generarse al inicializar el entorno local antes de `migrate`.
- El frontend incluye los componentes reutilizables en `src/components/ui/Primitives.tsx` inspirados en shadcn/ui; si se desea CLI de `shadcn`, puede añadirse sin cambiar las páginas.
- No incluye facturación electrónica SRI (fuera de alcance de v1).
- No incluye pruebas unitarias de frontend (Vitest/Playwright); pueden añadirse en v2.
