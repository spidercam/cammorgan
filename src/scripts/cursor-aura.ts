type Stop = readonly [offset: number, rgb: string, opacity: number];

interface LayerSpec {
	minRadius: number;
	maxRadius: number;
	widthFactor: number;
	dark: readonly Stop[];
	light: readonly Stop[];
}

const LAYERS: readonly LayerSpec[] = [
	{
		// Secondary slower halo for a soft, fluid drift.
		minRadius: 300,
		maxRadius: 460,
		widthFactor: 0.34,
		dark: [
			[0, '92, 206, 224', 0.095],
			[0.5, '116, 128, 255', 0.045],
			[1, '116, 128, 255', 0],
		],
		light: [
			[0, '114, 218, 226', 0.14],
			[0.5, '136, 146, 255', 0.055],
			[1, '136, 146, 255', 0],
		],
	},
	{
		// Primary signature-blue glow closest to the pointer.
		minRadius: 220,
		maxRadius: 340,
		widthFactor: 0.24,
		dark: [
			[0, '104, 174, 255', 0.17],
			[0.45, '54, 128, 232', 0.075],
			[1, '54, 128, 232', 0],
		],
		light: [
			[0, '48, 134, 245', 0.14],
			[0.45, '88, 166, 255', 0.06],
			[1, '88, 166, 255', 0],
		],
	},
];

interface LayerSprite {
	canvas: HTMLCanvasElement;
	radius: number;
}

const CANVAS_SCALE = 0.5;
const EPSILON_POS = 0.3;
const EPSILON_ALPHA = 0.003;
const LEAD_RATE = 6.32;
const TRAIL_RATE = 2.76;
const ALPHA_RATE = 5.0;
const MAX_DT = 0.05;

function createLayerSprite(width: number, dark: boolean, spec: LayerSpec): LayerSprite {
	const radius = Math.min(spec.maxRadius, Math.max(spec.minRadius, width * spec.widthFactor));
	const scaledRadius = radius * CANVAS_SCALE;
	const size = Math.max(1, Math.ceil(scaledRadius * 2));
	const center = size / 2;
	const sprite = document.createElement('canvas');
	sprite.width = size;
	sprite.height = size;
	const sctx = sprite.getContext('2d');
	if (sctx) {
		const gradient = sctx.createRadialGradient(center, center, 0, center, center, scaledRadius);
		const stops = dark ? spec.dark : spec.light;
		for (const [offset, rgb, opacity] of stops) {
			gradient.addColorStop(offset, `rgba(${rgb}, ${opacity})`);
		}
		sctx.fillStyle = gradient;
		sctx.fillRect(0, 0, size, size);
	}
	return { canvas: sprite, radius };
}

function drawSprite(ctx: CanvasRenderingContext2D, sprite: LayerSprite, x: number, y: number) {
	const diameter = sprite.radius * 2;
	ctx.drawImage(sprite.canvas, x - sprite.radius, y - sprite.radius, diameter, diameter);
}

export function initCursorAura(
	canvas: HTMLCanvasElement | null,
	isDark: () => boolean,
): () => void {
	const ctx = canvas?.getContext('2d');
	if (!canvas || !ctx) return () => {};

	const finePointer = window.matchMedia('(hover: hover) and (pointer: fine)');
	const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
	const isEnabled = () => finePointer.matches && !reducedMotion.matches;

	let width = 0;
	let height = 0;
	let targetX = 0;
	let targetY = 0;
	let leadX = 0;
	let leadY = 0;
	let trailX = 0;
	let trailY = 0;
	let alpha = 0;
	let targetAlpha = 0;
	let initialized = false;
	let attached = false;
	let rafId = 0;
	let lastTime = 0;
	let sprites: LayerSprite[] = [];
	let spritesDark: boolean | null = null;

	const rebuildSprites = (dark: boolean) => {
		if (width <= 0) return;
		sprites = LAYERS.map((spec) => createLayerSprite(width, dark, spec));
		spritesDark = dark;
	};

	const resize = () => {
		width = window.innerWidth;
		height = window.innerHeight;
		canvas.width = Math.max(1, Math.round(width * CANVAS_SCALE));
		canvas.height = Math.max(1, Math.round(height * CANVAS_SCALE));
		ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
		rebuildSprites(isDark());
	};

	const draw = (now: number) => {
		rafId = 0;
		if (!isEnabled()) {
			ctx.clearRect(0, 0, width, height);
			alpha = 0;
			lastTime = 0;
			return;
		}

		const dt = lastTime ? Math.min(MAX_DT, Math.max(0, (now - lastTime) / 1000)) : 1 / 60;
		lastTime = now;

		const leadStep = 1 - Math.exp(-LEAD_RATE * dt);
		const trailStep = 1 - Math.exp(-TRAIL_RATE * dt);
		const alphaStep = 1 - Math.exp(-ALPHA_RATE * dt);

		leadX += (targetX - leadX) * leadStep;
		leadY += (targetY - leadY) * leadStep;
		trailX += (targetX - trailX) * trailStep;
		trailY += (targetY - trailY) * trailStep;
		alpha += (targetAlpha - alpha) * alphaStep;

		ctx.clearRect(0, 0, width, height);

		if (alpha > EPSILON_ALPHA) {
			const dark = isDark();
			if (sprites.length !== LAYERS.length || spritesDark !== dark) {
				rebuildSprites(dark);
			}
			ctx.save();
			ctx.globalAlpha = alpha;
			drawSprite(ctx, sprites[0], trailX, trailY);
			drawSprite(ctx, sprites[1], leadX, leadY);
			ctx.restore();
		}

		const moving =
			Math.abs(targetX - leadX) > EPSILON_POS ||
			Math.abs(targetY - leadY) > EPSILON_POS ||
			Math.abs(targetX - trailX) > EPSILON_POS ||
			Math.abs(targetY - trailY) > EPSILON_POS ||
			Math.abs(targetAlpha - alpha) > EPSILON_ALPHA;

		if (moving) {
			rafId = window.requestAnimationFrame(draw);
		} else {
			lastTime = 0;
		}
	};

	const requestFrame = () => {
		if (!rafId && isEnabled()) {
			rafId = window.requestAnimationFrame(draw);
		}
	};

	const onResize = () => {
		resize();
		if (alpha > EPSILON_ALPHA) requestFrame();
	};

	const onPointerMove = (event: PointerEvent) => {
		if (event.pointerType === 'touch' || !isEnabled()) return;
		targetX = event.clientX;
		targetY = event.clientY;
		if (!initialized) {
			leadX = trailX = targetX;
			leadY = trailY = targetY;
			initialized = true;
		}
		targetAlpha = 1;
		requestFrame();
	};

	const fadeOut = () => {
		targetAlpha = 0;
		requestFrame();
	};

	const attach = () => {
		if (attached) return;
		attached = true;
		resize();
		window.addEventListener('resize', onResize);
		window.addEventListener('pointermove', onPointerMove, { passive: true });
		document.documentElement.addEventListener('pointerleave', fadeOut);
		window.addEventListener('blur', fadeOut);
	};

	const detach = () => {
		if (rafId) {
			window.cancelAnimationFrame(rafId);
			rafId = 0;
		}
		targetAlpha = 0;
		alpha = 0;
		lastTime = 0;
		initialized = false;
		if (attached) {
			attached = false;
			window.removeEventListener('resize', onResize);
			window.removeEventListener('pointermove', onPointerMove);
			document.documentElement.removeEventListener('pointerleave', fadeOut);
			window.removeEventListener('blur', fadeOut);
			ctx.clearRect(0, 0, width, height);
		}
	};

	if (isEnabled()) {
		attach();
	}

	const handleCapabilityChange = () => {
		if (isEnabled()) {
			attach();
		} else {
			detach();
		}
	};
	finePointer.addEventListener('change', handleCapabilityChange);
	reducedMotion.addEventListener('change', handleCapabilityChange);

	return requestFrame;
}
