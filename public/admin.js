import { initializeApp } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-app.js';
import { browserLocalPersistence, getAuth, onAuthStateChanged, setPersistence, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-auth.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-functions.js';
import { getDatabase, onValue, push, ref, remove, set, update } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-database.js';
import { doc, getDoc, getFirestore } from 'https://www.gstatic.com/firebasejs/11.10.0/firebase-firestore.js';
import { firebaseConfig } from '/firebase-config.js';

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const firestore = getFirestore(app);
const functions = getFunctions(app, 'us-central1');
const db = getDatabase(app);
const ADMIN_EMAIL = 'admin@pasteleriakelas.com';
const $ = (selector) => document.querySelector(selector);
const loginPanel = $('#login-panel');
const adminPanel = $('#admin-panel');
const message = $('#admin-message');
const form = $('#product-form');
const list = $('#product-list');
let products = [];
let editingId = null;
let selectedFiles = [];
let existingImages = [];
let stopProductsListener;

const showMessage = (element, text, error = false) => { element.textContent = text; element.className = `text-sm ${error ? 'text-red-700' : 'text-emerald-800'}`; };
const safe = (value = '') => String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const productRef = (id) => ref(db, `productos/${id}`);
const cloudinarySignature = httpsCallable(functions, 'createCloudinaryUploadSignature');
const removeCloudinaryAsset = httpsCallable(functions, 'deleteCloudinaryAsset');

async function sha256Hex(text) {
	const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
	return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

await setPersistence(auth, browserLocalPersistence);
onAuthStateChanged(auth, async (user) => {
	if (stopProductsListener) { stopProductsListener(); stopProductsListener = undefined; }
	const isAdmin = user?.email === ADMIN_EMAIL;
	if (user && !isAdmin) await signOut(auth);
	loginPanel.classList.toggle('hidden', isAdmin);
	adminPanel.classList.toggle('hidden', !isAdmin);
	if (isAdmin) stopProductsListener = onValue(ref(db, 'productos'), (snapshot) => {
		products = Object.entries(snapshot.val() || {}).map(([id, product]) => ({ id, ...product })).sort((a, b) => (a.orden ?? 0) - (b.orden ?? 0));
		renderList();
	}, (error) => showMessage(message, error.message, true));
});

$('#login-form').addEventListener('submit', async (event) => {
	event.preventDefault();
	const pinInput = event.currentTarget.elements.pin;
	const pin = pinInput.value.trim();
	if (!/^\d{6}$/.test(pin)) { showMessage($('#login-message'), 'Escribe los 6 números del PIN.', true); return; }
	const button = event.currentTarget.querySelector('button[type="submit"]');
	button.disabled = true;
	showMessage($('#login-message'), 'Verificando PIN…');
	try {
		const panelDoc = await getDoc(doc(firestore, 'configuracion', 'panel'));
		const { salt, pinHashWeb } = panelDoc.data() || {};
		if (!panelDoc.exists() || typeof salt !== 'string' || typeof pinHashWeb !== 'string') throw new Error('missing-config');
		const candidate = await sha256Hex(`${salt}:${pin}`);
		if (candidate !== pinHashWeb) throw new Error('wrong-pin');
		await signInWithEmailAndPassword(auth, ADMIN_EMAIL, pin);
	} catch (error) {
		const wrongPin = error?.message === 'wrong-pin' || ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found'].includes(error?.code);
		showMessage($('#login-message'), wrongPin ? 'PIN incorrecto.' : 'No se pudo verificar el PIN. Revisa la conexión e inténtalo de nuevo.', true);
		pinInput.value = '';
		pinInput.focus();
	} finally { button.disabled = false; }
});
$('#logout-button').addEventListener('click', () => signOut(auth));

$('#photo-input').addEventListener('change', (event) => {
	selectedFiles = [...(event.target.files || [])];
	if (selectedFiles.length + existingImages.length > 6 || selectedFiles.some((file) => !['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024)) {
		showMessage(message, 'Puedes usar hasta 6 fotos JPG, PNG o WEBP de 8 MB cada una.', true);
		event.target.value = '';
		selectedFiles = [];
		return;
	}
	renderPhotoPreviews();
});

function renderPhotoPreviews() {
	const preview = $('#photo-preview');
	preview.innerHTML = [...existingImages.map((image) => image.url), ...selectedFiles.map((file) => URL.createObjectURL(file))]
		.map((url) => `<img src="${safe(url)}" alt="Foto del producto" class="h-20 w-full rounded-lg object-cover">`).join('');
	$('#photo-preview-wrap').classList.toggle('hidden', !preview.innerHTML);
}

async function uploadToCloudinary(file) {
	const { data } = await cloudinarySignature();
	const body = new FormData();
	body.set('file', file);
	body.set('api_key', data.apiKey);
	body.set('timestamp', String(data.timestamp));
	body.set('folder', data.folder);
	body.set('public_id', data.public_id);
	body.set('signature', data.signature);
	const response = await fetch(`https://api.cloudinary.com/v1_1/${data.cloudName}/image/upload`, { method: 'POST', body });
	const result = await response.json();
	if (!response.ok) throw new Error(result.error?.message || 'Cloudinary rechazó una foto.');
	return { url: result.secure_url, publicId: result.public_id };
}

form.addEventListener('submit', async (event) => {
	event.preventDefault();
	const button = $('#save-button');
	const data = new FormData(form);
	if (!editingId && !selectedFiles.length) { showMessage(message, 'Elige al menos una foto antes de publicar.', true); return; }
	button.disabled = true;
	showMessage(message, 'Guardando producto…');
	try {
		let id = editingId;
		if (!id) id = push(ref(db, 'productos')).key;
		const oldProduct = products.find((product) => product.id === id);
		const images = [...existingImages, ...await Promise.all(selectedFiles.map(uploadToCloudinary))];
		const currentOrder = oldProduct?.orden;
		const product = { nombre: data.get('nombre').trim(), categoria: data.get('categoria'), precio: String(data.get('precio') || '').trim(), descripcion: String(data.get('descripcion') || '').trim(), imagen: images[0]?.url || '', imagenes: images, orden: currentOrder ?? products.length, actualizado: Date.now() };
		await set(productRef(id), product);
		resetForm();
		showMessage(message, 'Producto guardado y publicado en el catálogo.');
	} catch (error) { showMessage(message, `No se pudo guardar: ${error.message}`, true); }
	finally { button.disabled = false; }
});

function resetForm() {
	form.reset(); editingId = null; selectedFiles = []; existingImages = [];
	$('#photo-input').required = true;
	$('#form-title').textContent = 'Agregar al catálogo';
	$('#save-button').textContent = 'Publicar producto';
	$('#cancel-edit').classList.add('hidden');
	renderPhotoPreviews();
}
$('#cancel-edit').addEventListener('click', resetForm);

function renderList() {
	if (!products.length) { list.innerHTML = '<div class="admin-panel p-6 text-sm text-[#74645b]">Todavía no hay productos. Agrega el primero con el formulario.</div>'; return; }
	list.innerHTML = products.map((product, index) => `<article class="admin-panel flex gap-3 p-3"><img src="${safe(product.imagenes?.[0]?.url || product.imagen)}" alt="" class="h-20 w-20 shrink-0 rounded-lg object-cover"><div class="min-w-0 flex-1"><p class="truncate font-bold">${safe(product.nombre)}</p><p class="text-sm text-[#74645b]">${safe(product.categoria)} · ${product.imagenes?.length || (product.imagen ? 1 : 0)} fotos${product.precio ? ` · S/ ${safe(product.precio)}` : ''}</p><div class="mt-2 flex flex-wrap gap-2"><button data-action="up" data-id="${product.id}" class="admin-small" ${index === 0 ? 'disabled' : ''}>↑ Subir</button><button data-action="down" data-id="${product.id}" class="admin-small" ${index === products.length - 1 ? 'disabled' : ''}>↓ Bajar</button><button data-action="edit" data-id="${product.id}" class="admin-small">Editar</button><button data-action="delete" data-id="${product.id}" class="admin-small danger">Eliminar</button></div></div></article>`).join('');
}

list.addEventListener('click', async (event) => {
	const button = event.target.closest('[data-action]');
	if (!button) return;
	const index = products.findIndex((product) => product.id === button.dataset.id);
	const product = products[index];
	if (!product) return;
	if (button.dataset.action === 'edit') {
		editingId = product.id;
		$('#photo-input').required = false;
		existingImages = Array.isArray(product.imagenes) ? product.imagenes.map((image) => typeof image === 'string' ? { url: image, publicId: '' } : image) : product.imagen ? [{ url: product.imagen, publicId: '' }] : [];
		selectedFiles = [];
		renderPhotoPreviews();
		for (const key of ['nombre', 'categoria', 'precio', 'descripcion']) form.elements[key].value = product[key] || '';
		$('#form-title').textContent = 'Editar producto'; $('#save-button').textContent = 'Guardar cambios'; $('#cancel-edit').classList.remove('hidden');
		window.scrollTo({ top: 0, behavior: 'smooth' });
	} else if (button.dataset.action === 'delete') {
		if (!confirm(`¿Eliminar ${product.nombre} del catálogo?`)) return;
		try {
			await remove(productRef(product.id));
			const images = Array.isArray(product.imagenes) ? product.imagenes : [];
			await Promise.all(images.filter((image) => image.publicId).map((image) => removeCloudinaryAsset({ publicId: image.publicId }).catch(() => {})));
			showMessage(message, 'Producto eliminado.');
		}
		catch (error) { showMessage(message, `No se pudo eliminar: ${error.message}`, true); }
	} else {
		const otherIndex = index + (button.dataset.action === 'up' ? -1 : 1);
		if (!products[otherIndex]) return;
		const next = [...products]; [next[index], next[otherIndex]] = [next[otherIndex], next[index]];
		try { await Promise.all(next.map((item, order) => update(productRef(item.id), { orden: order }))); }
		catch (error) { showMessage(message, `No se pudo cambiar el orden: ${error.message}`, true); }
	}
});
