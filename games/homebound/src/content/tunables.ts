export const SIM_HZ = 120;
export const DT = 1 / SIM_HZ;
export const MIL = 0.001;
export const DEG = Math.PI / 180;

export const CAPACITY = {
	bullets: 512,
	fighters: 16,
	events: 1024,
} as const;

export const WORLD = {
	bomberSpeed: 75,
	gravity: 9.81,
	speedOfSound: 343,
	altitude: 7600,
} as const;

export const GUN = {
	rpm: 800,
	muzzleVelocity: 870,
	tracerEvery: 5,
	dragK: 0.00095,
	lifeSeconds: 2.5,
	maxRange: 1500,
	damage: 1,
	tracerDamage: 0.8,
	spreadBaseMil: 2.5,
	spreadHeatStart: 0.6,
	spreadMaxMil: 8,
	barrelDamageMil: 3,
	heatRise: 0.18,
	heatCool: 0.12,
	slowHeat: 0.7,
	slowFactor: 0.9,
	heatStages: [0.6, 0.7, 0.85],
	offsetX: 0.12,
	barrelLength: 1.2,
	recoilMil: 0.3,
} as const;

export const MOUNT = {
	azLimitDeg: 30,
	elMinDeg: -25,
	elMaxDeg: 35,
	tau: 0.06,
	maxRateDeg: 120,
} as const;

export const SIGHT = {
	ringMil: 35,
} as const;

export const NERVE = {
	start: 1,
	nearMissRadius: 16,
	nearMiss: 0.025,
	hit: 0.15,
	abortBelow: 0.3,
	reattackMin: 0.6,
	reattackChance: 0.35,
} as const;

export const FIGHTER_AI = {
	referenceAirspeed: 160,
	legMinSpeed: 30,
	legMinSeconds: 1.5,
	legMaxSeconds: 12,
	leaveSeconds: 8,
	despawnRange: 2200,
	debrisSeconds: 3,
} as const;

export const DIRECTOR = {
	maxThreats: 3,
	firstBreatherSeconds: 3,
	breatherSeconds: [5, 9],
	spawnGapSeconds: [1.5, 4],
	growthEveryWaves: 2,
	extraFighterChance: 0.25,
} as const;
