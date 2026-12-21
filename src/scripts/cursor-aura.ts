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
			[0, '71, 139, 209', 0.033],
			[0.5, '71, 139, 209', 0.016],
			[1, '71, 139, 209', 0.0],
		],
		light: [
			[0, '71, 139, 209', 0.049],
			[0.5, '71, 139, 209', 0.019],
			[1, '71, 139, 209', 0.0],
		],
	},
	{
		// Primary signature-blue glow closest to the pointer.
		minRadius: 220,
		maxRadius: 340,
		widthFactor: 0.24,
		dark: [
			[0, '71, 139, 209', 0.059],
			[0.45, '71, 139, 209', 0.026],
			[1, '71, 139, 209', 0.0],
		],
		light: [
			[0, '71, 139, 209', 0.049],
			[0.45, '71, 139, 209', 0.021],
			[1, '71, 139, 209', 0.0],
		],
	},
];

const CANVAS_SCALE = 0.5;
const EPSILON_POS = 0.3;
const EPSILON_ALPHA = 0.003;

function drawGlow(
	ctx: CanvasRenderingContext2D,
	x: number,
	y: number,
	width: number,
	height: number,
	alpha: number,
	dark: boolean,
	spec: LayerSpec,
) {
	const radius = Math.min(spec.maxRadius, Math.max(spec.minRadius, width * spec.widthFactor));
	const gradient = ctx.createRadialGradient(x, y, 0, x, y, radius);
	const stops = dark ? spec.dark : spec.light;
	for (const [offset, rgb, opacity] of stops) {
		gradient.addColorStop(offset, `rgba(${rgb}, ${opacity * alpha})`);
	}
	ctx.fillStyle = gradient;
	ctx.fillRect(0, 0, width, height);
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
	let rafId = 0;

	const resize = () => {
		width = window.innerWidth;
		height = window.innerHeight;
		canvas.width = Math.max(1, Math.round(width * CANVAS_SCALE));
		canvas.height = Math.max(1, Math.round(height * CANVAS_SCALE));
		ctx.setTransform(CANVAS_SCALE, 0, 0, CANVAS_SCALE, 0, 0);
	};

	const draw = () => {
		rafId = 0;
		if (!isEnabled()) {
			ctx.clearRect(0, 0, width, height);
			alpha = 0;
			return;
		}

		leadX += (targetX - leadX) * 0.1;
		leadY += (targetY - leadY) * 0.1;
		trailX += (targetX - trailX) * 0.045;
		trailY += (targetY - trailY) * 0.045;
		alpha += (targetAlpha - alpha) * 0.08;

		ctx.clearRect(0, 0, width, height);

		if (alpha > EPSILON_ALPHA) {
			const dark = isDark();
			drawGlow(ctx, trailX, trailY, width, height, alpha, dark, LAYERS[0]);
			drawGlow(ctx, leadX, leadY, width, height, alpha, dark, LAYERS[1]);
		}

		const moving =
			Math.abs(targetX - leadX) > EPSILON_POS ||
			Math.abs(targetY - leadY) > EPSILON_POS ||
			Math.abs(targetX - trailX) > EPSILON_POS ||
			Math.abs(targetY - trailY) > EPSILON_POS ||
			Math.abs(targetAlpha - alpha) > EPSILON_ALPHA;

		if (moving) {
			rafId = window.requestAnimationFrame(draw);
		}
	};

	const requestFrame = () => {
		if (!rafId && isEnabled()) {
			rafId = window.requestAnimationFrame(draw);
		}
	};

	resize();
	window.addEventListener('resize', () => {
		resize();
		if (alpha > EPSILON_ALPHA) requestFrame();
	});

	window.addEventListener(
		'pointermove',
		(event) => {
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
		},
		{ passive: true },
	);

	const fadeOut = () => {
		targetAlpha = 0;
		requestFrame();
	};
	document.documentElement.addEventListener('pointerleave', fadeOut);
	window.addEventListener('blur', fadeOut);

	const handleCapabilityChange = () => {
		if (!isEnabled()) {
			targetAlpha = 0;
			alpha = 0;
			ctx.clearRect(0, 0, width, height);
		}
	};
	finePointer.addEventListener('change', handleCapabilityChange);
	reducedMotion.addEventListener('change', handleCapabilityChange);

	return requestFrame;
}
