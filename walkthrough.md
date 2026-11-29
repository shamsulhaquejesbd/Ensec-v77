# Security Summary

## Reviewed Files

- `/.env.example`
- `/server.ts`
- `/supabase_schema.sql`
- `/src/lib/supabase.ts`
- `/src/lib/smsService.ts`
- `/src/lib/employeeQr.ts`
- `/src/lib/manufacturingPermissions.ts`
- `/src/lib/overtimePermissions.ts`
- `/src/context/ERPContext.tsx`
- `/src/components/auth/LoginPage.tsx`
- `/src/components/users/UserManagementModule.tsx`
- `/src/components/common/Sidebar.tsx`
- `/src/components/sms/SMSNotificationHub.tsx`
- `/src/components/manufacturing/BOMExportModal.tsx`
- `/src/components/manufacturing/ProductionCostSheetModal.tsx`
- `/src/components/manufacturing/MaterialIssueModal.tsx`
- `/src/components/manufacturing/ExpenseManagementTab.tsx`
- `/src/components/basicdata/ProductCategoriesPage.tsx`
- `/src/components/settings/SettingsPage.tsx`
- `/src/components/payroll/PayrollModule.tsx`
- `/src/components/fieldforce/MobileSalesPortal.tsx`

## Issues Resolved

| Area | What Was Found | How It Was Fixed |
| --- | --- | --- |
| Server-Only API Keys & Database Credentials | Supabase project URLs, client keys, and SMS gateway API keys were exposed in frontend bundles, browser `localStorage`, and settings inputs. | Moved all Supabase (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `SUPABASE_ANON_KEY`) and SMS gateway (`SMS_GATEWAY_API_KEY`) credentials strictly to server environment variables; browser clients now call authenticated `/api/supabase-proxy/*` and `/api/sms/*` routes. |
| Authentication & Session Trust | Login verified passwords in browser JavaScript, stored session user records/passwords in `localStorage`, and allowed unauthenticated password overwrites, self-signup, and client-header identity spoofing (`x-user-id`, `x-user-email`). | Enforced server-side `scrypt` password hashing and verification (`POST /api/auth/login`), signed `HttpOnly` session cookies (`ensec_erp_session`) paired with in-memory Bearer tokens, removed unauthenticated password reset and self-registration, and removed client-supplied identity header fallbacks. |
| First-Run Setup & Default Passwords | Hardcoded fallback passwords (`ensec2026`) and quick preset buttons (`123456`) existed in auth, user management, and SQL schema files. | Removed all hardcoded default passwords and presets; added a one-time First-Run Super Admin Setup flow (`GET /api/auth/bootstrap-status` and `POST /api/auth/bootstrap-admin`) plus optional `ERP_BOOTSTRAP_ADMIN_PASSWORD` seeding. |
| Endpoint Authorization & Role Boundaries | Several backend routes (`/api/auth/session`, `/api/users`, `/api/erp/sync-context`, `/api/manufacturing/*`, `/api/office-locations*`, `/api/attendance/*`, `/api/sms/*`, `/api/geocode/reverse`) accepted unauthenticated or low-privilege requests, and `BOMExportModal` wrote unescaped strings to a print document. | Added session authentication and role checks across all protected routes, restricted `/api/supabase-proxy/*` to allowlisted ERP tables (with admin-only access to `users` and password stripping), verified current password on self-service password changes, enforced HTTPS + private-network blocking on SMS gateway URLs, added origin/CSRF header checks on mutating API routes, and HTML-escaped all dynamic values in BOM print output. |

## Safeguards Verified

| Safeguard | Outcome |
| --- | --- |
| Secret & Default Removal | Confirmed zero hardcoded Supabase keys, project URLs, or default passwords remain in `src/`, `server.ts`, `supabase_schema.sql`, or built `dist/` assets. |
| Server-Side Session & Password Hashing | Verified `POST /api/auth/login` and `POST /api/auth/bootstrap-admin` set `HttpOnly` session cookies, omit passwords from JSON responses, and verify current password (`401` on mismatch) during self-service password updates. |
| Spoofed Header & Forged Session Rejection | Verified spoofed `x-user-email` / `x-user-id` headers and unauthenticated session requests are rejected with HTTP `401`. |
| Role-Based Access & Proxy Allowlist | Verified low-privilege accounts receive HTTP `403` when attempting admin user creation or querying the `users` table via proxy, and disallowed proxy tables return HTTP `403`. |
| Origin CSRF & Gateway URL Validation | Verified cross-origin mutation requests return HTTP `403`, and non-HTTPS / private-network SMS gateway URLs are blocked with HTTP `400`. |
| Production Build & Type Check | `compile_applet`, `lint_applet` (`tsc --noEmit`), and `npm run build` all completed with exit code `0`. |

## PoC Verification

### 1. Unauthenticated, Spoofed Header & Cross-Origin Checks

Executed against the restarted local server (`http://127.0.0.1:3000`):

```bash
node -e "
(async () => {
  const base = 'http://127.0.0.1:3000';
  const tests = [
    ['GET /', await fetch(base + '/')],
    ['GET /api/auth/bootstrap-status', await fetch(base + '/api/auth/bootstrap-status')],
    ['Spoofed GET /api/auth/me', await fetch(base + '/api/auth/me', { headers: { 'x-user-email': 'admin@ensecbd.com', 'x-user-id': 'u-admin-root' } })],
    ['Spoofed GET /api/users', await fetch(base + '/api/users', { headers: { 'x-user-email': 'admin@ensecbd.com', 'x-user-id': 'u-admin-root' } })],
    ['Spoofed GET /api/sms/status', await fetch(base + '/api/sms/status', { headers: { 'x-user-email': 'admin@ensecbd.com' } })],
    ['Unauth POST /api/auth/session', await fetch(base + '/api/auth/session', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: JSON.stringify({ user: { id: 'u-admin-root', role: 'Super Admin' } }) })],
    ['Unauth /api/supabase-proxy/rest/v1/users', await fetch(base + '/api/supabase-proxy/rest/v1/users')],
    ['Unauth POST /api/manufacturing/sync-state', await fetch(base + '/api/manufacturing/sync-state', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: '{}' })],
    ['Unauth POST /api/erp/sync-context', await fetch(base + '/api/erp/sync-context', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: '{}' })],
    ['Unauth GET /api/manufacturing/cost-sheet/1', await fetch(base + '/api/manufacturing/cost-sheet/1')],
    ['Unauth POST /api/employees/qr-tokens', await fetch(base + '/api/employees/qr-tokens', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: '{}' })],
    ['Cross-origin POST /api/auth/login', await fetch(base + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Origin': 'https://evil.example.com' }, body: JSON.stringify({ identifier: 'ADMIN', password: 'test' }) })],
  ];
  for (const [name, res] of tests) {
    console.log(name, '=> HTTP', res.status, await res.text());
  }
})();
"
```

Observed results:
- `GET /` => `HTTP 200` (HTML app shell)
- `GET /api/auth/bootstrap-status` => `HTTP 200 {"needsBootstrap":true,"supabaseConfigured":false}`
- `Spoofed GET /api/auth/me` => `HTTP 401 {"authenticated":false,"error":"Session expired or not authenticated."}`
- `Spoofed GET /api/users` => `HTTP 401 {"error":"Authentication required."}`
- `Spoofed GET /api/sms/status` => `HTTP 401 {"error":"Authentication required."}`
- `Unauth POST /api/auth/session` => `HTTP 401 {"authenticated":false,"error":"Valid authenticated ERP session is required."}`
- `Unauth /api/supabase-proxy/rest/v1/users` => `HTTP 401 {"error":"Authentication required."}`
- `Unauth POST /api/manufacturing/sync-state` => `HTTP 401 {"error":"Authentication required."}`
- `Unauth POST /api/erp/sync-context` => `HTTP 401 {"error":"Authentication required."}`
- `Unauth GET /api/manufacturing/cost-sheet/1` => `HTTP 401 {"allowed":false,"code":"UNAUTHORIZED","error":"Authentication required."}`
- `Unauth POST /api/employees/qr-tokens` => `HTTP 401 {"error":"Authentication required to generate employee QR codes."}`
- `Cross-origin POST /api/auth/login` => `HTTP 403 {"error":"Cross-origin mutation request blocked by CSRF policy."}`

### 2. First-Run Setup, Role Enforcement, Password Verification, and Proxy / Gateway Validation

Executed against the running server (followed by dev server restart to restore a clean initial state):

- First `POST /api/auth/bootstrap-admin` => `HTTP 201` (returned `HttpOnly` session cookie + token, `"password": ""`)
- Second `POST /api/auth/bootstrap-admin` => `HTTP 403 {"error":"Initial administrator has already been configured. Please sign in."}`
- `POST /api/sms/config` with `http://169.254.169.254/latest/meta-data` => `HTTP 400 {"error":"SMS gateway URL must use HTTPS."}`
- `GET /api/supabase-proxy/rest/v1/pg_shadow` (authenticated) => `HTTP 403 {"error":"Table \"pg_shadow\" is not permitted via proxy."}`
- Low-privilege `Field Force` user calling `POST /api/users` => `HTTP 403 {"error":"Forbidden: User management permission required."}`
- Low-privilege `Field Force` user calling `GET /api/supabase-proxy/rest/v1/users` => `HTTP 403 {"error":"Forbidden: Users table access requires administrator privileges."}`
- Low-privilege `Field Force` user calling `GET /api/users` => `HTTP 200` with other accounts' `email`, `phone`, and `permissions` redacted
- `POST /api/auth/change-password` with wrong `currentPassword` => `HTTP 401 {"error":"Current password is incorrect."}`
