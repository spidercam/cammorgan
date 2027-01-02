import { initCursorAura } from './cursor-aura';

const root = document.documentElement;
const media = window.matchMedia('(prefers-color-scheme: dark)');
const toggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
const themeColorMetas = document.querySelectorAll<HTMLMetaElement>('meta[data-theme-color]');

function isDarkTheme(): boolean {
	const explicit = root.dataset.theme;
	return explicit === 'dark' || (!explicit && media.matches);
}

function syncThemeColor() {
	const explicit = root.dataset.theme;
	for (const meta of themeColorMetas) {
		const tone = meta.dataset.themeColor;
		meta.media = explicit
			? explicit === tone
				? 'all'
				: 'not all'
			: `(prefers-color-scheme: ${tone})`;
	}
}

function syncButton() {
	if (!toggle) return;
	toggle.setAttribute('aria-label', isDarkTheme() ? 'Switch to light mode' : 'Switch to dark mode');
}

const requestAuraFrame = initCursorAura(
	document.querySelector<HTMLCanvasElement>('[data-cursor-aura]'),
	isDarkTheme,
);

syncThemeColor();
syncButton();

toggle?.addEventListener('click', () => {
	const next = isDarkTheme() ? 'light' : 'dark';
	root.dataset.theme = next;
	try {
		localStorage.setItem('theme', next);
	} catch {
		// Ignore storage restrictions (e.g. private browsing).
	}
	syncThemeColor();
	syncButton();
	requestAuraFrame();
});

media.addEventListener('change', () => {
	syncButton();
	requestAuraFrame();
});

window.addEventListener('storage', (event) => {
	if (event.key !== 'theme' && event.key !== null) return;
	if (event.newValue === 'light' || event.newValue === 'dark') {
		root.dataset.theme = event.newValue;
	} else {
		delete root.dataset.theme;
	}
	syncThemeColor();
	syncButton();
	requestAuraFrame();
});
