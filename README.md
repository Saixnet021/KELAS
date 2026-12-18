# Pastelería Kela's

Sitio de catálogo hecho con Astro, Tailwind y Firebase. La portada usa ISR en Vercel (caducidad de una hora) y carga el catálogo desde Firebase Realtime Database durante la regeneración. Cada producto puede incluir varias fotos alojadas en Cloudinary.

## Desarrollo

```sh
npm install
npm run dev
```

## Producción en Vercel

Conecta este repositorio a Vercel y usa `npm run build` como comando de construcción. El adaptador `@astrojs/vercel` configura las rutas para ISR; `/admin` es estática y su sesión se maneja en el navegador con Firebase Authentication.

## Firebase y Cloudinary

El login del panel funciona sin Cloud Functions ni plan Blaze: `/admin` compara el PIN contra el hash público de Firestore y luego inicia sesión en Firebase Auth. Revisa [FIREBASE-SETUP.md](./FIREBASE-SETUP.md) para cambiar el PIN, desplegar reglas y ver el estado de las fotos. El panel está en `/admin`.

No guardes claves de Cloudinary en el repositorio. Las fotos nuevas del panel aún dependen de las Cloud Functions de firma de Cloudinary; para subirlas sin plan Blaze, mueve la firma a un endpoint propio con las credenciales en variables de entorno.
