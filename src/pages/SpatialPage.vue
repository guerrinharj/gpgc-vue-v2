<template>
    <main class="spatial-page" :aria-label="sectionLabel">
        <div v-if="!isMobile && records.length" class="spatial-controls">
            <div class="spatial-staff">
                <div class="spatial-notation" aria-hidden="true">
                    <div class="spatial-staff-lines"></div>
                    <span class="spatial-clef">𝄞<span>8</span></span>
                    <div class="spatial-key-signature">
                        <span>♭</span><span>♭</span><span>♭</span><span>♭</span><span>♭</span><span>♭</span>
                    </div>

                    <div class="spatial-notes">
                        <span
                            v-for="note in staffNotes"
                            :key="note.index"
                            class="spatial-note"
                            :class="{ 'spatial-note-stem-down': note.stemDown }"
                            :style="note.style"
                        >
                            <span
                                v-for="head in note.heads"
                                :key="head.id"
                                class="spatial-note-head"
                                :style="{ top: head.offset + 'px' }"
                                :title="head.pitch"
                            >
                                <span
                                    v-if="head.ledger !== undefined"
                                    class="spatial-note-ledger"
                                    :style="{ top: 3 + head.ledger + 'px' }"
                                ></span>
                                <span v-if="head.natural" class="spatial-note-natural">♮</span>
                            </span>
                        </span>
                    </div>
                </div>

                <input
                    class="spatial-scroll-range"
                    type="range"
                    min="0"
                    :max="records.length - 1"
                    step="0.01"
                    :value="scrollPosition"
                    :disabled="records.length < 2"
                    :aria-valuetext="`${Math.round(scrollPosition) + 1} of ${records.length}`"
                    aria-label="Move through catalog"
                    @input="onScrollInput"
                />
            </div>

            <span class="spatial-scroll-count">
                {{ Math.min(records.length, Math.round(scrollPosition) + 1) }}
                /
                {{ records.length }}
                <span v-if="soundRequested && scorePitch"> · {{ scorePitch > 0 ? '+' : '' }}{{ scorePitch }} st</span>
            </span>

            <div
                class="spatial-arrows"
                aria-label="Navigate catalog"
            >
                <button
                    v-if="section !== 'about'"
                    class="spatial-sound"
                    type="button"
                    aria-label="Score audio"
                    :aria-pressed="soundRequested"
                    :disabled="!audioSupported"
                    @click="toggleSound"
                >{{ soundLoading ? 'Loading sound…' : soundRequested ? 'Sound on' : 'Sound off' }}</button>

                <button
                    type="button"
                    aria-label="Newer entry"
                    @click="moveSingle(-1)"
                >←</button>

                <button
                    type="button"
                    aria-label="Older entry"
                    @click="moveSingle(1)"
                >→</button>
            </div>
        </div>

        <section
            ref="scene"
            class="spatial-scene"
            :aria-label="`Explore ${sectionLabel}`"
            @wheel.prevent="onWheel"
            @touchstart.passive="onTouchStart"
            @touchmove.prevent="onTouchMove"
            @touchend="onTouchEnd"
            @touchcancel="onTouchEnd"
            @pointerdown="onPointerDown"
            @pointermove="onPointerMove"
            @pointerup="onPointerEnd"
            @pointercancel="onPointerEnd"
            @lostpointercapture="onPointerEnd"
            @pointerleave="onPointerLeave"
        >
            <div ref="space" class="spatial-space">
                <template v-if="section === 'about'">
                    <div
                        v-for="(entry, index) in records"
                        :key="`about-${entry.id ?? index}`"
                        class="spatial-release spatial-paragraph"
                    >
                        <p v-html="entry.html"></p>
                    </div>
                </template>

                <template v-else>
                    <div v-if="section === 'discos'" class="spatial-release discos-intro">
                        <img src="@/assets/gpgclogov4.png" alt="GPGC Discos">
                        <p>Apart from being used as an acronym for all things that I've made with music, Gpgc Discos works as a label / copyright holder for selected works.</p>
                    </div>
                    <button
                        v-for="{ entry, titleGlyphs, subtitleGlyphs, description, index } in catalogEntries"
                        :data-index="index"
                        v-memo="[entry, index, entry.name, description, section]"
                        :key="`${section}-${entry.id ?? entry.slug ?? index}`"
                        class="spatial-release"
                        type="button"
                        :aria-label="`Open ${entry.name}${description ? ' — ' + description : ''}`"
                        @click="openEntry(entry)"
                    >
                        <strong class="spatial-title" aria-hidden="true">
                            <span
                                v-for="(glyph, glyphIndex) in titleGlyphs"
                                :key="glyphIndex"
                                class="spatial-glyph"
                                :style="glyph.style"
                            >{{ glyph.text }}</span>
                        </strong>

                        <span v-if="description" class="spatial-subtitle" aria-hidden="true">
                            <span
                                v-for="(glyph, glyphIndex) in subtitleGlyphs"
                                :key="glyphIndex"
                                class="spatial-glyph"
                                :style="glyph.style"
                            >{{ glyph.text }}</span>
                        </span>
                    </button>
                </template>
            </div>
        </section>

        <div
            v-if="!loading && !records.length"
            class="spatial-empty"
            role="status"
        >
            <p>
                Nothing to display in {{ sectionLabel }}.
            </p>

            <button
                type="button"
                @click="fetchSection"
            >
                Retry
            </button>
        </div>

        <EntryModal
            v-if="section !== 'about' && modalEntry"
            :key="`${section}-${modalEntry.id ?? modalEntry.slug ?? modalEntry.name}`"
            :entry="modalEntry"
            :section="section === 'discos' ? 'releases' : section"
            :artist-releases="artistReleases"
            :details-loading="detailsLoading"
            @close="closeEntry"
            @play-track="playTrack"
            @open-release="openLinkedRelease"
            @scene-wheel="onWheel"
            @scene-touch-start="onTouchStart"
            @scene-touch-move="onTouchMove"
            @scene-touch-end="onTouchEnd"
        />
    </main>
</template>

<script>
import {
    computed,
    inject,
    nextTick,
    onMounted,
    onBeforeUnmount,
    ref,
    watch,
} from 'vue';

import {
    useRoute,
    useRouter,
} from 'vue-router';

import {
    useStore,
} from 'vuex';

import EntryModal from '@/components/EntryModal.vue';
import { createStaffAudio, STAFF_SAMPLES, staffAudioKey } from '@/utils/staff-audio';

const STAFF_CHORDS = [[1, 3, 6], [2, 5, 7], [1, 2, 5, 6], [3, 6, 9]];
const STAFF_NOTES_BY_ID = new Map(STAFF_SAMPLES.map(note => [note.id, note]));

const ABOUT_PARAGRAPHS = [
    {
        id: 'intro',
        html: `
            Hi, my name is
            <b>Gabriel Pessoa Guerra Cavalcanti</b>.
            I'm a musician, producer and web developer
            and the purpose of this site is to catalog
            and serve as a streaming player to everything
            I've done related to <b>music</b>.
        `,
    },
    {
        id: 'history',
        html: `
            As the years went by, and I got more and more
            cursed by this abstract entity called
            <b>music</b>, I've made the questionable choice
            to constantly release stuff under different
            groups, pseudonyms, aliases, featurings,
            soundtracks etc., making things harder to
            catalog.
        `,
    },
    {
        id: 'labels',
        html: `
            I've also released under different labels
            such as Future Times, PAN, Superconscious Records,
            2 Headed Deer, Confuso Editions, etc and managed
            labels such as <b>40% Foda/Maneirissimo</b>
            and my own <b>Gpgc Discos</b>.
        `,
    },
    {
        id: 'archive',
        html: `
            To clarify, not everything still exists;
            some files and links just got lost or broken,
            but they are documented here.
        `,
    },
    {
        id: 'technology',
        html: `
            This website was built with <b>Vue</b>,
            powered by a <b>Ruby on Rails API</b>.
            You can check the source code from the front
            <a href="https://github.com/guerrinharj/gpgc-vue"
               target="_blank"
               rel="noopener noreferrer">here</a>
            and the back
            <a href="https://github.com/guerrinharj/gpgc-api"
               target="_blank"
               rel="noopener noreferrer">here</a>.
        `,
    },
];

const POSITIONS = [
    [0, 0],
    [-0.055, 0.032],
    [0.05, -0.028],
    [0.016, 0.072],
    [-0.022, -0.064],
    [0.075, 0.015],
    [-0.07, 0.008],
];

const SECTIONS = {
    releases: {
        key: 'releases',
        action: 'fetchReleases',
        label: 'Releases',
    },
    discos: {
        key: 'releases',
        action: 'fetchReleases',
        label: 'Gpgc Discos',
    },
    artists: {
        key: 'artists',
        action: 'fetchArtists',
        label: 'Artists',
    },
    featurings: {
        key: 'featurings',
        action: 'fetchFeaturings',
        label: 'Featurings',
    },
    soundtracks: {
        key: 'soundtracks',
        action: 'fetchSoundtracks',
        label: 'Soundtracks',
    },
    about: {
        key: null,
        action: null,
        label: 'About',
    },
};

const clamp = (value, min, max) => {
    return Math.min(max, Math.max(min, value));
};

const graphemeSegmenter = typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter()
    : null;

const visualSeed = index => {
    const random = value => {
        const x =
            Math.sin(value * 127.1 + 78.233) *
            43758.5453;

        return x - Math.floor(x);
    };

    return [
        random(index + 1),
        random(index + 21),
        random(index + 41),
    ];
};

function shapeGlyphs(text, entryIndex) {
    const label = String(text ?? '');
    const characters = graphemeSegmenter
        ? Array.from(graphemeSegmenter.segment(label), part => part.segment)
        : Array.from(label);

    return characters.map((character, index) => {
        const [x, y] = visualSeed(entryIndex * 101 + index + character.codePointAt(0));
        const spread = 2 * index / Math.max(1, characters.length - 1) - 1;
        return {
            text: character,
            style: {
                '--glyph-x': (spread * 0.9 + x - 0.5) + 'em',
                '--glyph-y': ((y - 0.5) * 2.6) + 'em',
                '--glyph-turn': ((x - 0.5) * 125) + 'deg',
            },
        };
    });
}

const SPATIAL = {
    depthSpacing: 8000,
    exitDepth: 1760,

    zoomStrength: 8,
    zoomExponent: 1.35,
    opacityExponent: 0.7,

    horizontalThrow: 50,
    throwMultiplier: 7,
    incomingSpread: 2.5,

    exitRotation: 16,
    exitTilt: 22,
    exitSkew: 5,

    // Ajustes exclusivos do About.
    about: {
        depthSpacing: 4100,
        exitDepth: 1500,
        zoomStrength: 2.5,
        horizontalThrow: 110,
        throwMultiplier: 3,
        incomingSpread: 0.6,
        exitRotation: 5,
        exitTilt: 7,
        exitSkew: 1,
    },
};

export default {
    name: 'SpatialPage',

    components: {
        EntryModal,
    },

    props: {
        section: {
            type: String,
            required: true,
        },
    },

    setup(props) {
        const store = useStore();
        const route = useRoute();
        const router = useRouter();

        const scene = ref(null);
        const space = ref(null);

        const loading = ref(false);
        const modalEntry = ref(null);
        const artistReleases = ref([]);
        const detailsLoading = ref(false);

        let touchPoint = null;
        let touchAxis = null;
        let mouseDrag = null;
        const scrollPosition = ref(0);
        const staffPosition = ref(0);
        const {
            output: scoreOutput,
            pitch: scorePitch,
            enabled: soundEnabled,
            requested: scoreRequested,
        } = inject(staffAudioKey);
        const soundLoading = ref(false);
        const mobileLayout = window.matchMedia('(max-width: 768px)');
        const isMobile = ref(mobileLayout.matches);
        const updateLayout = () => { isMobile.value = mobileLayout.matches; };
        const soundRequested = computed(() => !isMobile.value && scoreRequested.value);
        const audioSupported = computed(() => Boolean(scoreOutput.value));
        let staffAudioLoad = null;
        let staffAudio = null;
        let lastPlayedIndex = -1;

        const sectionLabel = computed(() => {
            return SECTIONS[props.section]?.label || 'Releases';
        });

        const records = computed(() => {
            if (props.section === 'about') {
                return ABOUT_PARAGRAPHS;
            }

            const values =
                store.state[SECTIONS[props.section]?.key];

            const entries = Array.isArray(values) ? values : [];
            if (props.section !== 'discos') return entries;

            const releases = entries
                .filter(entry => entry.label?.includes('Gpgc Discos'))
                .sort((a, b) => new Date(a.release_date) - new Date(b.release_date));

            return [{ id: 'intro' }, ...releases];
        });

        const staffSequence = computed(() => records.value.map(() => {
            if (Math.random() < 0.25) {
                return STAFF_CHORDS[Math.floor(Math.random() * STAFF_CHORDS.length)];
            }

            return [STAFF_SAMPLES[Math.floor(Math.random() * STAFF_SAMPLES.length)].id];
        }));

        const staffNotes = computed(() => {
            const position = staffPosition.value;
            const first = Math.max(0, Math.floor(position) - 3);
            const last = Math.min(staffSequence.value.length - 1, Math.ceil(position) + 3);
            const notes = [];

            for (let index = first; index <= last; index += 1) {
                const offset = index - position;
                const x = 50 + offset * 20;
                const visibility = clamp(Math.min(x, 100 - x) / 14, 0, 1);
                const glow = props.section === 'about' ? 0 : clamp(1 - Math.abs(offset) / 0.15, 0, 1);
                const notesAtPosition = staffSequence.value[index].map(id => STAFF_NOTES_BY_ID.get(id));
                const top = Math.min(...notesAtPosition.map(note => note.y));
                const heads = notesAtPosition.map(note => ({ ...note, offset: note.y - top }));

                notes.push({
                    index,
                    heads,
                    stemDown: top < 14,
                    style: {
                        left: x + '%',
                        top: top + 'px',
                        height: Math.max(...heads.map(head => head.offset)) + 'px',
                        opacity: visibility * (0.7 + glow * 0.3),
                        '--note-glow': glow,
                    },
                });
            }

            return notes;
        });

        function stopStaffAudio() {
            staffAudioLoad?.abort();
            staffAudioLoad = null;
            staffAudio?.dispose();
            staffAudio = null;
            soundEnabled.value = false;
            soundLoading.value = false;
        }

        async function startStaffAudio() {
            const destination = scoreOutput.value;
            if (!destination || staffAudio || staffAudioLoad) return;

            const load = new AbortController();
            staffAudioLoad = load;
            soundLoading.value = true;
            try {
                const audio = await createStaffAudio(destination, load.signal);
                if (load.signal.aborted) {
                    audio.dispose();
                    return;
                }
                staffAudio = audio;
                staffAudioLoad = null;
                lastPlayedIndex = -1;
                soundLoading.value = false;
                soundEnabled.value = true;
            } catch (error) {
                if (load.signal.aborted) return;
                stopStaffAudio();
                scoreRequested.value = false;
                console.warn('Score audio:', error);
            }
        }

        function unlockStaffAudio() {
            const context = scoreOutput.value?.context;
            if (soundRequested.value && props.section !== 'about' && context?.state === 'suspended') {
                void context.resume().catch(() => {});
            }
        }

        function toggleSound() {
            scoreRequested.value = !soundRequested.value;
            unlockStaffAudio();
        }

        watch([scoreOutput, soundRequested, () => props.section], () => {
            if (soundRequested.value && props.section !== 'about' && scoreOutput.value) {
                void startStaffAudio();
            } else {
                stopStaffAudio();
            }
        }, { immediate: true });

        const subtitle = entry => {
            if (props.section === 'releases' || props.section === 'discos') {
                return entry.artist_name || entry.artist || '';
            }

            if (props.section === 'featurings') {
                return entry.artist || entry.artist_name || '';
            }

            if (props.section === 'soundtracks') {
                return entry.company || '';
            }

            return '';
        };

        // Keep a buffer on both sides so normal scrolling reuses the same glyphs.
        const catalogCenter = ref(0);
        const catalogEntries = computed(() => {
            if (props.section === 'about') return [];
            const intro = props.section === 'discos' ? 1 : 0;
            const start = Math.max(intro, catalogCenter.value - 5);
            return records.value.slice(start, catalogCenter.value + 6).map((entry, offset) => {
                const index = start + offset;
                const description = subtitle(entry);
                return {
                    index,
                    entry,
                    description,
                    titleGlyphs: shapeGlyphs(entry.name, index - intro),
                    subtitleGlyphs: shapeGlyphs(description, index - intro + 13),
                };
            });
        });

        let current = 0;
        let destination = 0;

        let pointerX = 0;
        let pointerY = 0;

        let lastFrame = 0;
        let requestId = 0;
        let detailRequest = 0;

        const motionReduced = window
            .matchMedia('(prefers-reduced-motion: reduce)')
            .matches;

        function move(position) {
            destination = clamp(
                position,
                0,
                Math.max(0, records.value.length - 1)
            );

            scrollPosition.value = destination;
        }

        function moveSingle(direction) {
            move(Math.round(destination) + direction);
        }

        function onScrollInput(event) {
            move(Number(event.target.value));
        }

        function onWheel(event) {
            if (records.value.length < 2) {
                return;
            }

            const horizontal = Math.abs(event.deltaX) > Math.abs(event.deltaY);
            const delta = horizontal ? event.deltaX : -event.deltaY;
            const unit = event.deltaMode === 1
                ? 16
                : event.deltaMode === 2
                    ? (horizontal ? scene.value.clientWidth : scene.value.clientHeight)
                    : 1;

            move(destination + delta * unit / 240);
        }

        function onTouchStart(event) {
            const point = event.touches[0];
            touchPoint = event.touches.length === 1
                ? { x: point.clientX, y: point.clientY }
                : null;
            touchAxis = null;
        }

        function onTouchMove(event) {
            if (!touchPoint || event.touches.length !== 1) {
                return;
            }

            const point = event.touches[0];
            const dx = point.clientX - touchPoint.x;
            const dy = point.clientY - touchPoint.y;
            if (!touchAxis && Math.max(Math.abs(dx), Math.abs(dy)) < 6) {
                return;
            }
            touchAxis ??= Math.abs(dx) > Math.abs(dy) ? 'x' : 'y';
            move(destination + (touchAxis === 'x' ? -dx : dy) / 220);
            touchPoint = { x: point.clientX, y: point.clientY };
        }

        function onTouchEnd() {
            touchPoint = null;
            touchAxis = null;
        }

        function onPointerDown(event) {
            if (event.pointerType === 'mouse' && event.button === 0 && records.value.length > 1) {
                mouseDrag = { id: event.pointerId, x: event.clientX, y: event.clientY, active: false };
            }
        }

        function onPointerEnd(event) {
            if (mouseDrag?.id === event.pointerId) {
                mouseDrag = null;
            }
        }

        function onPointerMove(event) {
            if (
                !scene.value ||
                event.pointerType === 'touch'
            ) {
                return;
            }

            if (mouseDrag?.id === event.pointerId && (event.buttons & 1)) {
                const dx = event.clientX - mouseDrag.x;
                const dy = event.clientY - mouseDrag.y;
                if (!mouseDrag.active && Math.abs(dx) >= 8 && Math.abs(dx) > Math.abs(dy)) {
                    mouseDrag.active = true;
                    scene.value.setPointerCapture(event.pointerId);
                }
                if (mouseDrag.active) {
                    move(destination - dx / 220);
                    mouseDrag.x = event.clientX;
                }
            }

            const box = scene.value.getBoundingClientRect();

            pointerX =
                ((event.clientX - box.left) / box.width - 0.5) * 2;

            pointerY =
                ((event.clientY - box.top) / box.height - 0.5) * 2;
        }

        function onPointerLeave() {
            if (mouseDrag && !mouseDrag.active) {
                mouseDrag = null;
            }
            pointerX = 0;
            pointerY = 0;
        }

        function onKeyDown(event) {
            if (
                modalEntry.value ||
                /^(INPUT|TEXTAREA|BUTTON|A)$/.test(
                    document.activeElement?.tagName || ''
                )
            ) {
                return;
            }

            if (
                event.key === 'ArrowRight' ||
                event.key === 'ArrowUp' ||
                event.key === 'PageUp'
            ) {
                event.preventDefault();
                moveSingle(1);
            } else if (
                event.key === 'ArrowLeft' ||
                event.key === 'ArrowDown' ||
                event.key === 'PageDown'
            ) {
                event.preventDefault();
                moveSingle(-1);
            }
        }

        const lightPositions = new WeakMap();

        function updateLightTrail(element, x, y, scale, delta) {
            const light = lightPositions.get(element) ?? { x, y };
            const decay = Math.exp(-delta / 70);
            light.x = x + (light.x - x) * decay;
            light.y = y + (light.y - y) * decay;
            lightPositions.set(element, light);

            const dx = light.x - x;
            const dy = light.y - y;
            const distance = Math.hypot(dx, dy);
            // Ignore the catalog's slow idle drift.
            const strength = clamp((distance - 1) / 12, 0, 1);
            if (!strength && !light.active) return;
            light.active = strength > 0;
            element.style.setProperty('--trail-strength', strength.toFixed(2));
            const factor = Math.min(0.35 / scale, 16 / Math.max(1, distance));
            element.style.setProperty('--trail-x', Math.round(dx * factor) + 'px');
            element.style.setProperty('--trail-y', Math.round(dy * factor) + 'px');
        }

        async function animate(time) {
            if (!scene.value || !space.value) {
                return;
            }

            const delta = Math.min(
                60,
                time - (lastFrame || time)
            );

            lastFrame = time;

            const previousPosition = current;
            current +=
                (destination - current) *
                Math.min(0.18, delta * 0.012);

            if (
                Math.abs(destination - current) < 0.0008
            ) {
                current = destination;
            }

            if (Math.abs(current - catalogCenter.value) > 2) {
                catalogCenter.value = Math.round(current);
                // A drag on the score can jump beyond the entire buffer in one frame.
                await nextTick();
                if (!scene.value || !space.value) return;
            }
            if (!isMobile.value) staffPosition.value = motionReduced ? Math.round(current) : current;

            if (staffAudio && scoreOutput.value?.context.state === 'running') {
                const nearest = Math.round(current);
                const nearCenter = Math.abs(current - nearest) < 0.06;
                const lastCrossed = current >= previousPosition ? Math.floor(current) : Math.ceil(current);
                const crossed = (previousPosition < lastCrossed && current >= lastCrossed) ||
                    (previousPosition > lastCrossed && current <= lastCrossed);
                const index = nearCenter ? nearest : lastCrossed;
                const sampleIds = staffSequence.value[index];

                if (sampleIds && index !== lastPlayedIndex && (nearCenter || crossed)) {
                    staffAudio.play(sampleIds, scorePitch.value);
                    lastPlayedIndex = index;
                }
            }

            const width = scene.value.clientWidth;
            const height = scene.value.clientHeight;
            const buttons = space.value.children;

            const isAbout = props.section === 'about';

            const config = isAbout
                ? {
                    ...SPATIAL,
                    ...SPATIAL.about,
                }
                : SPATIAL;

            for (let slot = 0; slot < buttons.length; slot++) {
                const element = buttons[slot];
                const index = Number(element.dataset.index ?? slot);
                const depth = index - current;
                const distance = Math.abs(depth);

                if (
                    depth < -1.35 ||
                    depth > 1.5
                ) {
                    if (element.style.visibility === 'hidden') continue;
                    if (lightPositions.delete(element)) element.style.removeProperty('--trail-strength');
                    element.style.visibility = 'hidden';
                    element.style.pointerEvents = 'none';
                    element.tabIndex = -1;

                    element.setAttribute(
                        'aria-hidden',
                        'true'
                    );

                    continue;
                }

                const exitProgress = clamp(
                    -depth / 1.35,
                    0,
                    1
                );

                if (!isAbout && !motionReduced) {
                    // Disperse the letters after they leave the clickable plane.
                    const burst = clamp((-depth - 0.38) / 0.31, 0, 1);
                    element.classList.toggle('spatial-release--bursting', burst > 0);
                    if (burst > 0) {
                        element.style.setProperty('--glyph-burst', Math.pow(burst, 1.25).toFixed(3));
                    }
                }

                const enterProgress = clamp(
                    depth / 1.5,
                    0,
                    1
                );

                const side = index % 2 === 0 ? -1 : 1;

                const horizontalDrift = depth < 0
                    ? (
                        side *
                        config.horizontalThrow *
                        Math.pow(exitProgress, 0.9) *
                        config.throwMultiplier
                    )
                    : (
                        -side *
                        config.horizontalThrow *
                        Math.pow(enterProgress, 1.1) *
                        config.incomingSpread
                    );

                const opacity = depth < 0
                    ? Math.pow(
                        1 - exitProgress,
                        config.opacityExponent
                    )
                    : Math.pow(
                        Math.max(0, 1 - enterProgress),
                        2
                    );

                const interactive = isAbout
                    ? opacity > 0.35 &&
                        Math.abs(depth) < 0.38
                    : opacity > 0.35 &&
                        Math.abs(depth) < 0.38;

                const position =
                    POSITIONS[index % POSITIONS.length];

                const seed = visualSeed(index);

                const floatX = motionReduced
                    ? 0
                    : Math.sin(
                        time *
                            (0.00020 + seed[0] * 0.00013) +
                            seed[1] * 6.28
                    ) * (5 + seed[2] * 6);

                const floatY = motionReduced
                    ? 0
                    : Math.cos(
                        time *
                            (0.00023 + seed[1] * 0.00014) +
                            seed[0] * 6.28
                    ) * (7 + seed[2] * 7);

                const x =
                    position[0] * Math.min(width, 1000) +
                    floatX +
                    pointerX * 4 +
                    horizontalDrift;

                const y =
                    position[1] * Math.min(height, 750) +
                    floatY +
                    pointerY * 3;

                const rotationBase = motionReduced
                    ? 0
                    : Math.sin(
                        time * 0.00017 +
                        seed[0] * 6.28
                    ) * (2 + seed[1] * 3);

                const rotation =
                    rotationBase +
                    side *
                    exitProgress *
                    config.exitRotation;

                const tiltBase = motionReduced
                    ? 0
                    : Math.cos(
                        time * 0.00015 +
                        seed[1] * 6.28
                    ) * (2 + seed[2] * 4);

                const tilt =
                    tiltBase +
                    side *
                    exitProgress *
                    config.exitTilt;

                const skewBase = motionReduced
                    ? 0
                    : Math.sin(
                        time * 0.00012 +
                        seed[2] * 6.28
                    ) * (1 + seed[0] * 2);

                const skew =
                    skewBase +
                    side *
                    exitProgress *
                    config.exitSkew;

                const z = depth < 0
                    ? exitProgress * config.exitDepth
                    : -depth * config.depthSpacing;

                const visualScale = depth < 0
                    ? 1 +
                        config.zoomStrength *
                        Math.pow(
                            exitProgress,
                            config.zoomExponent
                        )
                    : 1 -
                        Math.min(distance, 1.5) *
                        0.1;

                // Fonte renderizada em 4x para maior nitidez.
                const renderScale = 0.25;

                const scale =
                    visualScale * renderScale;

                if (!motionReduced) updateLightTrail(element, x, y, scale, delta);
                element.style.visibility = 'visible';

                element.style.setProperty('--spatial-opacity', opacity.toFixed(4));

                element.style.pointerEvents =
                    interactive ? 'auto' : 'none';

                const tabIndex = interactive && element.matches('button') ? 0 : -1;
                if (element.tabIndex !== tabIndex) element.tabIndex = tabIndex;
                const hidden = opacity > 0.05 ? 'false' : 'true';
                if (element.getAttribute('aria-hidden') !== hidden) element.setAttribute('aria-hidden', hidden);

                element.style.zIndex = String(
                    depth < 0
                        ? 2000 +
                            Math.round(exitProgress * 100)
                        : 1000 -
                            Math.round(distance * 50) -
                            index
                );

                element.style.transform = `
                    translate(-50%, -50%)
                    translate3d(
                        ${x.toFixed(1)}px,
                        ${y.toFixed(1)}px,
                        ${z.toFixed(1)}px
                    )
                    scale(${scale.toFixed(3)})
                    rotate(${rotation.toFixed(2)}deg)
                    rotateY(${tilt.toFixed(2)}deg)
                    skewX(${skew.toFixed(2)}deg)
                `;
            }

            requestId = requestAnimationFrame(animate);
        }

        function resetPosition() {
            catalogCenter.value = 0;
            current = 0;
            destination = 0;
            scrollPosition.value = 0;
            staffPosition.value = 0;
            lastPlayedIndex = -1;
        }

        async function fetchSection() {
            const action =
                SECTIONS[props.section]?.action;

            if (!action) {
                return;
            }

            loading.value = true;

            try {
                await store.dispatch(action);
            } catch (error) {
                console.warn('Catalog fetch:', error);
            } finally {
                loading.value = false;
            }
        }

        function openEntry(entry) {
            if (props.section === 'about') {
                return;
            }

            if (!entry.slug) {
                modalEntry.value = entry;
            } else {
                router.push(
                    `/${props.section}/${encodeURIComponent(entry.slug)}`
                );
            }
        }

        function closeEntry() {
            detailRequest += 1;

            modalEntry.value = null;
            artistReleases.value = [];

            if (route.params.slug) {
                router.push(`/${props.section}`);
            }
        }

        function openLinkedRelease(release) {
            if (!release?.slug) {
                return;
            }

            router.push(
                `/releases/${encodeURIComponent(release.slug)}`
            );
        }

        function playTrack({ track, entry }) {
            const tracks = (entry.tracks || [])
                .filter(item => item?.url);

            if (!tracks.length) {
                return;
            }

            const playlist = tracks.map(item => ({
                ...item,
                artist:
                    entry.artist_name ||
                    entry.artist ||
                    '',
                release: entry.name,
                releaseSlug: entry.slug,
            }));

            const selectedTrack = playlist.find(
                item => item.url === track.url
            );

            if (selectedTrack) {
                store.dispatch('playTrack', {
                    track: selectedTrack,
                    playlist,
                });
            }

            closeEntry();
        }

        async function resolveDeepLink() {
            if (props.section === 'about') {
                modalEntry.value = null;
                return;
            }

            const slug = String(route.params.slug || '');
            const token = ++detailRequest;

            artistReleases.value = [];
            detailsLoading.value = false;

            if (!slug) {
                modalEntry.value = null;
                return;
            }

            const entry = records.value.find(
                item => item.slug && String(item.slug) === slug
            );

            modalEntry.value = entry || null;

            if (props.section === 'releases' || (props.section === 'discos' && entry)) {
                if (
                    !entry ||
                    !entry.tracks?.length ||
                    !entry.cover?.length
                ) {
                    detailsLoading.value = true;

                    try {
                        await store.dispatch(
                            'fetchRelease',
                            slug
                        );

                        const detail =
                            store.state.selectedRelease;

                        if (
                            detailRequest === token &&
                            detail?.slug === slug
                        ) {
                            modalEntry.value = detail;
                        }
                    } catch (error) {
                        console.warn(
                            'Release details:',
                            error
                        );
                    } finally {
                        if (detailRequest === token) {
                            detailsLoading.value = false;
                        }
                    }
                }
            } else if (
                props.section === 'artists'
            ) {
                detailsLoading.value = true;

                try {
                    const result = await store.dispatch(
                        'fetchArtistReleases',
                        slug
                    );

                    if (detailRequest === token) {
                        artistReleases.value =
                            Array.isArray(result)
                                ? result
                                : [];
                    }
                } catch (error) {
                    console.warn(
                        'Artist releases:',
                        error
                    );
                } finally {
                    if (detailRequest === token) {
                        detailsLoading.value = false;
                    }
                }
            }
        }

        watch(
            () => props.section,
            async () => {
                detailRequest += 1;
                modalEntry.value = null;

                resetPosition();

                await fetchSection();
                await nextTick();

                resolveDeepLink();
            }
        );

        watch(
            () => route.params.slug,
            () => resolveDeepLink()
        );

        watch(
            records,
            () => {
                resetPosition();

                nextTick(() => {
                    resolveDeepLink();
                });
            }
        );

        onMounted(async () => {
            mobileLayout.addEventListener('change', updateLayout);
            window.addEventListener('pointerup', unlockStaffAudio);
            window.addEventListener('keydown', unlockStaffAudio);
            window.addEventListener(
                'keydown',
                onKeyDown
            );

            requestId = requestAnimationFrame(animate);

            if (props.section !== 'about') {
                await fetchSection();
            }

            resolveDeepLink();
        });

        onBeforeUnmount(() => {
            mobileLayout.removeEventListener('change', updateLayout);
            detailRequest += 1;
            stopStaffAudio();

            cancelAnimationFrame(requestId);

            window.removeEventListener('pointerup', unlockStaffAudio);
            window.removeEventListener('keydown', unlockStaffAudio);
            window.removeEventListener(
                'keydown',
                onKeyDown
            );
        });

        return {
            sectionLabel,
            isMobile,
            records,
            catalogEntries,
            scene,
            space,
            loading,
            modalEntry,
            artistReleases,
            detailsLoading,
            scrollPosition,
            staffNotes,
            audioSupported,
            soundRequested,
            soundLoading,
            scorePitch,
            toggleSound,
            onWheel,
            onTouchStart,
            onTouchMove,
            onTouchEnd,
            onPointerDown,
            onPointerEnd,
            onPointerMove,
            onPointerLeave,
            onScrollInput,
            moveSingle,
            openEntry,
            closeEntry,
            openLinkedRelease,
            playTrack,
            fetchSection,
        };
    },
};
</script>

<style scoped>
.spatial-page {
    position: absolute;
    inset: 0;
    background: #000;
    overflow: hidden;
}

.spatial-scene {
    position: absolute;
    inset: 0;
    perspective: 950px;
    perspective-origin: 50% 50%;
    background: #000;
    overflow: hidden;
    touch-action: none;
}

.spatial-space {
    position: absolute;
    inset: 0;
    transform-style: preserve-3d;
}

.spatial-release {
    position: absolute;
    left: 50%;
    top: 48.5%;
    width: max-content;
    max-width: none;
    min-height: 86px;
    padding: 1.1rem 1rem;
    margin: 0;
    transform-origin: center;
    color: #fff;
    text-align: center;
    font-size: 96px;
    line-height: 0.98;
    letter-spacing: -8px;
    white-space: nowrap;
    overflow-wrap: normal;
    word-break: normal;
    backface-visibility: hidden;
    transform-style: preserve-3d;
    -webkit-font-smoothing: antialiased;
    text-rendering: geometricPrecision;
    visibility: hidden;
    opacity: calc(var(--spatial-opacity, 0) * var(--spatial-hover-opacity, 1));
    will-change: transform, opacity;
}

.spatial-subtitle {
    display: block;
    font-weight: 400;
    margin-top: 0.08em;
}

.spatial-glyph {
    display: inline-block;
    white-space: pre;
}

@media (prefers-reduced-motion: no-preference) {
    .spatial-release--bursting .spatial-glyph {
        transform:
            translate(
                calc(var(--glyph-x) * var(--glyph-burst)),
                calc(var(--glyph-y) * var(--glyph-burst))
            )
            rotate(calc(var(--glyph-turn) * var(--glyph-burst)));
        opacity: calc(1 - var(--glyph-burst) * 0.45);
    }
}

/* HOVER — TRIÂNGULOS APONTANDO PARA FORA */

.spatial-release:not(.spatial-paragraph) strong {
    position: relative;
    display: inline-block;
    text-decoration: none;
}

.spatial-release:not(.spatial-paragraph) strong::before,
.spatial-release:not(.spatial-paragraph) strong::after {
    content: "";
    position: absolute;
    top: 50%;
    width: 0;
    height: 0;
    opacity: 0;
    pointer-events: none;

    border-top: 0.13em solid transparent;
    border-bottom: 0.13em solid transparent;

    transition:
        opacity 0.2s ease,
        transform 0.2s ease;
}

/* ESQUERDA — APONTA PARA FORA */

.spatial-release strong::before {
    right: calc(100% + 0.3em);
    border-left: 0.2em solid currentColor;
    transform: translate(12px, -50%);
}

/* DIREITA — APONTA PARA FORA */

.spatial-release strong::after {
    left: calc(100% + 0.3em);
    border-right: 0.2em solid currentColor;
    transform: translate(-12px, -50%);
}

/* HOVER */

@media (hover: hover) {
    button.spatial-release:hover {
        --spatial-hover-opacity: var(--hover-opacity);
    }
}

.spatial-release:focus-visible strong::before,
.spatial-release:focus-visible strong::after {
    opacity: 1;
    transform: translate(0, -50%);
}

@media (prefers-reduced-motion: reduce) {
    .spatial-release strong::before,
    .spatial-release strong::after {
        transition: none;
    }
}

/* ABOUT — PARÁGRAFOS ESPACIAIS */

.spatial-release.discos-intro {
    width: min(2600px, 344vw);
    white-space: normal;
    font-size: clamp(60px, 9vw, 76px);
    line-height: 1.38;
    letter-spacing: -3px;
}

.discos-intro img {
    display: block;
    width: min(1680px, 280vw);
    max-height: 90dvh;
    object-fit: contain;
    margin: 0 auto min(96px, 10dvh);
}

.discos-intro p {
    margin: 0;
}

.spatial-paragraph {
    width: 2600px;
    max-width: none;
    padding: 30px 50px;
    white-space: normal;
    overflow-wrap: normal;
    word-break: normal;
    text-align: left;
    font-size: 76px;
    line-height: 1.38;
    letter-spacing: -3px;
    font-weight: 400;
}

.spatial-paragraph p {
    margin: 0;
}

.spatial-paragraph :deep(b) {
    font-weight: 700;
    color: #fff;
}

.spatial-paragraph :deep(a) {
    color: inherit;
    pointer-events: auto;
}

.spatial-controls {
    position: absolute;
    top: calc(24px + env(safe-area-inset-top, 0px));
    right: calc(20px + env(safe-area-inset-right, 0px));
    width: min(340px, 100% - 40px - env(safe-area-inset-left, 0px) - env(safe-area-inset-right, 0px));
    z-index: 12;
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    row-gap: 4px;
    align-items: center;
}

.spatial-staff {
    --staff-scale: 0.8;
    --staff-height: 54px;
    position: relative;
    grid-column: 1 / -1;
    height: max(44px, calc(var(--staff-height) * var(--staff-scale)));
}

.spatial-notation {
    position: absolute;
    inset: 0 auto auto 0;
    width: calc(100% / var(--staff-scale));
    height: var(--staff-height);
    transform: scale(var(--staff-scale));
    transform-origin: top left;
    pointer-events: none;
}

.spatial-staff-lines {
    position: absolute;
    inset: 14px 0 auto;
    height: 25px;
    background: repeating-linear-gradient(to bottom, #fff 0 1px, transparent 1px 6px);
}

.spatial-clef {
    position: absolute;
    top: 2px;
    left: 6px;
    font: normal 40px / 50px 'Apple Symbols', 'Segoe UI Symbol', 'Noto Music', serif;
    letter-spacing: 0;
}

.spatial-clef span {
    position: absolute;
    top: 43px;
    left: 8px;
    font: normal 8px / 8px 'Times New Roman', serif;
}

.spatial-key-signature {
    position: absolute;
    left: 37px;
    inset-block: 0;
    font: normal 16px / 16px 'Times New Roman', serif;
    letter-spacing: 0;
}

.spatial-key-signature span {
    position: absolute;
}

.spatial-key-signature span:nth-child(1) { top: 16px; left: 0; }
.spatial-key-signature span:nth-child(2) { top: 7px; left: 6px; }
.spatial-key-signature span:nth-child(3) { top: 19px; left: 12px; }
.spatial-key-signature span:nth-child(4) { top: 10px; left: 18px; }
.spatial-key-signature span:nth-child(5) { top: 22px; left: 24px; }
.spatial-key-signature span:nth-child(6) { top: 13px; left: 30px; }

.spatial-notes {
    position: absolute;
    inset: 0 0 -2px 73px;
    overflow: hidden;
}

.spatial-note {
    position: absolute;
    width: 10px;
    color: #fff;
    filter: drop-shadow(0 0 3px rgb(255 255 255 / var(--note-glow)));
}

.spatial-note-head::after,
.spatial-note::after {
    position: absolute;
    background: currentColor;
}

.spatial-note-head {
    position: absolute;
    left: 0;
    width: 100%;
    height: 7px;
    transform: translateY(-50%);
}

.spatial-note-head::after {
    inset: 0;
    border-radius: 50%;
    transform: rotate(-22deg);
    content: '';
}

.spatial-note-ledger {
    position: absolute;
    left: -3px;
    right: -3px;
    height: 1px;
    background: currentColor;
}

.spatial-note-natural {
    position: absolute;
    top: -4px;
    right: 12px;
    font: normal 14px / 14px 'Times New Roman', serif;
}

.spatial-note::after {
    right: 0;
    top: -10px;
    bottom: 0;
    width: 1px;
    content: '';
}

.spatial-note-stem-down::after {
    left: 0;
    right: auto;
    top: 0;
    bottom: -10px;
}

.spatial-scroll-range {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    padding: 0;
    margin: 0;
    appearance: none;
    background: transparent;
    border: 0;
    cursor: ew-resize;
    touch-action: none;
}

.spatial-scroll-range::-webkit-slider-thumb {
    appearance: none;
}

.spatial-scroll-range::-moz-range-thumb {
    opacity: 0;
}

.spatial-scroll-range:disabled {
    cursor: default;
}

.spatial-scroll-count {
    font-size: 9px;
    line-height: 16px;
    letter-spacing: 0;
    white-space: nowrap;
    color: #fff;
    font-variant-numeric: tabular-nums;
}

.spatial-arrows {
    display: flex;
    align-items: center;
    gap: 10px;
}

.spatial-arrows button {
    display: grid;
    place-items: center;
    width: 14px;
    height: 16px;
    font-size: 14px;
    line-height: 1;
    letter-spacing: 0;
}

.spatial-arrows .spatial-sound {
    width: auto;
    min-width: 45px;
    color: #fff;
    font-size: 11px;
}

.spatial-sound[aria-pressed="true"] {
    color: #fff;
}

.spatial-empty {
    position: absolute;
    top: 44%;
    left: 50%;
    transform: translate(-50%, -50%);
    text-align: center;
    font-size: 18px;
    letter-spacing: -0.7px;
}

.spatial-empty p {
    margin-bottom: 12px;
}

/* MOBILE */

@media (max-width: 768px) {
    .spatial-release {
        top: 44%;
        width: max-content;
        max-width: none;
        font-size: 80px;
        letter-spacing: -8px;
        padding: 0.8rem;
        white-space: nowrap;
    }

    .spatial-paragraph {
        top: 40%;
        width: min(1280px, 340vw);
        max-width: none;
        padding: 20px 35px;
        font-size: 64px;
        line-height: 1.38;
        letter-spacing: -2.5px;
        white-space: normal;
    }
}

@media (prefers-reduced-motion: reduce) {
    .spatial-release {
        will-change: auto;
    }
}
</style>
