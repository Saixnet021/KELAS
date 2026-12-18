# PIN del panel y seguridad de Firebase

**La compilación del sitio no escribe datos en Firebase.** Por eso todavía no ves los productos ni el PIN: hay que ejecutar los pasos de inicialización de abajo una vez.

- El PIN aparecerá en **Firestore Database → `configuracion` → `panel`**. Se guarda como hash, no como el texto `123456`.
- Los productos aparecerán en **Realtime Database → `productos` → `demo-1`, `demo-2`, ...**. No están en Firestore.
- Cada foto del catálogo se sube a Cloudinary; la dirección y su `publicId` quedan en el registro de producto de Realtime Database.

El login de `/admin` envía el PIN a una Cloud Function para validarlo. El inicio de sesión se conserva en ese navegador hasta que se cierre sesión. La Function limita los intentos por IP y bloquea después de cinco intentos.

## Configuración inicial

1. En Firebase Console, habilita Authentication, Realtime Database, Cloud Firestore y Storage para el proyecto `toscano-f3a2c`.
2. Instala Firebase CLI, inicia sesión con `firebase login` y confirma que `firebase use` apunta a `toscano-f3a2c`.
3. Desde la raíz del proyecto instala las dependencias de la Function: `npm.cmd --prefix functions install`.
4. En PowerShell, define el PIN inicial y escribe su hash en Firestore:

   ```powershell
   $env:ADMIN_PIN = '123456'
   npm.cmd --prefix functions run set-pin
   Remove-Item Env:ADMIN_PIN
   ```

   El script usa Application Default Credentials. Autoriza previamente la cuenta propietaria con Google Cloud CLI (`gcloud auth application-default login`). El hash y su salt se guardan en `configuracion/panel`; las reglas niegan su lectura desde el navegador.

5. Rota las credenciales de Cloudinary que se compartieron en el chat. Después guarda los valores nuevos como secretos de Firebase; Firebase CLI los solicita sin incluirlos en el código:

   ```powershell
   firebase functions:secrets:set CLOUDINARY_API_KEY
   firebase functions:secrets:set CLOUDINARY_API_SECRET
   ```

6. Despliega las Functions y las reglas:

   ```powershell
   firebase deploy --only functions,database,firestore:rules,storage
   ```

7. Importa los productos de muestra del código a Realtime Database y sube sus fotos a Cloudinary. El script pregunta las credenciales localmente y no las escribe en el repositorio:

   ```powershell
   .\functions\scripts\import-demo-products.ps1
   ```

   Los IDs `demo-*` hacen que la importación sea repetible sin duplicar los productos; si un producto ya existe, lo conserva.

8. Instala las dependencias de la web (`npm.cmd install`) y publica el sitio en Vercel. Luego abre `/admin` y entra con `123456`.

Cloud Functions requiere que el proyecto use el plan Blaze y tenga una cuenta de facturación. Configura alertas de presupuesto en Google Cloud. Si cambias el PIN, repite el paso 4 con el nuevo valor.

## Permisos aplicados

- `firestore.rules` bloquea todo acceso directo de clientes a Firestore, incluida la colección que guarda el hash y los intentos.
- `database.rules.json` deja el catálogo legible para la tienda y reserva escrituras a sesiones con el claim firmado `admin`.
- `storage.rules` ya no interviene en las subidas del panel: las fotos se envían a Cloudinary.
- Las Functions validan el PIN, limitan intentos por IP y firman las solicitudes de Cloudinary. El secreto de Cloudinary nunca se entrega al navegador.
- Cada producto guarda `imagenes: [{ url, publicId }]` y mantiene `imagen` como primera foto para los datos anteriores.
- La portada genera el catálogo desde Realtime Database en Vercel ISR con una caducidad de una hora. Los visitantes comparten el HTML en caché; después de publicar productos, el catálogo puede tardar hasta una hora en refrescarse.

Firebase Realtime Database y Firestore son NoSQL: no ejecutan consultas SQL. El proyecto valida entradas, limita los intentos del PIN en servidor y escapa el texto mostrado por el panel para evitar inyección de HTML.
