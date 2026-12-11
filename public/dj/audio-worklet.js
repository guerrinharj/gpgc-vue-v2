/* global sampleRate */
class DJPitch extends AudioWorkletProcessor {
    static get parameterDescriptors() {
        return [{ name: 'ratio', defaultValue: 1, minValue: 0.25, maxValue: 4, automationRate: 'k-rate' }];
    }

    constructor() {
        super();
        this.size = Math.ceil(sampleRate * 0.075);
        this.rings = [new Float32Array(this.size * 2), new Float32Array(this.size * 2)];
        this.head = 0;
        this.phase = 0;
        this.blend = 0;
    }

    sample(ring, delay) {
        const index = (this.head + ring.length - delay) % ring.length;
        const first = Math.floor(index);
        const fraction = index - first;
        return ring[first] * (1 - fraction) + ring[(first + 1) % ring.length] * fraction;
    }

    process([input], [output], { ratio: [ratio] }) {
        const length = this.rings[0].length;
        const shifted = Math.abs(ratio - 1) > 0.001;
        for (let i = 0; i < output[0].length; i++) {
            this.blend += ((shifted ? 1 : 0) - this.blend) * 0.004;
            const second = (this.phase + 0.5) % 1;
            const weight = 0.5 - 0.5 * Math.cos(2 * Math.PI * this.phase);
            for (let channel = 0; channel < output.length; channel++) {
                const ring = this.rings[channel];
                ring[this.head] = input[channel]?.[i] ?? input[0]?.[i] ?? 0;
                const dry = this.sample(ring, this.size / 2 + 2);
                const wet = this.sample(ring, this.phase * this.size + 2) * weight +
                    this.sample(ring, second * this.size + 2) * (1 - weight);
                output[channel][i] = dry + (wet - dry) * this.blend;
            }
            this.head = (this.head + 1) % length;
            this.phase = (1 + this.phase + (1 - ratio) / this.size) % 1;
        }
        return true;
    }
}

class DJCapture extends AudioWorkletProcessor {
    constructor() {
        super();
        this.samples = new ArrayBuffer(16384 * 4);
        this.view = new DataView(this.samples);
        this.offset = 0;
        this.active = false;
        this.port.onmessage = ({ data }) => {
            this.active = data === 'start';
            if (!this.active) {
                this.flush();
                this.port.postMessage({ done: true });
            }
        };
    }

    flush() {
        if (!this.offset) return;
        this.port.postMessage({ pcm: this.samples, bytes: this.offset }, [this.samples]);
        this.samples = new ArrayBuffer(16384 * 4);
        this.view = new DataView(this.samples);
        this.offset = 0;
    }

    process([input], [output]) {
        if (!this.active) return true;
        for (let frame = 0; frame < output[0].length; frame++) {
            const left = input[0]?.[frame] || 0;
            const right = input[1]?.[frame] ?? left;
            this.view.setInt16(this.offset, Math.round(Math.max(-1, Math.min(1, left)) * 32767), true);
            this.view.setInt16(this.offset + 2, Math.round(Math.max(-1, Math.min(1, right)) * 32767), true);
            this.offset += 4;
            if (this.offset === this.samples.byteLength) this.flush();
        }
        return true;
    }
}

registerProcessor('gpgc-dj-pitch', DJPitch);
registerProcessor('gpgc-dj-capture', DJCapture);
