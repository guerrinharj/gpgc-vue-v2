<script setup>
/* global defineProps, defineEmits */
import { onBeforeUnmount, ref } from 'vue';
import DJCommand from './DJCommand.vue';
import DJKnob from './DJKnob.vue';
import DJWaveform from './DJWaveform.vue';
import { timeLabel } from '@/dj/catalog';

const props = defineProps({
    deck: { type: Object, required: true },
    engine: { type: Object, required: true },
    selected: Boolean,
});
const emit = defineEmits(['select', 'drop-track']);
const zoom = ref(16);
const loopSizes = [[0.25, '¼'], [0.5, '½'], [1, '1'], [2, '2'], [4, '4'], [8, '8'], [16, '16'], [32, '32']];

let nudgePointer;

function clearPointerNudge() {
    nudgePointer = undefined;
    window.removeEventListener('pointerup', releasePointerNudge);
    window.removeEventListener('pointercancel', releasePointerNudge);
    window.removeEventListener('blur', cancelNudge);
}

function cancelNudge() {
    clearPointerNudge();
    props.engine.nudge(props.deck, 0, true);
}

function releasePointerNudge(event) {
    if (nudgePointer !== event.pointerId) return;
    clearPointerNudge();
    props.engine.nudge(props.deck, 0, event.type === 'pointercancel');
}

function nudge(event, direction) {
    if (event.button !== 0 || nudgePointer !== undefined) return;
    nudgePointer = event.pointerId;
    event.currentTarget.setPointerCapture(event.pointerId);
    window.addEventListener('pointerup', releasePointerNudge);
    window.addEventListener('pointercancel', releasePointerNudge);
    window.addEventListener('blur', cancelNudge);
    props.engine.nudge(props.deck, direction);
}

function tapNudge(event, direction) {
    if (event.detail !== 0) return;
    props.engine.nudge(props.deck, direction);
    props.engine.nudge(props.deck, 0);
}

onBeforeUnmount(cancelNudge);

function loadDrop(event) {
    const id = event.dataTransfer.getData('application/x-gpgc-track');
    if (id) emit('drop-track', id);
}
</script>

<template>
    <section :id="`dj-deck-${deck.id}`" class="dj-deck dj-panel" :class="{ 'dj-selected': selected }"
        :aria-label="`Deck ${deck.id}`" @focusin="emit('select')" @dragover.prevent @drop.prevent="loadDrop">
        <div class="dj-line dj-between">
            <button type="button" class="dj-deck-label" :aria-pressed="selected" @click="emit('select')">
                DECK {{ deck.id }}
            </button>
            <DJCommand icon="master" label="Set as Master" :aria-pressed="engine.master.value === deck.id" @click="engine.setMaster(deck)" />
        </div>
        <div class="dj-deck-info">
            <div>
                <h2>{{ deck.track?.name || 'No track loaded' }}</h2>
                <p v-if="deck.track">{{ deck.track.artist }} / {{ deck.track.release }}</p>
                <p v-else>Load a track from Tracks</p>
            </div>
            <div class="dj-bpm">
                <output>{{ deck.bpm ? deck.bpm.toFixed(1) : '—' }}</output>
                <span>BPM · Original {{ deck.track?.bpm?.toFixed(1) || '—' }}</span>
            </div>
        </div>
        <p v-if="deck.loading || deck.error" role="status">{{ deck.error || 'Loading audio and beat grid…' }}</p>
        <div class="dj-deck-waveforms">
            <DJWaveform :deck="deck" :engine="engine" :zoom="zoom" />
            <div class="dj-line dj-between dj-times">
                <span>{{ timeLabel(deck.time) }}</span>
                <div class="dj-line dj-deck-zoom">
                    <DJCommand icon="zoomOut" label="Zoom out waveform" :disabled="zoom === 64" @click="zoom *= 2" />
                    <output aria-label="Waveform zoom">{{ zoom }} beats</output>
                    <DJCommand icon="zoomIn" label="Zoom in waveform" :disabled="zoom === 8" @click="zoom /= 2" />
                </div>
                <span>−{{ timeLabel(deck.duration - deck.time) }}</span>
            </div>
            <DJWaveform :deck="deck" :engine="engine" overview />
        </div>
        <div class="dj-line dj-transport">
            <DJCommand :icon="deck.playing ? 'pause' : 'play'" :label="deck.playing ? 'Pause' : 'Play'"
                :disabled="!deck.duration" @click="engine.toggle(deck)" />
            <DJCommand icon="cue" label="Cue" :disabled="!deck.duration" @click="engine.cue(deck)" />
            <DJCommand icon="sync" label="Sync" :aria-pressed="deck.sync"
                :disabled="!deck.sync && (!deck.analysis?.grid || !engine.masterDeck().analysis?.grid || engine.master.value === deck.id)"
                @click="engine.sync(deck)" />
            <DJCommand v-for="direction in [-1, 1]" :key="direction" :icon="direction < 0 ? 'backward' : 'forward'"
                :label="direction < 0 ? 'Nudge backward' : 'Nudge forward'" :disabled="!deck.playing"
                class="dj-nudge" :aria-pressed="deck.nudge === direction" @pointerdown="nudge($event, direction)"
                @click="tapNudge($event, direction)"
                @keydown.space.prevent="!$event.repeat && engine.nudge(deck, direction)" @keyup.space.prevent="engine.nudge(deck, 0)"
                @keydown.enter.prevent="!$event.repeat && engine.nudge(deck, direction)" @keyup.enter.prevent="engine.nudge(deck, 0)"
                @blur="cancelNudge" />
            <DJCommand icon="lock" label="Key Lock" :disabled="!engine.worklet.value" :aria-pressed="deck.keyLock"
                @click="engine.setDeckValue(deck, 'keyLock', !deck.keyLock)" />
            <DJCommand icon="grid" label="Quantize" :aria-pressed="deck.quantize"
                @click="engine.setDeckValue(deck, 'quantize', !deck.quantize)" />
        </div>
        <div class="dj-knob-grid">
            <DJKnob label="Tempo" :model-value="deck.tempo" :min="-50" :max="50" :step="0.1" :disabled="deck.sync"
                :display-value="`${deck.tempo > 0 ? '+' : ''}${deck.tempo}%`"
                @update:model-value="engine.setDeckValue(deck, 'tempo', $event)" />
            <DJKnob label="Pitch" :model-value="deck.pitch" :min="-12" :max="12" :step="1" :disabled="!engine.worklet.value"
                :display-value="`${deck.pitch} st`" @update:model-value="engine.setDeckValue(deck, 'pitch', $event)" />
            <DJKnob label="Channel Volume" :model-value="deck.controls.volume"
                :display-value="`${Math.round(deck.controls.volume * 100)}%`" @update:model-value="engine.setVolume(deck, $event)" />
        </div>
        <section class="dj-subsection" :aria-label="`Deck ${deck.id} beat loop`">
            <div class="dj-line dj-between">
                <h3>Beat Loop</h3>
                <span v-if="deck.loop">{{ timeLabel(deck.loop.start) }} – {{ timeLabel(deck.loop.end) }}</span>
            </div>
            <div class="dj-eight">
                <button v-for="[size, label] in loopSizes" :key="size" type="button" :disabled="!deck.analysis?.grid"
                    :aria-label="`Loop ${size} beats`" @click="engine.beatLoop(deck, size)">{{ label }}</button>
            </div>
            <div class="dj-line">
                <DJCommand icon="in" label="Loop In" :disabled="!deck.duration" :aria-pressed="deck.inPoint != null" @click="engine.loopIn(deck)" />
                <DJCommand icon="out" label="Loop Out" :disabled="deck.inPoint == null" @click="engine.loopOut(deck)" />
                <DJCommand icon="halve" label="Halve" :disabled="!deck.loop" @click="engine.resizeLoop(deck, 0.5)" />
                <DJCommand icon="double" label="Double" :disabled="!deck.loop" @click="engine.resizeLoop(deck, 2)" />
                <DJCommand icon="close" label="Exit Loop" :disabled="!deck.loop" @click="engine.exitLoop(deck)" />
            </div>
        </section>
        <section class="dj-subsection" :aria-label="`Deck ${deck.id} hot cues`">
            <h3>Hot Cues</h3>
            <div class="dj-eight">
                <div v-for="(time, index) in deck.hotCues" :key="index" class="dj-cue">
                    <button type="button" :disabled="!deck.duration" :aria-pressed="time != null"
                        :aria-label="`Hot Cue ${index + 1}${time == null ? ' (empty)' : ' at ' + timeLabel(time)}`"
                        @click="engine.hotCue(deck, index)" @contextmenu.prevent="engine.hotCue(deck, index, true)">{{ index + 1 }}</button>
                    <DJCommand icon="close" :disabled="time == null" :label="`Remove Hot Cue ${index + 1}`"
                        @click="engine.hotCue(deck, index, true)" />
                </div>
            </div>
        </section>
        <details class="dj-subsection" :aria-disabled="!deck.analysis?.grid">
            <summary>Beat Grid</summary>
            <div class="dj-line">
                <button type="button" :disabled="!deck.analysis?.grid" @click="engine.setDeckValue(deck, 'offset', deck.offset - 0.01)">−10 ms</button>
                <button type="button" :disabled="!deck.analysis?.grid" @click="engine.setDeckValue(deck, 'offset', deck.offset + 0.01)">+10 ms</button>
                <DJCommand icon="target" label="Set Downbeat" :disabled="!deck.analysis?.grid"
                    @click="engine.setDownbeat(deck)" />
                <DJCommand icon="reset" label="Reset Grid" :disabled="!deck.analysis?.grid"
                    @click="engine.resetGrid(deck)" />
                <output>{{ Math.round(deck.offset * 1000) }} ms</output>
            </div>
        </details>
    </section>
</template>
