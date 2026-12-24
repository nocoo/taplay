import type { Command } from "./commands";
import type { World } from "./world";

export function step(w: World, _cmd: Command): void {
	w.tick++;
}
