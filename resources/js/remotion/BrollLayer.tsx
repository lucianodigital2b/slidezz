import { AbsoluteFill, interpolate, OffthreadVideo, Sequence, useCurrentFrame } from 'remotion';
import { secondsToFrames, VIDEO_FPS } from './timeline';
import type { BrollInsert } from './timeline';

/** The b-roll on screen at `time`, if any. */
export function brollAt(inserts: BrollInsert[] | undefined, time: number): BrollInsert | undefined {
    return (inserts ?? []).find((insert) => time >= insert.start && time < insert.end);
}

function BrollShot({ insert, frames }: { insert: BrollInsert; frames: number }) {
    // A slow push-in keeps a still shot alive; hard cuts in and out, like an editor would do.
    const scale = interpolate(useCurrentFrame(), [0, frames], [1, 1.05]);

    return (
        <AbsoluteFill style={{ backgroundColor: '#000', overflow: 'hidden' }}>
            <OffthreadVideo
                src={insert.src}
                muted
                trimBefore={Math.round(insert.trimStart * VIDEO_FPS) || undefined}
                style={{ width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${scale})` }}
            />
        </AbsoluteFill>
    );
}

export function BrollLayer({ inserts = [] }: { inserts?: BrollInsert[] }) {
    return inserts.map((insert) => {
        const frames = secondsToFrames(insert.end - insert.start);

        return (
            <Sequence key={insert.id} from={Math.round(insert.start * VIDEO_FPS)} durationInFrames={frames} premountFor={VIDEO_FPS}>
                <BrollShot insert={insert} frames={frames} />
            </Sequence>
        );
    });
}
