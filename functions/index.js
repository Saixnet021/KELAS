import { createHash, randomUUID, scryptSync, timingSafeEqual } from 'node:crypto';
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp } from 'firebase-admin/firestore';
import { HttpsError, onCall } from 'firebase-functions/v2/https';
import { defineSecret } from 'firebase-functions/params';

initializeApp();
const db = getFirestore();
const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const cloudinaryApiKey = defineSecret('CLOUDINARY_API_KEY');
const cloudinaryApiSecret = defineSecret('CLOUDINARY_API_SECRET');

async function consumeAttempt(ipAddress) {
	const key = createHash('sha256').update(ipAddress || 'unknown-client').digest('hex');
	const attemptRef = db.collection('intentosPin').doc(key);
	const now = Date.now();
	return db.runTransaction(async (transaction) => {
		const snapshot = await transaction.get(attemptRef);
		const state = snapshot.data() || {};
		const blockedUntil = state.bloqueadoHasta?.toMillis?.() || 0;
		if (blockedUntil > now) return false;
		const startedAt = state.inicio?.toMillis?.() || now;
		const previousAttempts = now - startedAt > WINDOW_MS ? 0 : Number(state.intentos || 0);
		if (previousAttempts >= MAX_ATTEMPTS) {
			transaction.set(attemptRef, { intentos: previousAttempts, inicio: Timestamp.fromMillis(startedAt), bloqueadoHasta: Timestamp.fromMillis(now + WINDOW_MS) });
			return false;
		}
		transaction.set(attemptRef, { intentos: previousAttempts + 1, inicio: Timestamp.fromMillis(previousAttempts ? startedAt : now), actualizado: FieldValue.serverTimestamp() });
		return true;
	});
}

export const verifyAdminPin = onCall({ region: 'us-central1', maxInstances: 5 }, async (request) => {
	const pin = request.data?.pin;
	if (typeof pin !== 'string' || !/^\d{6}$/.test(pin)) throw new HttpsError('invalid-argument', 'PIN no válido.');
	const allowed = await consumeAttempt(request.rawRequest.ip);
	if (!allowed) throw new HttpsError('resource-exhausted', 'Demasiados intentos.');
	const pinDoc = await db.collection('configuracion').doc('panel').get();
	const { salt, pinHash } = pinDoc.data() || {};
	if (typeof salt !== 'string' || typeof pinHash !== 'string') throw new HttpsError('failed-precondition', 'El PIN todavía no está configurado.');
	const expected = Buffer.from(pinHash, 'hex');
	const actual = scryptSync(pin, salt, 64);
	if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) throw new HttpsError('unauthenticated', 'PIN incorrecto.');
	const token = await getAuth().createCustomToken('kelas-catalog-admin', { admin: true });
	return { token };
});

export const createCloudinaryUploadSignature = onCall({
	region: 'us-central1',
	maxInstances: 5,
	secrets: [cloudinaryApiKey, cloudinaryApiSecret],
}, async (request) => {
	if (request.auth?.token.admin !== true) throw new HttpsError('permission-denied', 'Acceso administrador requerido.');
	const timestamp = Math.floor(Date.now() / 1000);
	const params = { folder: 'kelas/productos', public_id: randomUUID(), timestamp };
	const toSign = Object.entries(params).sort(([a], [b]) => a.localeCompare(b)).map(([key, value]) => `${key}=${value}`).join('&');
	const signature = createHash('sha1').update(`${toSign}${cloudinaryApiSecret.value()}`).digest('hex');
	return { ...params, signature, apiKey: cloudinaryApiKey.value(), cloudName: 'dohxjoeal' };
});

export const deleteCloudinaryAsset = onCall({
	region: 'us-central1',
	maxInstances: 5,
	secrets: [cloudinaryApiKey, cloudinaryApiSecret],
}, async (request) => {
	if (request.auth?.token.admin !== true) throw new HttpsError('permission-denied', 'Acceso administrador requerido.');
	const publicId = request.data?.publicId;
	if (typeof publicId !== 'string' || !/^kelas\/productos\/[a-zA-Z0-9_-]+$/.test(publicId)) throw new HttpsError('invalid-argument', 'Imagen no válida.');
	const timestamp = Math.floor(Date.now() / 1000);
	const toSign = `public_id=${publicId}&timestamp=${timestamp}`;
	const signature = createHash('sha1').update(`${toSign}${cloudinaryApiSecret.value()}`).digest('hex');
	const body = new URLSearchParams({ public_id: publicId, timestamp: String(timestamp), api_key: cloudinaryApiKey.value(), signature });
	const response = await fetch('https://api.cloudinary.com/v1_1/dohxjoeal/image/destroy', { method: 'POST', body });
	if (!response.ok) throw new HttpsError('internal', 'No se pudo borrar la foto de Cloudinary.');
	return await response.json();
});
