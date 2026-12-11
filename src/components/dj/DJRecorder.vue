<script setup>
/* global defineProps */
import DJCommand from './DJCommand.vue';
import { timeLabel } from '@/dj/catalog';
defineProps({ recorder: { type: Object, required: true } });
</script>

<template>
    <div class="dj-recorder">
        <div class="dj-line">
            <DJCommand icon="record" label="Record Set" :disabled="recorder.active.value" :aria-pressed="recorder.status.value === 'Recording'" @click="recorder.start()" />
            <DJCommand icon="stop" label="Stop Recording" :disabled="recorder.status.value !== 'Recording'" @click="recorder.stop()" />
            <output class="dj-recording-clock" aria-label="Recording timer">{{ timeLabel(recorder.elapsed.value) }}</output>
            <select v-if="recorder.formats.length" aria-label="Recording format" :disabled="recorder.active.value"
                :value="recorder.preference.value" @change="recorder.chooseFormat($event.target.value)">
                <option value="wav">WAV</option>
                <option v-for="option in recorder.formats" :key="option.extension" :value="option.extension">{{ option.label }}</option>
            </select>
            <DJCommand icon="download" label="Download Set" :disabled="!recorder.preview.value" @click="recorder.getFile()" />
        </div>
        <p role="status">{{ recorder.error.value || recorder.status.value }}</p>
        <details v-if="recorder.preview.value" class="dj-subsection" open>
            <summary>Recorded Set</summary>
            <label>Set Name <input :value="recorder.name.value" @input="recorder.rename($event.target.value)" type="text" maxlength="100"></label>
            <p>Duration {{ timeLabel(recorder.elapsed.value) }} · {{ recorder.format.value.toUpperCase() }}</p>
            <audio :src="recorder.preview.value" controls preload="metadata" aria-label="Recorded set preview"></audio>
            <div class="dj-line">
                <DJCommand icon="tracklist" label="Download Tracklist" @click="recorder.getTracklist()" />
                <DJCommand icon="discard" label="Discard Recording" @click="recorder.discard()" />
            </div>
            <h3>Tracklist</h3>
            <ul v-if="recorder.tracklist.value.length">
                <li v-for="(track, index) in recorder.tracklist.value" :key="index">
                    {{ timeLabel(track.time) }} · {{ track.artist }} — {{ track.name }} ·
                    {{ track.bpm ? track.bpm.toFixed(1) + ' BPM' : 'BPM unavailable' }} · Deck {{ track.deck }}
                </li>
            </ul>
            <p v-else>No tracks reached the master during this recording.</p>
        </details>
    </div>
</template>
