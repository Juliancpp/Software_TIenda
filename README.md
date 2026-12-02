# POS Manager

Sistema web integral de Punto de Venta (POS), gestión de inventario multitienda y análisis comercial para pequeñas tiendas y micromercados (USD · zona horaria `America/Guayaquil`).

## Stack tecnológico

- **Backend**: Python 3.12+, Django 5.1, Django REST Framework, PostgreSQL 16, `openpyxl`.
- **Frontend**: React 18, TypeScript, Vite, Tailwind CSS, Lucide Icons, Recharts.
- **Autenticación**: Sesiones de Django + protección CSRF + control de acceso basado en roles (`superadmin`, `store_admin`, `cashier`).

## Requisitos (Fedora Linux)

```bash
sudo dnf install -y python3 python3-pip python3-devel gcc postgresql-libs nodejs npm docker docker-compose
```

## Instalación y configuración

1. Copiar variables de entorno y ajustar credenciales locales:
   ```bash
   cp .env.example .env
   ```

2. Levantar PostgreSQL con Docker Compose:
   ```bash
   docker compose up -d
   ```

3. Configurar el backend:
   ```bash
   cd backend
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   python manage.py makemigrations
   python manage.py migrate
   ```

4. Crear superadministrador inicial:
   ```bash
   python manage.py createsuperuser
   ```
   *(Asegúrate de asignar `role = 'superadmin'` en el admin de Django o mediante `python manage.py shell` si usas `createsuperuser` estándar).*

5. Importar el archivo Excel piloto (simulación primero, luego importación real):
   ```bash
   python manage.py import_excel_pilot "../Plantilla_Inventario_Piloto 2.xlsx" --dry-run
   python manage.py import_excel_pilot "../Plantilla_Inventario_Piloto 2.xlsx"
   ```

6. Ejecutar el backend:
   ```bash
   python manage.py runserver
   ```

7. En otra terminal, instalar y ejecutar el frontend:
   ```bash
   cd frontend
   npm install
   npm run dev
   ```
   Abrir `http://localhost:5173`.

## Comandos de pruebas

```bash
cd backend
DJANGO_USE_SQLITE=True python manage.py test tests
```
*(O contra PostgreSQL omitiendo `DJANGO_USE_SQLITE=True`).*
