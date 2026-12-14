// Public entry point of the adapters: everything that touches the browser, the network or the page.
// Only main.ts imports it. The contexts never do.
export { byId } from './dom.js';
export { BrowserCamera } from './browser-camera.js';
export { createBarcodeReader } from './barcode-reader.js';
export { CanvasScanView } from './canvas-scan-view.js';
export { BrowserClock } from './browser-clock.js';
export { OpenFoodFactsSource } from './open-food-facts.js';
export { SheetApiGateway } from './sheet-gateway.js';
export { LocalStorageStore } from './local-storage.js';
export { AddButton } from './add-button.js';
export type { ButtonView, FlashKind } from './add-button.js';
export { ExpiryChips } from './expiry-chips.js';
export { SettingsPanel } from './settings-panel.js';
export { Toast } from './toast.js';
