<script setup>
/* global defineProps */
import { onMounted, onUnmounted, ref, watch } from 'vue';
import { timeLabel } from '@/dj/catalog';
import { clamp, modulo } from '@/dj/grid';

const props = defineProps({
    deck: { type: Object, required: true },
    engine: { type: Object, required: true },
    zoom: { type: Number, default: 16 },
    overview: Boolean,
});
const canvas = ref(null);
let observer;
let context;
let width = 0;
let height = 0;
let overviewBars;
let overviewAnalysis;

function maximum(peaks, peakSeconds, from, to) {
    const first = Math.max(0, Math.floor(from / peakSeconds));
    const last = Math.min(peaks.length, Math.ceil(to / peakSeconds));
    let peak = 0;
    for (let i = first; i < last; i++) peak = Math.max(peak, peaks[i]);
    return peak;
}

function draw() {
    if (!context || !width || !height) return;
    const { deck, overview, engine, zoom } = props;
    const analysis = deck.analysis;
    const center = height / 2;
    const beatMode = !overview && Boolean(analysis?.grid);
    const playBeat = beatMode ? engine.gridBeat(deck, deck.time) : 0;
    const seconds = overview ? deck.duration || 1 : 12;
    const xTime = time => overview ? time / seconds * width
        : beatMode ? (0.5 + (engine.gridBeat(deck, time) - playBeat) / zoom) * width
            : (0.5 + (time - deck.time) / seconds) * width;
    const timeX = x => overview ? x / width * seconds
        : beatMode ? engine.gridTime(deck, playBeat + (x / width - 0.5) * zoom)
            : deck.time + (x / width - 0.5) * seconds;

    context.fillStyle = '#000';
    context.fillRect(0, 0, width, height);
    if (deck.loop) {
        context.fillStyle = '#303030';
        const left = xTime(deck.loop.start);
        context.fillRect(left, 0, xTime(deck.loop.end) - left, height);
    }
    context.fillStyle = '#494949';
    context.fillRect(0, center, width, 1);
    if (beatMode) {
        for (let beat = Math.ceil(playBeat - zoom / 2); beat <= playBeat + zoom / 2; beat++) {
            const time = engine.gridTime(deck, beat);
            if (time < 0 || time > deck.duration) continue;
            const x = Math.round(xTime(time));
            const accent = modulo(beat - deck.downbeat, 4) === 0;
            context.fillStyle = accent ? '#777' : '#343434';
            context.fillRect(x, 0, 1, height);
            if (accent && height > 40) {
                context.fillStyle = '#b9b9b9';
                context.font = '11px "Times New Roman"';
                context.fillText(String(Math.floor((beat - deck.downbeat) / 4) + 1), x + 4, 12);
            }
        }
    }
    if (analysis) {
        const step = overview ? 2 : 3;
        if (overview && (!overviewBars || overviewAnalysis !== analysis)) {
            overviewAnalysis = analysis;
            overviewBars = Array.from({ length: Math.ceil(width / step) }, (_, index) =>
                maximum(analysis.peaks, analysis.peakSeconds, timeX(index * step), timeX((index + 1) * step))
            );
        }
        for (let x = 0; x < width; x += step) {
            const peak = overview
                ? overviewBars[x / step]
                : maximum(analysis.peaks, analysis.peakSeconds, timeX(x), timeX(x + step));
            if (!peak) continue;
            const bar = Math.max(1, peak ** 0.85 * (height * 0.42));
            context.fillStyle = overview && x > xTime(deck.time) ? '#888' : '#fff';
            context.fillRect(x, center - bar, step - 1, bar * 2);
        }
    }
    deck.hotCues.forEach((time, index) => {
        if (time == null) return;
        const x = Math.round(xTime(time));
        if (x < 0 || x > width) return;
        context.fillStyle = '#fff';
        context.fillRect(x, 0, 1, height);
        if (!overview) {
            context.fillRect(x, 0, 13, 14);
            context.fillStyle = '#000';
            context.font = '11px "Times New Roman"';
            context.fillText(String(index + 1), x + 4, 11);
        }
    });
    context.fillStyle = '#fff';
    context.fillRect(overview ? xTime(deck.time) : width / 2 - 1, 0, 2, height);
}

function resize() {
    const node = canvas.value;
    const scale = window.devicePixelRatio || 1;
    width = Math.round(node.clientWidth);
    height = Math.round(node.clientHeight);
    node.width = Math.round(width * scale);
    node.height = Math.round(height * scale);
    context.setTransform(scale, 0, 0, scale, 0, 0);
    overviewBars = null;
    draw();
}

function seek(event) {
    const { deck, overview, engine, zoom } = props;
    if (!deck.duration) return;
    const box = canvas.value.getBoundingClientRect();
    const fraction = clamp((event.clientX - box.left) / box.width, 0, 1);
    let time = fraction * deck.duration;
    if (!overview) {
        time = deck.analysis?.grid
            ? engine.gridTime(deck, engine.gridBeat(deck, deck.time) + (fraction - 0.5) * zoom)
            : deck.time + (fraction - 0.5) * 12;
    }
    engine.seek(deck, time);
}

function seekWithKeyboard(event) {
    const { deck, engine } = props;
    if (!deck.duration) return;
    const positions = { Home: 0, End: deck.duration, ArrowLeft: deck.time - 5, ArrowRight: deck.time + 5 };
    if (!(event.key in positions)) return;
    event.preventDefault();
    event.stopPropagation();
    engine.seek(deck, positions[event.key]);
}

onMounted(() => {
    context = canvas.value.getContext('2d');
    observer = new ResizeObserver(resize);
    observer.observe(canvas.value);
    resize();
});

onUnmounted(() => observer?.disconnect());
watch(() => [props.deck.time, props.deck.analysis, props.deck.loop, props.deck.hotCues,
    props.deck.offset, props.deck.downbeat, props.zoom], draw, { flush: 'post' });
</script>

<template>
    <canvas ref="canvas" :class="['dj-wave', { 'dj-wave--overview': overview }]"
        :role="overview ? 'slider' : 'img'" :tabindex="overview && deck.duration ? 0 : undefined"
        :aria-label="`Deck ${deck.id} ${overview ? 'playback position' : 'beat waveform'}`"
        :aria-valuemin="overview ? 0 : undefined" :aria-valuemax="overview ? deck.duration : undefined"
        :aria-valuenow="overview ? deck.time : undefined" :aria-valuetext="overview ? timeLabel(deck.time) : undefined"
        :aria-disabled="overview && !deck.duration ? true : undefined"
        @click="seek" @keydown="overview && seekWithKeyboard($event)" />
</template>
