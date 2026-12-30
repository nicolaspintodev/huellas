# Huellas — Arquitectura

## Visión general

Huellas es una web mobile-first para encontrar perros perdidos más rápido. Es un monorepo con frontend en React + TypeScript + Vite y backend en Express 5 (CommonJS) sobre SQLite con better-sqlite3.

## Estructura de carpetas

```
huellas/
├── src/                 # Frontend (React 19, TS strict, Vite, Tailwind v4)
├── server/              # Backend (Express 5, better-sqlite3, CJS)
│   ├── lib/             # Librerías puras (security, phone, geo, searchText, validatePost, uploads, turnstile, jobs, errors, serializers)
│   ├── middleware/      # Middlewares (securityHeaders, rateLimit, session, auth, blockGuard, turnstile)
│   ├── routes/          # Rutas API (auth, meta, posts, alerts)
│   ├── data/            # Semilla de razas
│   ├── tests/           # Pruebas unitarias (node:test)
│   ├── schema.js        # DDL SQLite (tablas, índices, FTS5, triggers)
│   ├── db.js            # Conexión better-sqlite3 (WAL, FK, busy_timeout)
│   ├── config.js        # Carga de .env y validación de variables
│   ├── app.js           # buildApp (Express con middlewares y rutas)
│   └── server.js        # Servidor HTTP con cierre limpio (SIGINT/SIGTERM)
├── shared/              # Código compartido puro (exposure-warnings, sin imports de Node/DOM)
├── docs/                # Documentación pública del código
├── scripts/             # check-public-safety.mjs (escáner anti-fugas)
├── public/              # Assets estáticos
├── package.json         # Raíz (frontend)
└── server/package.json  # Backend
```

## Modelo de sesiones y cuentas

- Identidad implícita por cookie `huellas_sid` (HttpOnly, SameSite=Lax, 365 días sliding).
- Usuario anónimo se crea automáticamente al visitar el sitio; conserva sus publicaciones.
- Registro con email + contraseña + WhatsApp convierte el mismo `users.id` in-place (no se pierden posts).
- Login con merge transaccional: los posts del usuario anónimo se reasignan al usuario destino **antes** de borrar la identidad anónima (evita pérdida por `ON DELETE CASCADE`).

## Modelo de datos (SQLite)

Tablas principales: `users`, `sessions`, `posts`, `post_photos`, `post_breeds`, `post_colors`, `breeds`, `breed_aliases`, `alerts`, `match_notifications`, `post_flags`, `blocked_ips`, `geocode_cache`, `password_resets`.

Búsqueda de texto completo con FTS5 (`posts_fts`, tokenizer `unicode61 remove_diacritics 2`) y triggers de mantenimiento.

## Privacidad por diseño

- `lat_exact` / `lng_exact` nunca salen en respuestas públicas. Solo las ve el dueño y el admin.
- `lat_public` / `lng_public`: coordenadas desplazadas 170–230 m de forma determinista (SHA-256 de `huellas-geo:<post.id>`), con radio de 250 m.
- Las imágenes se recodifican con `sharp` a WebP eliminando EXIF (incluida geolocalización).
- Avisos anti-exposición en textos (`phone_in_text`, `exact_address`) son 100 % cliente, no bloqueantes, nunca se persisten.

## Flujo de subida de fotos

1. `multer` (`memoryStorage`, máximo 4 archivos, 12 MB cada uno, MIME JPG/PNG/WebP/HEIC).
2. `sharp` procesa a archivos temporales `.tmp` (full 1400 px, thumb 400 px) **antes** de abrir transacción.
3. Dentro de `db.transaction`: `INSERT` de post/hijos, `fs.renameSync` de `.tmp` a nombre final (`p<postId>-<hex>.webp`), `committedPaths.push` inmediato tras cada rename.
4. Un único `try/catch` externo limpia todos los temporales y finales en caso de error (todo o nada).

## Modelo de ramas y releases

- `main` (producción, tags SemVer) y `develop` (rama por defecto, integración diaria).
- PRs cortas `feat/fix/docs/chore` → squash-merge a `develop`.
- Hacia `main` siempre merge commit. Releases `develop → main` con merge commit y tag SemVer.
- Hotfixes desde `main` con merge commit y sync obligatorio `main → develop`.
- Rulesets `protect-main` y `protect-develop` (sin `Require linear history`, check `ci` requerido).
