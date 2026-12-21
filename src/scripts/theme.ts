import { initCursorAura } from './cursor-aura';

const root = document.documentElement;
const media = window.matchMedia('(prefers-color-scheme: dark)');
const toggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
const darkSources = document.querySelectorAll<HTMLSourceElement>('source[data-theme-source="dark"]');

export function isDarkTheme(): boolean {
	const explicit = root.dataset.theme;
	return explicit === 'dark' || (!explicit && media.matches);
}

function syncThemePictures() {
	const explicit = root.dataset.theme;
	const mediaQuery =
		explicit === 'dark' ? 'all' : explicit === 'light' ? 'not all' : '(prefers-color-scheme: dark)';
	for (const source of darkSources) {
		source.media = mediaQuery;
	}
}

function syncButton() {
	if (!toggle) return;
	toggle.setAttribute(
		'aria-label',
		isDarkTheme() ? 'Switch to light mode' : 'Switch to dark mode',
	);
}

const requestAuraFrame = initCursorAura(
	document.querySelector<HTMLCanvasElement>('[data-cursor-aura]'),
	isDarkTheme,
);

syncThemePictures();
syncButton();

toggle?.addEventListener('click', () => {
	const next = isDarkTheme() ? 'light' : 'dark';
	root.dataset.theme = next;
	try {
		localStorage.setItem('theme', next);
	} catch {
		// Ignore storage restrictions (e.g. private browsing).
	}
	syncThemePictures();
	syncButton();
	requestAuraFrame();
});

media.addEventListener('change', () => {
	syncThemePictures();
	syncButton();
	requestAuraFrame();
});
