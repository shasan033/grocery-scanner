// Public entry point of the inventory context: adds items to the sheet and checks the connection.
export { Inventory } from './application/inventory.js';
export type { AddResult, ConnectionResult } from './application/inventory.js';
export type { ConnectionSource, SheetConnection, SheetGateway, SheetRequest, SheetResponse } from './application/ports.js';
export type { ItemDraft, ItemRecord, Nutrition } from './domain/item.js';
export { chipOptions } from './domain/expiry-options.js';
export type { ChipOption } from './domain/expiry-options.js';
