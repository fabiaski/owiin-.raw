# owiin.raw — Portafolio y Plataforma Privada de Gestión Fotográfica

Plataforma web profesional construida con **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, **Motion** y **Firebase** (Firestore, Firebase Auth y Firebase Storage).

---

## 1. Estructura del proyecto

- `app/` — Rutas públicas (`/`), portal de clientes (`/galerias` y `/g/[slug]`), panel administrativo (`/admin`) y API de notificaciones (`/api/notify`).
- `components/` — Componentes organizados por dominio (`layout/`, `portfolio/`, `gallery/`, `admin/`, `providers/`).
- `services/platform.service.ts` — Capa de servicios Firestore para clientes, eventos, galerías, fotografías, selecciones, comentarios, respuestas, entregas finales, notificaciones y exportación de respaldos.
- `lib/firebase/` — Inicialización de SDK (`firebase-applet-config.json`), verificación de conexión y manejo estructurado de errores (`OperationType`, `handleFirestoreError`).
- `lib/storage/image-processor.ts` — Validación de archivos, generación en navegador de versión web (2048px WebP) y miniatura (480px WebP) preservando el original, y empaquetado `.zip` con `JSZip`.
- `lib/utils/security.ts` — Generación de tokens aleatorios (`accessToken`), hashing SHA-256 para PINs de galerías y validación de MIME/tamaño.
- `firebase-blueprint.json`, `firestore.rules`, `storage.rules`, `security_spec.md` — Esquema, reglas de seguridad y especificación de pruebas.

---

## 2. Variables de entorno (`.env.example`)

```bash
GEMINI_API_KEY="MY_GEMINI_API_KEY"
APP_URL="https://tu-dominio.com"
RESEND_API_KEY="" # Clave de Resend para enviar correos HTML reales desde /api/notify
RESEND_FROM_EMAIL="owiin.raw <hola@owiinraw.studio>"
```

---

## 3. Instalación y despliegue en producción

```bash
npm install
npm run lint
npm run build
npm run start
```

### Configuración de Firebase Storage
1. Ingresa a la consola de Firebase del proyecto configurado en `firebase-applet-config.json`.
2. Activa **Storage** y publica las reglas incluidas en `storage.rules`.

### Configuración de correos transaccionales
1. Crea una cuenta en [Resend](https://resend.com) y verifica tu dominio remitente.
2. Configura `RESEND_API_KEY` y `RESEND_FROM_EMAIL` en las variables de entorno del servidor.
3. Si `RESEND_API_KEY` no está definida, las notificaciones quedan registradas en Firestore (`notifications` con `emailStatus: 'queued'`).

### Copias de seguridad
- Desde `/admin` → **Clientes y Alertas** puedes descargar una copia completa en JSON (`Exportar copia de seguridad (JSON)`) con todas las colecciones operativas.
- Complementa con respaldos programados de Firestore desde Google Cloud / Firebase Console (`gcloud firestore export`).

---

## 4. Guía de administración y pruebas paso a paso

1. **Inicio de sesión (`/admin`)**: Inicia sesión con Google usando la cuenta administradora (`fabiaski13@gmail.com`).
2. **Carga rápida de demostración**: Haz clic en **Cargar evento de demostración** para crear un cliente, un evento, una galería de pre-selección (`boda-elena-mateo-2026`) y una galería de entrega final (`boda-elena-mateo-entrega-final`).
3. **Clientes y Eventos**: En la pestaña **Clientes y Alertas**, registra clientes con su correo real de Google; luego crea un evento en **Eventos y Galerías** y actualiza su estado (`Borrador`, `Publicado`, `En selección`, `Selección cerrada`, `En edición`, `Entregado`, `Archivado`).
4. **Galerías privadas y permisos**: Crea galerías de tipo `Pre-selección` o `Entrega Final`, configura PIN y permisos (`Descargas: Sí` o `Solo ver`), y copia el enlace privado con token (`?t=...`).
5. **Carga múltiple de fotografías**: En **Carga y Almacenamiento**, selecciona múltiples imágenes; el sistema valida formato/tamaño (máx. 50 MB), conserva el original y genera versión web + miniatura.
6. **Acceso del cliente (`/galerias` y `/g/[slug]`)**: El cliente inicia sesión con su correo de Google invitado (o ingresa su PIN), navega por bloques paginados de 18 fotos, selecciona favoritas, guarda notas, comenta y envía su selección al estudio.
7. **Comentarios y entregas finales**: Desde `/admin` → **Selecciones y Entregas**, aprueba selecciones, responde comentarios (enviando alerta al cliente) y publica la entrega final.
8. **Descarga individual y ZIP**: En la galería final con descargas activas, el cliente ve el total de fotografías entregadas, descarga archivos individuales o genera el paquete completo mediante **Descargar todas (ZIP)**.
