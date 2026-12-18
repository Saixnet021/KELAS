import { createHash } from 'node:crypto';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getDatabase } from 'firebase-admin/database';
import { productos } from '../../src/data/productos.js';

const cloudName = process.env.CLOUDINARY_CLOUD_NAME;
const apiKey = process.env.CLOUDINARY_API_KEY;
const apiSecret = process.env.CLOUDINARY_API_SECRET;
if (!cloudName || !apiKey || !apiSecret) throw new Error('Define CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY y CLOUDINARY_API_SECRET en el entorno.');

initializeApp({
	credential: applicationDefault(),
	projectId: 'toscano-f3a2c',
	databaseURL: 'https://toscano-f3a2c-default-rtdb.firebaseio.com',
});
const database = getDatabase();

async function uploadSampleImage(url, id) {
	const timestamp = Math.floor(Date.now() / 1000);
	const folder = 'kelas/productos';
	const publicId = `demo-${id}`;
	const params = { folder, public_id: publicId, timestamp };
	const signed = Object.entries(params).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}=${value}`).join('&');
	const signature = createHash('sha1').update(`${signed}${apiSecret}`).digest('hex');
	const body = new FormData();
	body.set('file', url);
	body.set('api_key', apiKey);
	body.set('timestamp', String(timestamp));
	body.set('folder', folder);
	body.set('public_id', publicId);
	body.set('signature', signature);
	const response = await fetch(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, { method: 'POST', body });
	const result = await response.json();
	if (!response.ok) throw new Error(`Cloudinary no pudo subir la foto del producto ${id}: ${result.error?.message || response.statusText}`);
	return { url: result.secure_url, publicId: result.public_id };
}

for (const product of productos) {
	const id = `demo-${product.id}`;
	const productRef = database.ref(`productos/${id}`);
	if ((await productRef.get()).exists()) {
		console.log(`Se conserva el producto ya existente ${id}.`);
		continue;
	}
	const image = await uploadSampleImage(product.imagen, product.id);
	const { imagen: _legacyImage, ...details } = product;
	await productRef.set({ ...details, imagen: image.url, imagenes: [image], orden: product.id - 1, actualizado: Date.now() });
	console.log(`Importado ${product.nombre} con su foto de Cloudinary.`);
}

console.log('Importación de productos de ejemplo completada.');
