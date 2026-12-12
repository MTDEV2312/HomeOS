# HomeOS

Mini ERP familiar multi-tenant construido con Next.js, Supabase y Vercel. Permite gestionar finanzas, tareas, listas de compras, inventario, mantenimiento y documentos del hogar con aislamiento total de datos mediante Row Level Security (RLS).

## Stack Tecnológico

| Capa | Tecnología |
| --- | --- |
| Framework y UI | Next.js 16 (`^16.4.1`, App Router) + React 19 + TypeScript 5 |
| Backend as a Service | Supabase (`@supabase/supabase-js` `2.119.2`: PostgreSQL, PostgREST, RLS, Auth, Storage, Realtime) |
| Estilos y componentes | Tailwind CSS 4 (`^4.3.3`), `next-themes`, Lucide React |
| Validación y utilidades | Zod 4 (`4.4.0`), Recharts 3, SheetJS (`xlsx`), `qrcode`, generación de reportes PDF |
| Correo de soporte | Resend (`/api/support`) |
| Runtime y paquetes | Node.js `24.15.0` (`.nvmrc`) + `pnpm@12.6.0` |
| Hosting y automatización | Vercel + Vercel Cron Jobs (`vercel.json`) |

## Módulos y Características Principales

- **Autenticación segura (Supabase Auth):** registro, inicio de sesión, verificación por email/OTP, recuperación y restablecimiento de contraseña.
- **Multi-tenancy y roles por hogar:** aislamiento de datos con RLS (`households`, `household_members`), roles de propietario, administrador y miembro, e invitaciones mediante código o QR (`/invite/[code]`).
- **Finanzas del hogar:** registro de gastos por categoría, presupuestos mensuales y reportes exportables en PDF y Excel.
- **Operación diaria:** gestión de tareas con comentarios y listas de compras compartidas.
- **Activos e inventario:** catálogo de inventario, activos del hogar, calendario y registros de mantenimiento.
- **Documentos y archivos:** almacenamiento en Supabase Storage (buckets `avatars` y `household-documents`) protegido por políticas RLS.
- **Tiempo real y experiencia de uso:** sincronización instantánea entre miembros con Supabase Realtime (`postgres_changes`), modo claro/oscuro y diseño responsivo.

## Estructura del Proyecto

```text
src/
├── app/            # Rutas, layouts y API routes (/api/support, /api/cron/keep-alive)
├── components/     # Componentes reutilizables de UI
├── context/        # Contextos globales de UI (tema, notificaciones, toasts)
├── data/           # Contenido estático (centro de ayuda)
├── lib/            # Cliente Supabase, auth/hogar, validaciones Zod y generación PDF
├── screens/        # Pantallas públicas, autenticación y módulos del dashboard
└── services/       # Capa de acceso a datos con Supabase
vercel.json         # Programación de Vercel Cron Jobs (keep-alive)
```

## Configuración e Instalación

1. Clonar el repositorio:
   ```bash
   git clone https://github.com/MTDEV2312/HomeOS.git
   cd HomeOS
   ```
2. Usar Node.js `24.15.0` (según `.nvmrc`) y `pnpm@12.6.0`.
3. Instalar dependencias:
   ```bash
   pnpm install
   ```
4. Copiar `.env.example` a `.env.local` y completar las variables de entorno requeridas.
5. Iniciar el servidor de desarrollo:
   ```bash
   pnpm dev
   ```

## Variables de Entorno

| Variable | Uso | Descripción |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Requerida | URL del proyecto en Supabase. |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Requerida | Clave pública (publishable) de Supabase. |
| `CRON_SECRET` | Producción | Secreto Bearer (mínimo 16 caracteres) que valida las llamadas de Vercel Cron a `/api/cron/keep-alive`. |
| `RESEND_API_KEY` | Opcional | API key de Resend para el formulario de soporte (`/api/support`). |
| `SUPPORT_EMAIL` | Opcional | Dirección de destino para los correos de soporte. |
| `SUPPORT_FROM_EMAIL` | Opcional | Dirección remitente verificada en Resend. |

## Scripts Disponibles

| Comando | Descripción |
| --- | --- |
| `pnpm dev` | Inicia el servidor de desarrollo (`next dev`). |
| `pnpm build` | Genera el build de producción (`next build`). |
| `pnpm start` | Ejecuta el servidor de producción (`next start`). |
| `pnpm lint` | Ejecuta linting estricto (`eslint . --max-warnings=0`). |