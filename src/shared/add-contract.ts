// The contract between the add flow and the page: the events the flow publishes and the commands the page sends back.
import type { Frame } from './expiry-contract.js';

// Types only. Features may import this file, so none of them depends on another feature's code.
// The events carry data, not text: each page piece writes its own words.

export type TargetView =
  | { kind: 'none' }
  | { kind: 'loading'; code: string }
  | { kind: 'missing'; code: string }
  | { kind: 'found'; code: string; name: string; brand: string };

export type SaveFailure =
  | { reason: 'no-credentials' }
  | { reason: 'network' }
  | { reason: 'unconfirmed' }
  | { reason: 'forbidden' }
  | { reason: 'rejected'; detail: string };

// The item the camera is on, in hands-free mode. needsDate: its date is still to be read or chosen.
export interface CurrentView { code: string; name: string; needsDate: boolean }
export interface WaitingView { code: string; name: string }

export type AddEvent =
  | { type: 'target'; view: TargetView }
  | { type: 'hands-free'; on: boolean }
  | { type: 'current'; view: CurrentView | null }
  | { type: 'waiting'; items: WaitingView[] }
  | { type: 'needs-settings'; at: 'start' | 'add' }
  | { type: 'refused'; name: string }
  | { type: 'scan-started'; name: string }
  | { type: 'scan-read'; date: string }
  | { type: 'scan-ended' }
  | { type: 'chooser-opened'; name: string; codeExpiry: string }
  | { type: 'chooser-closed' }
  | { type: 'saving'; name: string }
  | { type: 'saved'; name: string }
  | { type: 'save-failed'; failure: SaveFailure };

// What the page can ask the flow to do.
// Add is held down to read the printed date and let go to save; a press that is not held is a tap, which opens the date choice.
export interface AddCommands {
  pressAdd(): void;
  releaseAdd(): Promise<void>;
  abandonAdd(): void;
  chooseDate(expiry: string): void;
  cancel(): void;
  // Opens the date choice for an item that was waiting for its date.
  chooseWaiting(code: string): void;
  // Hands-free adding is off unless the person switches it on.
  setHandsFree(on: boolean): void;
  frameAvailable(capture: () => Frame): void;
}

// What the page can listen to.
export interface AddEvents {
  subscribe(listener: (event: AddEvent) => void): void;
}
