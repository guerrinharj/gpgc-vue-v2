
const esbuild = require('esbuild');
const fs = require('fs');
const path = require('path');

async function build() {
    const root = process.cwd();
    const output = path.join(root, 'public', 'demucs');

    fs.mkdirSync(output, { recursive: true });

    await esbuild.build({
        entryPoints: [
            path.join(root, 'src', 'workers', 'demucs.worker.js'),
        ],
        outfile: path.join(output, 'worker.js'),
        bundle: true,
        minify: true,
        platform: 'browser',
        format: 'iife',
        target: 'es2020',
        alias: {
            'onnxruntime-node': 'onnxruntime-web',
        },
        define: {
            'process.env.NODE_ENV': '"production"',
        },
    });

    const modelSource = path.join(
        root,
        'node_modules',
        'demucs',
        'htdemucs.onnx'
    );

    fs.copyFileSync(
        modelSource,
        path.join(output, 'htdemucs.onnx')
    );

    const runtimeDir = path.join(
        root,
        'node_modules',
        'onnxruntime-web',
        'dist'
    );

    // Only ship the runtime variants referenced by the bundled ONNX loader.
    const worker = fs.readFileSync(path.join(output, 'worker.js'), 'utf8');
    const files = fs.readdirSync(runtimeDir).filter(file =>
        /^ort-wasm[\w.-]+\.(wasm|mjs)$/.test(file)
    );
    const required = files.filter(file => worker.includes(file));
    if (!required.some(file => file.endsWith('.wasm')) ||
        !required.some(file => file.endsWith('.mjs'))) {
        throw new Error('Cannot identify ONNX runtime assets in Demucs worker');
    }

    for (const file of files) {
        const target = path.join(output, file);
        if (required.includes(file)) {
            fs.copyFileSync(path.join(runtimeDir, file), target);
        } else if (fs.existsSync(target)) {
            // Remove generated copies left by earlier local builds.
            fs.unlinkSync(target);
        }
    }

    console.log('Demucs browser assets built successfully.');
}

build().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
