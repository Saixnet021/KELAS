# PIN del panel y seguridad

El login de `/admin` funciona **sin plan Blaze y sin Cloud Functions**:

1. El navegador lee el documento `configuracion/panel` de Firestore (`salt`, `pinHashWeb`, `pinHash`).
2. Calcula `SHA-256("salt:pin")` y lo compara con `pinHashWeb`.
3. Si coincide, inicia sesión en Firebase Authentication con `admin@pasteleriakelas.com` y contraseña igual al PIN.

La contraseña de ese usuario de Firebase Auth se actualiza junto con el PIN. Con la sesión iniciada, `database.rules.json` permite escribir en `productos`; sin sesión solo se puede leer el catálogo.

- **PIN y hashes:** Firestore → `configuracion` → `panel`. Se guardan `salt`, `pinHash` (scrypt), `pinHashWeb` (SHA-256) y `actualizado`.
- **Usuario administrador:** Firebase Auth → `admin@pasteleriakelas.com` (contraseña inicial `123456`).
- **Productos:** Realtime Database → `productos` → `demo-1`, `demo-2`, …
- **Reglas:** `firestore.rules` solo permite leer `configuracion/panel` y bloquea el resto. `database.rules.json` permite lectura pública y escritura solo al administrador autenticado.

> El documento del PIN es legible desde el navegador para poder comparar el hash y el PIN es de 6 dígitos: esto es simple, pero no es una seguridad fuerte. No uses este esquema para datos sensibles.

## Cambiar el PIN

Define `ADMIN_PIN` con seis dígitos y ejecuta el script con credenciales de Google (`gcloud auth application-default login` o `GOOGLE_APPLICATION_CREDENTIALS`):

```powershell
$env:ADMIN_PIN = '123456'
npm.cmd --prefix functions run set-pin
Remove-Item Env:ADMIN_PIN
```

El script actualiza `configuracion/panel` en Firestore y la contraseña del usuario `admin@pasteleriakelas.com` en Firebase Auth.

## Desplegar reglas

```powershell
firebase deploy --only database,firestore:rules
```

## Fotos de productos

Las fotos nuevas del panel todavía se firman con las Cloud Functions `createCloudinaryUploadSignature` y `deleteCloudinaryAsset` (requieren plan Blaze y los secretos `CLOUDINARY_API_KEY` y `CLOUDINARY_API_SECRET`). Editar un producto sin subir fotos nuevas o borrar productos con imágenes de muestra funciona sin esas Functions. Para subir fotos sin plan Blaze habría que mover la firma de Cloudinary a un endpoint propio (por ejemplo, en Vercel) con las credenciales en variables de entorno.
