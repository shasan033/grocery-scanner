// A short beep each time an item is saved, so the person can move on without looking at the screen.
import type { AddEvents } from '../shared/add-contract.js';

export class Chime {
  constructor(private readonly play: () => void, flow: AddEvents) {
    flow.subscribe(e => { if (e.type === 'saved') this.play(); });
  }
}

let audio: AudioContext | null = null;

// Plays the beep. It is silent when the browser has no audio, rather than failing the save.
export function playBeep(): void {
  try {
    audio ??= new AudioContext();
    void audio.resume();
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.2;
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start();
    osc.stop(audio.currentTime + 0.12);
  } catch (e) {
    // no audio here
  }
}
