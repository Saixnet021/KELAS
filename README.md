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

Antes de usar el panel, desplegar las Cloud Functions y reglas y cargar el PIN inicial y productos de ejemplo. Sigue [FIREBASE-SETUP.md](./FIREBASE-SETUP.md). El panel está en `/admin`.

No guardes claves de Cloudinary en el repositorio. La clave y el secreto van como secretos de Firebase; el script local de importación los solicita en la terminal.
