<script setup>
/* global defineProps, defineEmits */
import DJWaveform from './DJWaveform.vue';
import { timeLabel } from '@/dj/catalog';

const props = defineProps({
    deck: { type: Object, required: true },
    engine: { type: Object, required: true },
    selected: Boolean,
});
const emit = defineEmits(['select', 'drop-track']);
const loopSizes = [[0.25, '¼'], [0.5, '½'], [1, '1'], [2, '2'], [4, '4'], [8, '8'], [16, '16'], [32, '32']];

function nudge(event, direction) {
    event.currentTarget.setPointerCapture(event.pointerId);
    props.engine.nudge(props.deck, direction);
}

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
            <button type="button" :aria-pressed="engine.master.value === deck.id" @click="engine.setMaster(deck)">Master</button>
        </div>
        <div class="dj-deck-info">
            <div>
                <h2>{{ deck.track?.name || 'No track loaded' }}</h2>
                <p v-if="deck.track">{{ deck.track.artist }} / {{ deck.track.release }}</p>
                <p v-else>Load a track from The Archive</p>
            </div>
            <div class="dj-bpm">
                <output>{{ deck.bpm ? deck.bpm.toFixed(1) : '—' }}</output>
                <span>BPM · Original {{ deck.track?.bpm?.toFixed(1) || '—' }}</span>
            </div>
        </div>
        <p v-if="deck.loading || deck.error" role="status">{{ deck.error || 'Loading audio and beat grid…' }}</p>
        <DJWaveform :deck="deck" :engine="engine" overview />
        <div class="dj-line dj-between dj-times">
            <span>{{ timeLabel(deck.time) }}</span>
            <span>−{{ timeLabel(deck.duration - deck.time) }}</span>
        </div>
        <input class="dj-progress" type="range" :aria-label="`Deck ${deck.id} playback progress`"
            min="0" :max="deck.duration || 1" step="0.01" :value="deck.time" :disabled="!deck.duration"
            @input="engine.seek(deck, $event.target.valueAsNumber)">
        <div class="dj-line dj-transport">
            <button type="button" :disabled="!deck.duration" :aria-pressed="deck.playing" @click="engine.toggle(deck)">
                {{ deck.playing ? 'Pause' : 'Play' }}
            </button>
            <button type="button" :disabled="!deck.duration" @click="engine.cue(deck)">Cue</button>
            <button type="button" :aria-pressed="deck.sync"
                :disabled="!deck.sync && (!deck.analysis?.grid || !engine.masterDeck().analysis?.grid || engine.master.value === deck.id)"
                @click="engine.sync(deck)">Sync</button>
            <button v-for="direction in [-1, 1]" :key="direction" type="button" :disabled="!deck.playing"
                :aria-pressed="deck.nudge === direction" @pointerdown="nudge($event, direction)"
                @pointerup="engine.nudge(deck, 0)" @pointercancel="engine.nudge(deck, 0)"
                @lostpointercapture="engine.nudge(deck, 0)"
                @keydown.space.prevent="engine.nudge(deck, direction)" @keyup.space.prevent="engine.nudge(deck, 0)"
                @keydown.enter.prevent="engine.nudge(deck, direction)" @keyup.enter.prevent="engine.nudge(deck, 0)"
                @blur="engine.nudge(deck, 0)">Nudge {{ direction < 0 ? '−' : '+' }}</button>
        </div>
        <div class="dj-slider-grid">
            <label>Tempo <output>{{ deck.tempo > 0 ? '+' : '' }}{{ deck.tempo }}%</output>
                <input :value="deck.tempo" @input="engine.setDeckValue(deck, 'tempo', $event.target.valueAsNumber)" type="range" min="-50" max="50" step="0.1" :disabled="deck.sync">
            </label>
            <label>Pitch <output>{{ deck.pitch }} st</output>
                <input :value="deck.pitch" @input="engine.setDeckValue(deck, 'pitch', $event.target.valueAsNumber)" type="range" min="-12" max="12" step="1" :disabled="!engine.worklet.value">
            </label>
            <label>Channel volume <output>{{ Math.round(deck.controls.volume * 100) }}%</output>
                <input :value="deck.controls.volume" @input="engine.setVolume(deck, $event.target.valueAsNumber)" type="range" min="0" max="1" step="0.01">
            </label>
        </div>
        <div class="dj-line">
            <button type="button" :disabled="!engine.worklet.value" :aria-pressed="deck.keyLock" @click="engine.setDeckValue(deck, 'keyLock', !deck.keyLock)">Key Lock</button>
            <button type="button" :aria-pressed="deck.quantize" @click="engine.setDeckValue(deck, 'quantize', !deck.quantize)">Quantize</button>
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
                <button type="button" :disabled="!deck.duration" :aria-pressed="deck.inPoint != null" @click="engine.loopIn(deck)">Loop In</button>
                <button type="button" :disabled="deck.inPoint == null" @click="engine.loopOut(deck)">Loop Out</button>
                <button type="button" :disabled="!deck.loop" @click="engine.resizeLoop(deck, 0.5)">Halve</button>
                <button type="button" :disabled="!deck.loop" @click="engine.resizeLoop(deck, 2)">Double</button>
                <button type="button" :disabled="!deck.loop" @click="engine.exitLoop(deck)">Exit Loop</button>
            </div>
        </section>
        <section class="dj-subsection" :aria-label="`Deck ${deck.id} hot cues`">
            <h3>Hot Cues</h3>
            <div class="dj-eight">
                <div v-for="(time, index) in deck.hotCues" :key="index" class="dj-cue">
                    <button type="button" :disabled="!deck.duration" :aria-pressed="time != null"
                        :aria-label="`Hot Cue ${index + 1}${time == null ? ' (empty)' : ' at ' + timeLabel(time)}`"
                        @click="engine.hotCue(deck, index)" @contextmenu.prevent="engine.hotCue(deck, index, true)">{{ index + 1 }}</button>
                    <button type="button" :disabled="time == null" :aria-label="`Remove Hot Cue ${index + 1}`"
                        @click="engine.hotCue(deck, index, true)">×</button>
                </div>
            </div>
        </section>
        <details class="dj-subsection" :aria-disabled="!deck.analysis?.grid">
            <summary>Beat Grid</summary>
            <div class="dj-line">
                <button type="button" :disabled="!deck.analysis?.grid" @click="engine.setDeckValue(deck, 'offset', deck.offset - 0.01)">−10 ms</button>
                <button type="button" :disabled="!deck.analysis?.grid" @click="engine.setDeckValue(deck, 'offset', deck.offset + 0.01)">+10 ms</button>
                <button type="button" :disabled="!deck.analysis?.grid"
                    @click="engine.setDownbeat(deck)">Set Downbeat</button>
                <button type="button" :disabled="!deck.analysis?.grid"
                    @click="engine.resetGrid(deck)">Reset Grid</button>
                <output>{{ Math.round(deck.offset * 1000) }} ms</output>
            </div>
        </details>
    </section>
</template>
