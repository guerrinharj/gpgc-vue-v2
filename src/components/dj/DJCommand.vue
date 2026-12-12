<script setup>
/* global defineProps */
import { FontAwesomeIcon } from '@fortawesome/vue-fontawesome';
import {
    faPlay, faPause, faLocationDot, faArrowsRotate, faBackwardStep, faForwardStep, faLock,
    faTableCells, faArrowRightToBracket, faArrowRightFromBracket, faCompress, faExpand,
    faXmark, faCrosshairs, faRotateLeft, faCrown, faCircle, faSquare, faDownload,
    faFileArrowDown, faTrash, faHeadphones, faVolumeXmark, faWaveSquare, faLayerGroup,
    faMagnifyingGlassPlus, faMagnifyingGlassMinus, faChevronLeft, faChevronRight,
    faClock, faArrowDown,
} from '@fortawesome/free-solid-svg-icons';

defineProps({
    icon: { type: String, required: true },
    label: { type: String, required: true },
});
const icons = {
    play: faPlay, pause: faPause, cue: faLocationDot, sync: faArrowsRotate,
    backward: faBackwardStep, forward: faForwardStep, lock: faLock, grid: faTableCells,
    in: faArrowRightToBracket, out: faArrowRightFromBracket, halve: faCompress, double: faExpand,
    close: faXmark, target: faCrosshairs, reset: faRotateLeft, master: faCrown,
    record: faCircle, stop: faSquare, download: faDownload, tracklist: faFileArrowDown,
    discard: faTrash, headphones: faHeadphones, kill: faVolumeXmark, echo: faWaveSquare,
    reverb: faLayerGroup, zoomIn: faMagnifyingGlassPlus, zoomOut: faMagnifyingGlassMinus,
    previous: faChevronLeft, next: faChevronRight, duration: faClock, load: faArrowDown,
};
</script>

<template>
    <button type="button" class="dj-command" :aria-label="label" :title="label">
        <FontAwesomeIcon :icon="icons[icon]" aria-hidden="true" />
        <slot />
    </button>
</template>
