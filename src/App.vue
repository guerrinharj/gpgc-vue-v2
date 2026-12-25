<template>
    <div id="app" :class="{ 'spatial-app': isSpatialRoute, 'discos-app': $route.meta.section === 'discos', 'admin-app': !isSpatialRoute && !isDJ, 'dj-app': isDJ }">
        <NavBar />
        <CreateBar />
        <router-view />
        <PlayerBar v-show="!isDJ" :suspended="isDJ" />
        <PrintGrain />
    </div>
</template>

<script>
import { computed, provide, ref, shallowRef } from 'vue';
import { useRoute } from 'vue-router';
import NavBar from '@/components/NavBar.vue';
import CreateBar from '@/components/CreateBar.vue';
import PlayerBar from '@/components/PlayerBar.vue';
import PrintGrain from '@/components/PrintGrain.vue';
import { staffAudioKey } from '@/utils/staff-audio';

export default {
    name: 'App',
    components: { NavBar, CreateBar, PlayerBar, PrintGrain },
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

.discos-app {
    font-family: 'Baskervville', 'Times New Roman', Times, serif;
    font-style: italic;
}

:root { --hover-opacity: 1; }
*, *::before, *::after { box-sizing: border-box; }
html, body, #app { margin: 0; width: 100%; min-height: 100%; background: #000; color: #fff; }
html { font-family: 'Helvetica Neue', Helvetica, sans-serif; letter-spacing: -2px; -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale; }
body { margin: 0; }
#app.spatial-app { height: 100dvh; overflow: hidden; position: relative; }
@media (forced-colors: none) {
    #app, #app :is(button, input, textarea, select) {
        text-shadow: 0 0 2px color-mix(in srgb, currentColor 22%, transparent),
                     0 0 6px color-mix(in srgb, currentColor 12%, transparent);
    }
    /* Catalog lettering is drawn at four times its displayed size. */
    #app .spatial-release {
        text-shadow: 0 0 8px rgb(255 255 255 / 22%),
                     0 0 24px rgb(255 255 255 / 12%),
                     var(--trail-x, 0px) var(--trail-y, 0px) 10px rgb(255 255 255 / calc(0.09 * var(--trail-strength, 0)));
    }
}
#app { color-scheme: dark; accent-color: #fff; }
#app :is(input, textarea)::placeholder { color: #fff; opacity: 1; }
#app button:disabled { cursor: not-allowed; }
#app.admin-app { min-height: 100dvh; padding: 84px 4vw 170px; }
button { all: unset; cursor: pointer; }
button, input, textarea, select { font-family: inherit; font-style: inherit; }

button:focus-visible, a:focus-visible, input:focus-visible { outline: 1px solid #fff; outline-offset: 5px; }
a { color: inherit; text-decoration: none; }

h1, h2, h3, p { margin-top: 0; }
#app.spatial-app .create-bar { position: absolute; top: 14px; left: 16px; z-index: 20; margin: 0; transform: none; flex-wrap: wrap; }
#app.spatial-app .create-bar button { font-size: 12px; border-color: #fff; padding: 4px 8px; }
@media (max-width: 768px) { #app.spatial-app .create-bar { display: none; } }
@media (max-width: 700px) { #app.admin-app { padding: 74px 20px 190px; } }
</style>
