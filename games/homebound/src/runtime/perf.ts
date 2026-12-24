export interface PerfWindow {
	readonly samples: Float64Array;
	readonly sorted: Float64Array;
	count: number;
	head: number;
}

export function createPerfWindow(size: number): PerfWindow {
	return {
		samples: new Float64Array(size),
		sorted: new Float64Array(size),
		count: 0,
		head: 0,
	};
}

export function pushSample(w: PerfWindow, value: number): void {
	w.samples[w.head] = value;
	w.head = (w.head + 1) % w.samples.length;
	if (w.count < w.samples.length) w.count++;
}

export function percentile(w: PerfWindow, p: number): number {
	if (w.count === 0) return 0;
	const view = w.sorted.subarray(0, w.count);
	view.set(w.samples.subarray(0, w.count));
	view.sort();
	return view[Math.min(w.count - 1, Math.floor(p * w.count))] ?? 0;
}
