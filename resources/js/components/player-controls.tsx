import type { PlayerRef } from '@remotion/player';
import { Pause, Play } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';

function clock(seconds: number): string {
    return `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
}

/** Play, pause and seek outside the player, so nothing covers the video inside the phone. */
export function PlayerControls({ playerRef, durationInFrames, fps }: {
    playerRef: RefObject<PlayerRef | null>;
    durationInFrames: number;
    fps: number;
}) {
    const { t } = useTranslation();
    const [frame, setFrame] = useState(0);
    const [playing, setPlaying] = useState(false);

    useEffect(() => {
        const player = playerRef.current;

        if (!player) {
            return;
        }

        const onFrame = (event: { detail: { frame: number } }) => setFrame(event.detail.frame);
        const onPlay = () => setPlaying(true);
        const onPause = () => setPlaying(false);

        player.addEventListener('frameupdate', onFrame);
        player.addEventListener('play', onPlay);
        player.addEventListener('pause', onPause);
        player.addEventListener('ended', onPause);

        return () => {
            player.removeEventListener('frameupdate', onFrame);
            player.removeEventListener('play', onPlay);
            player.removeEventListener('pause', onPause);
            player.removeEventListener('ended', onPause);
        };
    }, [playerRef]);

    return (
        <div className="mx-auto flex w-full max-w-sm shrink-0 items-center gap-3 px-4 pb-3 text-xs text-gray-500">
            <button
                type="button"
                onClick={(event) => playerRef.current?.toggle(event)}
                aria-label={t(playing ? 'videoEditor.pause' : 'videoEditor.play')}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1A2023] text-white hover:bg-[#2A3438]"
            >
                {playing ? <Pause className="h-4 w-4" fill="currentColor" /> : <Play className="h-4 w-4" fill="currentColor" />}
            </button>
            <input
                type="range"
                min={0}
                max={Math.max(1, durationInFrames - 1)}
                value={Math.min(frame, durationInFrames - 1)}
                onChange={(event) => playerRef.current?.seekTo(Number(event.target.value))}
                aria-label={t('videoEditor.seek')}
                className="min-w-0 flex-1 accent-[#1A2023]"
            />
            <span className="shrink-0 tabular-nums">{clock(frame / fps)} / {clock(durationInFrames / fps)}</span>
        </div>
    );
}
