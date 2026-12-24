import {
	type DebugTuning,
	DEFAULT_DEBUG_TUNING,
	MECHANIC_FIELDS,
	TUNING_FIELDS,
	type TuningField,
} from "./tuning";

export interface TuningPanelOptions {
	ink: string;
	initial: DebugTuning;
	onChange: (next: DebugTuning) => void;
	onReset: () => void;
	onClose: () => void;
}

export interface TuningPanel {
	isOpen(): boolean;
	setOpen(open: boolean): void;
	sync(tuning: DebugTuning): void;
	dispose(): void;
}

function formatValue(field: TuningField, value: number): string {
	return `${value.toFixed(field.digits)}${field.unit ? ` ${field.unit}` : ""}`;
}

export function createTuningPanel(
	root: HTMLElement,
	opts: TuningPanelOptions,
): TuningPanel {
	const state: DebugTuning = { ...opts.initial };
	let open = false;

	const panel = document.createElement("aside");
	panel.style.cssText = [
		"position:absolute",
		"top:12px",
		"right:12px",
		"bottom:12px",
		"width:310px",
		"display:none",
		"flex-direction:column",
		"gap:10px",
		"padding:14px",
		"background:rgba(2,8,4,0.92)",
		`border:1px solid ${opts.ink}`,
		`color:${opts.ink}`,
		"font:11px/1.4 ui-monospace,SFMono-Regular,Menlo,monospace",
		"letter-spacing:0.08em",
		"overflow-y:auto",
		"z-index:20",
		"cursor:default",
	].join(";");
	panel.addEventListener("click", (event) => event.stopPropagation());
	panel.addEventListener("mousedown", (event) => event.stopPropagation());

	const header = document.createElement("div");
	header.style.cssText =
		"display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid currentColor;padding-bottom:8px";
	const title = document.createElement("span");
	title.textContent = "DEBUG TUNING (LOCALSTORAGE)";
	const closeBtn = makeButton("CLOSE", opts.ink, opts.onClose);
	header.append(title, closeBtn);
	panel.appendChild(header);

	const mechHeading = document.createElement("div");
	mechHeading.textContent = "── MECHANICS (NEXT MISSION / REFLY)";
	mechHeading.style.cssText = "margin-top:4px;opacity:0.75";
	panel.appendChild(mechHeading);

	const checkboxes = new Map<string, HTMLInputElement>();
	for (const field of MECHANIC_FIELDS) {
		const row = document.createElement("label");
		row.style.cssText =
			"display:flex;justify-content:space-between;align-items:center;gap:8px;cursor:pointer";
		const left = document.createElement("div");
		left.style.cssText = "display:flex;flex-direction:column";
		const name = document.createElement("span");
		name.textContent = field.label;
		const hint = document.createElement("span");
		hint.textContent = field.hint;
		hint.style.cssText = "font-size:10px;opacity:0.65";
		left.append(name, hint);

		const box = document.createElement("input");
		box.type = "checkbox";
		box.checked = state[field.key];
		box.style.cssText = `accent-color:${opts.ink};cursor:pointer`;
		box.addEventListener("change", () => {
			state[field.key] = box.checked;
			opts.onChange({ ...state });
		});
		row.append(left, box);
		panel.appendChild(row);
		checkboxes.set(field.key, box);
	}

	const inputs = new Map<string, HTMLInputElement>();
	const values = new Map<string, HTMLSpanElement>();
	let lastGroup = "";
	for (const field of TUNING_FIELDS) {
		if (field.group !== lastGroup) {
			lastGroup = field.group;
			const heading = document.createElement("div");
			heading.textContent = `── ${field.group}`;
			heading.style.cssText = "margin-top:6px;opacity:0.75";
			panel.appendChild(heading);
		}
		const row = document.createElement("label");
		row.style.cssText = "display:flex;flex-direction:column;gap:3px";
		const top = document.createElement("div");
		top.style.cssText = "display:flex;justify-content:space-between";
		const name = document.createElement("span");
		name.textContent = field.label;
		const val = document.createElement("span");
		val.textContent = formatValue(field, state[field.key]);
		top.append(name, val);

		const input = document.createElement("input");
		input.type = "range";
		input.min = String(field.min);
		input.max = String(field.max);
		input.step = String(field.step);
		input.value = String(state[field.key]);
		input.style.cssText = `width:100%;accent-color:${opts.ink};cursor:pointer`;
		input.addEventListener("input", () => {
			const v = Number(input.value);
			state[field.key] = v;
			val.textContent = formatValue(field, v);
			opts.onChange({ ...state });
		});

		row.append(top, input);
		panel.appendChild(row);
		inputs.set(field.key, input);
		values.set(field.key, val);
	}

	const footer = document.createElement("div");
	footer.style.cssText =
		"display:flex;gap:8px;margin-top:auto;padding-top:10px;border-top:1px solid currentColor";
	const copyBtn = makeButton("COPY JSON", opts.ink, () => {
		navigator.clipboard
			?.writeText(JSON.stringify(state, null, 2))
			.then(() => {
				copyBtn.textContent = "COPIED";
				window.setTimeout(() => {
					copyBtn.textContent = "COPY JSON";
				}, 1000);
			})
			.catch(() => undefined);
	});
	const resetBtn = makeButton("RESET", opts.ink, () => {
		Object.assign(state, DEFAULT_DEBUG_TUNING);
		syncInputs();
		opts.onReset();
	});
	footer.append(copyBtn, resetBtn);
	panel.appendChild(footer);
	root.appendChild(panel);

	function syncInputs(): void {
		for (const field of MECHANIC_FIELDS) {
			const box = checkboxes.get(field.key);
			if (box) box.checked = state[field.key];
		}
		for (const field of TUNING_FIELDS) {
			const input = inputs.get(field.key);
			const val = values.get(field.key);
			if (input) input.value = String(state[field.key]);
			if (val) val.textContent = formatValue(field, state[field.key]);
		}
	}

	return {
		isOpen: () => open,
		setOpen(next) {
			open = next;
			panel.style.display = open ? "flex" : "none";
		},
		sync(tuning) {
			Object.assign(state, tuning);
			syncInputs();
		},
		dispose() {
			panel.remove();
		},
	};
}

function makeButton(
	label: string,
	ink: string,
	onClick: () => void,
): HTMLButtonElement {
	const btn = document.createElement("button");
	btn.type = "button";
	btn.textContent = label;
	btn.style.cssText = `background:none;border:1px solid ${ink};color:inherit;font:inherit;padding:4px 8px;cursor:pointer`;
	btn.addEventListener("click", (event) => {
		event.stopPropagation();
		onClick();
	});
	return btn;
}
