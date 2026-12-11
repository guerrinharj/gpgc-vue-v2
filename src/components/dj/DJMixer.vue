<script setup>
/* global defineProps */
import { computed, ref } from 'vue';

const props = defineProps({ engine: { type: Object, required: true } });
const decks = computed(() => props.engine.decks);
const monitoring = computed(() => props.engine.monitoring.value);
const masterLevel = computed(() => props.engine.masterLevel.value);
const masterVolume = computed({
    get: () => props.engine.masterVolume.value,
    set: value => props.engine.setMasterVolume(value),
});
const crossfader = computed({
    get: () => props.engine.crossfader.value,
    set: value => props.engine.setCrossfader(value),
});
const devices = ref([]);
const outputError = ref('');
const chosenOutput = ref('');
const canMonitor = typeof HTMLMediaElement.prototype.setSinkId === 'function';
const strips = [
    { key: 'gain', label: 'Gain', min: -18, max: 12, step: 1, unit: ' dB' },
    { key: 'high', label: 'High', min: -24, max: 12, step: 1, unit: ' dB' },
    { key: 'mid', label: 'Mid', min: -24, max: 12, step: 1, unit: ' dB' },
    { key: 'low', label: 'Low', min: -24, max: 12, step: 1, unit: ' dB' },
    { key: 'volume', label: 'Volume', min: 0, max: 1, step: 0.01 },
    { key: 'filter', label: 'Filter', min: -1, max: 1, step: 0.01 },
];

async function findOutputs() {
    outputError.value = '';
    try {
        if (navigator.mediaDevices?.selectAudioOutput) {
            const output = await navigator.mediaDevices.selectAudioOutput();
            if (output.deviceId === 'default' || output.deviceId === 'communications') {
                throw new Error('Select an output separate from your system default.');
            }
            devices.value = [output];
            await selectOutput(output.deviceId);
        } else {
            const list = await navigator.mediaDevices.enumerateDevices();
            devices.value = list.filter(device => device.kind === 'audiooutput' &&
                device.deviceId && !['default', 'communications'].includes(device.deviceId) &&
                !list.some(defaultDevice => defaultDevice.deviceId === 'default' &&
                    defaultDevice.groupId && defaultDevice.groupId === device.groupId));
            if (!devices.value.length) outputError.value = 'No separate output is available to this browser.';
        }
    } catch (error) {
        outputError.value = error.message;
    }
}

async function selectOutput(id) {
    try {
        await props.engine.selectMonitor(id);
        chosenOutput.value = id;
        outputError.value = '';
    } catch (error) {
        outputError.value = error.message;
        await props.engine.selectMonitor('');
        chosenOutput.value = '';
    }
}
</script>

<template>
    <section class="dj-panel dj-mixer" aria-labelledby="dj-mixer-title">
        <h2 id="dj-mixer-title">Master Mixer</h2>
        <div class="dj-mixer-grid">
            <section v-for="deck in decks" :key="deck.id" class="dj-channel">
                <div class="dj-line dj-between">
                    <h3>Channel {{ deck.id }}</h3>
                    <button v-if="canMonitor" type="button" :disabled="!monitoring" :aria-pressed="deck.controls.headphone"
                        @click="deck.controls.headphone = !deck.controls.headphone; engine.mix(deck)">Headphone Cue</button>
                </div>
                <meter min="0" max="1" :value="deck.level" :aria-label="`Channel ${deck.id} signal level`"></meter>
                <div class="dj-slider-grid">
                    <div v-for="control in strips" :key="control.key" class="dj-strip">
                        <label>{{ control.label }}
                            <output v-if="control.key === 'filter'">
                                {{ deck.controls.filter < 0 ? 'LP' : deck.controls.filter > 0 ? 'HP' : 'Off' }}
                            </output>
                            <output v-else>{{ control.unit ? deck.controls[control.key] + control.unit : Math.round(deck.controls[control.key] * 100) + '%' }}</output>
                            <input v-model.number="deck.controls[control.key]" type="range"
                                :min="control.min" :max="control.max" :step="control.step" @input="engine.mix(deck)">
                        </label>
                        <button v-if="control.key in deck.controls.kills" type="button" :aria-pressed="deck.controls.kills[control.key]"
                            :aria-label="`Kill ${control.label} EQ on channel ${deck.id}`"
                            @click="deck.controls.kills[control.key] = !deck.controls.kills[control.key]; engine.mix(deck)">Kill</button>
                    </div>
                </div>
                <details class="dj-subsection">
                    <summary>Effects</summary>
                    <div class="dj-line">
                        <button type="button" :aria-pressed="deck.controls.echo"
                            @click="deck.controls.echo = !deck.controls.echo; engine.mix(deck)">Echo</button>
                    </div>
                    <div class="dj-slider-grid">
                        <label>Echo Time <output>{{ Math.round(deck.controls.echoTime * 1000) }} ms</output>
                            <input v-model.number="deck.controls.echoTime" type="range" min="0.03" max="1.5" step="0.01" @input="engine.mix(deck)">
                        </label>
                        <label>Feedback <output>{{ Math.round(deck.controls.feedback * 100) }}%</output>
                            <input v-model.number="deck.controls.feedback" type="range" min="0" max="0.85" step="0.01" @input="engine.mix(deck)">
                        </label>
                        <label>Dry/Wet <output>{{ Math.round(deck.controls.wet * 100) }}%</output>
                            <input v-model.number="deck.controls.wet" type="range" min="0" max="0.8" step="0.01" @input="engine.mix(deck)">
                        </label>
                        <label>Filter <output>{{ deck.controls.filter < 0 ? 'LP' : deck.controls.filter > 0 ? 'HP' : 'Off' }}</output>
                            <input v-model.number="deck.controls.filter" type="range" min="-1" max="1" step="0.01" @input="engine.mix(deck)">
                        </label>
                        <label>Reverb <output>{{ Math.round(deck.controls.reverb * 100) }}%</output>
                            <input v-model.number="deck.controls.reverb" type="range" min="0" max="0.75" step="0.01" @input="engine.mix(deck)">
                        </label>
                    </div>
                </details>
            </section>
        </div>
        <div class="dj-master-controls">
            <div>
                <label>Crossfader
                    <input v-model.number="crossfader" type="range" min="-1" max="1" step="0.01">
                </label>
                <div class="dj-line dj-between">
                    <span>A</span>
                    <button type="button" @click="crossfader = 0">Center</button>
                    <span>B</span>
                </div>
            </div>
            <div>
                <label>Master Volume <output>{{ Math.round(masterVolume * 100) }}%</output>
                    <input v-model.number="masterVolume" type="range" min="0" max="1" step="0.01">
                </label>
                <meter min="0" max="1" :value="masterLevel" aria-label="Master signal level"></meter>
            </div>
        </div>
        <details v-if="canMonitor" class="dj-subsection">
            <summary>Monitor Output</summary>
            <div class="dj-line">
                <button type="button" @click="findOutputs">Find Outputs</button>
                <select v-if="devices.length" aria-label="Headphone output" :value="chosenOutput" @change="selectOutput($event.target.value)">
                    <option value="">Monitoring off</option>
                    <option v-for="(device, index) in devices" :key="device.deviceId" :value="device.deviceId">
                        {{ device.label || `Output ${index + 1}` }}
                    </option>
                </select>
                <span v-if="outputError" role="status">{{ outputError }}</span>
            </div>
        </details>
    </section>
</template>
