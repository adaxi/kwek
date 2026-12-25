/** Notes on this speaker, one after another. Settles when they are over. */
async function playNotes(deviceId: string, notes: readonly number[]): Promise<void> {
  const context = new AudioContext();
  try {
    const output = context.createMediaStreamDestination();
    const player = new Audio();
    player.srcObject = output.stream;
    if (deviceId) await player.setSinkId(deviceId);
    await context.resume();
    await player.play();
    const start = context.currentTime + 0.1;
    notes.forEach((frequency, index) => {
      const at = start + index * 0.25;
      const volume = context.createGain();
      volume.gain.setValueAtTime(0, at);
      volume.gain.linearRampToValueAtTime(0.25, at + 0.03);
      volume.gain.exponentialRampToValueAtTime(0.001, at + 0.5);
      const note = context.createOscillator();
      note.frequency.value = frequency;
      note.connect(volume).connect(output);
      note.start(at);
      note.stop(at + 0.5);
    });
    await new Promise((resolve) => setTimeout(resolve, notes.length * 250 + 550));
    player.pause();
  } finally {
    await context.close();
  }
}

/** To try out a speaker (FR-39). */
export const playTestSound = (deviceId: string) => playNotes(deviceId, [523, 659, 784]);
/** Someone waves at us (FR-128). */
export const playWave = (deviceId: string) => playNotes(deviceId, [784, 1047, 784, 1047]);
