import { randomBytes, scryptSync } from 'node:crypto';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getFirestore, FieldValue } from 'firebase-admin/firestore';

const pin = process.env.ADMIN_PIN;
if (!/^\d{6}$/.test(pin || '')) throw new Error('Define ADMIN_PIN con seis dígitos antes de ejecutar este script.');
initializeApp({ credential: applicationDefault(), projectId: 'toscano-f3a2c' });
const salt = randomBytes(16).toString('hex');
const pinHash = scryptSync(pin, salt, 64).toString('hex');
await getFirestore().collection('configuracion').doc('panel').set({ salt, pinHash, actualizado: FieldValue.serverTimestamp() });
console.log('Hash del PIN guardado en Firestore: configuracion/panel.');
