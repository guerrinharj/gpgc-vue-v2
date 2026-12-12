function analyze(channels, sampleRate, bpmHint) {
    const [left, right = left] = channels;
    const length = left.length;
    const hop = Math.max(1, Math.round(sampleRate / 100));
    const frameCount = Math.ceil(length / hop);
    const onset = new Float32Array(frameCount);
    const bass = new Float32Array(frameCount);
    const peaks = new Float32Array(Math.ceil(length / 512));
    let smoothBass = 0;
    let smoothEnergy = 0;
    let filtered = 0;
    const coefficient = 1 - Math.exp(-2 * Math.PI * 130 * 4 / sampleRate);

    for (let frame = 0; frame < frameCount; frame++) {
        let energy = 0;
        let low = 0;
        const end = Math.min(length, (frame + 1) * hop);
        for (let sample = frame * hop; sample < end; sample++) {
            const peak = Math.max(Math.abs(left[sample]), Math.abs(right[sample]));
            const bin = sample >> 9;
            peaks[bin] = Math.max(peak, peaks[bin]);
            if (sample % 4) continue;
            const signal = (left[sample] + right[sample]) * 0.5;
            filtered += coefficient * (signal - filtered);
            low += filtered * filtered;
            energy += peak * peak;
        }
        const lowEnergy = Math.log1p(10 * Math.sqrt(low / hop));
        const totalEnergy = Math.log1p(10 * Math.sqrt(energy / hop));
        bass[frame] = Math.max(0, lowEnergy - smoothBass);
        onset[frame] = bass[frame] + Math.max(0, totalEnergy - smoothEnergy) * 0.55;
        smoothBass += 0.45 * (lowEnergy - smoothBass);
        smoothEnergy += 0.45 * (totalEnergy - smoothEnergy);
    }

    const frameRate = sampleRate / hop;
    let bpm = bpmHint;
    let score = 0;
    if (!bpm) {
        for (let candidate = 60; candidate <= 190; candidate += 0.5) {
            const lag = frameRate * 60 / candidate;
            let correlation = 0;
            const stop = Math.min(frameCount, Math.round(frameRate * 100));
            for (let i = Math.ceil(lag); i < stop; i += 2) {
                const j = Math.floor(i - lag);
                const weight = i - lag - j;
                correlation += onset[i] * (onset[j] * (1 - weight) + onset[j + 1] * weight);
            }
            correlation *= 1 - Math.abs(candidate - 115) / 600;
            if (correlation > score) {
                bpm = candidate;
                score = correlation;
            }
        }
    }

    if (!bpm) return { peaks, peakSeconds: 512 / sampleRate, bpm: null, grid: null };
    const period = 60 * frameRate / bpm;
    const phaseBins = Math.max(1, Math.round(period));
    const phases = new Float32Array(phaseBins);
    for (let i = 1; i < Math.min(frameCount, period * 96); i++) {
        if (onset[i] < onset[i - 1] || onset[i] < onset[i + 1]) continue;
        phases[Math.round(i % period) % phaseBins] += onset[i];
    }
    const phase = phases.indexOf(Math.max(...phases));
    const grid = [];
    const accents = [0, 0, 0, 0];
    const counts = [0, 0, 0, 0];
    const sustain = period * 0.1;
    let next = phase;
    while (next < frameCount + period || grid.length < 2) {
        let best = -1;
        let strength = 0;
        let localEnergy = 0;
        const first = Math.max(0, Math.round(next - sustain));
        const last = Math.min(frameCount - 1, Math.round(next + sustain));
        for (let i = first; i <= last; i++) {
            localEnergy += onset[i];
            const value = onset[i] * (1 - 0.45 * Math.abs(i - next) / (sustain + 1));
            if (value > strength) {
                best = i;
                strength = value;
            }
        }
        const clear = best >= 0 && strength > Math.max(0.025, 2 * localEnergy / (last - first + 1));
        const tracked = clear ? next + (best - next) * 0.65 : next;
        grid.push(tracked / frameRate);
        const barBeat = (grid.length - 1) % 4;
        if (clear) {
            accents[barBeat] += bass[best];
            counts[barBeat]++;
        }
        next = tracked + period;
    }
    const downbeatScores = accents.map((value, index) => value / Math.max(1, counts[index]));
    const downbeat = downbeatScores.indexOf(Math.max(...downbeatScores));
    return { peaks, peakSeconds: 512 / sampleRate, bpm, grid, downbeat };
}

self.onmessage = ({ data }) => {
    const result = analyze(data.channels, data.sampleRate, data.bpm);
    self.postMessage(result, [result.peaks.buffer]);
};
