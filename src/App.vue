<template>
    <div id="app" :class="{ 'spatial-app': isSpatialRoute, 'admin-app': !isSpatialRoute && !isDJ, 'dj-app': isDJ }">
        <NavBar />
        <CreateBar />
        <router-view />
        <PlayerBar v-show="!isDJ" :suspended="isDJ" />
    </div>
</template>

<script>
import { computed, provide, ref, shallowRef } from 'vue';
import { useRoute } from 'vue-router';
import NavBar from '@/components/NavBar.vue';
import CreateBar from '@/components/CreateBar.vue';
import PlayerBar from '@/components/PlayerBar.vue';
import { staffAudioKey } from '@/utils/staff-audio';

export default {
    name: 'App',
    components: { NavBar, CreateBar, PlayerBar },
    setup() {
        const route = useRoute();
        const isSpatialRoute = computed(() => Boolean(route.meta.spatial));
        provide(staffAudioKey, {
            output: shallowRef(null),
            pitch: ref(0),
            pitchAvailable: isSpatialRoute,
            requested: ref(true),
            enabled: ref(false),
        });
        const isDJ = computed(() => Boolean(route.meta.dj));
        return { isSpatialRoute, isDJ };
    },
};
</script>

<style>
@font-face {
    font-family: 'Baskervville';
    src: url('./assets/fonts/Baskervville/Baskervville-Italic-VariableFont_wght.ttf') format('truetype');
    font-style: italic;
    font-weight: 400 700;
    font-display: swap;
}

:root { --site-accent: #250d7a; --hover-opacity: 0.85; }
*, *::before, *::after { box-sizing: border-box; }
html, body, #app { margin: 0; width: 100%; min-height: 100%; background: #000; color: #fff; }
html { font-family: 'Baskervville', 'Times New Roman', Times, serif; font-style: italic; letter-spacing: -2px; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
body { margin: 0; }
body::after {
    content: '';
    position: fixed;
    inset: 0;
    z-index: 101;
    pointer-events: none;
    background: url('./assets/texture1_edit_pointless.jpg') center / 100% 100% no-repeat;
    mix-blend-mode: screen;
    opacity: 0.25;
}
#app.spatial-app { height: 100dvh; overflow: hidden; position: relative; }
#app.admin-app { min-height: 100dvh; padding: 84px 4vw 170px; }
button { all: unset; cursor: pointer; }
button, input, textarea, select { font-family: inherit; font-style: inherit; }

button:focus-visible, a:focus-visible, input:focus-visible { outline: 1px solid #fff; outline-offset: 5px; }
a { color: inherit; text-decoration: none; }

@media (hover: hover) {
    :is(a, button, select, summary, [role="button"], .release-item,
        input[type="button"], input[type="submit"], input[type="checkbox"],
        input[type="radio"], input[type="range"], input[type="file"]):not(:disabled):not([aria-disabled="true"]):not(.spatial-release):hover {
        opacity: var(--hover-opacity);
    }

    @media (prefers-reduced-motion: no-preference) {
        :where(a, button, select, summary, [role="button"], .release-item,
            input[type="button"], input[type="submit"], input[type="checkbox"],
            input[type="radio"], input[type="range"], input[type="file"]):where(:not(.spatial-release)) {
            transition: opacity 260ms ease-out;
        }
    }
}

h1, h2, h3, p { margin-top: 0; }
#app.spatial-app .create-bar { position: absolute; top: 14px; left: 16px; z-index: 20; margin: 0; transform: none; flex-wrap: wrap; }
#app.spatial-app .create-bar button { font-size: 12px; border-color: #666; padding: 4px 8px; }
@media (max-width: 700px) { #app.admin-app { padding: 74px 20px 190px; } }
</style>
