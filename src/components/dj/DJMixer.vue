<script setup>
/* global defineProps */
import { computed, ref } from 'vue';
import DJCommand from './DJCommand.vue';
import DJKnob from './DJKnob.vue';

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
    { key: 'filter', label: 'Filter', min: -1, max: 1, step: 0.01 },
];

const echoControls = [
    { key: 'echoTime', label: 'Echo Time', min: 0.03, max: 1.5 },
    { key: 'feedback', label: 'Feedback', max: 0.85 },
    { key: 'wet', label: 'Dry/Wet', max: 0.8 },
];

function knobValue(control, value) {
    if (control.key === 'filter') return value ? `${value < 0 ? 'LP' : 'HP'} ${Math.round(Math.abs(value) * 100)}%` : 'Off';
    if (control.key === 'echoTime') return `${Math.round(value * 1000)} ms`;
    return control.unit ? value + control.unit : `${Math.round(value * 100)}%`;
}

function adjust(deck, key, value) {
    deck.controls[key] = value;
    props.engine.mix(deck);
}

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
                    <DJCommand v-if="canMonitor" icon="headphones" label="Headphone Cue" :disabled="!monitoring"
                        :aria-pressed="deck.controls.headphone" @click="adjust(deck, 'headphone', !deck.controls.headphone)" />
                </div>
                <meter min="0" max="1" :value="deck.level" :aria-label="`Channel ${deck.id} signal level`"></meter>
                <div class="dj-channel-controls">
                    <div class="dj-knob-grid">
                        <div v-for="control in strips" :key="control.key" class="dj-strip">
                            <DJKnob :label="control.label" :model-value="deck.controls[control.key]" :min="control.min"
                                :max="control.max" :step="control.step" :display-value="knobValue(control, deck.controls[control.key])"
                                @update:model-value="adjust(deck, control.key, $event)" />
                            <DJCommand v-if="control.key in deck.controls.kills" icon="kill" :aria-pressed="deck.controls.kills[control.key]"
                                :label="`Kill ${control.label} EQ on channel ${deck.id}`"
                                @click="deck.controls.kills[control.key] = !deck.controls.kills[control.key]; engine.mix(deck)" />
                        </div>
                        <div class="dj-strip">
                            <DJKnob label="Reverb" :model-value="deck.controls.reverb" :max="0.75"
                                :display-value="`${Math.round(deck.controls.reverb * 100)}%`"
                                @update:model-value="adjust(deck, 'reverb', $event)" />
                            <DJCommand icon="reverb" label="Toggle Reverb" :aria-pressed="deck.controls.reverbEnabled"
                                @click="adjust(deck, 'reverbEnabled', !deck.controls.reverbEnabled)" />
                        </div>
                    </div>
                    <label class="dj-volume-fader">
                        <span>Volume</span>
                        <span class="dj-volume-fader-rail">
                            <input type="range" min="0" max="1" step="0.01" :value="deck.controls.volume"
                                :aria-label="`Channel ${deck.id} Volume`" aria-orientation="vertical"
                                :aria-valuetext="`${Math.round(deck.controls.volume * 100)}%`"
                                @input="engine.setVolume(deck, $event.target.valueAsNumber)">
                        </span>
                        <output>{{ Math.round(deck.controls.volume * 100) }}%</output>
                    </label>
                </div>
                <details class="dj-subsection">
                    <summary>Effects</summary>
                    <div class="dj-line">
                        <DJCommand icon="echo" label="Toggle Echo" :aria-pressed="deck.controls.echo"
                            @click="adjust(deck, 'echo', !deck.controls.echo)" />
                    </div>
                    <div class="dj-knob-grid">
                        <DJKnob v-for="control in echoControls" :key="control.key" :label="control.label"
                            :model-value="deck.controls[control.key]" :min="control.min" :max="control.max"
                            :display-value="knobValue(control, deck.controls[control.key])"
                            @update:model-value="adjust(deck, control.key, $event)" />
                    </div>
                </details>
            </section>
        </div>
        <div class="dj-master-controls">
            <section class="dj-crossfader" aria-label="Channel blend">
                <div class="dj-line dj-between">
                    <label for="dj-crossfade-position">Crossfader</label>
                    <DJCommand icon="target" label="Center crossfader" @click="crossfader = 0" />
                </div>
                <input id="dj-crossfade-position" v-model.number="crossfader" type="range" min="-1" max="1" step="0.01"
                    :aria-valuetext="crossfader ? `${crossfader < 0 ? 'A' : 'B'} ${Math.round(Math.abs(crossfader) * 100)}%` : 'Center'">
                <div class="dj-crossfader-scale" aria-hidden="true"><span>A</span><span>│</span><span>B</span></div>
            </section>
            <div class="dj-master-output">
                <label class="dj-volume-fader">
                    <span>Master Volume</span>
                    <span class="dj-volume-fader-rail">
                        <input v-model.number="masterVolume" type="range" min="0" max="1" step="0.01"
                            aria-label="Master Volume" aria-orientation="vertical"
                            :aria-valuetext="`${Math.round(masterVolume * 100)}%`">
                    </span>
                    <output>{{ Math.round(masterVolume * 100) }}%</output>
                </label>
                <meter min="0" max="1" :value="masterLevel" aria-label="Master signal level"></meter>
            </div>
        </div>
        <details v-if="canMonitor" class="dj-subsection">
            <summary>Monitor Output</summary>
            <div class="dj-line">
                <DJCommand icon="headphones" label="Find Outputs" @click="findOutputs" />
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
