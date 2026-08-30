/**
 * Confettis de célébration, en canvas plein écran, sans dépendance.
 *
 * Le canvas est créé à la demande, réutilisé entre deux salves, et retiré du DOM dès
 * que la dernière particule est éteinte : rien ne subsiste par-dessus la page.
 */

interface Particle {
	x: number;
	y: number;
	vx: number;
	vy: number;
	rotation: number;
	spin: number;
	width: number;
	height: number;
	color: string;
	life: number;
}

const GRAVITY = 0.28;
const DRAG = 0.992;
const FADE_FROM = 0.35;

let canvas: HTMLCanvasElement | null = null;
let context: CanvasRenderingContext2D | null = null;
let particles: Particle[] = [];
let frame = 0;

const DEFAULT_COLORS = ['#ff4655', '#ffb545', '#4ad9c0', '#7b8cff', '#f2f5f8'];

function ensureCanvas(): CanvasRenderingContext2D | null {
	if (!canvas) {
		canvas = document.createElement('canvas');
		canvas.style.cssText =
			'position:fixed;inset:0;width:100%;height:100%;pointer-events:none;z-index:9999';
		canvas.setAttribute('aria-hidden', 'true');
		document.body.appendChild(canvas);
		context = canvas.getContext('2d');
	}

	// Redimensionné à chaque salve : la fenêtre a pu changer entre-temps.
	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	canvas.width = window.innerWidth * dpr;
	canvas.height = window.innerHeight * dpr;
	context?.setTransform(dpr, 0, 0, dpr, 0, 0);

	return context;
}

function teardown() {
	canvas?.remove();
	canvas = null;
	context = null;
	particles = [];
	frame = 0;
}

function tick() {
	const ctx = context;
	if (!ctx || !canvas) return;

	const dpr = Math.min(window.devicePixelRatio || 1, 2);
	ctx.clearRect(0, 0, canvas.width / dpr, canvas.height / dpr);

	const height = window.innerHeight;
	particles = particles.filter((p) => {
		p.vx *= DRAG;
		p.vy = p.vy * DRAG + GRAVITY;
		p.x += p.vx;
		p.y += p.vy;
		p.rotation += p.spin;
		p.life -= 0.006;

		// Une particule sortie par le bas ne remontera pas : inutile de la garder.
		if (p.life <= 0 || p.y > height + 40) return false;

		ctx.save();
		ctx.translate(p.x, p.y);
		ctx.rotate(p.rotation);
		ctx.globalAlpha = p.life < FADE_FROM ? p.life / FADE_FROM : 1;
		ctx.fillStyle = p.color;
		// Rectangle aplati verticalement selon la rotation : illusion de papier qui tourne.
		ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height * Math.abs(Math.cos(p.rotation)));
		ctx.restore();

		return true;
	});

	if (particles.length === 0) {
		teardown();
		return;
	}

	frame = requestAnimationFrame(tick);
}

export interface ConfettiOptions {
	/** Origine de la salve en fraction du viewport, par défaut le centre-haut. */
	origin?: { x: number; y: number };
	/** Palette des particules. */
	colors?: string[];
	count?: number;
}

/**
 * Lance une salve. Sans effet si l'utilisateur a demandé à réduire les animations —
 * le résultat lui est de toute façon annoncé par le texte.
 */
export function celebrate(options: ConfettiOptions = {}): void {
	if (typeof window === 'undefined') return;
	if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

	const ctx = ensureCanvas();
	if (!ctx) return;

	const { origin = { x: 0.5, y: 0.42 }, colors = DEFAULT_COLORS, count = 110 } = options;
	const originX = origin.x * window.innerWidth;
	const originY = origin.y * window.innerHeight;

	for (let i = 0; i < count; i++) {
		// Éventail vers le haut, largement ouvert, avec des vitesses très inégales :
		// des vitesses uniformes donneraient un front net et artificiel.
		const angle = -Math.PI / 2 + (Math.random() - 0.5) * 2.1;
		const speed = 6 + Math.random() * 11;
		particles.push({
			x: originX + (Math.random() - 0.5) * 40,
			y: originY,
			vx: Math.cos(angle) * speed,
			vy: Math.sin(angle) * speed,
			rotation: Math.random() * Math.PI * 2,
			spin: (Math.random() - 0.5) * 0.3,
			width: 6 + Math.random() * 5,
			height: 9 + Math.random() * 6,
			color: colors[Math.floor(Math.random() * colors.length)],
			life: 1
		});
	}

	// Un seul rAF en vol, quelle que soit la salve en cours.
	if (!frame) frame = requestAnimationFrame(tick);
}

/** Interrompt la salve en cours (changement de page, nouveau lancer). */
export function stopConfetti(): void {
	if (frame) cancelAnimationFrame(frame);
	teardown();
}
