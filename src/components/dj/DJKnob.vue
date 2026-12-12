<script setup>
/* global defineProps, defineEmits */
import { computed, onBeforeUnmount, ref } from 'vue';
import { clamp } from '@/dj/grid';

const props = defineProps({
    label: { type: String, required: true },
    modelValue: { type: Number, required: true },
    min: { type: Number, default: 0 },
    max: { type: Number, default: 1 },
    step: { type: Number, default: 0.01 },
    displayValue: { type: String, required: true },
    disabled: Boolean,
});
const emit = defineEmits(['update:modelValue']);
const angle = computed(() => -135 + 270 * (props.modelValue - props.min) / (props.max - props.min));
const input = ref(null);
let drag;

function start(event) {
    if (props.disabled || event.button !== 0 || drag) return;
    event.preventDefault();
    input.value?.focus({ preventScroll: true });
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, value: props.modelValue };
    event.currentTarget.setPointerCapture(event.pointerId);
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', clear);
}

function move(event) {
    if (event.pointerId !== drag?.id) return;
    const distance = (event.clientX - drag.x) + (drag.y - event.clientY);
    const value = drag.value + distance * (props.max - props.min) / 150;
    const snapped = props.min + Math.round((value - props.min) / props.step) * props.step;
    emit('update:modelValue', clamp(Number(snapped.toFixed(6)), props.min, props.max));
}

function clear() {
    drag = null;
    window.removeEventListener('pointermove', move);
    window.removeEventListener('pointerup', end);
    window.removeEventListener('pointercancel', end);
    window.removeEventListener('blur', clear);
}

function end(event) {
    if (event.pointerId === drag?.id) clear();
}

onBeforeUnmount(clear);
</script>

<template>
    <label class="dj-knob" :class="{ 'dj-knob-disabled': disabled }">
        <span>{{ label }}</span>
        <span class="dj-knob-control" :style="{ '--knob-angle': angle + 'deg' }"
            @click.prevent @pointerdown="start">
            <span class="dj-knob-dial" aria-hidden="true"></span>
            <input ref="input" class="dj-knob-input" type="range" :aria-label="label" :aria-valuetext="displayValue"
                :min="min" :max="max" :step="step" :value="modelValue" :disabled="disabled"
                @input="emit('update:modelValue', $event.target.valueAsNumber)">
        </span>
        <output aria-hidden="true">{{ displayValue }}</output>
    </label>
</template>
