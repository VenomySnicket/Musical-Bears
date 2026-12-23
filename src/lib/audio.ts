import * as Tone from 'tone';

class MusicalAudioEngine {
  private started = false;
  private muted = false;
  private synth: Tone.PolySynth | null = null;
  private bass: Tone.MonoSynth | null = null;
  private fx: Tone.Synth | null = null;
  private activeZoneId: string | null = null;
  private loopId: number | null = null;
  private step = 0;

  async unlock() {
    if (this.started) {
      if (Tone.getContext().state !== 'running') {
        await Tone.start();
      }
      return;
    }
    await Tone.start();
    this.synth = new Tone.PolySynth(Tone.Synth, {
      oscillator: { type: 'triangle' },
      envelope: { attack: 0.02, decay: 0.16, sustain: 0.25, release: 0.4 },
    }).toDestination();
    this.synth.volume.value = -10;

    this.bass = new Tone.MonoSynth({
      oscillator: { type: 'sawtooth' },
      filter: { Q: 2, type: 'lowpass', rolloff: -12 },
      envelope: { attack: 0.02, decay: 0.2, sustain: 0.2, release: 0.3 },
    }).toDestination();
    this.bass.volume.value = -14;

    this.fx = new Tone.Synth({
      oscillator: { type: 'sine' },
      envelope: { attack: 0.005, decay: 0.12, sustain: 0.05, release: 0.25 },
    }).toDestination();
    this.fx.volume.value = -8;

    this.started = true;
  }

  setMuted(m: boolean) {
    this.muted = m;
    Tone.getDestination().mute = m;
  }

  isMuted() {
    return this.muted;
  }

  playNote(note: string, duration = '8n') {
    if (!this.started || this.muted || !this.fx) return;
    try {
      this.fx.triggerAttackRelease(note, duration);
    } catch {
      // ignore scheduling edge cases
    }
  }

  playShardPickup(index: number) {
    const scale = ['C5', 'D5', 'E5', 'G5', 'A5', 'C6', 'D6'];
    this.playNote(scale[index % scale.length], '8n');
  }

  playBounce() {
    this.playNote('G4', '16n');
    setTimeout(() => this.playNote('C5', '16n'), 55);
  }

  playShirleyBonk() {
    if (!this.started || this.muted || !this.bass) return;
    try {
      this.bass.triggerAttackRelease('C2', '16n');
      setTimeout(() => this.playNote('F#4', '16n'), 45);
    } catch {
      // ignore
    }
  }

  playGateOpen() {
    if (!this.started || this.muted || !this.synth) return;
    const chord = ['C4', 'E4', 'G4', 'B4', 'D5'];
    chord.forEach((n, i) => {
      setTimeout(() => this.playNote(n, '4n'), i * 70);
    });
  }

  playSongPreview(notes: string[], bpm: number) {
    if (!this.started || this.muted || !this.synth) return;
    const msPerBeat = (60 / bpm) * 500;
    notes.forEach((n, i) => {
      setTimeout(() => {
        this.synth?.triggerAttackRelease(n, '8n');
      }, i * msPerBeat);
    });
  }

  setZoneGroove(zoneId: string | null, bpm: number, notes: string[], energy = 1) {
    if (this.activeZoneId === zoneId && this.loopId !== null) return;
    this.activeZoneId = zoneId;
    if (this.loopId !== null) {
      window.clearInterval(this.loopId);
      this.loopId = null;
    }
    if (!zoneId || !this.started || this.muted || notes.length === 0) return;

    const intervalMs = Math.max(190, Math.round((60 / bpm) * 500));
    this.step = 0;
    this.loopId = window.setInterval(() => {
      if (this.muted || !this.started) return;
      const n = notes[this.step % notes.length];
      if (this.synth) {
        this.synth.triggerAttackRelease(n, '16n');
      }
      if (energy >= 2 && this.step % 2 === 0 && this.bass) {
        const bassNote = n.replace(/\d/, '2');
        this.bass.triggerAttackRelease(bassNote, '8n');
      }
      this.step += 1;
    }, intervalMs);
  }

  stopAll() {
    this.activeZoneId = null;
    if (this.loopId !== null) {
      window.clearInterval(this.loopId);
      this.loopId = null;
    }
  }
}

export const audioEngine = new MusicalAudioEngine();
