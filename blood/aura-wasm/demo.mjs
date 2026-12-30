// Experimental Node.js runner for the Blood -> WebAssembly cursor aura demo.
// Build first:
//   cd blood && blood build aura_wasm --target wasm32-unknown-unknown --emit cdylib -o aura-wasm/aura_wasm.wasm
// Run:
//   node blood/aura-wasm/demo.mjs

import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const wasmPath = fileURLToPath(new URL('./aura_wasm.wasm', import.meta.url));
const wasmBytes = readFileSync(wasmPath);
const { instance } = await WebAssembly.instantiate(wasmBytes, {});
const exports = instance.exports;

if (typeof exports.__wasm_call_ctors === 'function') {
	exports.__wasm_call_ctors();
}

// 1. Verify radius calculations match src/scripts/cursor-aura.ts.
assert.equal(exports.aura_radius(500, 0), 300);
assert.ok(Math.abs(exports.aura_radius(1200, 0) - 408) < 1e-9);
assert.ok(Math.abs(exports.aura_radius(1200, 1) - 288) < 1e-9);
assert.equal(exports.aura_radius(2000, 0), 460);
assert.equal(exports.aura_radius(500, 1), 220);

// 2. Allocate 9 f64s (72 bytes) in Wasm scratch memory and step the aura physics.
const count = 9;
const byteLen = count * 8;
const ptr = exports.blood_alloc(byteLen, 16) >>> 0;
assert.notEqual(ptr, 0, 'blood_alloc returned null');

try {
	const initial = [400, 200, 0, 0, 0, 0, 0, 1, 1 / 60];
	new Float64Array(exports.memory.buffer, ptr, count).set(initial);

	const moving = exports.aura_step(ptr, count);
	assert.equal(moving, 1);

	const after = new Float64Array(exports.memory.buffer, ptr, count);
	const expectedLeadX = 400 * (1 - Math.exp(-6.32 / 60));
	const expectedTrailX = 400 * (1 - Math.exp(-2.76 / 60));
	const expectedAlpha = 1 - Math.exp(-5.0 / 60);

	assert.ok(Math.abs(after[2] - expectedLeadX) < 1e-9, `leadX mismatch: ${after[2]}`);
	assert.ok(Math.abs(after[4] - expectedTrailX) < 1e-9, `trailX mismatch: ${after[4]}`);
	assert.ok(Math.abs(after[6] - expectedAlpha) < 1e-9, `alpha mismatch: ${after[6]}`);

	let frames = 1;
	while (exports.aura_step(ptr, count) === 1 && frames < 600) {
		frames += 1;
	}
	const settled = new Float64Array(exports.memory.buffer, ptr, count);
	assert.ok(Math.abs(settled[2] - 400) <= 0.3);
	assert.ok(Math.abs(settled[4] - 400) <= 0.3);
	assert.ok(Math.abs(settled[6] - 1) <= 0.003);

	console.log(
		`Blood Wasm aura demo OK (${wasmBytes.length} B wasm) — settled in ${frames} frames at (${settled[2].toFixed(2)}, ${settled[3].toFixed(2)})`,
	);
} finally {
	exports.blood_free(ptr, byteLen);
}
