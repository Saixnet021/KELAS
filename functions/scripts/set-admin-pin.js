import { createHash, randomBytes, scryptSync } from 'node:crypto';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const pin = process.env.ADMIN_PIN;
if (!/^\d{6}$/.test(pin || '')) throw new Error('Define ADMIN_PIN con seis dígitos antes de ejecutar este script.');
initializeApp({ credential: applicationDefault(), projectId: 'toscano-f3a2c' });
const salt = randomBytes(16).toString('hex');
const pinHash = scryptSync(pin, salt, 64).toString('hex');
const pinHashWeb = createHash('sha256').update(`${salt}:${pin}`).digest('hex');
await getFirestore().collection('configuracion').doc('panel').set({ salt, pinHash, pinHashWeb, actualizado: FieldValue.serverTimestamp() });

const ADMIN_EMAIL = 'admin@pasteleriakelas.com';
const auth = getAuth();
try {
	const user = await auth.getUserByEmail(ADMIN_EMAIL);
	await auth.updateUser(user.uid, { password: pin });
} catch (error) {
	if (error.code !== 'auth/user-not-found') throw error;
	await auth.createUser({ email: ADMIN_EMAIL, password: pin, emailVerified: true, displayName: 'Administrador Kela\'s' });
}
console.log('PIN guardado en Firestore (configuracion/panel) y contraseña del administrador actualizada.');
