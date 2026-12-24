import {
	cockpitEnabled,
	formatFlags,
	type GameMode,
	MODE,
} from "../sim/config";

export interface OverlayState {
	view: "menu" | "paused";
	mode: GameMode;
	activeFlags: number;
	pendingFlags: number;
}

export interface Overlay {
	setVisible(visible: boolean): void;
	update(state: OverlayState): void;
	dispose(): void;
}

export interface OverlayOptions {
	ink: string;
	debug: boolean;
	onResume: () => void;
	onStartMission: () => void;
	onStartRange: () => void;
	onReflySameSeed?: () => void;
	onExit?: () => void;
	onToggleTuning?: () => void;
}

function makeButton(
	label: string,
	ink: string,
	onClick: () => void,
): HTMLButtonElement {
	const btn = document.createElement("button");
	btn.type = "button";
	btn.textContent = label;
	btn.style.cssText = `background:none;border:1px solid ${ink};color:inherit;font:inherit;padding:7px 14px;cursor:pointer`;
	btn.addEventListener("click", (event) => {
		event.stopPropagation();
		onClick();
	});
	return btn;
}

export function createOverlay(
	root: HTMLElement,
	opts: OverlayOptions,
): Overlay {
	let current: OverlayState = {
		view: "menu",
		mode: MODE.mission,
		activeFlags: 0,
		pendingFlags: 0,
	};

	const panel = document.createElement("div");
	panel.style.cssText = [
		"position:absolute",
		"inset:0",
		"display:flex",
		"flex-direction:column",
		"align-items:center",
		"justify-content:center",
		"gap:10px",
		"background:rgba(0,0,0,0.78)",
		`color:${opts.ink}`,
		"font:13px/1.6 ui-monospace,SFMono-Regular,Menlo,monospace",
		"letter-spacing:0.12em",
		"text-align:center",
		"cursor:default",
		"z-index:10",
	].join(";");

	const title = document.createElement("div");
	title.textContent = "HOMEBOUND";
	title.style.cssText = "font-size:28px;letter-spacing:0.4em";

	const sub = document.createElement("div");
	const notice = document.createElement("div");
	notice.style.cssText = "font-size:11px;opacity:0.85";

	const primaryActions = document.createElement("div");
	primaryActions.style.cssText =
		"display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin:14px 0 10px";

	const hints = document.createElement("div");
	hints.style.cssText =
		"display:flex;flex-direction:column;gap:4px;opacity:0.72;font-size:12px";

	const secondaryActions = document.createElement("div");
	secondaryActions.style.cssText =
		"display:flex;flex-wrap:wrap;justify-content:center;gap:12px;margin-top:18px";

	panel.append(title, sub, notice, primaryActions, hints, secondaryActions);

	const onBackdropClick = () => {
		if (current.view === "paused") opts.onResume();
	};
	panel.addEventListener("click", onBackdropClick);

	function render(): void {
		const isMenu = current.view === "menu";
		const isMission = current.mode === MODE.mission;
		panel.style.cursor = isMenu ? "default" : "pointer";
		sub.textContent = isMenu
			? "M1 · ONE MISSION · LUCKY LARK TAIL POSITION"
			: isMission
				? "PAUSED · MISSION · CLICK TO RESUME"
				: "PAUSED · GUNNERY RANGE · CLICK TO RESUME";

		const flagsChanged =
			!isMenu &&
			isMission &&
			opts.debug &&
			current.pendingFlags !== current.activeFlags;
		if (flagsChanged) {
			notice.textContent = `MECHANICS CHANGED (${formatFlags(current.pendingFlags)}) — APPLIES ON RESTART / REFLY`;
			notice.style.display = "block";
		} else if (opts.debug) {
			const shown = isMenu ? current.pendingFlags : current.activeFlags;
			notice.textContent = `MECHANICS · ${formatFlags(shown)}`;
			notice.style.display = "block";
		} else {
			notice.style.display = "none";
		}

		primaryActions.replaceChildren();
		if (isMenu) {
			primaryActions.append(
				makeButton("[ FLY MISSION ]", opts.ink, opts.onStartMission),
				makeButton("[ GUNNERY RANGE ]", opts.ink, opts.onStartRange),
			);
		} else {
			primaryActions.append(
				makeButton("[ RESUME ]", opts.ink, opts.onResume),
				makeButton(
					isMission ? "REFLY MISSION" : "RESTART RANGE",
					opts.ink,
					isMission ? opts.onStartMission : opts.onStartRange,
				),
			);
			if (opts.debug && opts.onReflySameSeed) {
				primaryActions.append(
					makeButton("REFLY SAME SEED", opts.ink, opts.onReflySameSeed),
				);
			}
			primaryActions.append(
				makeButton(
					isMission ? "GUNNERY RANGE" : "FLY MISSION",
					opts.ink,
					isMission ? opts.onStartRange : opts.onStartMission,
				),
			);
		}

		const showCockpit = cockpitEnabled(
			isMenu ? current.pendingFlags : current.activeFlags,
		);
		const lines = [
			"MOUSE · AIM   |   HOLD LEFT BUTTON · FIRE   |   ESC · PAUSE",
			...(showCockpit
				? ["HOLD SPACE · COCKPIT   |   Q / E · BOLT   |   R · COVER & BELT"]
				: []),
			"",
			"A WINGSPAN FILLING THE RING IS ABOUT 280 M OUT",
			"WATCH THE TRACERS · FIRE SHORT BURSTS · LISTEN TO CREW CALLOUTS",
		];
		hints.replaceChildren(
			...lines.map((line) => {
				const row = document.createElement("div");
				row.textContent = line || "\u00a0";
				return row;
			}),
		);

		secondaryActions.replaceChildren();
		if (opts.onToggleTuning) {
			secondaryActions.append(
				makeButton("DEBUG TUNING [ T ]", opts.ink, opts.onToggleTuning),
			);
		}
		if (opts.onExit) {
			secondaryActions.append(makeButton("LEAVE", opts.ink, opts.onExit));
		}
	}

	render();
	root.appendChild(panel);

	return {
		setVisible(visible) {
			panel.style.display = visible ? "flex" : "none";
		},
		update(state) {
			current = state;
			render();
		},
		dispose() {
			panel.removeEventListener("click", onBackdropClick);
			panel.remove();
		},
	};
}
