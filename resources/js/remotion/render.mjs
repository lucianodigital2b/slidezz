/**
 * Server-side MP4 render for a Slidezz video, driven by App\Services\Rendering\VideoRenderer.
 * Supports multiple compositions through the REMOTION_COMPOSITION env var.
 *
 *   node render.mjs --bundle <outDir>                      Prebuild the composition bundle (deploys).
 *   node render.mjs <props.json> <output.mp4> [bundleDir]  Render. Bundles on the fly without a bundleDir.
 *   node render.mjs --stills <props.json> <outDir> <framesCsv> [bundleDir]
 *     Render still frames listed in CSV as still-0.jpg, still-1.jpg...
 *
 * Progress is written to stdout as `progress:<0-100>` lines.
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { bundle } from '@remotion/bundler';
import {
    openBrowser,
    renderMedia,
    renderStill,
    selectComposition,
} from '@remotion/renderer';

const COMPOSITION_ID = process.env.REMOTION_COMPOSITION || 'SlidezzVideo';
const entryPoint = join(dirname(fileURLToPath(import.meta.url)), 'index.ts');
const args = process.argv.slice(2);

async function prebuild(outDir) {
    await bundle({ entryPoint, outDir: resolve(outDir) });
    console.log(`bundled:${resolve(outDir)}`);
}

async function getServeUrl(bundleDir) {
    if (bundleDir && existsSync(join(bundleDir, 'index.html'))) {
        return resolve(bundleDir);
    }

    return bundle({ entryPoint });
}

async function selectComp(serveUrl, inputProps) {
    return selectComposition({ serveUrl, id: COMPOSITION_ID, inputProps });
}

async function renderVideo(propsPath, outputPath, bundleDir) {
    const inputProps = JSON.parse(readFileSync(propsPath, 'utf8'));
    const serveUrl = await getServeUrl(bundleDir);
    const composition = await selectComp(serveUrl, inputProps);
    let lastReported = -1;

    await renderMedia({
        composition,
        serveUrl,
        inputProps,
        codec: 'h264',
        outputLocation: resolve(outputPath),
        concurrency: process.env.REMOTION_CONCURRENCY
            ? Number(process.env.REMOTION_CONCURRENCY)
            : null,
        // Clip media lives on the media disk (R2/CDN), a different origin than the bundle.
        chromiumOptions: { disableWebSecurity: true },
        onProgress: ({ progress }) => {
            const percent = Math.floor(progress * 100);

            if (percent !== lastReported) {
                lastReported = percent;
                console.log(`progress:${percent}`);
            }
        },
    });
}

async function renderStills(propsPath, outDir, framesCsv, bundleDir) {
    const inputProps = JSON.parse(readFileSync(propsPath, 'utf8'));
    const serveUrl = await getServeUrl(bundleDir);
    const composition = await selectComp(serveUrl, inputProps);

    const frames = framesCsv
        .split(',')
        .map((frame) => parseInt(frame.trim(), 10))
        .filter((frame) => !Number.isNaN(frame));

    mkdirSync(resolve(outDir), { recursive: true });

    const browser = await openBrowser('chrome', {
        chromiumOptions: { disableWebSecurity: true },
    });

    try {
        for (let i = 0; i < frames.length; i++) {
            const output = join(resolve(outDir), `still-${i}.jpg`);
            await renderStill({
                composition,
                serveUrl,
                output,
                inputProps,
                frame: frames[i],
                imageFormat: 'jpeg',
                jpegQuality: 80,
                scale: 0.5,
                puppeteerInstance: browser,
                chromiumOptions: { disableWebSecurity: true },
            });
            console.log(
                `progress:${Math.floor(((i + 1) / frames.length) * 100)}`,
            );
        }
    } finally {
        await browser.close({ silent: true });
    }
}

try {
    if (args[0] === '--bundle') {
        await prebuild(args[1]);
    } else if (args[0] === '--stills' && args.length >= 4) {
        await renderStills(args[1], args[2], args[3], args[4]);
    } else if (args.length >= 2) {
        await renderVideo(args[0], args[1], args[2]);
    } else {
        throw new Error(
            'Usage: node render.mjs <props.json> <output.mp4> [bundleDir] | --bundle <outDir> | --stills <props.json> <outDir> <framesCsv> [bundleDir]',
        );
    }
} catch (error) {
    console.error(error instanceof Error ? error.stack : error);
    process.exit(1);
}
