// Public entry point of expiry. It reads the printed date from camera frames on the device.
// The add flow sees only the ExpiryReader interface (shared/expiry-contract); the model and its worker are behind it.
export { ModelDateReader } from './model.js';
export type { ModelResult, ModelRunner } from './model.js';
export { WorkerModelRunner } from './worker-runner.js';
export type { WorkerLike } from './worker-runner.js';
