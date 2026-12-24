export interface SoundBank {
	gun: AudioBuffer;
	hit: AudioBuffer;
	explosion: AudioBuffer;
	thud: AudioBuffer;
	wind: AudioBuffer;
	jam: AudioBuffer;
	beltLow: AudioBuffer;
	beltEmpty: AudioBuffer;
	enemyCannon: AudioBuffer;
	nearMiss: AudioBuffer;
	tailHit: AudioBuffer;
	grunt: AudioBuffer;
	radioClick: AudioBuffer;
}

function noise(ctx: BaseAudioContext, seconds: number, seed: number) {
	const length = Math.ceil(seconds * ctx.sampleRate);
	const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
	const data = buffer.getChannelData(0);
	let s = seed >>> 0;
	for (let i = 0; i < length; i++) {
		s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
		data[i] = s / 2147483648 - 1;
	}
	return buffer;
}

function decay(
	ctx: BaseAudioContext,
	peak: number,
	seconds: number,
	at = 0,
): GainNode {
	const gain = ctx.createGain();
	gain.gain.setValueAtTime(peak, at);
	gain.gain.exponentialRampToValueAtTime(0.0001, at + seconds);
	gain.connect(ctx.destination);
	return gain;
}

function noiseBurst(
	ctx: OfflineAudioContext,
	type: BiquadFilterType,
	frequency: number,
	peak: number,
	seconds: number,
	seed: number,
): void {
	const src = ctx.createBufferSource();
	src.buffer = noise(ctx, seconds, seed);
	const filter = ctx.createBiquadFilter();
	filter.type = type;
	filter.frequency.value = frequency;
	src.connect(filter).connect(decay(ctx, peak, seconds));
	src.start();
}

function tone(
	ctx: OfflineAudioContext,
	type: OscillatorType,
	frequency: number,
	peak: number,
	seconds: number,
): void {
	const osc = ctx.createOscillator();
	osc.type = type;
	osc.frequency.value = frequency;
	osc.connect(decay(ctx, peak, seconds));
	osc.start();
	osc.stop(seconds);
}

function render(
	sampleRate: number,
	seconds: number,
	build: (ctx: OfflineAudioContext) => void,
): Promise<AudioBuffer> {
	const ctx = new OfflineAudioContext(
		1,
		Math.ceil(seconds * sampleRate),
		sampleRate,
	);
	build(ctx);
	return ctx.startRendering();
}

export async function renderSoundBank(ctx: AudioContext): Promise<SoundBank> {
	const rate = ctx.sampleRate;
	const [
		gun,
		hit,
		explosion,
		thud,
		jam,
		beltLow,
		beltEmpty,
		enemyCannon,
		nearMiss,
		tailHit,
		grunt,
		radioClick,
	] = await Promise.all([
		render(rate, 0.2, (off) => {
			noiseBurst(off, "bandpass", 1600, 0.9, 0.07, 11);
			tone(off, "sine", 55, 1, 0.16);
			tone(off, "square", 2300, 0.25, 0.006);
		}),
		render(rate, 0.04, (off) => {
			noiseBurst(off, "highpass", 3500, 0.6, 0.03, 23);
			tone(off, "triangle", 1900, 0.3, 0.02);
		}),
		render(rate, 1.6, (off) => {
			noiseBurst(off, "lowpass", 500, 1, 1.5, 37);
			tone(off, "sine", 38, 0.8, 0.9);
		}),
		render(rate, 0.14, (off) => {
			tone(off, "sine", 70, 0.9, 0.12);
			noiseBurst(off, "lowpass", 900, 0.5, 0.03, 41);
		}),
		render(rate, 0.1, (off) => {
			tone(off, "triangle", 160, 0.8, 0.06);
			noiseBurst(off, "lowpass", 900, 0.7, 0.025, 59);
		}),
		render(rate, 0.08, (off) => {
			noiseBurst(off, "bandpass", 2600, 0.5, 0.03, 61);
			tone(off, "triangle", 1100, 0.35, 0.05);
		}),
		render(rate, 0.03, (off) => {
			noiseBurst(off, "highpass", 3200, 0.8, 0.015, 67);
			tone(off, "square", 2900, 0.3, 0.012);
		}),
		render(rate, 0.18, (off) => {
			noiseBurst(off, "lowpass", 380, 0.65, 0.14, 71);
			tone(off, "sine", 82, 0.55, 0.12);
		}),
		render(rate, 0.09, (off) => {
			noiseBurst(off, "bandpass", 2800, 0.85, 0.075, 73);
			tone(off, "sawtooth", 1850, 0.25, 0.05);
		}),
		render(rate, 0.18, (off) => {
			noiseBurst(off, "bandpass", 1800, 0.85, 0.06, 79);
			tone(off, "triangle", 640, 0.7, 0.14);
			tone(off, "sine", 1120, 0.4, 0.11);
		}),
		render(rate, 0.24, (off) => {
			noiseBurst(off, "lowpass", 450, 0.7, 0.18, 83);
			tone(off, "sawtooth", 130, 0.6, 0.2);
		}),
		render(rate, 0.14, (off) => {
			noiseBurst(off, "bandpass", 1600, 0.5, 0.12, 89);
			tone(off, "square", 2200, 0.35, 0.012);
		}),
	]);
	return {
		gun,
		hit,
		explosion,
		thud,
		wind: noise(ctx, 2, 53),
		jam,
		beltLow,
		beltEmpty,
		enemyCannon,
		nearMiss,
		tailHit,
		grunt,
		radioClick,
	};
}
