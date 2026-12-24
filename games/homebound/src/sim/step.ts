import type { Command } from "./commands";
import { MODE } from "./config";
import { integrateBullets } from "./systems/ballistics";
import { updateCockpit } from "./systems/cockpit";
import { updateCrew } from "./systems/crew";
import { resolveHits } from "./systems/damage";
import { updateDirector } from "./systems/director";
import { updateEnemyFire } from "./systems/enemy-fire";
import { updateFighters } from "./systems/fighters-ai";
import { updateGuns } from "./systems/guns";
import { updateMount } from "./systems/mount";
import { MIS_OUTCOME, OUTCOME, type World } from "./world";

export function step(w: World, cmd: Command): void {
	if (w.mode === MODE.mission && w.mission[MIS_OUTCOME] !== OUTCOME.active) {
		return;
	}
	updateCockpit(w, cmd);
	updateMount(w, cmd);
	integrateBullets(w);
	updateGuns(w, cmd);
	updateDirector(w);
	updateFighters(w);
	resolveHits(w);
	updateEnemyFire(w);
	updateCrew(w);
	w.tick++;
}
