# Huellas — Referencia de la API

## Convenciones

- Prefijo de todas las rutas: `/api`.
- Header CSRF obligatorio en `POST`/`PATCH`/`DELETE` bajo `/api`: `X-Huellas-Request: 1` (falta → `403 CSRF_HEADER_MISSING`).
- Autenticación por cookie `huellas_sid` (sesión).
- En desarrollo, `/uploads/:filename` sirve fotos WebP y miniaturas con `Cache-Control: public, max-age=2592000, immutable` (en producción lo sirve nginx).
- Formato de respuesta de error: `{ error: { code, message, fields? } }`.
- Respuestas exitosas varían por endpoint (ver tabla).

## Endpoints implementados (Etapa 1 y 2)

### Sesión y cuenta

| Método | Ruta | Autenticación | Cuerpo | Respuesta |
|--------|------|---------------|--------|-----------|
| `POST` | `/api/auth/session` | CSRF | — | `200 { user: PublicSessionClient \| null }` |
| `GET` | `/api/auth/me` | CSRF | — | `200 { user, postCount }` |
| `PATCH` | `/api/auth/me` | CSRF + sesión | `{ whatsappPhone }` | `200 { user }` |
| `POST` | `/api/auth/register` | CSRF + RL | `{ email, password, whatsappPhone }` | `200 { user }` |
| `POST` | `/api/auth/login` | CSRF + RL | `{ email, password }` | `200 { user }` |
| `POST` | `/api/auth/logout` | CSRF | — | `200 { ok: true }` |

`PublicClientUser = { id: number, email: string \| null, whatsappPhone: string \| null }`.

### Metadatos públicos

| Método | Ruta | Autenticación | Respuesta |
|--------|------|---------------|-----------|
| `GET` | `/api/meta/breeds?q=` | — | `{ breeds: BreedOption[] }` |
| `GET` | `/api/meta/config` | — | `{ defaultMapLat, defaultMapLng, displayTimeZone, turnstileSiteKey, turnstileRequired, alertsEmailEnabled, maxPhotosPerPost }` |
| `GET` | `/api/meta/geocode?q=` | — (RL 20/min IP) | `{ results: [...] }` |
| `POST` | `/api/meta/geocode/reverse` | Sesión + RL 20/min IP | `{ result: {...} }` |

### Publicaciones

| Método | Ruta | Autenticación | Cuerpo | Respuesta |
|--------|------|---------------|--------|-----------|
| `POST` | `/api/posts` | CSRF + sesión (`ensureSession`) + blockGuard + RL + Turnstile | multipart `payload` JSON + `photos` | `201 { post: PostOwnerView, urlPath }` |
| `GET` | `/api/posts` | — | query params | `200 { items: PostPublic[], nextCursor }` |
| `GET` | `/api/posts/mine` | Sesión + RL | — | `200 { items: PostOwnerView[] }` |
| `GET` | `/api/posts/:id` | — (dueño para paused/hidden_mod) | — | `200 PostPublicDetail \| PostOwnerView` (sin envoltorio) |
| `PATCH` | `/api/posts/:id` | CSRF + sesión + dueño | JSON | `200 { post }` |
| `DELETE` | `/api/posts/:id` | CSRF + sesión + dueño | — | `200 { ok: true }` |
| `POST` | `/api/posts/:id/contact` | CSRF + sesión anónima + blockGuard + RL 30/h IP y 60/día usuario | — | `200 { whatsappUrl }` (sin exponer el teléfono; `Cache-Control: no-store`) |
| `POST` | `/api/posts/:id/photos` | CSRF + sesión + dueño + RL | multipart `photos` | `200 { photos: PhotoRef[] }` |
| `DELETE` | `/api/posts/:id/photos/:photoId` | CSRF + sesión + dueño | — | `200 { photos: PhotoRef[] }` |

### Alertas (terceros)

| Método | Ruta | Autenticación | Cuerpo | Respuesta |
|--------|------|---------------|--------|-----------|
| `POST` | `/api/posts/:id/alerts` | CSRF + sesión + RL | `{ email }` | `200 { ok: true }` |
| `POST` | `/api/posts/unsubscribe` | — (RL 20/min IP) | `{ token }` | `200 { ok: true }` |

## Códigos de error

| Code | HTTP | Significado |
|------|------|-------------|
| `CSRF_HEADER_MISSING` | 403 | Falta header `X-Huellas-Request: 1` |
| `AUTH_REQUIRED` | 401 | Falta sesión válida |
| `ACCOUNT_OR_IP_BLOCKED` | 403 | Cuenta o IP bloqueada |
| `VALIDATION_ERROR` | 400 | Errores de campo (con `fields`) |
| `INVALID_JSON` | 400 | Payload no es objeto JSON válido |
| `INVALID_PHONE` | 400 | Teléfono inválido |
| `EMAIL_IN_USE` | 409 | El email ya pertenece a otra cuenta |
| `ALREADY_REGISTERED` | 409 | La sesión ya tiene email registrado |
| `INVALID_CREDENTIALS` | 401 | Email o contraseña incorrectos |
| `CAPTCHA_FAILED` | 403 | Turnstile falló |
| `INVALID_IMAGE` | 400 | Foto inválida (con `fields.photos`) |
| `PHOTO_LIMIT_REACHED` | 400 | Máximo 4 fotos (con `fields.photos`) |
| `FORBIDDEN` | 403 | No es el dueño de la publicación |
| `NOT_FOUND` | 404 | Publicación o foto no existente |
| `RATE_LIMITED` | 429 | Límite de tasa excedido |
| `INTERNAL_ERROR` | 500 | Error inesperado |

## Tipos TypeScript principales

- `PostPublic` (31 claves): vista pública de una publicación.
- `PostPublicDetail` (33 claves): `PostPublic` + `photos` + `isOwner: false`.
- `PostOwnerView` (34 claves base, 35 en `hidden_mod`): `PostPublic` + `isOwner: true`, `owner` (4 claves), `photos`, y opcional `ownerReviewMessage`.
- `PhotoRef = { id, url, thumbUrl }`.
