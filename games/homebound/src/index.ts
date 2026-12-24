import type { MountOptions } from "./public-api";

export type { MountOptions };

export function mount(el: HTMLElement, opts: MountOptions = {}): () => void {
	const canvas = document.createElement("canvas");
	canvas.style.cssText = "display:block;width:100%;height:100%;background:#000";
	el.appendChild(canvas);
	const onKey = (event: KeyboardEvent) => {
		if (event.key === "Escape") opts.onExit?.();
	};
	window.addEventListener("keydown", onKey);
	return () => {
		window.removeEventListener("keydown", onKey);
		canvas.remove();
	};
}
