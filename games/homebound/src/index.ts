import { createAudioT0 } from "./audio/t0/synth";
import { createDesktopInput } from "./input/desktop";
import type { MountOptions } from "./public-api";
import {
	createFrameClock,
	frameAlpha,
	planSteps,
	resetFrameClock,
} from "./runtime/clock";
import { createOverlay } from "./runtime/overlay";
import { createPerfWindow, percentile, pushSample } from "./runtime/perf";
import {
	applyTuningToSim,
	clearDebugTuning,
	type DebugTuning,
	DEFAULT_DEBUG_TUNING,
	loadDebugTuning,
	saveDebugTuning,
} from "./runtime/tuning";
import { createTuningPanel, type TuningPanel } from "./runtime/tuning-panel";
import { createCommand } from "./sim/commands";
import { clearEvents } from "./sim/events";
import { snapshotOf } from "./sim/snapshot";
import { step } from "./sim/step";
import { createWorld, DIR_WAVE, STAT, type World } from "./sim/world";
import { createSkyView, PALETTES } from "./view/t0/sky";

export type { MountOptions };

function randomSeed(): number {
	return crypto.getRandomValues(new Uint32Array(1))[0] ?? 1;
}

function debugLines(
	w: World,
	frames: ReturnType<typeof createPerfWindow>,
	sim: ReturnType<typeof createPerfWindow>,
	fps: number,
	audioLatencyMs: number,
): string[] {
	const g = w.guns;
	return [
		`FPS ${fps.toFixed(0)} · FRAME p95 ${percentile(frames, 0.95).toFixed(2)} ms p99 ${percentile(frames, 0.99).toFixed(2)} ms · STEP p99 ${percentile(sim, 0.99).toFixed(3)} ms`,
		`HEAT L ${g.heat[0]?.toFixed(2)} R ${g.heat[1]?.toFixed(2)} · BARREL L ${g.barrel[0] ? "BURNT" : "OK"} R ${g.barrel[1] ? "BURNT" : "OK"}`,
		`AUDIO OUTPUT LATENCY ${audioLatencyMs.toFixed(1)} ms`,
		`TICK ${w.tick} · BULLETS ${w.bullets.count} · WAVE ${w.director[DIR_WAVE]} · SHOTS ${w.stats[STAT.shots]} · HITS ${w.stats[STAT.hits]} · KILLS ${w.stats[STAT.kills]} · DROPPED ${w.events.dropped}`,
	];
}

export function mount(el: HTMLElement, opts: MountOptions = {}): () => void {
	const root = document.createElement("div");
	root.style.cssText =
		"position:relative;width:100%;height:100%;overflow:hidden;background:#000;user-select:none;cursor:crosshair";
	const canvas = document.createElement("canvas");
	canvas.style.cssText =
		"position:absolute;inset:0;width:100%;height:100%;display:block";
	root.appendChild(canvas);
	el.appendChild(root);

	const palette = opts.palette ?? "green";
	const view = createSkyView(canvas, palette);
	const world = createWorld(opts.seed ?? randomSeed());
	const snapshot = snapshotOf(world);
	const cmd = createCommand();
	const audio = createAudioT0();
	const clock = createFrameClock(performance.now());
	const frames = createPerfWindow(600);
	const sim = createPerfWindow(600);
	const storage = opts.debug ? window.localStorage : null;
	const tuning = opts.debug
		? loadDebugTuning(storage)
		: { ...DEFAULT_DEBUG_TUNING };
	let paused = true;
	let alpha = 0;
	let showDebug = false;
	let frameCount = 0;
	let fpsWindowStart = performance.now();
	let fps = 0;

	const input = createDesktopInput(canvas, {
		sensitivityUrad: tuning.sensitivityUrad,
		onLockChange: (locked) => {
			paused = !locked;
			overlay.setVisible(!locked);
			if (locked) {
				tuningPanel?.setOpen(false);
				resetFrameClock(clock, performance.now());
				audio.start();
			} else {
				audio.suspend();
			}
		},
	});

	const applyTuning = (next: DebugTuning) => {
		applyTuningToSim(world.tuning, next);
		view.setTuning({
			tracerStreakMs: next.tracerStreakMs,
			sparkMs: next.sparkMs,
			sparkScale: next.sparkScale,
		});
		input.setSensitivity(next.sensitivityUrad);
	};
	applyTuning(tuning);

	let tuningPanel: TuningPanel | null = null;
	const toggleTuning = () => {
		if (!tuningPanel) return;
		const nextOpen = !tuningPanel.isOpen();
		if (nextOpen && input.isLocked()) input.releaseLock();
		tuningPanel.setOpen(nextOpen);
	};

	const overlay = createOverlay(root, {
		ink: PALETTES[palette].ink,
		onStart: () => {
			tuningPanel?.setOpen(false);
			audio.start();
			input.requestLock();
		},
		onExit: opts.onExit,
		onToggleTuning: opts.debug ? toggleTuning : undefined,
	});

	if (opts.debug) {
		tuningPanel = createTuningPanel(root, {
			ink: PALETTES[palette].ink,
			initial: tuning,
			onChange: (next) => {
				applyTuning(next);
				saveDebugTuning(storage, next);
			},
			onReset: () => {
				clearDebugTuning(storage);
				applyTuning({ ...DEFAULT_DEBUG_TUNING });
			},
			onClose: () => tuningPanel?.setOpen(false),
		});
	}

	const resize = () => {
		const rect = root.getBoundingClientRect();
		view.resize(rect.width, rect.height, window.devicePixelRatio || 1);
	};
	const observer = new ResizeObserver(resize);
	observer.observe(root);
	resize();

	const onVisibility = () => {
		if (document.hidden) input.releaseLock();
	};
	const onKey = (event: KeyboardEvent) => {
		if (!opts.debug) return;
		if (event.code === "Backquote") showDebug = !showDebug;
		else if (event.code === "KeyT") toggleTuning();
	};
	document.addEventListener("visibilitychange", onVisibility);
	window.addEventListener("keydown", onKey);

	let raf = 0;
	const frame = (now: number) => {
		raf = requestAnimationFrame(frame);
		const t0 = performance.now();
		if (!paused) {
			const steps = planSteps(clock, now);
			for (let i = 0; i < steps; i++) {
				const s0 = performance.now();
				input.drain(cmd);
				step(world, cmd);
				pushSample(sim, performance.now() - s0);
			}
			alpha = frameAlpha(clock);
		}
		view.consume(world.events, now);
		audio.consume(world.events, world.tick);
		clearEvents(world.events);
		view.render(snapshot, alpha, now);
		audio.update(snapshot);
		pushSample(frames, performance.now() - t0);
		frameCount++;
		if (now - fpsWindowStart >= 500) {
			fps = (frameCount * 1000) / (now - fpsWindowStart);
			frameCount = 0;
			fpsWindowStart = now;
			view.debugLines = showDebug
				? debugLines(world, frames, sim, fps, audio.latencyMs())
				: null;
		}
	};
	raf = requestAnimationFrame(frame);

	return () => {
		cancelAnimationFrame(raf);
		observer.disconnect();
		document.removeEventListener("visibilitychange", onVisibility);
		window.removeEventListener("keydown", onKey);
		input.dispose();
		audio.dispose();
		tuningPanel?.dispose();
		overlay.dispose();
		root.remove();
	};
}
