/**
 * Kilo execution adapter package.
 *
 * No Kilo source is vendored here. The contract implementation and the strict
 * stdio process bridge live in `ntox/kernel`; this package only publishes them
 * under an integration name and records the licence/availability decision.
 */
// Resolved against the built root package (no local npm install needed).
export { createKiloRuntime, type KiloRuntimeOptions } from "../../../dist/kernel/index.js";
export { parseEngineStep, startKiloProcess, type KiloProcessOptions } from "../../../dist/kernel/index.js";
export { EventStreamRuntime } from "../../../dist/kernel/index.js";
