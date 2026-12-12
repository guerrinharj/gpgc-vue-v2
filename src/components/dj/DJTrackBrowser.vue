<script setup>
/* global defineProps, defineEmits */
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import DJCommand from './DJCommand.vue';
import DJBpmRange from './DJBpmRange.vue';
import { matchTempo, probeDuration, timeLabel } from '@/dj/catalog';

const props = defineProps({
    tracks: { type: Array, required: true },
    engine: { type: Object, required: true },
    loading: Boolean,
    error: { type: String, default: '' },
});
const emit = defineEmits(['load', 'retry']);
const query = ref('');
const limits = ref(null);
const sort = ref('catalog');
const compatible = ref('');
const halfDouble = ref(true);
const tolerance = ref(6);
const page = ref(1);
const durationTrack = ref('');
const durationError = ref('');
let durationRequest;

async function checkDuration(track) {
    durationRequest?.abort();
    const { signal } = durationRequest = new AbortController();
    durationTrack.value = track.id;
    durationError.value = '';
    try {
        const duration = await probeDuration(track.url, signal);
        if (!signal.aborted) track.duration = duration;
    } catch {
        if (!signal.aborted) durationError.value = track.id;
    } finally {
        if (!signal.aborted) durationTrack.value = '';
    }
}

onBeforeUnmount(() => durationRequest?.abort());
const pageSize = 30;
const bpmValues = computed(() => props.tracks.map(track => track.bpm).filter(bpm => bpm > 0));
const bounds = computed(() => bpmValues.value.length
    ? [Math.floor(Math.min(...bpmValues.value)), Math.ceil(Math.max(...bpmValues.value))]
    : [0, 1]);
const range = computed(() => limits.value || bounds.value);
const reference = computed(() => {
    const deck = !compatible.value || compatible.value === 'Master'
        ? props.engine.masterDeck() : props.engine.decks.find(deck => deck.id === compatible.value);
    return Math.round((deck?.bpm || 0) * 10) / 10;
});
const distance = bpm => Math.abs(bpm * matchTempo(bpm, reference.value, halfDouble.value) - reference.value);
const results = computed(() => {
    const term = query.value.trim().toLowerCase();
    const [low, high] = range.value;
    const limited = low > bounds.value[0] || high < bounds.value[1];
    const tracks = props.tracks.filter(track => {
        if (![track.name, track.artist, track.release].some(value => value?.toLowerCase().includes(term))) return false;
        if (limited && (!track.bpm || track.bpm < low || track.bpm > high)) return false;
        if (compatible.value && (!reference.value || !track.bpm || distance(track.bpm) > reference.value * tolerance.value / 100)) return false;
        return true;
    });
    if (sort.value === 'bpm') tracks.sort((a, b) => (a.bpm || Infinity) - (b.bpm || Infinity));
    if (sort.value === 'proximity' && reference.value) {
        tracks.sort((a, b) => (a.bpm ? distance(a.bpm) : Infinity) - (b.bpm ? distance(b.bpm) : Infinity));
    }
    return tracks;
});
const pages = computed(() => Math.max(1, Math.ceil(results.value.length / pageSize)));
const visible = computed(() => results.value.slice((page.value - 1) * pageSize, page.value * pageSize));

watch([query, limits, sort, compatible, halfDouble, tolerance], () => { page.value = 1; });
watch(pages, count => { page.value = Math.min(page.value, count); });

function reset() {
    query.value = '';
    limits.value = null;
    sort.value = 'catalog';
    compatible.value = '';
    tolerance.value = 6;
    halfDouble.value = true;
    page.value = 1;
}

function drag(event, track) {
    event.dataTransfer.setData('application/x-gpgc-track', track.id);
    event.dataTransfer.effectAllowed = 'copy';
}
</script>

<template>
    <section class="dj-panel dj-archive" aria-labelledby="dj-tracks-title">
        <h2 id="dj-tracks-title">Tracks</h2>
        <p v-if="loading" role="status">Loading the catalog…</p>
        <div v-else-if="error" class="dj-line">
            <p role="status">{{ error }}</p>
            <DJCommand icon="reset" label="Retry loading tracks" @click="emit('retry')" />
        </div>
        <template v-else>
            <div class="dj-archive-filters">
                <DJBpmRange :values="bpmValues" :bounds="bounds" :min="range[0]" :max="range[1]"
                    :count="results.length" @range="(low, high) => limits = [low, high]" />
                <section class="dj-search">
                    <label>Search Tracks
                        <input v-model="query" type="search" placeholder="Track, artist or release">
                    </label>
                    <div class="dj-line">
                        <label>Sort by
                            <select v-model="sort">
                                <option value="catalog">Catalog order</option>
                                <option value="bpm">BPM</option>
                                <option value="proximity">BPM proximity</option>
                            </select>
                        </label>
                        <label>Compatibility
                            <select v-model="compatible">
                                <option value="">Any track</option>
                                <option value="A">Compatible with Deck A</option>
                                <option value="B">Compatible with Deck B</option>
                                <option value="Master">Compatible with Master</option>
                            </select>
                        </label>
                    </div>
                    <div class="dj-line">
                        <label>Tolerance ± <input v-model.number="tolerance" type="number" min="0" max="50" step="0.5"> %</label>
                        <label><input v-model="halfDouble" type="checkbox"> Half/Double BPM</label>
                        <DJCommand icon="reset" label="Reset Filters" @click="reset" />
                    </div>
                    <p v-if="!reference && (compatible || sort === 'proximity')" role="status">Load a track in the reference deck to compare BPMs.</p>
                </section>
            </div>
            <div class="dj-track-table" tabindex="0" role="region" aria-label="Catalog tracks">
                <table>
                    <thead><tr><th>Track</th><th>Artist</th><th>Release</th><th>Year</th><th>BPM</th><th>Duration</th><th>Load to Deck</th></tr></thead>
                    <tbody>
                        <tr v-for="track in visible" :key="track.id" draggable="true" @dragstart="drag($event, track)">
                            <td>{{ track.name }}</td><td>{{ track.artist }}</td><td>{{ track.release }}</td>
                            <td>{{ track.year || '—' }}</td><td>{{ track.bpm?.toFixed(1) || '—' }}</td>
                            <td>
                                <template v-if="track.duration">{{ timeLabel(track.duration) }}</template>
                                <DJCommand v-else :icon="durationError === track.id ? 'reset' : 'duration'" :disabled="durationTrack === track.id"
                                    :label="`${durationTrack === track.id ? 'Loading' : durationError === track.id ? 'Retry' : 'Check'} duration of ${track.name}`"
                                    @click="checkDuration(track)" />
                            </td>
                            <td><div class="dj-line dj-load-buttons">
                                <DJCommand v-for="id in ['A', 'B']" :key="id" icon="load" :label="`Load ${track.name} to Deck ${id}`"
                                    @click="emit('load', id, track)">{{ id }}</DJCommand>
                            </div></td>
                        </tr>
                        <tr v-if="!visible.length"><td colspan="7">No tracks match these filters.</td></tr>
                    </tbody>
                </table>
            </div>
            <div v-if="pages > 1" class="dj-line dj-pagination">
                <DJCommand icon="previous" label="Previous page" :disabled="page === 1" @click="page--" />
                <span>Page {{ page }} of {{ pages }}</span>
                <DJCommand icon="next" label="Next page" :disabled="page === pages" @click="page++" />
            </div>
        </template>
    </section>
</template>
