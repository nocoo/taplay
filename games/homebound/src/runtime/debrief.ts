import type { DebriefReport } from "./debrief-model";

export interface DebriefOptions {
	ink: string;
	debug: boolean;
	onReflyNewSeed: () => void;
	onReflySameSeed: () => void;
	onRange: () => void;
	onExit?: () => void;
}

export interface DebriefView {
	show(report: DebriefReport): void;
	hide(): void;
	isVisible(): boolean;
	dispose(): void;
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

function section(title: string, lines: readonly string[]): HTMLElement {
	const box = document.createElement("div");
	box.style.cssText = "display:flex;flex-direction:column;gap:3px;width:100%";
	const h = document.createElement("div");
	h.textContent = `── ${title}`;
	h.style.cssText = "opacity:0.7;margin-bottom:2px";
	box.appendChild(h);
	for (const line of lines) {
		const row = document.createElement("div");
		row.textContent = line;
		row.style.cssText = "white-space:pre-wrap";
		box.appendChild(row);
	}
	return box;
}

export function createDebriefView(
	root: HTMLElement,
	opts: DebriefOptions,
): DebriefView {
	let visible = false;
	const panel = document.createElement("div");
	panel.style.cssText = [
		"position:absolute",
		"inset:0",
		"display:none",
		"flex-direction:column",
		"align-items:center",
		"justify-content:center",
		"padding:24px",
		"background:rgba(0,0,0,0.88)",
		`color:${opts.ink}`,
		"font:12px/1.55 ui-monospace,SFMono-Regular,Menlo,monospace",
		"letter-spacing:0.08em",
		"overflow-y:auto",
		"z-index:15",
		"cursor:default",
	].join(";");

	const card = document.createElement("div");
	card.style.cssText = [
		"display:flex",
		"flex-direction:column",
		"gap:14px",
		"width:min(760px,100%)",
		"padding:22px 24px",
		`border:1px solid ${opts.ink}`,
		"background:rgba(1,5,2,0.95)",
	].join(";");

	const header = document.createElement("div");
	const headline = document.createElement("div");
	headline.style.cssText = "font-size:22px;letter-spacing:0.24em";
	const subtitle = document.createElement("div");
	subtitle.style.cssText = "opacity:0.75;margin-top:4px";
	header.append(headline, subtitle);

	const body = document.createElement("div");
	body.style.cssText = "display:flex;flex-direction:column;gap:12px";

	const actions = document.createElement("div");
	actions.style.cssText =
		"display:flex;flex-wrap:wrap;gap:10px;padding-top:12px;border-top:1px solid currentColor";
	actions.appendChild(
		makeButton("REFLY MISSION", opts.ink, opts.onReflyNewSeed),
	);
	if (opts.debug) {
		actions.appendChild(
			makeButton("REFLY SAME SEED", opts.ink, opts.onReflySameSeed),
		);
	}
	actions.appendChild(makeButton("GUNNERY RANGE", opts.ink, opts.onRange));
	if (opts.onExit) {
		actions.appendChild(makeButton("LEAVE", opts.ink, opts.onExit));
	}

	card.append(header, body, actions);
	panel.appendChild(card);
	root.appendChild(panel);

	return {
		show(report) {
			visible = true;
			headline.textContent = report.headline;
			subtitle.textContent = report.subtitle;
			body.replaceChildren(
				section("COMBAT RESULTS", report.combatLines),
				section("GUNNERY", report.gunneryLines),
				section("GUNNER STATUS", report.statusLines),
			);
			if (report.causeHeading && report.causeLines.length > 0) {
				body.appendChild(section(report.causeHeading, report.causeLines));
			}
			panel.style.display = "flex";
		},
		hide() {
			visible = false;
			panel.style.display = "none";
		},
		isVisible: () => visible,
		dispose() {
			panel.remove();
		},
	};
}
