const dialog = document.querySelector('#product-image-modal');
const modalImage = document.querySelector('#modal-product-image');
const modalTitle = document.querySelector('#modal-image-title');
const modalCount = document.querySelector('#modal-image-count');
let zoom = 1;
let activeImages = [];
let activeImageIndex = 0;

const filters = document.querySelector('[data-filters]');
const grid = document.querySelector('[data-product-grid]');
const status = document.querySelector('#catalog-status');
if (grid) {
	const cards = [...grid.querySelectorAll('.product-card')];
	const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
	if (!reduceMotion && 'IntersectionObserver' in window) {
		cards.forEach((card, index) => {
			card.classList.add('motion-ready');
			card.style.setProperty('--reveal-order', String(index % 6));
		});
		const observer = new IntersectionObserver((entries) => {
			entries.forEach((entry) => {
				if (entry.isIntersecting) {
					entry.target.classList.add('is-visible');
					observer.unobserve(entry.target);
				}
			});
		}, { threshold: 0.08, rootMargin: '0px 0px -24px 0px' });
		cards.forEach((card) => observer.observe(card));
	} else cards.forEach((card) => card.classList.add('is-visible'));
}
filters?.addEventListener('click', (event) => {
	const button = event.target.closest('[data-filter]');
	if (!button || !grid) return;
	filters.querySelectorAll('[data-filter]').forEach((item) => {
		const active = item === button;
		item.classList.toggle('active', active);
		item.setAttribute('aria-pressed', String(active));
	});
	let count = 0;
	grid.querySelectorAll('[data-category]').forEach((card) => {
		const show = button.dataset.filter === 'todos' || card.dataset.category === button.dataset.filter;
		card.hidden = !show;
		if (show) count += 1;
	});
	status.textContent = count ? '' : 'Todavía no hay productos en esta categoría.';
});

function setZoom(value) {
	zoom = Math.min(3, Math.max(1, value));
	modalImage.style.transform = `scale(${zoom})`;
	dialog.querySelector('[data-zoom="reset"]').textContent = `${Math.round(zoom * 100)}%`;
}

function showImage() {
	modalImage.src = activeImages[activeImageIndex] || '';
	modalCount.textContent = activeImages.length > 1 ? `${activeImageIndex + 1} / ${activeImages.length}` : '';
	dialog.querySelector('[data-gallery="prev"]').hidden = activeImages.length < 2;
	dialog.querySelector('[data-gallery="next"]').hidden = activeImages.length < 2;
	setZoom(1);
}

document.addEventListener('click', (event) => {
	const trigger = event.target.closest('[data-product-image]');
	if (trigger) {
		activeImages = JSON.parse(trigger.dataset.images || '[]');
		activeImageIndex = 0;
		modalImage.alt = trigger.dataset.alt || '';
		modalTitle.textContent = trigger.dataset.alt || 'Foto del producto';
		showImage();
		dialog.showModal();
		return;
	}
	if (event.target.closest('[data-modal-close]')) dialog.close();
	if (event.target === dialog) dialog.close();
	const zoomButton = event.target.closest('[data-zoom]');
	if (zoomButton?.dataset.zoom === 'in') setZoom(zoom + 0.25);
	if (zoomButton?.dataset.zoom === 'out') setZoom(zoom - 0.25);
	if (zoomButton?.dataset.zoom === 'reset') setZoom(1);
	const galleryButton = event.target.closest('[data-gallery]');
	if (galleryButton && activeImages.length > 1) {
		activeImageIndex = (activeImageIndex + (galleryButton.dataset.gallery === 'next' ? 1 : -1) + activeImages.length) % activeImages.length;
		showImage();
	}
});

dialog?.addEventListener('close', () => {
	modalImage.src = '';
	modalImage.alt = '';
	activeImages = [];
	activeImageIndex = 0;
});

dialog?.addEventListener('wheel', (event) => {
	if (!dialog.open) return;
	event.preventDefault();
	setZoom(zoom + (event.deltaY < 0 ? 0.1 : -0.1));
}, { passive: false });
