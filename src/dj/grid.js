export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
export const modulo = (value, size) => ((value % size) + size) % size;

export function timeAt(grid, beat) {
    const index = clamp(Math.floor(beat), 0, grid.length - 2);
    return grid[index] + (beat - index) * (grid[index + 1] - grid[index]);
}

export function beatAt(grid, time) {
    let low = 0;
    let high = grid.length - 1;
    while (high - low > 1) {
        const middle = (low + high) >> 1;
        if (grid[middle] <= time) low = middle;
        else high = middle;
    }
    return low + (time - grid[low]) / (grid[high] - grid[low]);
}

const bpmBlockBeats = 32 * 4;

export function sectionBpm(grid, beat, downbeat) {
    const lastBeat = grid.length - 1;
    const origin = Math.min(downbeat, lastBeat - 1);
    const block = clamp(
        Math.floor((beat - origin) / bpmBlockBeats),
        0,
        Math.floor((lastBeat - 1 - origin) / bpmBlockBeats)
    );
    const first = origin + block * bpmBlockBeats;
    const last = Math.min(first + bpmBlockBeats, lastBeat);
    return 60 * (last - first) / (grid[last] - grid[first]);
}
