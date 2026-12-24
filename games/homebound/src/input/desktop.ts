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
	let locked = false;
	let sensitivity = opts.sensitivityUrad;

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
	const onLockChange = () => {
		locked = document.pointerLockElement === target;
		if (!locked) {
			fire = false;
			aimX = 0;
			aimY = 0;
		}
		opts.onLockChange(locked);
	};
	const onContextMenu = (event: Event) => event.preventDefault();

	document.addEventListener("mousemove", onMove);
	document.addEventListener("mousedown", onDown);
	document.addEventListener("mouseup", onUp);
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
			document.removeEventListener("pointerlockchange", onLockChange);
			target.removeEventListener("contextmenu", onContextMenu);
			if (document.pointerLockElement === target) document.exitPointerLock();
		},
	};
}
