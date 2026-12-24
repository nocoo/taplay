import { GUN } from "../../content/tunables";
import {
	FLAG,
	hasFlag,
	JAM,
	RELOAD,
	type Snapshot,
	WOUND,
} from "../../sim/snapshot";

const BELT_CELLS = 18;
const TASK_CELLS = 16;

function bar(fraction: number, width: number, full: string, empty: string) {
	const clamped = fraction < 0 ? 0 : fraction > 1 ? 1 : fraction;
	const filled = Math.round(clamped * width);
	return full.repeat(filled) + empty.repeat(width - filled);
}

function beltBar(rounds: number): string {
	const filled =
		rounds <= 0
			? 0
			: Math.min(
					BELT_CELLS,
					Math.max(1, Math.ceil((rounds / GUN.beltCapacity) * BELT_CELLS)),
				);
	return "▮".repeat(filled) + "▯".repeat(BELT_CELLS - filled);
}

function boltStatus(s: Snapshot, g: number): string {
	const jam = s.guns.jam[g];
	if (jam === JAM.feed) return "[ X ] FEED JAM";
	if (jam === JAM.ruptured) return "[ X ] RUPTURED";
	if (s.guns.reloadStep[g] === RELOAD.needsCharge) return "[ ! ] CHAMBER";
	return "[ = ] CLEAR";
}

function coverStatus(s: Snapshot, g: number): string {
	if (s.guns.coverOpen[g] === 1) {
		if (s.guns.reloadStep[g] === RELOAD.feeding) return "[ OPEN ] FEEDING";
		if (s.guns.reloadStep[g] === RELOAD.needsClose) return "[ OPEN ] CLOSE";
		return "[ OPEN ]";
	}
	return "[ CLOSED ]";
}

function promptForGun(s: Snapshot, g: number): string | null {
	const key = g === 0 ? "Q" : "E";
	const jam = s.guns.jam[g];
	const cover = s.guns.coverOpen[g];
	const reload = s.guns.reloadStep[g];
	if (jam === JAM.feed) return `HOLD [${key}] CLEAR FEED JAM`;
	if (jam === JAM.ruptured) {
		return cover === 1 ? `HOLD [${key}] EXTRACT CASE` : "PRESS [R] OPEN COVER";
	}
	if (reload === RELOAD.feeding) return "HOLD [R] FEED BELT";
	if (reload === RELOAD.needsClose) return "PRESS [R] CLOSE COVER";
	if (reload === RELOAD.needsCharge) return `HOLD [${key}] CHAMBER ROUND`;
	if (cover === 1) return "PRESS [R] CLOSE COVER";
	if (
		hasFlag(s.flags, FLAG.ammo) &&
		s.guns.belt[g] < GUN.beltLowThreshold &&
		s.gunner.spareCans[0] > 0
	) {
		return "PRESS [R] OPEN COVER TO RELOAD";
	}
	return null;
}

function activeTaskProgress(s: Snapshot): number {
	return Math.max(
		s.guns.jamProgress[0],
		s.guns.jamProgress[1],
		s.guns.reloadProgress[0],
		s.guns.reloadProgress[1],
	);
}

function padRight(text: string, width: number): string {
	return text.length >= width
		? text.slice(0, width)
		: text + " ".repeat(width - text.length);
}

export function buildCockpitLines(s: Snapshot): string[] {
	const hasAmmo = hasFlag(s.flags, FLAG.ammo);
	const sel = s.gunner.selectedGun[0];
	const leftHead =
		sel === 0
			? "┌─ * LEFT [Q] ───────────────┐"
			: "┌─ LEFT [Q] ─────────────────┐";
	const rightHead =
		sel === 1
			? "┌─ * RIGHT [E] ──────────────┐"
			: "┌─ RIGHT [E] ────────────────┐";
	const lines: string[] = [
		`${leftHead}   ${rightHead}`,
		`│ ${padRight(`BOLT  ${boltStatus(s, 0)}`, 26)} │   │ ${padRight(`BOLT  ${boltStatus(s, 1)}`, 26)} │`,
		`│ ${padRight(`COVER ${coverStatus(s, 0)}`, 26)} │   │ ${padRight(`COVER ${coverStatus(s, 1)}`, 26)} │`,
	];
	if (hasAmmo) {
		lines.push(
			`│ ${padRight(`BELT  ${beltBar(s.guns.belt[0])}`, 26)} │   │ ${padRight(`BELT  ${beltBar(s.guns.belt[1])}`, 26)} │`,
		);
	}
	lines.push("└────────────────────────────┘   └────────────────────────────┘");
	const cans = s.gunner.spareCans[0];
	const cansGlyph = cans > 0 ? "▣ ".repeat(cans).trim() : "EMPTY";
	const sideLabel = sel === 0 ? "LEFT" : "RIGHT";
	const statusLeft = hasAmmo
		? `SPARE CANS  ${cansGlyph}`
		: "AMMO        UNLIMITED";
	const woundTag =
		s.gunner.wound[0] >= WOUND.heavy ? "  [HEAVY WOUND · SLOW]" : "";
	lines.push(
		`  ${padRight(statusLeft, 30)} SELECTED  ${sideLabel} [Q/E]${woundTag}`,
	);
	const prompt =
		promptForGun(s, sel) ??
		(promptForGun(s, 1 - sel)
			? `PRESS [${sel === 0 ? "E" : "Q"}] FOR ${sel === 0 ? "RIGHT" : "LEFT"} GUN`
			: "GUNS READY · RELEASE [SPACE]");
	const progress = activeTaskProgress(s);
	lines.push(
		`  TASK  [${bar(progress, TASK_CELLS, "#", ".")}]       ${prompt}`,
	);
	return lines;
}

export function renderCockpit(
	ctx: CanvasRenderingContext2D,
	s: Snapshot,
	width: number,
	height: number,
	ink: string,
	bg: string,
	blend: number,
): void {
	const top = (1 - blend) * height;
	ctx.save();
	ctx.translate(0, top);
	ctx.fillStyle = bg;
	ctx.fillRect(0, 0, width, height);
	ctx.strokeStyle = ink;
	ctx.fillStyle = ink;

	const lines = buildCockpitLines(s);
	const fontSize = Math.max(11, Math.min(16, Math.floor(width / 46)));
	const lineHeight = Math.round(fontSize * 1.55);
	ctx.font = `${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
	ctx.textBaseline = "middle";
	const totalH = lines.length * lineHeight;
	const startY = Math.max(40, (height - totalH) * 0.48);
	const maxChars = 65;
	const approxW = maxChars * fontSize * 0.6;
	const startX = Math.max(16, Math.round((width - approxW) * 0.5));

	ctx.globalAlpha = 0.35;
	ctx.strokeRect(
		startX - 14,
		startY - lineHeight,
		Math.min(width - 24, approxW + 28),
		totalH + lineHeight * 1.6,
	);
	ctx.globalAlpha = 1;
	for (let i = 0; i < lines.length; i++) {
		ctx.fillText(lines[i] ?? "", startX, startY + i * lineHeight);
	}
	ctx.textBaseline = "alphabetic";
	ctx.restore();
}
