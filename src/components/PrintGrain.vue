<template>
    <div ref="layer" class="print-grain" aria-hidden="true"></div>
</template>

<script setup>
import { onMounted, onBeforeUnmount, ref } from 'vue';

const layer = ref(null);
let textureUrl;
onBeforeUnmount(() => {
    if (textureUrl) URL.revokeObjectURL(textureUrl);
});

onMounted(() => {
    if (window.matchMedia('(forced-colors: active)').matches) return;

    // Reuse one tile at different offsets to avoid regenerating noise every frame.
    const tile = document.createElement('canvas');
    const size = 384;
    tile.width = tile.height = size;
    const ctx = tile.getContext('2d');
    if (!ctx) return;

    const grain = ctx.createImageData(size, size);
    for (let i = 0; i < grain.data.length; i += 4) {
        const noise = Math.random();
        grain.data[i] = grain.data[i + 1] = grain.data[i + 2] = 255;
        grain.data[i + 3] = Math.floor(36 * noise ** 4);
    }
    ctx.putImageData(grain, 0, 0);

    // Small toner clusters interrupt the finer, even paper texture.
    ctx.fillStyle = '#fff';
    for (let i = 0; i < 238; i++) {
        const x = Math.floor(Math.random() * size);
        const y = Math.floor(Math.random() * size);
        const count = 1 + Math.floor(7 * Math.random() ** 3);
        for (let j = 0; j < count; j++) {
            ctx.globalAlpha = 0.09 + Math.random() * 0.29;
            ctx.fillRect(x + Math.round(Math.random() * 4), y + Math.round(Math.random() * 3), 1, 1);
        }
    }
    tile.toBlob(blob => {
        if (!blob || !layer.value) return;
        textureUrl = URL.createObjectURL(blob);
        layer.value.style.setProperty('--grain', `url("${textureUrl}")`);
    });
});
</script>

<style scoped>
.print-grain {
    position: fixed;
    inset: 0;
    z-index: 10000;
    pointer-events: none;
    image-rendering: pixelated;
}

.print-grain::before,
.print-grain::after {
    content: '';
    position: absolute;
    inset: 0;
    background-image: var(--grain);
}

.print-grain::after {
    background-position: 237px 419px;
    opacity: 0;
}

@media (prefers-reduced-motion: no-preference) {
    .print-grain::before {
        animation: grain-fade 2.5s ease-in-out infinite alternate;
    }

    .print-grain::after {
        animation: grain-fade 2.5s ease-in-out infinite alternate-reverse;
    }
}

@keyframes grain-fade {
    from { opacity: 1; }
    to { opacity: 0; }
}

@media print, (forced-colors: active) {
    .print-grain { display: none; }
}
</style>
