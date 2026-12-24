import { FIGHTER_TYPES } from "../../content/fighters";
import { CAPACITY, DT, MISSION_PHASE, WORLD } from "../../content/tunables";
import type { EventBuffer } from "../../sim/events";
import { AI, MOUNT_AZ, type Snapshot } from "../../sim/snapshot";
import { renderSoundBank, type SoundBank } from "./buffers";
import { type AudioPort, dispatchAudioEvents } from "./feedback";

const GUN_PAN = 0.45;
const STAGE_CUTOFF = [9000, 6500, 4500, 3000] as const;
const STAGE_RATE = [1, 0.985, 0.96, 0.93] as const;
const BOMBER_ENGINE_HZ = [88, 89.7, 91.1, 92.6] as const;
const SPUTTER_S = 1.5;

export interface AudioT0 {
	start(): void;
	suspend(): void;
	reset(): void;
	consume(events: EventBuffer, lastTick: number): void;
	update(s: Snapshot): void;
	latencyMs(): number;
	dispose(): void;
}

interface Graph {
	ctx: AudioContext;
	master: GainNode;
	engineBus: GainNode;
	engineDuck: GainNode;
	engineTone: BiquadFilterNode;
	bank: SoundBank | null;
	gunInput: BiquadFilterNode[];
	gunStage: Uint8Array;
	fighterOsc: OscillatorNode[];
	fighterGain: GainNode[];
	fighterPan: StereoPannerNode[];
	sputterUntil: Float64Array;
}

function buildGraph(ctx: AudioContext): Graph {
	const master = ctx.createGain();
	master.gain.value = 0.8;
	const compressor = ctx.createDynamicsCompressor();
	master.connect(compressor).connect(ctx.destination);

	const engineBus = ctx.createGain();
	engineBus.gain.value = 0.16;
	const engineDuck = ctx.createGain();
	engineDuck.gain.value = 1;
	const engineTone = ctx.createBiquadFilter();
	engineTone.type = "lowpass";
	engineTone.frequency.value = 600;
	engineBus.connect(engineDuck).connect(engineTone).connect(master);
	BOMBER_ENGINE_HZ.forEach((hz, e) => {
		const voice = ctx.createGain();
		voice.gain.value = 0.5;
		for (const detune of [0, 0.9]) {
			const osc = ctx.createOscillator();
			osc.type = "sawtooth";
			osc.frequency.value = hz + detune;
			osc.connect(voice);
			osc.start();
		}
		const lfo = ctx.createOscillator();
		lfo.frequency.value = 0.6 + e * 0.17;
		const depth = ctx.createGain();
		depth.gain.value = 0.2;
		lfo.connect(depth).connect(voice.gain);
		lfo.start();
		voice.connect(engineBus);
	});

	const gunInput: BiquadFilterNode[] = [];
	for (let g = 0; g < 2; g++) {
		const filter = ctx.createBiquadFilter();
		filter.type = "lowpass";
		filter.frequency.value = STAGE_CUTOFF[0];
		const pan = ctx.createStereoPanner();
		pan.pan.value = g === 0 ? -GUN_PAN : GUN_PAN;
		const gain = ctx.createGain();
		gain.gain.value = 0.8;
		filter.connect(pan).connect(gain).connect(master);
		gunInput.push(filter);
	}

	const fighterOsc: OscillatorNode[] = [];
	const fighterGain: GainNode[] = [];
	const fighterPan: StereoPannerNode[] = [];
	for (let i = 0; i < CAPACITY.fighters; i++) {
		const osc = ctx.createOscillator();
		osc.type = "sawtooth";
		const tone = ctx.createBiquadFilter();
		tone.type = "lowpass";
		tone.frequency.value = 1400;
		const gain = ctx.createGain();
		gain.gain.value = 0;
		const pan = ctx.createStereoPanner();
		osc.connect(tone).connect(gain).connect(pan).connect(master);
		osc.start();
		fighterOsc.push(osc);
		fighterGain.push(gain);
		fighterPan.push(pan);
	}

	return {
		ctx,
		master,
		engineBus,
		engineDuck,
		engineTone,
		bank: null,
		gunInput,
		gunStage: new Uint8Array(2),
		fighterOsc,
		fighterGain,
		fighterPan,
		sputterUntil: new Float64Array(CAPACITY.fighters),
	};
}

function startWind(g: Graph, bank: SoundBank): void {
	const src = g.ctx.createBufferSource();
	src.buffer = bank.wind;
	src.loop = true;
	const band = g.ctx.createBiquadFilter();
	band.type = "bandpass";
	band.frequency.value = 500;
	band.Q.value = 0.6;
	const gain = g.ctx.createGain();
	gain.gain.value = 0.07;
	src.connect(band).connect(gain).connect(g.master);
	src.start();
}

export function createAudioT0(): AudioT0 {
	let g: Graph | null = null;
	let lastTick = 0;
	let gunAz = 0;

	function panFor(x: number, z: number): number {
		const rel = Math.atan2(x, z) - gunAz;
		return Math.max(-1, Math.min(1, Math.sin(rel) * 2));
	}

	function oneShot(
		buffer: AudioBuffer | undefined,
		level: number,
		pan: number,
		when: number,
	): void {
		if (!g || !buffer) return;
		const src = g.ctx.createBufferSource();
		src.buffer = buffer;
		const gain = g.ctx.createGain();
		gain.gain.value = level;
		const panner = g.ctx.createStereoPanner();
		panner.pan.value = pan;
		src.connect(gain).connect(panner).connect(g.master);
		src.start(when);
	}

	const port: AudioPort = {
		at(tick) {
			const now = g ? g.ctx.currentTime : 0;
			return Math.max(now, now + (tick + 1 - lastTick) * DT);
		},
		gunShot(gun, when) {
			if (!g?.bank) return;
			const src = g.ctx.createBufferSource();
			src.buffer = g.bank.gun;
			src.playbackRate.value = STAGE_RATE[g.gunStage[gun] ?? 0] ?? 1;
			src.connect(g.gunInput[gun] ?? g.master);
			src.start(when);
		},
		bulletHit(x, _y, z, when) {
			oneShot(g?.bank?.hit, 0.35, panFor(x, z), when);
		},
		engineSputter(fighter, when) {
			if (g) g.sputterUntil[fighter] = when + SPUTTER_S;
		},
		explosion(x, y, z, when) {
			const distance = Math.max(1, Math.hypot(x, y, z));
			oneShot(
				g?.bank?.explosion,
				Math.min(1, 250 / distance),
				panFor(x, z),
				when + distance / WORLD.speedOfSound,
			);
		},
		gunTimbre(gun, stage) {
			if (!g) return;
			g.gunStage[gun] = stage;
			g.gunInput[gun]?.frequency.setTargetAtTime(
				STAGE_CUTOFF[stage] ?? STAGE_CUTOFF[0],
				g.ctx.currentTime,
				0.05,
			);
		},
		traverseStop(when) {
			oneShot(g?.bank?.thud, 0.7, 0, when);
		},
		phaseChanged(phase) {
			if (!g) return;
			const combat =
				phase === MISSION_PHASE.ingress || phase === MISSION_PHASE.egress;
			const now = g.ctx.currentTime;
			g.engineBus.gain.setTargetAtTime(combat ? 0.21 : 0.14, now, 0.4);
			g.engineTone.frequency.setTargetAtTime(combat ? 780 : 520, now, 0.4);
		},
		enemyCannon(x, y, z, when) {
			const distance = Math.max(1, Math.hypot(x, y, z));
			oneShot(
				g?.bank?.enemyCannon,
				Math.min(0.45, 140 / distance),
				panFor(x, z),
				when,
			);
		},
		nearMiss(x, _y, z, when) {
			oneShot(g?.bank?.nearMiss, 0.65, panFor(x, z), when);
		},
		tailHit(when) {
			oneShot(g?.bank?.tailHit, 0.85, 0, when);
		},
		gunnerWounded(_wound, when) {
			oneShot(g?.bank?.grunt, 0.85, 0, when);
			if (!g) return;
			const osc = g.ctx.createOscillator();
			osc.type = "sine";
			osc.frequency.value = 3400;
			const gain = g.ctx.createGain();
			gain.gain.setValueAtTime(0.06, when);
			gain.gain.exponentialRampToValueAtTime(0.0001, when + 2.2);
			osc.connect(gain).connect(g.master);
			osc.start(when);
			osc.stop(when + 2.25);
		},
		callout(when) {
			oneShot(g?.bank?.radioClick, 0.45, 0, when);
			if (!g) return;
			g.engineDuck.gain.setTargetAtTime(0.5, when, 0.04);
			g.engineDuck.gain.setTargetAtTime(1, when + 1.2, 0.18);
		},
		gunJammed(gun, when) {
			oneShot(g?.bank?.jam, 0.8, gun === 0 ? -GUN_PAN : GUN_PAN, when);
		},
		beltLow(gun, when) {
			oneShot(g?.bank?.beltLow, 0.55, gun === 0 ? -GUN_PAN : GUN_PAN, when);
		},
		beltEmpty(gun, when) {
			oneShot(g?.bank?.beltEmpty, 0.7, gun === 0 ? -GUN_PAN : GUN_PAN, when);
		},
	};

	return {
		start() {
			if (!g) {
				const graph = buildGraph(
					new AudioContext({ latencyHint: "interactive" }),
				);
				g = graph;
				renderSoundBank(graph.ctx)
					.then((bank) => {
						graph.bank = bank;
						startWind(graph, bank);
					})
					.catch(() => undefined);
			}
			g.ctx.resume().catch(() => undefined);
		},
		suspend() {
			g?.ctx.suspend().catch(() => undefined);
		},
		reset() {
			if (!g) return;
			const now = g.ctx.currentTime;
			g.sputterUntil.fill(0);
			g.gunStage.fill(0);
			g.engineBus.gain.setTargetAtTime(0.16, now, 0.1);
			g.engineDuck.gain.setTargetAtTime(1, now, 0.05);
			g.engineTone.frequency.setTargetAtTime(600, now, 0.1);
			for (const gain of g.fighterGain) gain.gain.setTargetAtTime(0, now, 0.04);
			for (const filter of g.gunInput) {
				filter.frequency.setTargetAtTime(STAGE_CUTOFF[0], now, 0.04);
			}
		},
		consume(events, tick) {
			if (!g || g.ctx.state !== "running") return;
			lastTick = tick;
			dispatchAudioEvents(port, events);
		},
		update(s) {
			if (!g || g.ctx.state !== "running") return;
			gunAz = s.mount[MOUNT_AZ];
			const now = g.ctx.currentTime;
			const f = s.fighters;
			for (let i = 0; i < f.alive.length; i++) {
				const gain = g.fighterGain[i];
				const osc = g.fighterOsc[i];
				const pan = g.fighterPan[i];
				if (!gain || !osc || !pan) continue;
				if (f.alive[i] === 0 || f.state[i] === AI.destroyed) {
					gain.gain.setTargetAtTime(0, now, 0.05);
					continue;
				}
				const x = f.px[i];
				const y = f.py[i];
				const z = f.pz[i];
				const distance = Math.max(1, Math.sqrt(x * x + y * y + z * z));
				const radial = (x * f.vx[i] + y * f.vy[i] + z * f.vz[i]) / distance;
				const doppler = WORLD.speedOfSound / (WORLD.speedOfSound + radial);
				const sputter = now < g.sputterUntil[i] || f.smoking[i] === 1;
				const cough = sputter && Math.floor(now * 9) % 3 === 0 ? 0.25 : 1;
				let level = Math.min(0.3, 45 / distance) * cough;
				if (f.state[i] === AI.leave) level *= 0.7;
				osc.frequency.setTargetAtTime(
					FIGHTER_TYPES[f.type[i]].engineHz * doppler * (sputter ? 0.9 : 1),
					now,
					0.05,
				);
				gain.gain.setTargetAtTime(level, now, 0.08);
				pan.pan.setTargetAtTime(panFor(x, z), now, 0.05);
			}
		},
		latencyMs() {
			if (!g) return 0;
			return (g.ctx.baseLatency + (g.ctx.outputLatency || 0)) * 1000;
		},
		dispose() {
			g?.ctx.close().catch(() => undefined);
			g = null;
		},
	};
}
