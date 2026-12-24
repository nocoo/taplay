import type { Command } from "./commands";
import { integrateBullets } from "./systems/ballistics";
import { resolveHits } from "./systems/damage";
import { updateDirector } from "./systems/director";
import { updateFighters } from "./systems/fighters-ai";
import { updateGuns } from "./systems/guns";
import { updateMount } from "./systems/mount";
import type { World } from "./world";

export function step(w: World, cmd: Command): void {
	updateMount(w, cmd);
	integrateBullets(w);
	updateGuns(w, cmd);
	updateDirector(w);
	updateFighters(w);
	resolveHits(w);
	w.tick++;
}
