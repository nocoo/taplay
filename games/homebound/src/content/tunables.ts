export const SIM_HZ = 120;
export const DT = 1 / SIM_HZ;
export const MIL = 0.001;
export const DEG = Math.PI / 180;

export const CAPACITY = {
	bullets: 512,
	fighters: 16,
	events: 1024,
	incidents: 32,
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
	beltCapacity: 565,
	spareCans: 2,
	spareCanRounds: 250,
	beltLowThreshold: 50,
	jamHeatStart: 0.85,
	jamStressScale: 4,
	jamThresholdRange: [0.6, 1.4] as readonly [number, number],
} as const;

export const COCKPIT = {
	transitionSeconds: 0.25,
	fireBufferSeconds: 0.05,
	driftDegPerSec: 2,
	driftIntervalSeconds: 0.5,
	clearFeedSeconds: 0.8,
	clearRupturedSeconds: 1.2,
	feedBeltSeconds: 2.5,
	chamberSeconds: 0.5,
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
	start: 2.1,
	nearMissRadius: 16,
	nearMiss: 0.025,
	hit: 0.055,
	abortBelow: 0.25,
	reattackMin: 1.25,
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

export const MISSION_PHASE = {
	climb: 0,
	ingress: 1,
	bombRun: 2,
	egress: 3,
	rtb: 4,
} as const;

export const MISSION_PHASE_NAMES = [
	"CLIMB",
	"INGRESS",
	"BOMB RUN",
	"EGRESS",
	"RTB",
] as const;

export const MISSION = {
	phaseSeconds: [30, 150, 40, 120, 20] as readonly number[],
	ingressBudgetPerMin: 1.4,
	egressBudgetPerMin: 1.9,
	ingressInitialBudget: 1.15,
	egressInitialBudget: 1.5,
	ingressMaxThreats: 3,
	egressMaxThreats: 4,
	ingressFw190Chance: 0.3,
	egressFw190Chance: 0.5,
	// Weights ordered by PATTERNS: [A1, A5, A2, A3, A4, A6].
	ingressPatternWeights: [
		0.22, 0.14, 0.17, 0.17, 0.2, 0.1,
	] as readonly number[],
	egressPatternWeights: [0.3, 0.1, 0.24, 0.24, 0.06, 0.06] as readonly number[],
	firstWaveDelaySeconds: 2.5,
	spawnGapSeconds: [1.5, 3.8] as readonly [number, number],
	breatherSeconds: [8, 13] as readonly [number, number],
	phaseEndCutoffSeconds: 12,
	fw190CostMult: 1.25,
} as const;

export const ENEMY_FIRE = {
	maxRange: 450,
	minRange: 165,
	coneDeg: 5,
	tailAzDeg: 20,
	tailElDeg: 28,
	exposureRate: 0.23,
	walkOnSeconds: 0.45,
	opposedFactor: 0.36,
	woundLight: 1,
	woundHeavy: 2,
	woundKia: 3,
	woundJitterMil: 1,
	woundTaskMult: 1.5,
	fireEventSeconds: 0.15,
	nearMissEventSeconds: 0.35,
	tailHitStep: 0.35,
	opposedWindowSeconds: 0.8,
	minIncidentExposure: 0.08,
	maxCracks: 24,
} as const;

export const CREW = {
	spotRange: 1250,
	delaySeconds: [0.6, 1.5] as readonly [number, number],
	cooldownSeconds: 1.5,
	highElDeg: 14,
	lowElDeg: -14,
	climbCalloutSeconds: 0.25,
	bombsAwaySeconds: 30,
} as const;

export const SPEAKER = {
	topTurret: 0,
	ballTurret: 1,
	leftWaist: 2,
	rightWaist: 3,
	pilot: 4,
} as const;

export const CALLOUT_INTENT = {
	comingIn: 0,
	crossing: 1,
	passingOver: 2,
	phaseClimb: 3,
	phaseIngress: 4,
	phaseBombRun: 5,
	phaseBombsAway: 6,
	phaseEgress: 7,
	phaseRtb: 8,
} as const;
