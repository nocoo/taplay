import { resolve } from "node:path";

const BUDGET_GZIP_BYTES = 60 * 1024;

const result = await Bun.build({
	entrypoints: [resolve(import.meta.dir, "../src/index.ts")],
	target: "browser",
	minify: true,
});
if (!result.success) {
	for (const log of result.logs) process.stderr.write(`${String(log)}\n`);
	process.exit(1);
}
let raw = 0;
let gzip = 0;
for (const output of result.outputs) {
	const bytes = new Uint8Array(await output.arrayBuffer());
	raw += bytes.byteLength;
	gzip += Bun.gzipSync(bytes).byteLength;
}
const kb = (n: number) => (n / 1024).toFixed(1);
process.stdout.write(
	`homebound bundle: ${kb(raw)} KB minified · ${kb(gzip)} KB gzip (budget ${kb(BUDGET_GZIP_BYTES)} KB)\n`,
);
if (gzip > BUDGET_GZIP_BYTES) {
	process.stdout.write("FAIL · game chunk over budget\n");
	process.exit(1);
}
process.stdout.write("PASS\n");
