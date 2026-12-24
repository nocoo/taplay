export interface SoundBank {
	gun: AudioBuffer;
	hit: AudioBuffer;
	explosion: AudioBuffer;
	thud: AudioBuffer;
	wind: AudioBuffer;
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
	const [gun, hit, explosion, thud] = await Promise.all([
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
	]);
	return { gun, hit, explosion, thud, wind: noise(ctx, 2, 53) };
}
