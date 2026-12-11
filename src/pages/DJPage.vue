<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import DJDeck from '@/components/dj/DJDeck.vue';
import DJMixer from '@/components/dj/DJMixer.vue';
import DJRecorder from '@/components/dj/DJRecorder.vue';
import DJTrackBrowser from '@/components/dj/DJTrackBrowser.vue';
import DJWaveform from '@/components/dj/DJWaveform.vue';
import { createDJEngine } from '@/dj/engine';
import { createDJRecorder } from '@/dj/recorder';
import { fetchCatalog } from '@/dj/catalog';
import { registerKeyboard, shortcuts } from '@/dj/keyboard';
import '@/dj/studio.css';

const engine = createDJEngine();
const recorder = createDJRecorder(engine);
const tracks = ref([]);
const loading = ref(true);
const catalogError = ref('');
const zoom = ref(16);
const selected = ref('A');
let catalogRequest;
let animation;
let unregister;
let recordingClock;

async function loadCatalog() {
    catalogRequest?.abort();
    const { signal } = catalogRequest = new AbortController();
    loading.value = true;
    catalogError.value = '';
    try {
        const result = await fetchCatalog(signal);
        if (!signal.aborted) tracks.value = result;
    } catch {
        if (!signal.aborted) catalogError.value = 'The catalog could not be loaded.';
    } finally {
        if (!signal.aborted) loading.value = false;
    }
}

function load(id, track) {
    if (!track) return;
    selected.value = id;
    void engine.load(engine.decks.find(deck => deck.id === id), track);
}

function focusDeck(id) {
    selected.value = id;
    const deck = document.getElementById(`dj-deck-${id}`);
    deck?.querySelector('button')?.focus({ preventScroll: true });
    deck?.scrollIntoView({ block: 'start' });
}

function frame() {
    engine.tick();
    recorder.tick();
    animation = requestAnimationFrame(frame);
}

function beforeUnload(event) {
    if (!recorder.active.value) return;
    event.preventDefault();
    event.returnValue = '';
}

onBeforeRouteLeave(() => !recorder.active.value ||
    window.confirm('A recording is in progress. Leave DJ Studio and discard it?'));

onMounted(() => {
    void loadCatalog();
    unregister = registerKeyboard(engine, recorder, selected);
    window.addEventListener('beforeunload', beforeUnload);
    animation = requestAnimationFrame(frame);
    // Background tabs can suspend animation frames. Capture itself runs on the audio thread.
    recordingClock = window.setInterval(() => {
        if (document.hidden && recorder.active.value) {
            engine.tick();
            recorder.tick();
        }
    }, 250);
});

onBeforeUnmount(() => {
    catalogRequest?.abort();
    cancelAnimationFrame(animation);
    window.clearInterval(recordingClock);
    unregister?.();
    window.removeEventListener('beforeunload', beforeUnload);
    recorder.close();
    engine.close();
});
</script>

<template>
    <main class="dj-studio">
        <header class="dj-header">
            <h1>GPGC<span>/DJ</span></h1>
            <DJRecorder :recorder="recorder" />
        </header>
        <section class="dj-waveforms dj-panel" aria-labelledby="dj-waveforms-title">
            <div class="dj-line dj-between">
                <h2 id="dj-waveforms-title">Waveforms</h2>
                <label class="dj-zoom">Zoom
                    <select v-model.number="zoom" aria-label="Waveform zoom">
                        <option :value="8">8 beats</option>
                        <option :value="16">16 beats</option>
                        <option :value="32">32 beats</option>
                        <option :value="64">64 beats</option>
                    </select>
                </label>
            </div>
            <div v-for="deck in engine.decks" :key="deck.id" class="dj-wave-row">
                <button type="button" class="dj-wave-deck" :aria-label="`Go to Deck ${deck.id}`"
                    @click="focusDeck(deck.id)">{{ deck.id }}</button>
                <DJWaveform :deck="deck" :engine="engine" :zoom="zoom" />
                <button type="button" class="dj-wave-play" :disabled="!deck.duration"
                    :aria-label="`${deck.playing ? 'Pause' : 'Play'} Deck ${deck.id}`"
                    @click="selected = deck.id; engine.toggle(deck)">{{ deck.playing ? 'Ⅱ' : '▶' }}</button>
            </div>
        </section>
        <div class="dj-decks">
            <DJDeck v-for="deck in engine.decks" :key="deck.id" :deck="deck" :engine="engine"
                :selected="selected === deck.id" @select="selected = deck.id"
                @drop-track="id => load(deck.id, tracks.find(track => track.id === id))" />
        </div>
        <DJMixer :engine="engine" />
        <DJTrackBrowser :engine="engine" :tracks="tracks" :loading="loading" :error="catalogError"
            @load="load" @retry="loadCatalog" />
        <details class="dj-panel dj-shortcuts">
            <summary>Keyboard Shortcuts</summary>
            <dl>
                <div v-for="[key, action] in shortcuts" :key="key"><dt><kbd>{{ key }}</kbd></dt><dd>{{ action }}</dd></div>
            </dl>
        </details>
    </main>
</template>
