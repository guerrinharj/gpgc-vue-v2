import { reactive, ref, shallowReactive } from 'vue';
import { beatAt, clamp, modulo, sectionBpm, timeAt } from './grid';
import { matchTempo } from './catalog';
import { useCachedAnalysis } from './analysis';

const bands = [['high', 'highshelf', 5200], ['mid', 'peaking', 1100], ['low', 'lowshelf', 180]];
const loopMinimum = 0.02;
const nudgeBend = 0.08;
const nudgeMinimum = 0.15;
const param = (context, target, value) => target.setTargetAtTime(value, context.currentTime, 0.012);

function createChannel(context, bus, monitor, impulse, pitch) {
    const input = context.createGain();
    const gain = context.createGain();
    const eq = Object.fromEntries(bands.map(([name, type, frequency]) => {
        const node = context.createBiquadFilter();
        node.type = type;
        node.frequency.value = frequency;
        return [name, node];
    }));
    const filter = context.createBiquadFilter();
    const dry = context.createGain();
    const echo = context.createDelay(2);
    const feedback = context.createGain();
    const wet = context.createGain();
    const reverb = context.createConvolver();
    reverb.buffer = impulse;
    const room = context.createGain();
    const volume = context.createGain();
    const meter = context.createAnalyser();
    meter.fftSize = 256;
    const cross = context.createGain();
    const cue = context.createGain();
    cue.gain.value = 0;
    const beforeFader = context.createGain();

    if (pitch) input.connect(pitch);
    (pitch || input).connect(gain).connect(eq.high).connect(eq.mid).connect(eq.low).connect(filter);
    filter.connect(dry).connect(beforeFader);
    filter.connect(echo).connect(wet).connect(beforeFader);
    echo.connect(feedback).connect(echo);
    filter.connect(reverb).connect(room).connect(beforeFader);
    beforeFader.connect(volume).connect(meter).connect(cross).connect(bus);
    beforeFader.connect(cue).connect(monitor);

    return { input, pitch, gain, eq, filter, dry, echo, feedback, wet, room, volume, meter, cross, cue,
        samples: new Float32Array(meter.fftSize) };
}

function makeImpulse(context) {
    const size = Math.round(context.sampleRate * 1.4);
    const buffer = context.createBuffer(2, size, context.sampleRate);
    for (let channel = 0; channel < 2; channel++) {
        const samples = buffer.getChannelData(channel);
        for (let i = 0; i < size; i++) samples[i] = (Math.random() * 2 - 1) * (1 - i / size) ** 3;
    }
    return buffer;
}

function rms(node, samples) {
    node.getFloatTimeDomainData(samples);
    let sum = 0;
    for (const sample of samples) sum += sample ** 2;
    const decibels = 20 * Math.log10(Math.sqrt(sum / samples.length));
    return clamp((decibels + 55) / 55, 0, 1);
}

export function createDJEngine() {
    let context;
    let captureStream;
    let monitorStream;
    let monitorAudio;
    let masterGain;
    let masterMeter;
    let masterSamples;
    let init;
    let closed = false;
    const worklet = ref(false);
    const master = ref('A');
    const crossfader = ref(0);
    const masterVolume = ref(0.8);
    const masterLevel = ref(0);
    const monitoring = ref(false);
    const decks = ['A', 'B'].map(id => shallowReactive({
        id, track: null, analysis: null, offset: 0, downbeat: 0, duration: 0,
        time: 0, playing: false, loading: false, error: '', level: 0,
        tempo: 0, pitch: 0, keyLock: false, sync: false, nudge: 0,
        bpm: 0, quantize: true, loop: null, inPoint: null, cue: 0,
        hotCues: Array(8).fill(null),
        controls: reactive({
            gain: 0, high: 0, mid: 0, low: 0, kills: { high: false, mid: false, low: false },
            volume: 0.8, filter: 0, echo: false, echoTime: 0.28, feedback: 0.3, wet: 0.25, reverbEnabled: false, reverb: 0.22,
            headphone: false,
        }),
    }));
    const runtime = new Map(decks.map(deck => [deck.id, {
        channel: null, buffers: [], sources: [], anchor: 0, started: 0, rate: 1, controller: null,
        nudgeUntil: 0, nudgeReleased: false, syncPhaseOffset: 0,
    }]));
    const state = deck => runtime.get(deck.id);
    const masterDeck = () => decks.find(deck => deck.id === master.value);

    async function setup() {
        const Context = window.AudioContext || window.webkitAudioContext;
        if (!Context) throw new Error('Web Audio is unavailable in this browser.');
        context = new Context({ latencyHint: 'interactive' });
        // Request resume in the original user gesture, before loading the worklet.
        const resume = context.resume();
        void resume.catch(() => {});
        let processors = [];
        if (context.audioWorklet) {
            try {
                await context.audioWorklet.addModule(`${process.env.BASE_URL}dj/audio-worklet.js`);
                processors = decks.map(() =>
                    new AudioWorkletNode(context, 'gpgc-dj-pitch', { outputChannelCount: [2] }));
                worklet.value = true;
            } catch {
                worklet.value = false;
            }
        }
        if (closed) throw new Error('The DJ Studio has closed.');
        const bus = context.createGain();
        const monitor = context.createGain();
        monitor.gain.value = 0.6;
        monitorStream = context.createMediaStreamDestination();
        monitor.connect(monitorStream);
        masterGain = context.createGain();
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -6;
        compressor.knee.value = 4;
        compressor.ratio.value = 20;
        compressor.attack.value = 0.003;
        compressor.release.value = 0.12;
        const ceiling = context.createWaveShaper();
        ceiling.curve = new Float32Array([-0.98, 0, 0.98]);
        masterMeter = context.createAnalyser();
        masterMeter.fftSize = 256;
        masterSamples = new Float32Array(masterMeter.fftSize);
        const output = ceiling;
        captureStream = context.createMediaStreamDestination();
        bus.connect(masterGain).connect(compressor).connect(output);
        output.connect(masterMeter).connect(context.destination);
        output.connect(captureStream);
        const impulse = makeImpulse(context);
        for (const deck of decks) {
            state(deck).channel = createChannel(context, bus, monitor, impulse, processors.shift());
            mix(deck);
        }
        mixMaster();
    }

    async function ready(resume = true) {
        if (closed) throw new Error('The DJ Studio has closed.');
        if (!init) init = setup();
        const resumed = resume ? context.resume() : null;
        void resumed?.catch(() => {});
        await init;
        await resumed;
        if (resume && context.state !== 'running') await context.resume();
        return { context, stream: captureStream.stream };
    }

    function mix(deck) {
        const channel = state(deck).channel;
        if (!channel) return;
        const controls = deck.controls;
        param(context, channel.gain.gain, 10 ** (controls.gain / 20));
        for (const [band] of bands) param(context, channel.eq[band].gain, controls.kills[band] ? -40 : controls[band]);
        channel.filter.type = controls.filter === 0 ? 'allpass' : controls.filter < 0 ? 'lowpass' : 'highpass';
        channel.filter.Q.value = controls.filter === 0 ? 0 : 0.707;
        const upper = Math.min(20000, context.sampleRate * 0.48);
        const cutoff = controls.filter < 0
            ? upper * (90 / upper) ** -controls.filter
            : 20 * (8000 / 20) ** controls.filter;
        param(context, channel.filter.frequency, cutoff);
        param(context, channel.volume.gain, controls.volume);
        const wet = controls.echo ? controls.wet : 0;
        param(context, channel.dry.gain, 1 - wet);
        param(context, channel.wet.gain, wet);
        param(context, channel.feedback.gain, controls.feedback);
        param(context, channel.echo.delayTime, controls.echoTime);
        param(context, channel.room.gain, controls.reverbEnabled ? controls.reverb : 0);
        param(context, channel.cue.gain, monitoring.value && controls.headphone ? 1 : 0);
    }

    function mixMaster() {
        if (!masterGain) return;
        param(context, masterGain.gain, masterVolume.value);
        const position = (crossfader.value + 1) * Math.PI / 4;
        param(context, state(decks[0]).channel.cross.gain, Math.cos(position));
        param(context, state(decks[1]).channel.cross.gain, Math.sin(position));
    }

    async function selectMonitor(deviceId) {
        if (!deviceId) {
            monitorAudio?.pause();
            monitoring.value = false;
        } else {
            await ready();
            monitorAudio ||= new Audio();
            if (!monitorAudio.setSinkId) throw new Error('Separate audio outputs are unsupported.');
            await monitorAudio.setSinkId(deviceId);
            monitorAudio.srcObject = monitorStream.stream;
            await monitorAudio.play();
            monitoring.value = true;
        }
        decks.forEach(mix);
    }

    function position(deck, when = context?.currentTime || 0) {
        const transport = state(deck);
        let time = transport.anchor;
        if (deck.playing) time += Math.max(0, when - transport.started) * transport.rate;
        if (deck.loop && time >= deck.loop.end) {
            time = deck.loop.start + modulo(time - deck.loop.start, deck.loop.end - deck.loop.start);
        }
        return clamp(time, 0, deck.duration);
    }

    function gridBeat(deck, time = position(deck)) {
        return beatAt(deck.analysis.grid, time - deck.offset);
    }

    function gridTime(deck, beat) {
        return timeAt(deck.analysis.grid, beat) + deck.offset;
    }

    function originalBpm(deck, time = position(deck)) {
        if (!deck.analysis?.grid) return deck.track?.bpm || 0;
        const beat = Math.floor(gridBeat(deck, time));
        return 60 / (gridTime(deck, beat + 1) - gridTime(deck, beat));
    }

    function stopSources(deck, at = context?.currentTime || 0) {
        const transport = state(deck);
        for (const { source, envelope, started } of transport.sources) {
            const end = at + 0.004;
            envelope.gain.cancelScheduledValues(at);
            envelope.gain.setTargetAtTime(0, at, 0.001);
            source.stop(started > at ? context.currentTime : end);
        }
        transport.sources = [];
    }

    function stop(deck) {
        const time = position(deck);
        if (deck.nudge) finishNudge(deck, context.currentTime);
        stopSources(deck);
        deck.playing = false;
        state(deck).anchor = time;
        deck.time = time;
    }

    function syncRatio(deck, leader) {
        return matchTempo(deck.analysis.bpm, leader.analysis.bpm * (1 + leader.tempo / 100));
    }

    function displayBpm(deck, when) {
        const leader = masterDeck();
        const grid = deck.analysis?.grid;
        if (deck.sync && grid && leader.analysis?.grid) return leader.bpm / syncRatio(deck, leader);
        const bpm = grid ? sectionBpm(grid, gridBeat(deck, position(deck, when)), deck.downbeat) : deck.track?.bpm || 0;
        return bpm * (1 + deck.tempo / 100);
    }

    function phaseDifference(deck, leader, when, ratio) {
        return gridBeat(deck, position(deck, when)) - gridBeat(leader, position(leader, when)) / ratio;
    }

    function finishNudge(deck, when) {
        const transport = state(deck);
        deck.nudge = 0;
        transport.nudgeUntil = 0;
        transport.nudgeReleased = false;

        // Keep the manually chosen phase while Sync continues to match tempo.
        const leader = masterDeck();
        const follower = decks.find(item => item !== leader);
        if (follower.sync && follower.playing && leader.playing &&
            !follower.nudge && !leader.nudge && follower.analysis?.grid && leader.analysis?.grid) {
            const delta = phaseDifference(follower, leader, when, syncRatio(follower, leader));
            state(follower).syncPhaseOffset = modulo(delta + 0.5, 1) - 0.5;
        }
    }

    function nudge(deck, direction, cancel = false) {
        if (!deck.playing || !context) return;
        const when = context.currentTime;
        const transport = state(deck);
        if (direction) {
            if (deck.nudge === direction && !transport.nudgeReleased) return;
            const pending = deck.nudge === direction ? transport.nudgeUntil : 0;
            transport.nudgeUntil = Math.max(when, pending) + nudgeMinimum;
            transport.nudgeReleased = false;
            deck.nudge = direction;
        } else {
            if (!deck.nudge) return;
            transport.nudgeReleased = true;
            if (!cancel && when < transport.nudgeUntil) return;
            finishNudge(deck, when);
        }
        updateRate(deck, when);
    }

    function rateFor(deck, when) {
        const local = originalBpm(deck, position(deck, when));
        const base = 1 + deck.tempo / 100;
        const bend = deck.nudge * nudgeBend;
        const leader = masterDeck();
        if (!deck.sync || !local || !leader.analysis?.grid) return base * (1 + bend);
        const lead = originalBpm(leader, position(leader, when)) * (1 + leader.tempo / 100);
        const ratio = syncRatio(deck, leader);
        let correction = 0;
        if (deck.playing && leader.playing && !bend && !leader.nudge && when >= state(deck).started) {
            const error = state(deck).syncPhaseOffset - phaseDifference(deck, leader, when, ratio);
            const delta = modulo(error + 0.5, 1) - 0.5;
            correction = clamp(delta * 0.12, -0.045, 0.045);
        }
        return clamp(lead / (ratio * local) * (1 + bend + correction), 0.25, 4);
    }

    function updateRate(deck, when) {
        const transport = state(deck);
        const rate = rateFor(deck, when);
        if (Math.abs(rate - transport.rate) > 0.0001) {
            transport.anchor = position(deck, when);
            transport.started = Math.max(transport.started, when);
            transport.rate = rate;
            for (const { source } of transport.sources) source.playbackRate.setValueAtTime(rate, when);
        }
        const pitch = transport.channel?.pitch;
        if (pitch) {
            const ratio = 2 ** (deck.pitch / 12) / (deck.keyLock ? rate : 1);
            const control = pitch.parameters.get('ratio');
            const target = clamp(ratio, 0.25, 4);
            if (Math.abs(control.value - target) > 0.0001) control.setValueAtTime(target, when);
        }
        deck.bpm = displayBpm(deck, when);
    }

    function start(deck, time, when = context.currentTime + 0.012) {
        const transport = state(deck);
        stopSources(deck, when);
        if (deck.loop && time >= deck.loop.end) time = deck.loop.start;
        const rate = transport.rate = rateFor(deck, when);
        transport.anchor = clamp(time, 0, Math.max(0, deck.duration - 0.001));
        transport.started = when;
        deck.time = transport.anchor;
        // All sources share one start time, offset, rate and loop. The catalog mix is
        // currently the only source. Decoded Demucs stems can occupy the same slots.
        transport.sources = transport.buffers.map(buffer => {
            const source = context.createBufferSource();
            const envelope = context.createGain();
            source.buffer = buffer;
            source.playbackRate.setValueAtTime(rate, when);
            if (deck.loop) {
                source.loop = true;
                source.loopStart = deck.loop.start;
                source.loopEnd = deck.loop.end;
            }
            envelope.gain.setValueAtTime(0, when);
            envelope.gain.linearRampToValueAtTime(1, when + 0.004);
            source.connect(envelope).connect(transport.channel.input);
            source.start(when, transport.anchor);
            const entry = { source, envelope, started: when };
            source.onended = () => {
                source.disconnect();
                envelope.disconnect();
                transport.sources = transport.sources.filter(item => item !== entry);
                if (!transport.sources.length && deck.playing && position(deck) >= deck.duration - 0.025) stop(deck);
            };
            return entry;
        });
        deck.playing = true;
    }

    function aligned(deck, time, when) {
        const leader = masterDeck();
        if (!deck.sync || !deck.analysis?.grid || !leader.analysis?.grid) return time;
        const ratio = syncRatio(deck, leader);
        const desired = gridBeat(leader, position(leader, when)) / ratio + state(deck).syncPhaseOffset;
        const own = gridBeat(deck, time);
        const predicted = own + modulo(desired - own + 0.5, 1) - 0.5;
        const target = gridTime(deck, predicted);
        return target >= 0 ? target : gridTime(deck, predicted + 1);
    }

    async function toggle(deck) {
        if (deck.playing) return stop(deck);
        if (!state(deck).buffers.length) return;
        const track = deck.track;
        try {
            await ready();
            if (closed || deck.track !== track || deck.loading || deck.playing) return;
            const when = context.currentTime + 0.02;
            const time = deck.time >= deck.duration - 0.025 ? 0 : deck.time;
            start(deck, aligned(deck, time, when), when);
        } catch (error) {
            deck.error = error.message;
        }
    }

    function seek(deck, time, preserveLoop = false) {
        if (!state(deck).buffers.length) return;
        if (!preserveLoop && deck.loop && (time < deck.loop.start || time >= deck.loop.end)) deck.loop = null;
        time = clamp(time, 0, deck.duration);
        if (deck.playing && time < deck.duration) start(deck, time);
        else {
            if (deck.playing) stop(deck);
            state(deck).anchor = deck.time = time;
        }
    }

    function quantized(deck, time) {
        return deck.quantize && deck.analysis?.grid ? gridTime(deck, Math.round(gridBeat(deck, time))) : time;
    }

    function setLoop(deck, startTime, endTime, jump = false) {
        if (!state(deck).buffers.length) return;
        const time = position(deck);
        const startAt = clamp(startTime, 0, deck.duration);
        const endAt = clamp(endTime, 0, deck.duration);
        if (endAt - startAt < loopMinimum) return;
        deck.loop = { start: startAt, end: endAt };
        const target = jump || time >= endAt ? startAt : time;
        if (deck.playing) start(deck, target);
        else seek(deck, target, true);
    }

    function beatLoop(deck, beats) {
        if (!deck.analysis?.grid) return;
        const time = position(deck);
        const beat = gridBeat(deck, time);
        const first = deck.quantize ? Math.floor(beat + 0.001) : beat;
        setLoop(deck, gridTime(deck, first), gridTime(deck, first + beats), true);
    }

    function resizeLoop(deck, factor) {
        if (!deck.loop) return;
        const { start: first, end } = deck.loop;
        const last = deck.analysis?.grid
            ? gridTime(deck, gridBeat(deck, first) + (gridBeat(deck, end) - gridBeat(deck, first)) * factor)
            : first + (end - first) * factor;
        setLoop(deck, first, last);
    }

    function exitLoop(deck) {
        if (!deck.loop) return;
        const time = position(deck);
        deck.loop = null;
        if (deck.playing) start(deck, time);
    }

    function cue(deck) {
        if (!state(deck).buffers.length) return;
        if (deck.playing) {
            stop(deck);
            seek(deck, deck.cue);
        } else {
            deck.cue = clamp(quantized(deck, deck.time), 0, deck.duration);
            seek(deck, deck.cue);
        }
    }

    function hotCue(deck, index, remove = false) {
        if (!state(deck).buffers.length) return;
        const cues = [...deck.hotCues];
        if (remove) cues[index] = null;
        else if (cues[index] != null) seek(deck, cues[index]);
        else cues[index] = clamp(quantized(deck, position(deck)), 0, deck.duration);
        deck.hotCues = cues;
    }

    function setMaster(deck) {
        if (master.value === deck.id) return;
        master.value = deck.id;
        deck.sync = false;
        decks.forEach(item => { state(item).syncPhaseOffset = 0; });
    }

    function sync(deck) {
        if (deck.sync) {
            deck.sync = false;
            return;
        }
        if (deck.id === master.value || !deck.analysis?.grid || !masterDeck().analysis?.grid) return;
        deck.sync = true;
        state(deck).syncPhaseOffset = 0;
        const when = context.currentTime + 0.02;
        const time = aligned(deck, position(deck, when), when);
        if (deck.playing) {
            if (deck.loop && (time < deck.loop.start || time >= deck.loop.end)) return;
            start(deck, time, when);
        } else seek(deck, time, Boolean(deck.loop && time < deck.loop.end));
    }

    async function load(deck, track) {
        const transport = state(deck);
        transport.controller?.abort();
        const controller = new AbortController();
        const { signal } = controller;
        transport.controller = controller;
        stop(deck);
        transport.buffers = [];
        transport.anchor = 0;
        transport.rate = 1;
        transport.syncPhaseOffset = 0;
        Object.assign(deck, {
            track, analysis: null, time: 0, duration: 0, cue: 0, offset: 0, downbeat: 0,
            bpm: track.bpm || 0, hotCues: Array(8).fill(null), loop: null, inPoint: null,
            sync: false, error: '', loading: true,
        });

        try {
            await ready(false);
            const duplicate = decks.find(other => other !== deck && other.track?.url === track.url &&
                other.analysis && state(other).buffers.length === 1);
            let buffer;
            let analysis;
            if (duplicate) {
                [buffer] = state(duplicate).buffers;
                analysis = duplicate.analysis;
            } else {
                const response = await fetch(track.url, { signal, mode: 'cors' });
                if (!response.ok) throw new Error(`Audio server returned ${response.status}.`);
                buffer = await context.decodeAudioData(await response.arrayBuffer());
                if (signal.aborted) return;
                analysis = await useCachedAnalysis(track, buffer, signal);
            }
            if (signal.aborted) return;
            transport.buffers = [buffer];
            deck.duration = track.duration = buffer.duration;
            deck.analysis = analysis;
            deck.downbeat = analysis.downbeat || 0;
            if (analysis.bpm) track.bpm ||= analysis.bpm;
        } catch (error) {
            if (!signal.aborted) deck.error = `Unable to load track. ${error.message}`;
        } finally {
            if (!signal.aborted) deck.loading = false;
        }
    }

    function tick() {
        if (closed || !masterMeter || !state(decks[1]).channel) return;
        const now = context.currentTime;
        for (const deck of decks) {
            const transport = state(deck);
            if (transport.nudgeReleased && now >= transport.nudgeUntil) finishNudge(deck, now);
        }
        const leader = masterDeck();
        updateRate(leader, now);
        updateRate(decks.find(deck => deck !== leader), now);
        for (const deck of decks) {
            deck.time = position(deck, now);
            const channel = state(deck).channel;
            deck.level = rms(channel.meter, channel.samples);
        }
        masterLevel.value = rms(masterMeter, masterSamples);
    }

    function close() {
        closed = true;
        for (const deck of decks) {
            state(deck).controller?.abort();
            stop(deck);
            state(deck).buffers = [];
            deck.analysis = null;
        }
        monitorAudio?.pause();
        if (monitorAudio) monitorAudio.srcObject = null;
        for (const destination of [monitorStream, captureStream]) {
            destination?.stream.getTracks().forEach(track => track.stop());
        }
        if (context && context.state !== 'closed') void context.close().catch(() => {});
    }

    return {
        decks, master, masterDeck, worklet, monitoring, crossfader, masterVolume, masterLevel,
        ready, mix, mixMaster, selectMonitor, load, toggle, seek, cue, hotCue, beatLoop, resizeLoop,
        exitLoop, setMaster, sync, tick, close, gridBeat, gridTime, position,
        setMasterVolume(value) {
            masterVolume.value = value;
            mixMaster();
        },
        setCrossfader(value) {
            crossfader.value = value;
            mixMaster();
        },
        setDeckValue(deck, key, value) {
            deck[key] = value;
            if (context && state(deck).channel) updateRate(deck, context.currentTime);
        },
        setVolume(deck, value) {
            deck.controls.volume = value;
            mix(deck);
        },
        setDownbeat(deck) {
            deck.downbeat = modulo(Math.round(gridBeat(deck, deck.time)), 4);
        },
        resetGrid(deck) {
            deck.offset = 0;
            deck.downbeat = deck.analysis.downbeat;
        },
        isOnAir(deck) {
            const cross = deck.id === 'A' ? crossfader.value < 0.9999 : crossfader.value > -0.9999;
            return deck.playing && cross && deck.controls.volume > 0 && masterVolume.value > 0 && deck.level > 0.01;
        },
        nudge,
        loopIn(deck) {
            if (deck.duration) deck.inPoint = quantized(deck, position(deck));
        },
        loopOut(deck) {
            if (deck.inPoint != null) setLoop(deck, deck.inPoint, quantized(deck, position(deck)));
        },
    };
}
