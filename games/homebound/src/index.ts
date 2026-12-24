import { createAudioT0 } from "./audio/t0/synth";
import { DT, MISSION_PHASE_NAMES } from "./content/tunables";
import { createDesktopInput } from "./input/desktop";
import type { MountOptions } from "./public-api";
import {
	createFrameClock,
	frameAlpha,
	planSteps,
	resetFrameClock,
} from "./runtime/clock";
import { createDebriefView } from "./runtime/debrief";
import { buildDebriefReport } from "./runtime/debrief-model";
import { createOverlay } from "./runtime/overlay";
import { createPerfWindow, percentile, pushSample } from "./runtime/perf";
import {
	applyTuningToSim,
	clearDebugTuning,
	type DebugTuning,
	DEFAULT_DEBUG_TUNING,
	flagsFromTuning,
	loadDebugTuning,
	rangeFlagsFromTuning,
	saveDebugTuning,
} from "./runtime/tuning";
import { createTuningPanel, type TuningPanel } from "./runtime/tuning-panel";
import { createCommand } from "./sim/commands";
import {
	defaultFlagsForMode,
	FLAG,
	formatFlags,
	type GameMode,
	hasFlag,
	MODE,
} from "./sim/config";
import { clearEvents } from "./sim/events";
import { snapshotOf } from "./sim/snapshot";
import { step } from "./sim/step";
import {
	createWorld,
	DIR_WAVE,
	JAM,
	MIS_OUTCOME,
	MIS_PHASE,
	OUTCOME,
	STAT,
	type World,
} from "./sim/world";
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
	const modeTag =
		w.mode === MODE.mission
			? `MISSION (${MISSION_PHASE_NAMES[w.mission[MIS_PHASE]] ?? "?"} ${(w.tick * DT).toFixed(0)}s)`
			: `RANGE (WAVE ${w.director[DIR_WAVE]})`;
	const beltTag = hasFlag(w.flags, FLAG.ammo)
		? ` · BELT L ${g.belt[0]} R ${g.belt[1]} CANS ${w.gunner.spareCans[0]}`
		: "";
	const jamTag = hasFlag(w.flags, FLAG.jams)
		? ` · JAM L ${g.jam[0] === JAM.none ? "OK" : g.jam[0]} R ${g.jam[1] === JAM.none ? "OK" : g.jam[1]}`
		: "";
	return [
		`FPS ${fps.toFixed(0)} · FRAME p95 ${percentile(frames, 0.95).toFixed(2)} ms p99 ${percentile(frames, 0.99).toFixed(2)} ms · STEP p99 ${percentile(sim, 0.99).toFixed(3)} ms`,
		`MODE ${modeTag} · FLAGS ${formatFlags(w.flags)} · EXP ${w.gunner.exposure[0].toFixed(2)} W${w.gunner.wound[0]}`,
		`HEAT L ${g.heat[0]?.toFixed(2)} R ${g.heat[1]?.toFixed(2)} · BARREL L ${g.barrel[0] ? "BURNT" : "OK"} R ${g.barrel[1] ? "BURNT" : "OK"}${beltTag}${jamTag}`,
		`AUDIO ${audioLatencyMs.toFixed(1)} ms · TICK ${w.tick} · SHOTS ${w.stats[STAT.shots]} · HITS ${w.stats[STAT.hits]} · KILLS ${w.stats[STAT.kills]} · ABORT ${w.stats[STAT.aborted]} · DROPPED ${w.events.dropped}`,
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

	const isDebug = Boolean(opts.debug);
	const palette = opts.palette ?? "green";
	const view = createSkyView(canvas, palette);
	const cmd = createCommand();
	const audio = createAudioT0();
	const clock = createFrameClock(performance.now());
	const frames = createPerfWindow(600);
	const sim = createPerfWindow(600);
	const storage = isDebug ? window.localStorage : null;
	let tuning: DebugTuning = isDebug
		? loadDebugTuning(storage)
		: { ...DEFAULT_DEBUG_TUNING };

	const resolveFlags = (mode: GameMode): number => {
		if (!isDebug) return defaultFlagsForMode(mode);
		return mode === MODE.mission
			? flagsFromTuning(tuning)
			: rangeFlagsFromTuning(tuning);
	};

	let currentSeed = opts.seed ?? randomSeed();
	let world = createWorld(currentSeed, {
		mode: MODE.mission,
		flags: resolveFlags(MODE.mission),
	});
	let snapshot = snapshotOf(world);
	let sessionStarted = false;
	let paused = true;
	let alpha = 0;
	let showDebug = false;
	let frameCount = 0;
	let fpsWindowStart = performance.now();
	let fps = 0;

	const input = createDesktopInput(canvas, {
		sensitivityUrad: tuning.sensitivityUrad,
		onLockChange: (locked) => {
			if (debrief.isVisible()) {
				paused = true;
				return;
			}
			paused = !locked;
			overlay.setVisible(!locked);
			if (locked) {
				tuningPanel?.setOpen(false);
				resetFrameClock(clock, performance.now());
				audio.start();
			} else {
				audio.suspend();
				syncOverlay();
			}
		},
	});

	const applyTuning = (next: DebugTuning) => {
		tuning = next;
		applyTuningToSim(world.tuning, next);
		view.setTuning({
			tracerStreakMs: next.tracerStreakMs,
			sparkMs: next.sparkMs,
			sparkScale: next.sparkScale,
		});
		input.setSensitivity(next.sensitivityUrad);
		syncOverlay();
	};

	let tuningPanel: TuningPanel | null = null;
	const toggleTuning = () => {
		if (!tuningPanel) return;
		const nextOpen = !tuningPanel.isOpen();
		if (nextOpen && input.isLocked()) input.releaseLock();
		tuningPanel.setOpen(nextOpen);
	};

	const startSession = (mode: GameMode, seed: number) => {
		currentSeed = seed;
		world = createWorld(seed, { mode, flags: resolveFlags(mode) });
		applyTuningToSim(world.tuning, tuning);
		snapshot = snapshotOf(world);
		sessionStarted = true;
		alpha = 0;
		view.reset();
		audio.reset();
		debrief.hide();
		tuningPanel?.setOpen(false);
		syncOverlay();
		audio.start();
		input.requestLock();
	};

	const overlay = createOverlay(root, {
		ink: PALETTES[palette].ink,
		debug: isDebug,
		onResume: () => {
			tuningPanel?.setOpen(false);
			audio.start();
			input.requestLock();
		},
		onStartMission: () =>
			startSession(
				MODE.mission,
				!sessionStarted && opts.seed !== undefined ? opts.seed : randomSeed(),
			),
		onStartRange: () =>
			startSession(
				MODE.range,
				!sessionStarted && opts.seed !== undefined ? opts.seed : randomSeed(),
			),
		onReflySameSeed: isDebug
			? () => startSession(world.mode, currentSeed)
			: undefined,
		onExit: opts.onExit,
		onToggleTuning: isDebug ? toggleTuning : undefined,
	});

	const debrief = createDebriefView(root, {
		ink: PALETTES[palette].ink,
		debug: isDebug,
		onReflyNewSeed: () => startSession(MODE.mission, randomSeed()),
		onReflySameSeed: () => startSession(MODE.mission, currentSeed),
		onRange: () => startSession(MODE.range, randomSeed()),
		onExit: opts.onExit,
	});

	function syncOverlay(): void {
		overlay.update({
			view: sessionStarted ? "paused" : "menu",
			mode: world.mode,
			activeFlags: world.flags,
			pendingFlags: flagsFromTuning(tuning),
		});
	}

	applyTuning(tuning);

	if (isDebug) {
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
		if (!isDebug) return;
		if (event.code === "Backquote") showDebug = !showDebug;
		else if (event.code === "KeyT") toggleTuning();
	};
	document.addEventListener("visibilitychange", onVisibility);
	window.addEventListener("keydown", onKey);

	let raf = 0;
	const frame = (now: number) => {
		raf = requestAnimationFrame(frame);
		const t0 = performance.now();
		if (!paused && !debrief.isVisible()) {
			const steps = planSteps(clock, now);
			for (let i = 0; i < steps; i++) {
				const s0 = performance.now();
				input.drain(cmd);
				step(world, cmd);
				pushSample(sim, performance.now() - s0);
				if (
					world.mode === MODE.mission &&
					world.mission[MIS_OUTCOME] !== OUTCOME.active
				) {
					break;
				}
			}
			alpha = frameAlpha(clock);
			if (
				world.mode === MODE.mission &&
				world.mission[MIS_OUTCOME] !== OUTCOME.active
			) {
				paused = true;
				overlay.setVisible(false);
				debrief.show(buildDebriefReport(snapshot, isDebug));
				input.releaseLock();
				audio.suspend();
			}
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
		debrief.dispose();
		overlay.dispose();
		root.remove();
	};
}
