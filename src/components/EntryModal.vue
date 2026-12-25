<template>
    <Transition
        name="soft-reveal"
        appear
        @after-leave="onAfterLeave"
    >
        <div
            v-if="visible"
            class="entry-overlay"
            role="presentation"
            @click.self="requestClose"
            @wheel.self.prevent="$emit('scene-wheel', $event)"
            @touchstart.self.passive="$emit('scene-touch-start', $event)"
            @touchmove.self.prevent="$emit('scene-touch-move', $event)"
            @touchend.self="$emit('scene-touch-end')"
            @touchcancel.self="$emit('scene-touch-end')"
            @pointermove.passive="trackEntryPointer"
            @pointerleave="resetEntryPointer"
        >
            <div
                ref="entryFrame"
                class="entry-frame"
                :style="entryPose"
            >
                <div class="entry-float">
                    <div class="entry-box">
                        <div class="entry-face entry-face--left" aria-hidden="true"></div>
                        <div class="entry-face entry-face--right" aria-hidden="true"></div>
                        <div class="entry-face entry-face--top" aria-hidden="true"></div>
                        <div class="entry-face entry-face--bottom" aria-hidden="true"></div>
                        <div class="entry-face entry-face--back" aria-hidden="true"></div>
                        <section
                            ref="dialog"
                            class="entry-dialog"
                            :class="{ 'release-dialog': section === 'releases' }"
                            role="dialog"
                            aria-modal="true"
                            aria-labelledby="entry-heading"
                            tabindex="-1"
                        >
                            <button
                                class="entry-close"
                                type="button"
                                aria-label="Close"
                                @click="requestClose"
                            >
                                ×
                            </button>

                            <template v-if="section === 'releases'">
                                <div
                                    class="entry-layout"
                                    :class="{ 'no-cover': !covers.length }"
                                >
                                    <div
                                        v-if="covers.length"
                                        class="entry-cover-column"
                                    >
                                        <div class="entry-cover">
                                            <img
                                                :src="covers[coverIndex]"
                                                :alt="`${entry.name} cover`"
                                            />
                                        </div>

                                        <div
                                            v-if="covers.length > 1"
                                            class="cover-controls"
                                        >
                                            <button
                                                type="button"
                                                aria-label="Previous cover"
                                                @click="changeCover(-1)"
                                            >
                                                ←
                                            </button>

                                            <span>
                                                {{ coverIndex + 1 }} / {{ covers.length }}
                                            </span>

                                            <button
                                                type="button"
                                                aria-label="Next cover"
                                                @click="changeCover(1)"
                                            >
                                                →
                                            </button>
                                        </div>

                                        <div class="cover-links">
                                            <button
                                                v-if="playableTracks.length"
                                                class="action-icon"
                                                type="button"
                                                aria-label="Play release"
                                                title="Play"
                                                @click="play(playableTracks[0])"
                                            >
                                                <svg
                                                    viewBox="0 0 24 24"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    stroke-width="1.6"
                                                    stroke-linecap="round"
                                                    stroke-linejoin="round"
                                                    aria-hidden="true"
                                                >
                                                    <path
                                                        d="M8 5.5L19 12L8 18.5V5.5Z"
                                                        fill="currentColor"
                                                        stroke="none"
                                                    />
                                                </svg>
                                            </button>

                                            <a
                                                v-if="validUrl(entry.download_link)"
                                                class="action-icon"
                                                :href="entry.download_link"
                                                target="_blank"
                                                rel="noopener noreferrer"
                                                aria-label="Download release"
                                                title="Download"
                                            >
                                                <svg
                                                    viewBox="0 0 24 24"
                                                    fill="none"
                                                    stroke="currentColor"
                                                    stroke-width="1.6"
                                                    stroke-linecap="round"
                                                    stroke-linejoin="round"
                                                    aria-hidden="true"
                                                >
                                                    <path d="M12 3V16" />
                                                    <path d="M7 11L12 16L17 11" />
                                                    <path d="M4 17V20H20V17" />
                                                </svg>
                                            </a>
                                        </div>
                                    </div>

                                    <div class="entry-content">
                                        <h1 id="entry-heading">
                                            {{ entry.name }}
                                        </h1>

                                        <h2>{{ entry.artist_name }}</h2>

                                        <div
                                            v-if="tracks.length"
                                            class="entry-tracks"
                                        >
                                            <button
                                                v-for="(track, index) in tracks"
                                                :key="track.id ?? index"
                                                type="button"
                                                :disabled="!validUrl(track.url)"
                                                @click="play(track)"
                                            >
                                                {{ index + 1 }}.
                                                <b>
                                                    {{ track.name || track.title || 'Untitled' }}
                                                </b>
                                            </button>
                                        </div>

                                        <p
                                            v-else-if="detailsLoading"
                                            class="entry-muted"
                                        >
                                            Loading tracks…
                                        </p>

                                        <p
                                            v-else
                                            class="entry-muted"
                                        >
                                            Tracklist unavailable.
                                        </p>

                                        <div class="entry-meta">
                                            <p v-if="entry.release_type" class="entry-meta-large">
                                                <b>Type:</b>
                                                {{ entry.release_type }}
                                            </p>

                                            <p v-if="entry.release_date" class="entry-meta-large">
                                                <b>Release date:</b>
                                                {{ entry.release_date }}
                                            </p>

                                            <p v-if="entry.label" class="entry-meta-large">
                                                <b>Label:</b>
                                                {{ asText(entry.label) }}
                                            </p>

                                            <p v-if="entry.format" class="entry-meta-large">
                                                <b>Format:</b>
                                                {{ asText(entry.format) }}
                                            </p>

                                            <p
                                                v-for="(note, index) in notes"
                                                :key="index"
                                                class="entry-meta-large"
                                            >
                                                {{ note }}
                                            </p>

                                            <p
                                                v-for="([credit, person], index) in credits"
                                                :key="index"
                                                class="entry-meta-large"
                                            >
                                                <b>{{ credit }}:</b>
                                                {{ asText(person) }}
                                            </p>

                                            <p v-if="isAuthenticated && entry.slug">
                                                <router-link
                                                    :to="`/update-release/${entry.slug}`"
                                                >
                                                    Edit release
                                                </router-link>
                                            </p>
                                        </div>
                                    </div>
                                </div>
                            </template>

                            <template v-else-if="section === 'artists'">
                                <h1 id="entry-heading">
                                    {{ entry.name }}
                                </h1>

                                <h2>
                                    {{ entry.group ? 'Group' : 'Solo' }}
                                </h2>

                                <p
                                    v-if="detailsLoading"
                                    class="entry-muted"
                                >
                                    Loading releases…
                                </p>

                                <div v-else class="entry-list">
                                    <section v-for="group in releaseGroups" :key="group.title">
                                        <h3>{{ group.title }}</h3>
                                        <button
                                            v-for="{ release, year } in group.items"
                                            :key="release.id ?? release.slug"
                                            type="button"
                                            @click="$emit('open-release', release)"
                                        >
                                            <strong>{{ release.name }}</strong>
                                            <span v-if="year">({{ year }})</span>
                                        </button>
                                    </section>

                                    <p
                                        v-if="!releaseGroups.length"
                                        class="entry-muted"
                                    >
                                        No releases listed.
                                    </p>
                                </div>

                                <p
                                    v-if="isAuthenticated && entry.slug"
                                    class="entry-admin"
                                >
                                    <router-link
                                        :to="`/update-artist/${entry.slug}`"
                                    >
                                        Edit artist
                                    </router-link>
                                </p>
                            </template>

                            <template v-else-if="section === 'featurings'">
                                <h1 id="entry-heading">
                                    {{ entry.name }}
                                </h1>

                                <h2>{{ entry.artist }}</h2>

                                <div class="entry-meta">
                                    <p v-if="entry.credit" class="entry-meta-large">
                                        <b>Credit:</b>
                                        {{ asText(entry.credit) }}
                                    </p>

                                    <p v-if="entry.release_date" class="entry-meta-large">
                                        <b>Release date:</b>
                                        {{ entry.release_date }}
                                    </p>

                                    <p v-if="validUrl(entry.url)">
                                        <a
                                            class="action-icon"
                                            :href="entry.url"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            aria-label="Open release"
                                            title="Open release"
                                        >
                                            <svg
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                stroke-width="1.6"
                                                stroke-linecap="round"
                                                stroke-linejoin="round"
                                                aria-hidden="true"
                                            >
                                                <path d="M7 17L17 7" />
                                                <path d="M8 7H17V16" />
                                            </svg>
                                        </a>
                                    </p>

                                    <p v-if="isAuthenticated && entry.slug">
                                        <router-link
                                            :to="`/update-featuring/${entry.slug}`"
                                        >
                                            Edit featuring
                                        </router-link>
                                    </p>
                                </div>
                            </template>

                            <template v-else-if="section === 'soundtracks'">
                                <h1 id="entry-heading">
                                    {{ entry.name }}
                                </h1>

                                <h2>{{ entry.company }}</h2>

                                <div class="entry-meta">
                                    <p v-if="entry.year">
                                        <b>Year:</b>
                                        {{ entry.year }}
                                    </p>

                                    <p v-if="validUrl(entry.url)">
                                        <a
                                            class="action-icon"
                                            :href="entry.url"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            aria-label="Open soundtrack"
                                            title="Open soundtrack"
                                        >
                                            <svg
                                                viewBox="0 0 24 24"
                                                fill="none"
                                                stroke="currentColor"
                                                stroke-width="1.6"
                                                stroke-linecap="round"
                                                stroke-linejoin="round"
                                                aria-hidden="true"
                                            >
                                                <path d="M7 17L17 7" />
                                                <path d="M8 7H17V16" />
                                            </svg>
                                        </a>
                                    </p>

                                    <p v-if="isAuthenticated && entry.slug">
                                        <router-link
                                            :to="`/update-soundtrack/${entry.slug}`"
                                        >
                                            Edit soundtrack
                                        </router-link>
                                    </p>
                                </div>
                            </template>

                            <template v-else>
                                <h1 id="entry-heading">About</h1>

                                <div class="about-copy">
                                    <p>
                                        Hi, my name is
                                        <b>Gabriel Pessoa Guerra Cavalcanti</b>.
                                        I'm a musician, producer and web developer
                                        and the purpose of this site is to catalog
                                        and serve as a streaming player to everything
                                        I've done related to <b>music</b>.
                                    </p>

                                    <p>
                                        As the years went by, and I got more and more
                                        cursed by this abstract entity called
                                        <b>music</b>, I've made the questionable choice
                                        to constantly release stuff under different
                                        groups, pseudonyms, aliases, featurings,
                                        soundtracks etc., making things harder to
                                        catalog. I've also released under different
                                        labels such as Future Times, PAN,
                                        Superconscious Records, 2 Headed Deer,
                                        Confuso Editions, etc and managed labels
                                        such as <b>40% Foda/Maneirissimo</b>
                                        and my own <b>Gpgc Discos</b>.
                                    </p>

                                    <p>
                                        To clarify, not everything still exists;
                                        some files and links just got lost or broken,
                                        but they are documented here.
                                    </p>

                                    <p>
                                        This website was built with <b>Vue</b>,
                                        powered by a <b>Ruby on Rails API</b>.
                                        You can check the source code from the front
                                        <a
                                            href="https://github.com/guerrinharj/gpgc-vue"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >here</a>
                                        and the back
                                        <a
                                            href="https://github.com/guerrinharj/gpgc-api"
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >here</a>.
                                    </p>
                                </div>
                            </template>
                        </section>
                    </div>
                </div>
            </div>
        </div>
    </Transition>
</template>

<script>
import {
    computed,
    nextTick,
    onMounted,
    onBeforeUnmount,
    ref,
} from 'vue';

import {
    useStore,
} from 'vuex';

const nextEntrySide = new Map();

export default {
    name: 'EntryModal',

    props: {
        entry: {
            type: Object,
            required: true,
        },

        section: {
            type: String,
            required: true,
        },

        artistReleases: {
            type: Array,
            default: () => [],
        },

        detailsLoading: {
            type: Boolean,
            default: false,
        },
    },

    emits: [
        'close',
        'play-track',
        'open-release',
        'scene-wheel',
        'scene-touch-start',
        'scene-touch-move',
        'scene-touch-end',
    ],

    setup(props, { emit }) {
        const store = useStore();

        const dialog = ref(null);
        const entryFrame = ref(null);
        const entryMotion = window.matchMedia('(min-width: 701px) and (prefers-reduced-motion: no-preference)');
        const side = nextEntrySide.get(props.section) ?? (Math.random() < 0.5 ? -1 : 1);
        nextEntrySide.set(props.section, -side);
        const entryPose = {
            '--entry-tilt-x': (2 + Math.random() * 4) + 'deg',
            '--entry-tilt-y': side * (5 + Math.random() * 3) + 'deg',
            '--entry-tilt-z': (Math.random() * 4 - 2) + 'deg',
            '--entry-perspective-x': side > 0 ? '0%' : '100%',
        };
        let pointerFrame = null;
        let pointerX = 0;
        let pointerY = 0;

        function trackEntryPointer(event) {
            if (
                !entryMotion.matches ||
                event.pointerType !== 'mouse' ||
                event.buttons ||
                event.target.closest('button, a') ||
                dialog.value?.querySelector(':focus-visible')
            ) {
                return;
            }
            pointerX = event.clientX / window.innerWidth * 2 - 1;
            pointerY = event.clientY / window.innerHeight * 2 - 1;
            if (pointerFrame === null) {
                pointerFrame = requestAnimationFrame(() => {
                    pointerFrame = null;
                    const style = entryFrame.value?.style;
                    style?.setProperty('--entry-pointer-x', pointerX);
                    style?.setProperty('--entry-pointer-y', pointerY);
                });
            }
        }

        function resetEntryPointer() {
            if (pointerFrame !== null) {
                cancelAnimationFrame(pointerFrame);
                pointerFrame = null;
            }
            entryFrame.value?.style.removeProperty('--entry-pointer-x');
            entryFrame.value?.style.removeProperty('--entry-pointer-y');
        }

        const coverIndex = ref(0);
        const visible = ref(false);
        const closing = ref(false);

        const isAuthenticated = computed(() => {
            return store.getters.isAuthenticated;
        });

        const covers = computed(() => {
            const images = Array.isArray(props.entry.cover)
                ? props.entry.cover
                : [props.entry.cover];

            return images.filter(image => {
                return (
                    typeof image === 'string' &&
                    image.trim()
                );
            });
        });

        const tracks = computed(() => {
            return Array.isArray(props.entry.tracks)
                ? props.entry.tracks
                : [];
        });

        const validUrl = link => {
            return (
                typeof link === 'string' &&
                /^https?:\/\//i.test(link)
            );
        };

        const playableTracks = computed(() => {
            return tracks.value.filter(track => {
                return validUrl(track.url);
            });
        });

        const notes = computed(() => {
            if (!props.entry.notes) {
                return [];
            }

            return Array.isArray(props.entry.notes)
                ? props.entry.notes
                : [props.entry.notes];
        });

        const credits = computed(() => {
            if (
                props.entry.credits &&
                typeof props.entry.credits === 'object' &&
                !Array.isArray(props.entry.credits)
            ) {
                return Object.entries(props.entry.credits);
            }

            return [];
        });

        const releaseGroups = computed(() => {
            const albums = { title: 'Albums', items: [] };
            const singles = { title: 'Singles/EPs', items: [] };
            const other = { title: 'Other releases', items: [] };

            for (const release of props.artistReleases) {
                const type = release.release_type?.trim().toLowerCase();
                const group = type === 'album' ? albums
                    : ['single', 'ep'].includes(type) ? singles : other;
                const date = String(release.release_date || release.year || '');
                const year = date.match(/^\d{4}/)?.[0];
                group.items.push({ release, year, date: year ? date : '' });
            }

            return [albums, singles, other].filter(group => group.items.length).map(group => {
                group.items.sort((a, b) => (a.date || '9999').localeCompare(b.date || '9999'));
                return group;
            });
        });

        const asText = data => {
            return Array.isArray(data)
                ? data.join(', ')
                : String(data ?? '');
        };

        const changeCover = by => {
            if (!covers.value.length) {
                return;
            }

            coverIndex.value = (
                coverIndex.value +
                by +
                covers.value.length
            ) % covers.value.length;
        };

        const play = track => {
            emit('play-track', {
                track,
                entry: props.entry,
            });
        };

        const requestClose = () => {
            if (closing.value) {
                return;
            }

            closing.value = true;
            visible.value = false;
        };

        const onAfterLeave = () => {
            if (closing.value) {
                emit('close');
            }
        };

        const onKey = event => {
            if (event.key === 'Escape') {
                requestClose();
            }
        };

        onMounted(async () => {
            document.addEventListener('keydown', onKey);
            entryMotion.addEventListener('change', resetEntryPointer);

            visible.value = true;

            await nextTick();

            dialog.value?.focus();
        });

        onBeforeUnmount(() => {
            document.removeEventListener('keydown', onKey);
            entryMotion.removeEventListener('change', resetEntryPointer);
            resetEntryPointer();
        });

        return {
            dialog,
            entryFrame,
            entryPose,
            trackEntryPointer,
            resetEntryPointer,
            coverIndex,
            covers,
            tracks,
            playableTracks,
            notes,
            credits,
            releaseGroups,
            isAuthenticated,
            asText,
            validUrl,
            changeCover,
            play,
            visible,
            requestClose,
            onAfterLeave,
        };
    },
};
</script>

<style scoped>
.entry-overlay {
    --entry-backdrop: rgba(0, 0, 0, 0.933);
    position: fixed;
    inset: 0;
    z-index: 100;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 26px;
    background: var(--entry-backdrop);
}

.entry-frame {
    width: min(820px, 100%);
    pointer-events: none;
}

.entry-dialog {
    position: relative;
    pointer-events: auto;
    overflow-y: auto;
    max-height: 91dvh;
    width: 100%;
    background: #000;
    color: #fff;
    border: 1px solid #fff;
    padding: 50px 43px 40px;
    text-align: left;
    outline: 0;
}

.entry-face {
    display: none;
}

@media (min-width: 701px) {
    .entry-overlay {
        --entry-backdrop: transparent;
    }

    .entry-frame {
        --entry-depth: 78px;
        --entry-half-depth: calc(var(--entry-depth) / 2);
        --entry-cursor-tilt: 2deg;
        --entry-travel: 5px;
        --entry-lift: 7px;
        perspective: 1650px;
        perspective-origin: var(--entry-perspective-x) 100%;
        width: min(820px, calc(100% - 16px));
    }

    .entry-frame .entry-float,
    .entry-frame .entry-box {
        transform-style: preserve-3d;
    }

    .entry-frame .entry-float {
        animation: entry-float 6s ease-in-out infinite;
    }

    @keyframes entry-float {
        0%, 100% { transform: translateY(var(--entry-lift)); }
        50% { transform: translateY(calc(-1 * var(--entry-lift))); }
    }

    .entry-frame .entry-box {
        position: relative;
        transform:
            translate(
                calc(var(--entry-pointer-x, 0) * var(--entry-travel)),
                calc(var(--entry-pointer-y, 0) * var(--entry-travel))
            )
            rotateZ(var(--entry-tilt-z))
            rotateX(calc(var(--entry-tilt-x) + var(--entry-pointer-y, 0) * var(--entry-cursor-tilt)))
            rotateY(calc(var(--entry-tilt-y) + var(--entry-pointer-x, 0) * var(--entry-cursor-tilt)));
        transition: transform 380ms ease-out;
    }

    .entry-frame:has(.entry-dialog:active, .entry-dialog :focus-visible) .entry-float {
        animation-play-state: paused;
    }

    @media (hover: hover) and (pointer: fine) {
        .entry-frame:has(.entry-dialog :is(button, a):hover) .entry-float {
            animation-play-state: paused;
        }
    }

    .entry-face {
        display: block;
        position: absolute;
        border: 1px solid #fff;
        backface-visibility: hidden;
    }

    .entry-face--left,
    .entry-face--right {
        top: 0;
        width: var(--entry-depth);
        height: 100%;
    }

    .entry-face--left {
        left: calc(-1 * var(--entry-half-depth));
        background: #000;
        transform: translateZ(calc(-1 * var(--entry-half-depth))) rotateY(-90deg);
    }

    .entry-face--right {
        right: calc(-1 * var(--entry-half-depth));
        background: #000;
        transform: translateZ(calc(-1 * var(--entry-half-depth))) rotateY(90deg);
    }

    .entry-face--top,
    .entry-face--bottom {
        left: 0;
        width: 100%;
        height: var(--entry-depth);
    }

    .entry-face--top {
        top: calc(-1 * var(--entry-half-depth));
        background: #000;
        transform: translateZ(calc(-1 * var(--entry-half-depth))) rotateX(90deg);
    }

    .entry-face--bottom {
        bottom: calc(-1 * var(--entry-half-depth));
        background: #000;
        transform: translateZ(calc(-1 * var(--entry-half-depth))) rotateX(-90deg);
    }

    .entry-face--back {
        inset: 0;
        background: #000;
        transform: translateZ(calc(-1 * var(--entry-depth))) rotateY(180deg);
    }

    .entry-dialog {
        max-height: min(91dvh, calc(100dvh - 68px));
        border-color: #fff;
    }
}

/* SOFT REVEAL */

.soft-reveal-enter-active,
.soft-reveal-leave-active {
    transition:
        opacity 500ms cubic-bezier(0.22, 1, 0.36, 1),
        background-color 500ms cubic-bezier(0.22, 1, 0.36, 1);
}

.soft-reveal-enter-from,
.soft-reveal-leave-to {
    opacity: 0;
    background-color: rgba(0, 0, 0, 0);
}

.soft-reveal-enter-to,
.soft-reveal-leave-from {
    opacity: 1;
    background-color: var(--entry-backdrop);
}

.soft-reveal-enter-active .entry-frame,
.soft-reveal-leave-active .entry-frame {
    transition:
        opacity 500ms cubic-bezier(0.22, 1, 0.36, 1),
        transform 500ms cubic-bezier(0.22, 1, 0.36, 1);
    transform-origin: center center;
    will-change: transform, opacity;
}

.soft-reveal-enter-from .entry-frame,
.soft-reveal-leave-to .entry-frame {
    opacity: 0;
    transform: translateY(18px) scale(0.96);
}

.soft-reveal-enter-to .entry-frame,
.soft-reveal-leave-from .entry-frame {
    opacity: 1;
    transform: translateY(0) scale(1);
}

/* CLOSE */

.entry-close {
    position: absolute;
    top: 8px;
    right: 17px;
    font-size: 35px;
    font-weight: 300;
    line-height: 1;
    letter-spacing: 0;
}

/* RELEASE LAYOUT */

.entry-layout {
    display: grid;
    grid-template-columns:
        minmax(0, 1fr)
        minmax(0, 1.12fr);
    gap: 33px;
    align-items: start;
}

.entry-layout.no-cover {
    display: block;
}

.entry-cover {
    aspect-ratio: 1;
    width: 100%;
}

.entry-cover img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
}

/* COVER CONTROLS */

.cover-controls {
    display: flex;
    justify-content: center;
    align-items: center;
    gap: 20px;
    padding-top: 12px;
    font-size: 13px;
    letter-spacing: -0.4px;
}

.cover-controls button {
    font-size: 20px;
}

/* PLAY & DOWNLOAD ICONS */

.cover-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 14px;
    margin: 18px 0 0;
}

.action-icon {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 42px;
    height: 42px;
    padding: 0;
    border: 1px solid #fff;
    border-radius: 50%;
    color: #fff;
    background: transparent;
    text-decoration: none;
    cursor: pointer;
}

.action-icon svg {
    display: block;
    width: 21px;
    height: 21px;
}

.action-icon:focus-visible {
    outline: 2px solid #fff;
    outline-offset: 4px;
}

/* TYPOGRAPHY */

.entry-dialog h1 {
    font-size: clamp(30px, 4.2vw, 52px);
    font-weight: 700;
    line-height: 1.04;
    letter-spacing: -2px;
    margin: 0;
    text-decoration: none;
    overflow-wrap: anywhere;
}

.entry-dialog h2 {
    font-size: clamp(22px, 3vw, 32px);
    font-weight: 400;
    line-height: 1.07;
    letter-spacing: -2px;
    margin: 9px 0 24px;
    overflow-wrap: anywhere;
}

/* TRACKS */

.entry-tracks {
    display: flex;
    flex-direction: column;
    gap: 0;
    margin: 22px 0 28px;
}

.entry-tracks button {
    text-align: left;
    width: 100%;
    padding: 10px 0;
    font-size: 20px;
    line-height: 1.14;
    letter-spacing: -1px;
}

.entry-tracks button b {
    font-weight: 600;
}

.entry-tracks button:disabled {
    opacity: 1;
    cursor: default;
}

/* RELEASE METADATA */

.entry-meta {
    display: flex;
    flex-direction: column;
    gap: 0;
    margin-top: 30px;
    font-size: 13px;
    line-height: 1.55;
    letter-spacing: -0.3px;
}

.entry-meta p {
    margin: 0;
    padding: 14px 0;
    border-bottom: 1px solid #fff;
    overflow-wrap: anywhere;
}

.entry-meta-large {
    font-size: clamp(16px, 1.35vw, 18px);
}

.entry-meta p:has(> .action-icon) {
    border-bottom: none;
}

.entry-meta p:first-child {
    border-top: 1px solid #fff;
}

.entry-meta b {
    font-weight: 800;
    color: #fff;
    margin-right: 10px;
}

.entry-meta a:not(.action-icon),
.about-copy a,
.entry-admin a {
    text-decoration: none;
}

.entry-muted {
    font-size: 16px;
    letter-spacing: -0.7px;
    color: #fff;
}

/* ARTIST RELEASES */

.entry-list {
    display: flex;
    flex-direction: column;
    gap: 28px;
    margin-top: 25px;
}

.entry-list h3 {
    margin: 0 0 6px;
    font-size: 14px;
    letter-spacing: -0.4px;
    color: #fff;
}

.entry-list button {
    display: block;
    width: 100%;
    padding: 13px 0;
    text-align: left;
    font-size: 22px;
    letter-spacing: -1px;
}

.entry-list span {
    margin-left: 5px;
    white-space: nowrap;
    font-size: 12px;
    color: #fff;
    letter-spacing: -0.4px;
}

.entry-admin {
    margin-top: 25px;
    font-size: 15px;
    letter-spacing: -0.5px;
}

/* ABOUT */

.about-copy {
    max-width: 700px;
    line-height: 1.7;
    letter-spacing: -1px;
    font-size: 18px;
}

.about-copy p {
    margin: 18px 0;
}

/* MOBILE */

@media (max-width: 700px) {
    .entry-overlay {
        padding: 14px;
    }

    .entry-dialog {
        padding: 49px 21px 27px;
    }

    .entry-dialog.release-dialog {
        border: none;
    }

    .entry-layout {
        grid-template-columns: 1fr;
        gap: 22px;
    }

    .entry-cover {
        max-width: 330px;
    }

    .entry-dialog h1 {
        font-size: 31px;
    }

    .entry-dialog h2 {
        font-size: 24px;
    }

    .entry-tracks button {
        font-size: 18px;
    }

    .entry-meta {
        font-size: 12px;
    }

    .entry-meta p {
        padding: 13px 0;
    }

    .about-copy {
        font-size: 16px;
    }
}

/* ACCESSIBILITY */

@media (prefers-reduced-motion: reduce) {
    .entry-frame .entry-float {
        animation: none;
    }

    .entry-frame .entry-box {
        transition: none;
    }

    .soft-reveal-enter-active,
    .soft-reveal-leave-active,
    .soft-reveal-enter-active .entry-frame,
    .soft-reveal-leave-active .entry-frame,
    .action-icon {
        transition-duration: 0.01ms;
    }
}
</style>