// The contract between the add flow and the page: the events the flow publishes and the commands the page sends back.
// Types only. Features may import this file, so none of them depends on another feature's code.

// What the Add button and the hint show for the barcode in view.
export interface TargetView { enabled: boolean; text: string; hint: string }

export type AddEvent =
  | { type: 'target'; view: TargetView }
  | { type: 'needs-settings'; ms: number }
  | { type: 'refused'; label: string }
  | { type: 'chooser-opened'; title: string; codeExpiry: string }
  | { type: 'chooser-closed' }
  | { type: 'saving'; label: string }
  | { type: 'saved'; label: string }
  | { type: 'save-failed'; text: string };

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
