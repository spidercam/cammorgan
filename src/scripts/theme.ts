import { initCursorAura } from './cursor-aura';

const root = document.documentElement;
const media = window.matchMedia('(prefers-color-scheme: dark)');
const toggle = document.querySelector<HTMLButtonElement>('[data-theme-toggle]');
const themeColorMetas = document.querySelectorAll<HTMLMetaElement>('meta[data-theme-color]');
// Keep previews inert until the saved preference is applied. Without JS the
// browser renders the same picture markup using the system color scheme.
const darkSources: HTMLSourceElement[] = [];
for (const preview of document.querySelectorAll('noscript[data-preview]')) {
	const template = document.createElement('template');
	template.innerHTML = preview.textContent;
	const source = template.content.querySelector<HTMLSourceElement>(
		'source[data-theme-source="dark"]',
	);
	if (source) {
		source.media = themeMedia();
		darkSources.push(source);
	}
	preview.replaceWith(template.content);
}

function isDarkTheme(): boolean {
	const explicit = root.dataset.theme;
	return explicit === 'dark' || (!explicit && media.matches);
}

function themeMedia() {
	const explicit = root.dataset.theme;
	return explicit === 'dark'
		? 'all'
		: explicit === 'light'
			? 'not all'
			: '(prefers-color-scheme: dark)';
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
	for (const source of darkSources) source.media = themeMedia();
	syncThemeColor();
	syncButton();
	requestAuraFrame();
});

media.addEventListener('change', () => {
	syncButton();
	requestAuraFrame();
});
