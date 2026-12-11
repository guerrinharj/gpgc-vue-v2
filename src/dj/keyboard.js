import { clamp } from './grid';

export const shortcuts = [
    ['A / B', 'Select a deck'],
    ['Space', 'Play / Pause'],
    ['C', 'Cue'],
    ['S', 'Sync'],
    ['− / +', 'Nudge backward / forward'],
    ['L', 'Toggle a four-beat loop'],
    ['1–8', 'Set or trigger Hot Cues'],
    ['Shift + 1–8', 'Remove Hot Cues'],
    ['← / →', 'Move the crossfader'],
    ['0', 'Center the crossfader'],
    ['R', 'Start / stop recording'],
];

export function registerKeyboard(engine, recorder, selected) {
    let nudging = null;
    let nudgeCode;
    function resetNudge() {
        if (!nudging) return;
        engine.nudge(nudging, 0);
        nudging = null;
    }

    function keydown(event) {
        if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.altKey || event.metaKey ||
            event.target.closest?.('input, select, textarea, audio, [contenteditable]')) return;
        if (event.code === 'Space' && event.target.closest?.('button, summary, a')) return;
        const deck = engine.decks.find(item => item.id === selected.value);
        const key = event.key.toLowerCase();
        if (['-', '_', '+', '='].includes(key)) {
            event.preventDefault();
            if (event.repeat) return;
            resetNudge();
            nudging = deck;
            nudgeCode = event.code;
            engine.nudge(deck, key === '-' || key === '_' ? -1 : 1);
            return;
        }
        if (event.repeat && !['ArrowLeft', 'ArrowRight'].includes(event.code)) return;
        const cue = /^Digit([1-8])$/.exec(event.code);
        if (cue) engine.hotCue(deck, Number(cue[1]) - 1, event.shiftKey);
        else {
            switch (key) {
                case 'a': selected.value = 'A'; break;
                case 'b': selected.value = 'B'; break;
                case ' ': void engine.toggle(deck); break;
                case 'c': engine.cue(deck); break;
                case 's': engine.sync(deck); break;
                case 'l':
                    if (deck.loop) engine.exitLoop(deck);
                    else engine.beatLoop(deck, 4);
                    break;
                case 'r':
                    if (recorder.active.value) recorder.stop();
                    else void recorder.start();
                    break;
                case 'arrowleft':
                case 'arrowright':
                    engine.crossfader.value = clamp(engine.crossfader.value + (key === 'arrowleft' ? -0.05 : 0.05), -1, 1);
                    engine.mixMaster();
                    break;
                case '0':
                    engine.crossfader.value = 0;
                    engine.mixMaster();
                    break;
                default: return;
            }
        }
        event.preventDefault();
    }

    function keyup(event) {
        if (event.code === nudgeCode) resetNudge();
    }

    function cancelNudge() {
        nudging = null;
        for (const deck of engine.decks) engine.nudge(deck, 0, true);
    }

    function onVisibilityChange() {
        if (document.hidden) cancelNudge();
    }
    window.addEventListener('keydown', keydown);
    window.addEventListener('keyup', keyup);
    window.addEventListener('blur', cancelNudge);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
        cancelNudge();
        window.removeEventListener('keydown', keydown);
        window.removeEventListener('keyup', keyup);
        window.removeEventListener('blur', cancelNudge);
        document.removeEventListener('visibilitychange', onVisibilityChange);
    };
}
