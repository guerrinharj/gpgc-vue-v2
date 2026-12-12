<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { onBeforeRouteLeave } from 'vue-router';
import DJDeck from '@/components/dj/DJDeck.vue';
import DJKnob from '@/components/dj/DJKnob.vue';
import DJMixer from '@/components/dj/DJMixer.vue';
import DJRecorder from '@/components/dj/DJRecorder.vue';
import DJTrackBrowser from '@/components/dj/DJTrackBrowser.vue';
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
const selected = ref('A');
const wideConsole = window.matchMedia('(min-width: 1100px)');
const crossfaderInHeader = ref(!wideConsole.matches);

function updateConsoleLayout(event) {
    crossfaderInHeader.value = !event.matches;
}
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
    wideConsole.addEventListener('change', updateConsoleLayout);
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
    wideConsole.removeEventListener('change', updateConsoleLayout);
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
            <h1>DJ</h1>
            <div class="dj-header-controls">
                <div class="dj-master-output">
                    <DJKnob label="Master Volume" :model-value="engine.masterVolume.value"
                        :display-value="`${Math.round(engine.masterVolume.value * 100)}%`"
                        @update:model-value="engine.setMasterVolume" />
                    <meter min="0" max="1" :value="engine.masterLevel.value" aria-label="Master signal level"></meter>
                </div>
                <DJRecorder :recorder="recorder" />
            </div>
            <div v-show="crossfaderInHeader" id="dj-header-crossfader"></div>
        </header>
        <div class="dj-console">
            <DJDeck v-for="deck in engine.decks" :key="deck.id" :deck="deck" :engine="engine"
                :selected="selected === deck.id" @select="selected = deck.id"
                @drop-track="id => load(deck.id, tracks.find(track => track.id === id))" />
            <DJMixer :engine="engine" :crossfader-in-header="crossfaderInHeader" />
        </div>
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
