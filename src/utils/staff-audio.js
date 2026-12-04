const REVERB_SECONDS = 8;
const SAMPLE_START_SECONDS = 0.043;

export const staffAudioKey = Symbol('staffAudio');

// Sounding pitches, written an octave higher under the treble clef with an 8 below.
export const STAFF_SAMPLES = [
    { id: 1, pitch: 'E♭3', y: 38 },
    { id: 2, pitch: 'G♭3', y: 32 },
    { id: 3, pitch: 'A♭3', y: 29 },
    { id: 4, pitch: 'A3', y: 29, natural: true },
    { id: 5, pitch: 'B♭3', y: 26 },
    { id: 6, pitch: 'D♭4', y: 20 },
    { id: 7, pitch: 'E♭4', y: 17 },
    { id: 8, pitch: 'G♭4', y: 11 },
    { id: 9, pitch: 'A♭4', y: 8, ledger: 0 },
    { id: 10, pitch: 'B♭4', y: 5, ledger: 3 },
];

export async function createStaffAudio(destination, signal) {
    const context = destination.context;
    const base = process.env.BASE_URL || '/';
    const buffers = await Promise.all(STAFF_SAMPLES.map(async ({ id }) => {
        const filename = `note Audio-${id}.mp3`;
        const response = await fetch(`${base}audio/score/${encodeURIComponent(filename)}`, { signal });
        if (!response.ok) throw new Error(`Could not load ${filename}: ${response.status}`);
        const buffer = await context.decodeAudioData(await response.arrayBuffer());
        return [id, buffer];
    }));
    signal.throwIfAborted();
    const samples = new Map(buffers);

    const output = context.createGain();
    output.gain.value = 0.25;
    output.connect(destination);

    const reverb = context.createConvolver();
    const impulse = context.createBuffer(2, Math.round(context.sampleRate * REVERB_SECONDS), context.sampleRate);

    for (let channel = 0; channel < impulse.numberOfChannels; channel += 1) {
        const samples = impulse.getChannelData(channel);
        for (let index = 0; index < samples.length; index += 1) {
            const progress = index / samples.length;
            const fadeIn = Math.min(index / (0.04 * context.sampleRate), 1);
            samples[index] = (Math.random() * 2 - 1) * fadeIn * Math.exp(-5 * progress) * (1 - progress);
        }
    }

    reverb.buffer = impulse;
    const reverbLevel = context.createGain();
    reverbLevel.gain.value = 1.15;
    const reverbFilter = context.createBiquadFilter();
    reverbFilter.type = 'lowpass';
    reverbFilter.frequency.value = 3800;
    reverb.connect(reverbFilter).connect(reverbLevel).connect(output);

    const voices = context.createGain();
    const dry = context.createGain();
    dry.gain.value = 0.23;
    voices.connect(dry).connect(output);
    voices.connect(reverb);

    const chorusLfo = context.createOscillator();
    chorusLfo.frequency.value = 0.32;
    const chorusStereo = context.createChannelMerger(2);
    const chorusLevel = context.createGain();
    chorusLevel.gain.value = 0.12;
    chorusStereo.connect(chorusLevel).connect(output);

    for (const [channel, delaySeconds, modulationSeconds] of [
        [0, 0.017, 0.0024],
        [1, 0.023, -0.0024],
    ]) {
        const chorusDelay = context.createDelay();
        chorusDelay.delayTime.value = delaySeconds;
        const chorusDepth = context.createGain();
        chorusDepth.gain.value = modulationSeconds;
        chorusLfo.connect(chorusDepth).connect(chorusDelay.delayTime);
        voices.connect(chorusDelay);
        chorusDelay.connect(chorusStereo, 0, channel);
    }
    chorusLfo.start();

    let lastAttack = -Infinity;
    const sources = new Set();

    function play(sampleIds, semitones) {
        if (context.state !== 'running') return;

        const now = context.currentTime;
        if (now - lastAttack < 0.09) return;
        lastAttack = now;

        const rate = 2 ** (semitones / 12);
        const level = 2.5 / Math.sqrt(sampleIds.length);
        for (const id of sampleIds) {
            const source = context.createBufferSource();
            source.buffer = samples.get(id);
            source.playbackRate.value = rate;
            const envelope = context.createGain();
            const end = now + (source.buffer.duration - SAMPLE_START_SECONDS) / rate;
            envelope.gain.setValueAtTime(level, now);
            envelope.gain.setValueAtTime(level, end - 0.035);
            envelope.gain.linearRampToValueAtTime(0, end);
            source.connect(envelope).connect(voices);
            source.start(now, SAMPLE_START_SECONDS);
            sources.add(source);
            source.onended = () => {
                sources.delete(source);
                source.disconnect();
                envelope.disconnect();
            };
        }
    }

    function dispose() {
        output.disconnect();
        chorusLfo.stop();
        for (const source of sources) source.stop();
    }

    return { play, dispose };
}
