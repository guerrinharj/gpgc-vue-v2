<script setup>
/* global defineProps, defineEmits */
import { computed, ref, watch } from 'vue';
import { clamp } from '@/dj/grid';

const props = defineProps({
    values: { type: Array, required: true },
    min: { type: Number, required: true },
    max: { type: Number, required: true },
    bounds: { type: Array, required: true },
    count: { type: Number, required: true },
});
const emit = defineEmits(['range']);
const presets = [[60, 90], [90, 110], [110, 125], [125, 140], [140, 180]];
const minText = ref(props.min);
const maxText = ref(props.max);

watch(() => props.min, value => { minText.value = value; });
watch(() => props.max, value => { maxText.value = value; });
const histogram = computed(() => {
    const bins = Array(36).fill(0);
    const [low, high] = props.bounds;
    for (const bpm of props.values) {
        const index = Math.min(35, Math.max(0, Math.floor((bpm - low) / Math.max(1, high - low) * 36)));
        bins[index]++;
    }
    const largest = Math.max(1, ...bins);
    return bins.map((amount, index) => ({
        amount,
        height: amount / largest * 100,
        bpm: low + (index + 0.5) * (high - low) / 36,
    }));
});
const left = computed(() => 100 * (props.min - props.bounds[0]) / Math.max(1, props.bounds[1] - props.bounds[0]));
const right = computed(() => 100 * (props.max - props.bounds[0]) / Math.max(1, props.bounds[1] - props.bounds[0]));

function change(value, isMin) {
    if (value === '' || !Number.isFinite(Number(value))) return;
    if (isMin) emit('range', clamp(Number(value), props.bounds[0], props.max), props.max);
    else emit('range', props.min, clamp(Number(value), props.min, props.bounds[1]));
}

function editNumber(event, isMin, commit = false) {
    const node = event.target;
    const lower = isMin ? props.bounds[0] : props.min;
    const upper = isMin ? props.max : props.bounds[1];
    const input = node.valueAsNumber;
    if (Number.isFinite(input) && (commit || (input >= lower && input <= upper))) change(input, isMin);
    if (commit) {
        const value = Number.isFinite(input) ? clamp(input, lower, upper) : isMin ? props.min : props.max;
        if (isMin) minText.value = value;
        else maxText.value = value;
        node.value = value;
    }
}

function changeHandle(event, isMin) {
    const value = event.target.valueAsNumber;
    const adjusted = isMin ? Math.min(value, props.max) : Math.max(value, props.min);
    if (value !== adjusted) event.target.value = adjusted;
    change(adjusted, isMin);
}

function preset(low, high) {
    emit('range', clamp(low, ...props.bounds), clamp(high, ...props.bounds));
}
</script>

<template>
    <section class="dj-bpm-range" aria-labelledby="dj-bpm-range">
        <div class="dj-line dj-between">
            <h3 id="dj-bpm-range">BPM Range</h3>
            <span aria-live="polite">{{ count }} {{ count === 1 ? 'track' : 'tracks' }}</span>
        </div>
        <div class="dj-histogram" role="img" aria-label="Catalog tempo distribution">
            <div v-for="(bin, index) in histogram" :key="index" class="dj-bin"
                :class="{ 'in-range': bin.bpm >= min && bin.bpm <= max }"
                :style="{ height: bin.height + '%' }" :title="`${Math.round(bin.bpm)} BPM · ${bin.amount} tracks`"></div>
        </div>
        <div class="dj-dual-range" :style="{ '--range-left': left + '%', '--range-right': right + '%' }">
            <input type="range" :class="{ 'range-front': min === max && max === bounds[1] }" aria-label="Minimum BPM range handle" :min="bounds[0]" :max="bounds[1]" step="0.01"
                :value="min" @input="changeHandle($event, true)">
            <input type="range" aria-label="Maximum BPM range handle" :min="bounds[0]" :max="bounds[1]" step="0.01"
                :value="max" @input="changeHandle($event, false)">
        </div>
        <div class="dj-line dj-range-fields">
            <label>Minimum BPM
                <input v-model="minText" type="number" :min="bounds[0]" :max="max" step="any"
                    @input="editNumber($event, true)" @blur="editNumber($event, true, true)">
            </label>
            <label>Maximum BPM
                <input v-model="maxText" type="number" :min="min" :max="bounds[1]" step="any"
                    @input="editNumber($event, false)" @blur="editNumber($event, false, true)">
            </label>
        </div>
        <div class="dj-line">
            <button v-for="[low, high] in presets" :key="low" type="button"
                :disabled="high < bounds[0] || low > bounds[1]" @click="preset(low, high)">{{ low }}–{{ high }}</button>
        </div>
    </section>
</template>
