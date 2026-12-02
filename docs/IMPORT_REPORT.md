# Reporte de Análisis e Importación del Excel (`IMPORT_REPORT.md`)

Archivo analizado: `Plantilla_Inventario_Piloto 2.xlsx`

## 1. Estructura encontrada
- **Hojas**: `Instrucciones`, `Tiendas`, `Proveedores`, `Productos`, `Stock`, `Movimientos`, `Agotados` (encabezados reales en fila 4, datos desde fila 5).
- **`Tiendas`**: 4 tiendas (`T01` a `T04`).
- **`Proveedores`**: 11 proveedores (`PV01` a `PV11`). `PV03` (fritolay) y `PV06` (Juris) no tienen productos asociados en el catálogo actual.
- **`Productos`**: 9 productos (`P001` a `P009`) en 5 categorías (`bebidas`, `snacks`, `lácteos`, `enbutido`, `frescos`).
- **`Stock`**: 36 pares `(tienda, producto)` (4 tiendas × 9 productos), fecha de conteo inicial `2026-11-01` (serial Excel `46327`), todos en estado `OK`, `stock_minimo` vacío (`None`).
- **`Movimientos`**: 1,315 filas válidas entre `2026-11-01` y `2026-11-30`: `1,080` registros de `venta` y `235` de `compra`. Todas las filas tienen `revision = OK` y `cantidad > 0`.
- **`Agotados`**: 1,080 filas entre `2026-11-01` y `2026-11-30` sin notas (`nota = None`).

## 2. Inconsistencias y particularidades detectadas
1. **Espacios al final en identificadores y nombres**: `'T01 '`, `'PV01 '`, `'Coca-Cola '`, `'P001 '`, `'Huevos '`. El importador normaliza espacios con `strip()` y mayúsculas en códigos.
2. **Errores tipográficos originales**: `'Blue Maeket'` (`T04`), `'enbutido'`, `'Cervezería Nacional'`, `'miercoles'`, `'marte y viernes'`. Se conservan los textos originales sin inventar correcciones silenciosas.
3. **Unidades vs. caja en `P005` (`Huevos`)**: El catálogo registra `unidades_por_caja = 24`, `precio_venta = 4.30` y `costo = 3.90` (valores por caja, aunque existen dos columnas auxiliares sin encabezado con `0.1625` y `0.17916...`), mientras que `Movimientos` registra ventas por unidad a `$0.19`. El importador conserva el catálogo tal cual y, al importar ventas históricas donde `unit_price < product.cost_price` con `units_per_box > 1`, divide `cost_price / units_per_box` para calcular el costo unitario histórico (`$0.1625`).
4. **Precios variables entre tiendas en `Movimientos`**: Se detectaron 6 pares `(tipo, tienda, producto)` con precios/costos distintos al catálogo base (ej. `P002` vendido a `$2.00` en `T01` y a `$0.79`/`$1.00` en `T02`). El importador preserva el `precio_o_costo_unitario` exacto de cada fila en `SaleItem.unit_price` e `InventoryMovement.unit_amount`.
5. **Margen cero en catálogo**: `P007` (`Agua 600 ml`) tiene `precio_venta = 0.35` y `costo = 0.35`. Se reporta en el resumen de inconsistencias.
6. **Naturaleza agregada de `Movimientos`**: Hay exactamente `1,080 = 30 días × 4 tiendas × 9 productos` filas de venta. Cada fila representa un **resumen diario por producto/tienda**, no un ticket ni un cliente individual. Por ello se importan con `source = 'excel_import'` y `payment_method = 'historical'`.
7. **Hoja `Agotados`**: Contiene los 36 pares `(tienda, producto)` repetidos en los 30 días (`1,080` filas), lo cual sugiere prellenado de plantilla más que agotamientos reales. Se importan fielmente con `source = 'excel_import'` para trazabilidad, documentando esta limitación.

## 3. Decisiones de idempotencia
- `Store` (`code`), `Supplier` (`code`), `Product` (`sku`) y `StoreStock` (`store, product`) usan `get_or_create`.
- `InventoryMovement`, `Sale` y `StockoutRecord` usan `external_key` único por número de fila (`EXCEL:MOV:<fila>`, `EXCEL:SALE:<fila>`, `EXCEL:AGO:<fila>`), evitando duplicados al reejecutar el comando.
- `--dry-run` ejecuta todo dentro de `transaction.atomic()` con `set_rollback(True)`.
