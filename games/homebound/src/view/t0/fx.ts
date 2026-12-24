import { CALLOUT_INTENT, CAPACITY, MIL, SPEAKER } from "../../content/tunables";

export const SPARK_SLOTS = 32;
export const SPARK_MS = 160;
export const KICK_RAD = 2 * MIL;
export const RECOIL_CAP_MIL = 1.5;
export const ENEMY_FLASH_MS = 110;
export const CALLOUT_LIFE_MS = 5000;
export const CALLOUT_LINES = 2;

export interface CalloutEntry {
	text: string;
	atMs: number;
}

export interface ViewFx {
	now: number;
	readonly flash: Uint8Array;
	readonly barrelStage: Uint8Array;
	readonly jamAlertUntil: Float64Array;
	readonly beltAlertUntil: Float64Array;
	recoilMil: number;
	kickAz: number;
	kickEl: number;
	shakePx: number;
	woundFlash: number;
	readonly enemyFlashUntil: Float64Array;
	readonly callouts: CalloutEntry[];
	readonly sparks: Float64Array;
	sparkHead: number;
}

const SPEAKER_LABELS: readonly string[] = [
	"TOP TURRET",
	"BALL TURRET",
	"LEFT WAIST",
	"RIGHT WAIST",
	"PILOT",
];

const CLOCK_WORDS: readonly string[] = [
	"",
	"ONE",
	"TWO",
	"THREE",
	"FOUR",
	"FIVE",
	"SIX",
	"SEVEN",
	"EIGHT",
	"NINE",
	"TEN",
	"ELEVEN",
	"TWELVE",
];

const COUNT_WORDS: readonly string[] = [
	"BANDITS",
	"ONE BANDIT",
	"TWO BANDITS",
	"THREE BANDITS",
	"FOUR BANDITS",
];

export function formatCalloutText(
	speaker: number,
	intent: number,
	clock: number,
	elevation: number,
	count: number,
): string {
	const name = SPEAKER_LABELS[speaker] ?? "CREW";
	if (speaker === SPEAKER.pilot) {
		switch (intent) {
			case CALLOUT_INTENT.phaseClimb:
				return `${name}: CLIMBING TO ALTITUDE — TEST YOUR GUNS`;
			case CALLOUT_INTENT.phaseIngress:
				return `${name}: ESCORT TURNING BACK — WATCH SIX`;
			case CALLOUT_INTENT.phaseBombRun:
				return `${name}: ON THE IP — HOLD STEADY`;
			case CALLOUT_INTENT.phaseBombsAway:
				return `${name}: BOMBS AWAY — TURNING FOR HOME`;
			case CALLOUT_INTENT.phaseEgress:
				return `${name}: OFF TARGET — BANDITS ON OUR TAIL`;
			default:
				return `${name}: COAST IN SIGHT — ALMOST HOME`;
		}
	}
	const qty = COUNT_WORDS[count] ?? `${count} BANDITS`;
	const clk = CLOCK_WORDS[clock] ?? `${clock}`;
	const elev = elevation > 0 ? "HIGH" : elevation < 0 ? "LOW" : "LEVEL";
	const act =
		intent === CALLOUT_INTENT.crossing
			? "CROSSING"
			: intent === CALLOUT_INTENT.passingOver
				? "PASSING OVERHEAD"
				: "COMING IN";
	return `${name}: ${qty}, ${clk} O'CLOCK ${elev}, ${act}`;
}

export function createViewFx(): ViewFx {
	const sparks = new Float64Array(SPARK_SLOTS * 5);
	for (let i = 0; i < SPARK_SLOTS; i++) sparks[i * 5 + 3] = -1e9;
	const enemyFlashUntil = new Float64Array(CAPACITY.fighters).fill(-1e9);
	return {
		now: 0,
		flash: new Uint8Array(2),
		barrelStage: new Uint8Array(2),
		jamAlertUntil: new Float64Array(2).fill(-1e9),
		beltAlertUntil: new Float64Array(2).fill(-1e9),
		recoilMil: 0,
		kickAz: 0,
		kickEl: 0,
		shakePx: 0,
		woundFlash: 0,
		enemyFlashUntil,
		callouts: [],
		sparks,
		sparkHead: 0,
	};
}

export function addSpark(
	fx: ViewFx,
	x: number,
	y: number,
	z: number,
	size: number,
): void {
	const o = fx.sparkHead * 5;
	fx.sparks[o] = x;
	fx.sparks[o + 1] = y;
	fx.sparks[o + 2] = z;
	fx.sparks[o + 3] = fx.now;
	fx.sparks[o + 4] = size;
	fx.sparkHead = (fx.sparkHead + 1) % SPARK_SLOTS;
}

export function pushCallout(fx: ViewFx, text: string): void {
	fx.callouts.push({ text, atMs: fx.now });
	while (fx.callouts.length > CALLOUT_LINES) fx.callouts.shift();
}

export function decayFx(fx: ViewFx, dtMs: number): void {
	const k = Math.exp(-dtMs / 60);
	fx.recoilMil *= k;
	fx.kickAz *= k;
	fx.kickEl *= k;
	fx.shakePx *= Math.exp(-dtMs / 90);
	fx.woundFlash *= Math.exp(-dtMs / 180);
}
