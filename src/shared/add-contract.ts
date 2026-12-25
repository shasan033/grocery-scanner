// The contract between the add flow and the page: the events the flow publishes and the commands the page sends back.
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

export type AddEvent =
  | { type: 'target'; view: TargetView }
  | { type: 'needs-settings'; at: 'start' | 'add' }
  | { type: 'refused'; name: string }
  | { type: 'chooser-opened'; name: string; codeExpiry: string }
  | { type: 'chooser-closed' }
  | { type: 'saving'; name: string }
  | { type: 'saved'; name: string }
  | { type: 'save-failed'; failure: SaveFailure };

// What the page can ask the flow to do.
export interface AddCommands {
  tapAdd(): void;
  chooseDate(expiry: string): void;
  cancel(): void;
}

// What the page can listen to.
export interface AddEvents {
  subscribe(listener: (event: AddEvent) => void): void;
}
