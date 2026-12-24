export interface Overlay {
	setVisible(visible: boolean): void;
	dispose(): void;
}

export interface OverlayOptions {
	ink: string;
	onStart: () => void;
	onExit?: () => void;
	onToggleTuning?: () => void;
}

const LINES = [
	"MOUSE · AIM",
	"HOLD LEFT BUTTON · FIRE",
	"ESC · PAUSE",
	"",
	"A WINGSPAN FILLING THE RING IS ABOUT 280 M OUT",
	"WATCH THE TRACERS · FIRE SHORT BURSTS · LET THE BARRELS COOL",
];

export function createOverlay(
	root: HTMLElement,
	opts: OverlayOptions,
): Overlay {
	const panel = document.createElement("div");
	panel.style.cssText = [
		"position:absolute",
		"inset:0",
		"display:flex",
		"flex-direction:column",
		"align-items:center",
		"justify-content:center",
		"gap:10px",
		"background:rgba(0,0,0,0.72)",
		`color:${opts.ink}`,
		"font:13px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace",
		"letter-spacing:0.12em",
		"text-align:center",
		"cursor:pointer",
	].join(";");

	const title = document.createElement("div");
	title.textContent = "HOMEBOUND";
	title.style.cssText = "font-size:28px;letter-spacing:0.4em";
	const sub = document.createElement("div");
	sub.textContent = "M0 · GUNNERY RANGE · LUCKY LARK TAIL POSITION";
	const start = document.createElement("div");
	start.textContent = "[ CLICK TO MAN THE GUNS ]";
	start.style.cssText = "margin:18px 0;font-size:16px";
	panel.append(title, sub, start);
	for (const line of LINES) {
		const row = document.createElement("div");
		row.textContent = line || "\u00a0";
		row.style.opacity = "0.7";
		panel.append(row);
	}

	if (opts.onToggleTuning || opts.onExit) {
		const actions = document.createElement("div");
		actions.style.cssText = "display:flex;gap:12px;margin-top:22px";
		if (opts.onToggleTuning) {
			const onToggleTuning = opts.onToggleTuning;
			const btn = document.createElement("button");
			btn.type = "button";
			btn.textContent = "DEBUG TUNING [ T ]";
			btn.style.cssText = `background:none;border:1px solid ${opts.ink};color:inherit;font:inherit;padding:6px 14px;cursor:pointer`;
			btn.addEventListener("click", (event) => {
				event.stopPropagation();
				onToggleTuning();
			});
			actions.appendChild(btn);
		}
		if (opts.onExit) {
			const onExit = opts.onExit;
			const exit = document.createElement("button");
			exit.type = "button";
			exit.textContent = "LEAVE RANGE";
			exit.style.cssText = `background:none;border:1px solid ${opts.ink};color:inherit;font:inherit;padding:6px 14px;cursor:pointer`;
			exit.addEventListener("click", (event) => {
				event.stopPropagation();
				onExit();
			});
			actions.appendChild(exit);
		}
		panel.appendChild(actions);
	}

	panel.addEventListener("click", opts.onStart);
	root.appendChild(panel);

	return {
		setVisible(visible) {
			panel.style.display = visible ? "flex" : "none";
		},
		dispose() {
			panel.removeEventListener("click", opts.onStart);
			panel.remove();
		},
	};
}
