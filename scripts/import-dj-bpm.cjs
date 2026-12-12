// Import the catalog tempo snapshot from the Music AI project's data/metadata.json.
const { readFileSync, writeFileSync } = require('node:fs');
const { resolve } = require('node:path');

const source = process.argv[2];
if (!source) throw new Error('Usage: node scripts/import-dj-bpm.cjs <GPGC Music AI metadata.json>');

const bucket = 'https://storage.googleapis.com/gpgc-api-bucket/';
const tracks = JSON.parse(readFileSync(source, 'utf8'));
const byId = Object.fromEntries(tracks.filter(track =>
    Number.isInteger(track.id) && typeof track.url === 'string' && Number.isFinite(track.bpm) && track.bpm > 0
).map(track => [track.id, [track.bpm, track.url.startsWith(bucket) ? track.url.slice(bucket.length) : track.url]]));

if (!Object.keys(byId).length) throw new Error('The index contains no valid track tempos.');
const records = Object.entries(byId).map(([id, value]) => `  ${JSON.stringify(id)}: ${JSON.stringify(value)}`);
writeFileSync(resolve(__dirname, '../src/dj/catalog-bpm.json'), `{\n${records.join(',\n')}\n}\n`);
