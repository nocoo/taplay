import { describe, expect, test } from "bun:test";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

const SRC = resolve(import.meta.dir, "../src");

function sourceFiles(dir: string): string[] {
	const out: string[] = [];
	if (!existsSync(dir)) return out;
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) out.push(...sourceFiles(path));
		else if (/\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name))
			out.push(path);
	}
	return out;
}

const IMPORT_PATTERNS = [
	/(?:import|export)\s[^;]*?from\s*["']([^"']+)["']/g,
	/import\s*\(\s*["']([^"']+)["']\s*\)/g,
	/import\s+["']([^"']+)["']/g,
];

function importsOf(file: string): string[] {
	const text = readFileSync(file, "utf8");
	const specs: string[] = [];
	for (const pattern of IMPORT_PATTERNS) {
		for (const match of text.matchAll(pattern)) {
			if (match[1]) specs.push(match[1]);
		}
	}
	return specs;
}

function layerOf(file: string, spec: string): string {
	if (!spec.startsWith(".")) return `pkg:${spec}`;
	return relative(SRC, resolve(file, "..", spec)).replaceAll("\\", "/");
}

function layerFiles(layer: string): string[] {
	return sourceFiles(join(SRC, layer));
}

const FORBIDDEN_GLOBALS =
	/\b(window|document|performance|navigator|localStorage|sessionStorage|requestAnimationFrame|setTimeout|setInterval|queueMicrotask|AudioContext|HTMLElement|Date|crypto)\b|Math\.random/;

describe("layering (playbook C2)", () => {
	test("sim depends only on sim and content", () => {
		for (const file of layerFiles("sim")) {
			for (const spec of importsOf(file)) {
				const target = layerOf(file, spec);
				expect(
					target.startsWith("sim/") || target.startsWith("content/"),
					`${relative(SRC, file)} imports ${spec}`,
				).toBe(true);
			}
		}
	});

	test("content is self-contained data", () => {
		for (const file of layerFiles("content")) {
			for (const spec of importsOf(file)) {
				expect(
					layerOf(file, spec).startsWith("content/"),
					`${relative(SRC, file)} imports ${spec}`,
				).toBe(true);
			}
		}
	});

	test("sim and content never touch the host environment", () => {
		for (const file of [...layerFiles("sim"), ...layerFiles("content")]) {
			const text = readFileSync(file, "utf8");
			expect(
				FORBIDDEN_GLOBALS.exec(text)?.[0] ?? null,
				relative(SRC, file),
			).toBeNull();
		}
	});

	test("view and audio read sim only through snapshot and events", () => {
		for (const file of [...layerFiles("view"), ...layerFiles("audio")]) {
			for (const spec of importsOf(file)) {
				const target = layerOf(file, spec);
				expect(target.startsWith("pkg:"), `${spec}`).toBe(false);
				expect(
					!target.startsWith("sim/") ||
						target === "sim/snapshot" ||
						target === "sim/events",
					`${relative(SRC, file)} imports ${spec}`,
				).toBe(true);
				expect(
					/^(input|shell|runtime)\//.test(target),
					`${relative(SRC, file)} imports ${spec}`,
				).toBe(false);
			}
		}
	});

	test("input maps devices to sim commands only", () => {
		for (const file of layerFiles("input")) {
			for (const spec of importsOf(file)) {
				const target = layerOf(file, spec);
				expect(
					target === "sim/commands" || target.startsWith("input/"),
					`${relative(SRC, file)} imports ${spec}`,
				).toBe(true);
			}
		}
	});

	test("the package has no runtime dependencies", () => {
		const manifest = JSON.parse(
			readFileSync(resolve(SRC, "../package.json"), "utf8"),
		) as Record<string, unknown>;
		expect(manifest.dependencies).toBeUndefined();
		for (const file of sourceFiles(SRC)) {
			for (const spec of importsOf(file)) {
				expect(spec.startsWith("."), `${relative(SRC, file)}: ${spec}`).toBe(
					true,
				);
			}
		}
	});
});
