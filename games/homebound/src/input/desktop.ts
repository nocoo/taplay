import type { Command } from "../sim/commands";

export interface DesktopInputOptions {
	sensitivityUrad: number;
	onLockChange: (locked: boolean) => void;
}

export interface DesktopInput {
	drain(out: Command): void;
	setSensitivity(urad: number): void;
	isLocked(): boolean;
	requestLock(): void;
	releaseLock(): void;
	dispose(): void;
}

export function createDesktopInput(
	target: HTMLElement,
	opts: DesktopInputOptions,
): DesktopInput {
	let aimX = 0;
	let aimY = 0;
	let fire = false;
	let lookDown = false;
	let chargeLeft = false;
	let chargeRight = false;
	let actionR = false;
	let locked = false;
	let sensitivity = opts.sensitivityUrad;

	const clearHeld = () => {
		fire = false;
		lookDown = false;
		chargeLeft = false;
		chargeRight = false;
		actionR = false;
		aimX = 0;
		aimY = 0;
	};

	const onMove = (event: MouseEvent) => {
		if (!locked) return;
		aimX += event.movementX * sensitivity;
		aimY -= event.movementY * sensitivity;
	};
	const onDown = (event: MouseEvent) => {
		if (locked && event.button === 0) fire = true;
	};
	const onUp = (event: MouseEvent) => {
		if (event.button === 0) fire = false;
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (!locked) return;
		if (event.code === "Space") {
			event.preventDefault();
			lookDown = true;
		} else if (event.code === "KeyQ") {
			chargeLeft = true;
		} else if (event.code === "KeyE") {
			chargeRight = true;
		} else if (event.code === "KeyR") {
			actionR = true;
		}
	};
	const onKeyUp = (event: KeyboardEvent) => {
		if (event.code === "Space") lookDown = false;
		else if (event.code === "KeyQ") chargeLeft = false;
		else if (event.code === "KeyE") chargeRight = false;
		else if (event.code === "KeyR") actionR = false;
	};
	const onBlur = () => {
		clearHeld();
	};
	const onLockChange = () => {
		locked = document.pointerLockElement === target;
		if (!locked) clearHeld();
		opts.onLockChange(locked);
	};
	const onContextMenu = (event: Event) => event.preventDefault();

	document.addEventListener("mousemove", onMove);
	document.addEventListener("mousedown", onDown);
	document.addEventListener("mouseup", onUp);
	window.addEventListener("keydown", onKeyDown);
	window.addEventListener("keyup", onKeyUp);
	window.addEventListener("blur", onBlur);
	document.addEventListener("pointerlockchange", onLockChange);
	target.addEventListener("contextmenu", onContextMenu);

	return {
		drain(out) {
			const dx = Math.trunc(aimX);
			const dy = Math.trunc(aimY);
			aimX -= dx;
			aimY -= dy;
			out.aimDx = dx;
			out.aimDy = dy;
			out.fire = fire;
			out.lookDown = lookDown;
			out.chargeLeft = chargeLeft;
			out.chargeRight = chargeRight;
			out.actionR = actionR;
		},
		setSensitivity(urad) {
			sensitivity = urad;
		},
		isLocked: () => locked,
		requestLock() {
			target
				.requestPointerLock({ unadjustedMovement: true })
				.catch(() => target.requestPointerLock().catch(() => undefined));
		},
		releaseLock() {
			if (document.pointerLockElement === target) document.exitPointerLock();
		},
		dispose() {
			document.removeEventListener("mousemove", onMove);
			document.removeEventListener("mousedown", onDown);
			document.removeEventListener("mouseup", onUp);
			window.removeEventListener("keydown", onKeyDown);
			window.removeEventListener("keyup", onKeyUp);
			window.removeEventListener("blur", onBlur);
			document.removeEventListener("pointerlockchange", onLockChange);
			target.removeEventListener("contextmenu", onContextMenu);
			if (document.pointerLockElement === target) document.exitPointerLock();
		},
	};
}
