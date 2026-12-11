const version = 2;

function openCache() {
    return new Promise((resolve, reject) => {
        const request = indexedDB.open('gpgc-dj-analysis', 1);
        request.onupgradeneeded = () => request.result.createObjectStore('tracks');
        request.onsuccess = () => resolve(request.result);
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error('Analysis cache is busy.'));
    });
}

export async function useCachedAnalysis(track, buffer, signal) {
    const key = JSON.stringify([version, track.url, track.analysisHint, buffer.length, buffer.sampleRate]);
    let database;
    try {
        database = await openCache();
        const result = await new Promise((resolve, reject) => {
            const request = database.transaction('tracks').objectStore('tracks').get(key);
            request.onsuccess = () => resolve(request.result);
            request.onerror = () => reject(request.error);
        });
        if (result) return result;
    } catch {
        // Cache access is optional in private browsing.
    } finally {
        database?.close();
    }

    if (signal.aborted) throw new DOMException('Analysis cancelled.', 'AbortError');
    const result = await new Promise((resolve, reject) => {
        const worker = new Worker(new URL('./analysis.worker.js', import.meta.url));
        const cancel = () => finish(reject, new DOMException('Analysis cancelled.', 'AbortError'));
        function finish(callback, value) {
            signal.removeEventListener('abort', cancel);
            worker.terminate();
            callback(value);
        }
        signal.addEventListener('abort', cancel, { once: true });
        worker.onmessage = event => finish(resolve, event.data);
        worker.onerror = () => finish(reject, new Error('Beat analysis failed.'));
        try {
            const channels = Array.from({ length: Math.min(2, buffer.numberOfChannels) },
                (_, channel) => buffer.getChannelData(channel).slice());
            worker.postMessage({ channels, sampleRate: buffer.sampleRate, bpm: track.analysisHint },
                channels.map(channel => channel.buffer));
        } catch (error) {
            finish(reject, error);
        }
    });
    void openCache().then(db => {
        try {
            db.transaction('tracks', 'readwrite').objectStore('tracks').put(result, key);
        } finally {
            db.close();
        }
    }).catch(() => {});
    return result;
}
