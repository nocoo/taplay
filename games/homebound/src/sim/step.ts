import type { Command } from "./commands";
import { integrateBullets } from "./systems/ballistics";
import { updateGuns } from "./systems/guns";
import { updateMount } from "./systems/mount";
import type { World } from "./world";

export function step(w: World, cmd: Command): void {
	updateMount(w, cmd);
	integrateBullets(w);
	updateGuns(w, cmd);
	w.tick++;
}
