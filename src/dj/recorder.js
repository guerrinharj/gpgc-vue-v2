import { computed, ref, shallowRef } from 'vue';
import { timeLabel } from './catalog';

const memoryLimit = 256 * 1024 ** 2;
const waveLimit = 4 * 1024 ** 3 - 64 * 1024;

function wavHeader(bytes, rate) {
    const view = new DataView(new ArrayBuffer(44));
    for (const [offset, text] of [[0, 'RIFF'], [8, 'WAVEfmt '], [36, 'data']]) {
        for (let i = 0; i < text.length; i++) view.setUint8(offset + i, text.charCodeAt(i));
    }
    view.setUint32(4, bytes + 36, true);
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 2, true);
    view.setUint32(24, rate, true);
    view.setUint32(28, rate * 4, true);
    view.setUint16(32, 4, true);
    view.setUint16(34, 16, true);
    view.setUint32(40, bytes, true);
    return view;
}

function setName() {
    const date = new Date();
    const pad = value => String(value).padStart(2, '0');
    return `GPGC_DJ_SET_${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(date.getMinutes())}`;
}

function download(url, name) {
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = name;
    anchor.click();
}

export function createDJRecorder(engine) {
    const status = ref('Idle');
    const error = ref('');
    const elapsed = ref(0);
    const name = ref('');
    const preview = ref('');
    const format = ref('');
    const preference = ref('wav');
    const formats = [
        { mime: 'audio/webm;codecs=opus', extension: 'webm', label: 'WebM / Opus' },
        { mime: 'audio/ogg;codecs=opus', extension: 'ogg', label: 'Ogg / Opus' },
        { mime: 'audio/mp4;codecs=mp4a.40.2', extension: 'm4a', label: 'M4A / AAC' },
    ].filter(option => window.MediaRecorder?.isTypeSupported?.(option.mime));
    const tracklist = shallowRef([]);
    const active = computed(() => ['Preparing', 'Recording', 'Finalizing'].includes(status.value));
    let session;
    let savedFile;
    let disposed = false;

    function releaseGraph(recording) {
        if (recording.node) {
            recording.node.port.onmessage = null;
            recording.node.port.close();
            recording.tap?.disconnect(recording.node);
            recording.tap?.disconnect();
            recording.node.disconnect();
            recording.silence.disconnect();
        }
        if (recording.stream) recording.stream.getTracks().forEach(track => track.stop());
    }

    async function unlink(file) {
        try {
            if (file) await file.root.removeEntry(file.temp);
        } catch {
            // Storage can disappear when the browser clears site data.
        }
    }

    function discard() {
        if (preview.value) URL.revokeObjectURL(preview.value);
        preview.value = '';
        if (savedFile) void unlink(savedFile);
        savedFile = null;
        tracklist.value = [];
        elapsed.value = 0;
        error.value = '';
        status.value = 'Idle';
    }

    async function finish(recording, blob) {
        releaseGraph(recording);
        if (disposed || session !== recording) {
            await unlink(recording.file);
            return;
        }
        savedFile = recording.file;
        session = null;
        preview.value = URL.createObjectURL(blob);
        status.value = 'Set ready';
    }

    async function fail(recording, message) {
        if (session !== recording) return;
        session = null;
        if (recording.media?.state === 'recording') {
            recording.media.onstop = null;
            recording.media.stop();
        }
        releaseGraph(recording);
        await recording.writer?.abort().catch(() => {});
        await unlink(recording.file);
        if (!disposed) {
            status.value = 'Error';
            error.value = message;
        }
    }

    async function finalizeWav(recording) {
        try {
            await recording.pending;
            const header = wavHeader(recording.bytes, recording.context.sampleRate);
            let blob;
            if (recording.writer) {
                await recording.writer.write({ type: 'write', position: 0, data: header });
                await recording.writer.close();
                blob = await recording.file.handle.getFile();
            } else {
                blob = new Blob([header, ...recording.chunks], { type: 'audio/wav' });
            }
            if (recording.writer) blob = new Blob([blob], { type: 'audio/wav' });
            elapsed.value = recording.bytes / (recording.context.sampleRate * 4);
            await finish(recording, blob);
        } catch (cause) {
            await fail(recording, `Unable to save the WAV. ${cause.message}`);
        }
    }

    function stop() {
        if (status.value !== 'Recording') return;
        status.value = 'Finalizing';
        if (session.node) session.node.port.postMessage('stop');
        else session.media.stop();
    }

    async function start() {
        if (active.value || disposed) return;
        discard();
        name.value = setName();
        status.value = 'Preparing';
        const recording = { chunks: [], bytes: 0, pending: Promise.resolve(), last: new Map() };
        session = recording;
        try {
            const { context, stream } = await engine.ready();
            recording.context = context;
            if (disposed || session !== recording) return;
            const selected = formats.find(option => option.extension === preference.value);
            if (engine.worklet.value && !selected) {
                try {
                    const root = await navigator.storage.getDirectory();
                    const temp = `gpgc-dj-${crypto.randomUUID()}.wav`;
                    const handle = await root.getFileHandle(temp, { create: true });
                    recording.file = { root, temp, handle };
                    recording.writer = await handle.createWritable();
                    await recording.writer.write(new Uint8Array(44));
                } catch {
                    await recording.writer?.abort().catch(() => {});
                    await unlink(recording.file);
                    recording.file = recording.writer = null;
                }
                if (disposed || session !== recording) {
                    await recording.writer?.abort().catch(() => {});
                    await unlink(recording.file);
                    return;
                }
                format.value = 'wav';
                recording.stream = stream.clone();
                recording.tap = context.createMediaStreamSource(recording.stream);
                recording.node = new AudioWorkletNode(context, 'gpgc-dj-capture', { outputChannelCount: [2] });
                recording.silence = context.createGain();
                recording.silence.gain.value = 0;
                recording.tap.connect(recording.node).connect(recording.silence).connect(context.destination);
                recording.node.port.onmessage = ({ data }) => {
                    if (session !== recording) return;
                    if (data.done) {
                        void finalizeWav(recording);
                        return;
                    }
                    const limit = recording.writer ? waveLimit : memoryLimit;
                    if (recording.bytes + data.bytes > limit) {
                        error.value = 'Recording size limit reached. The captured set is being saved.';
                        stop();
                        return;
                    }
                    const position = 44 + recording.bytes;
                    recording.bytes += data.bytes;
                    const pcm = new Uint8Array(data.pcm, 0, data.bytes);
                    if (recording.writer) {
                        recording.pending = recording.pending.then(() =>
                            recording.writer.write({ type: 'write', position, data: pcm }));
                        void recording.pending.catch(cause => fail(recording, `Recording storage failed. ${cause.message}`));
                    } else recording.chunks.push(pcm);
                };
                recording.node.port.postMessage('start');
            } else {
                if (!window.MediaRecorder) throw new Error('Recording is unavailable in this browser.');
                const option = selected || formats[0];
                if (!option) throw new Error('No supported recording format was found.');
                const mime = option.mime;
                format.value = option.extension;
                recording.media = new MediaRecorder(stream, { mimeType: mime });
                recording.media.ondataavailable = ({ data }) => {
                    if (!data.size) return;
                    recording.chunks.push(data);
                    recording.bytes += data.size;
                    if (recording.bytes >= memoryLimit) stop();
                };
                recording.media.onerror = () => void fail(recording, 'The browser stopped recording unexpectedly.');
                recording.media.onstop = () => {
                    void finish(recording, new Blob(recording.chunks, { type: mime }));
                };
                recording.media.start(1000);
            }
            recording.started = context.currentTime;
            status.value = 'Recording';
            tick();
        } catch (cause) {
            await fail(recording, cause.message);
        }
    }

    function tick() {
        if (status.value !== 'Recording') return;
        elapsed.value = session.context.currentTime - session.started;
        const entries = [];
        for (const deck of engine.decks) {
            if (!engine.isOnAir(deck)) {
                if (!deck.playing) session.last.delete(deck.id);
                continue;
            }
            if (session.last.get(deck.id) === deck.track) continue;
            session.last.set(deck.id, deck.track);
            entries.push({
                deck: deck.id, time: elapsed.value, name: deck.track.name,
                artist: deck.track.artist, bpm: deck.bpm,
            });
        }
        if (entries.length) tracklist.value = [...tracklist.value, ...entries];
    }

    function close() {
        disposed = true;
        if (session) void fail(session, '');
        discard();
    }

    function fileName() {
        return name.value.trim().replace(/[\\/:*?"<>|]/g, '_') || 'GPGC_DJ_SET';
    }

    return {
        active, status, error, elapsed, name, preview, format, formats, preference, tracklist, start, stop, tick, discard, close,
        chooseFormat(value) { preference.value = value; },
        rename(value) { name.value = value; },
        getFile() {
            if (preview.value) download(preview.value, `${fileName()}.${format.value}`);
        },
        getTracklist() {
            const lines = tracklist.value.map(track =>
                `${timeLabel(track.time)}  Deck ${track.deck}  ${track.artist} — ${track.name}  ${track.bpm ? track.bpm.toFixed(1) + ' BPM' : 'BPM unavailable'}`
            );
            const url = URL.createObjectURL(new Blob([`${name.value}\n${lines.join('\n')}\n`], { type: 'text/plain;charset=utf-8' }));
            download(url, `${fileName()}_TRACKLIST.txt`);
            window.setTimeout(() => URL.revokeObjectURL(url), 1000);
        },
    };
}
