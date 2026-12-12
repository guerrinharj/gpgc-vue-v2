import axios from 'axios';
import bpmIndex from './catalog-bpm.json';

const api = process.env.VUE_APP_API_BASE_URL || 'https://gpgc-api.onrender.com';
const bucket = 'https://storage.googleapis.com/gpgc-api-bucket/';

export async function fetchCatalog(signal) {
    const [{ data: songs }, { data: releases }] = await Promise.all(
        ['songs', 'releases'].map(path => axios.get(`${api}/api/v1/${path}`, { signal }))
    );
    const byId = new Map(releases.map(release => [String(release.id), release]));
    return songs.filter(song => /^https?:\/\//i.test(song.url || '')).map(song => {
        const release = byId.get(String(song.release_id));
        const indexed = bpmIndex[song.id];
        const metadata = indexed && (indexed[1] === song.url || bucket + indexed[1] === song.url)
            ? indexed[0] : null;
        const bpm = Number(song.bpm) > 0 ? Number(song.bpm) : metadata;
        return {
            id: String(song.id),
            name: song.name,
            artist: release?.artist_name || 'Unknown artist',
            release: release?.name || 'Unknown release',
            year: release?.release_date?.slice(0, 4),
            url: song.url,
            bpm,
            analysisHint: bpm,
            duration: song.duration || release?.tracks?.find(track => track.url === song.url)?.duration,
        };
    });
}

export function timeLabel(seconds) {
    if (seconds == null || seconds === '') return '—';
    if (typeof seconds === 'string' && seconds.includes(':')) return seconds;
    if (!Number.isFinite(Number(seconds))) return '—';
    const value = Math.max(0, Math.floor(seconds));
    return `${Math.floor(value / 60)}:${String(value % 60).padStart(2, '0')}`;
}

export function matchTempo(bpm, target, halfDouble = true) {
    return (halfDouble ? [1, 0.5, 2] : [1]).reduce((best, ratio) =>
        Math.abs(bpm * ratio - target) < Math.abs(bpm * best - target) ? ratio : best, 1);
}

export function probeDuration(url, signal) {
    return new Promise((resolve, reject) => {
        const audio = new Audio();
        const timeout = window.setTimeout(() => finish(reject, new Error('Duration request timed out.')), 9000);
        const cancel = () => finish(reject, new DOMException('Duration request cancelled.', 'AbortError'));
        function finish(callback, value) {
            window.clearTimeout(timeout);
            signal.removeEventListener('abort', cancel);
            audio.onloadedmetadata = audio.onerror = null;
            audio.removeAttribute('src');
            audio.load();
            callback(value);
        }
        if (signal.aborted) {
            cancel();
            return;
        }
        audio.preload = 'metadata';
        audio.onloadedmetadata = () => {
            if (Number.isFinite(audio.duration) && audio.duration > 0) finish(resolve, audio.duration);
            else finish(reject, new Error('Duration unavailable.'));
        };
        audio.onerror = () => finish(reject, new Error('Duration unavailable.'));
        signal.addEventListener('abort', cancel, { once: true });
        audio.src = url;
    });
}
