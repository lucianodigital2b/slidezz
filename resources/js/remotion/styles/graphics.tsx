import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import { continueRender, delayRender, Easing, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import type { Beat } from '../timeline';

export const SANS = "'SlidezzSans', 'Inter', 'Helvetica Neue', Arial, sans-serif";

const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const;

/** One load per page, shared by every frame. */
let fontReady: Promise<void> | null = null;

function loadFont(fontBaseUrl: string): Promise<void> {
    fontReady ??= new FontFace('SlidezzSans', `url(${fontBaseUrl.replace(/\/$/, '')}/Inter.woff2) format('woff2')`, {
        weight: '500 900',
    })
        .load()
        .then((font) => {
            document.fonts.add(font);
        })
        .catch((error: unknown) => {
            console.error('Failed to load the style font:', error);
        });

    return fontReady;
}

/** Holds the render until the font is in, so text is never measured or drawn with a fallback. */
export function useStyleFont(fontBaseUrl?: string): boolean {
    const [handle] = useState(() => delayRender('style-font'));
    const [ready, setReady] = useState(false);

    useEffect(() => {
        (fontBaseUrl ? loadFont(fontBaseUrl) : Promise.resolve()).then(() => {
            setReady(true);
            continueRender(handle);
        });
    }, [fontBaseUrl, handle]);

    return ready;
}

/** Largest font size, between min and max, that keeps the text on one line of `maxWidth`. */
export function fitFontSize(text: string, maxWidth: number, min: number, max: number, spacingEm = 0): number {
    const context = document.createElement('canvas').getContext('2d');

    if (!context || text === '') {
        return max;
    }

    context.font = `900 100px ${SANS}`;
    const widthAt100 = context.measureText(text).width + text.length * spacingEm * 100;

    return Math.max(min, Math.min(max, (maxWidth / widthAt100) * 100));
}

export function textOn(accent: string): string {
    const channel = (at: number) => parseInt(accent.slice(at, at + 2), 16) || 0;

    return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5) > 140 ? '#111' : '#fff';
}

export interface BeatMotion {
    /** 0 to 1 spring as the beat lands, may overshoot slightly. */
    enter: number;
    /** 1 until the last frames, then 0. */
    exit: number;
    /** Frames since the beat started. */
    frame: number;
    frames: number;
}

export function useBeatMotion(beat: Beat): BeatMotion {
    const { fps } = useVideoConfig();
    const start = Math.round(beat.start * fps);
    const frame = useCurrentFrame() - start;
    const frames = Math.max(1, Math.round(beat.end * fps) - start);

    return {
        frame,
        frames,
        enter: spring({ frame, fps, config: { damping: 16, stiffness: 220, mass: 0.7 } }),
        exit: interpolate(frame, [frames - 6, frames], [1, 0], clamp),
    };
}

/** "R$ 5.000" halfway through is "R$ 2.500": keeps prefix, suffix, separators and decimals. */
export function countUp(value: string, progress: number): string {
    const match = value.match(/\d[\d.,]*/);

    if (!match || progress >= 1) {
        return value;
    }

    const raw = match[0].replace(/[.,]+$/, '');
    const decimals = raw.match(/[.,](\d{1,2})$/)?.[1].length ?? 0;
    const digits = Number(raw.replace(/\D/g, '')) * Math.max(0, progress);
    const locale = decimals > 0 ? (/,\d{1,2}$/.test(raw) ? 'pt-BR' : 'en-US') : raw.includes('.') ? 'pt-BR' : 'en-US';
    const text = new Intl.NumberFormat(locale, {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
        useGrouping: /[.,]\d{3}/.test(raw),
    }).format(digits / 10 ** decimals);

    return value.replace(raw, text);
}

export function CountUp({ value, motion }: { value: string; motion: BeatMotion }) {
    const length = Math.min(24, motion.frames * 0.5);

    return countUp(value, interpolate(motion.frame, [0, length], [0, 1], { ...clamp, easing: Easing.out(Easing.cubic) }));
}

/** Items land one by one in the first 70% of the beat, each with a tick that draws itself. */
export function Checklist({
    items,
    motion,
    accent,
    size,
}: {
    items: string[];
    motion: BeatMotion;
    accent: string;
    size: number;
}) {
    const step = (motion.frames * 0.7) / Math.max(1, items.length);

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: size * 0.45 }}>
            {items.map((item, index) => {
                const progress = interpolate(motion.frame, [index * step + 3, index * step + 11], [0, 1], {
                    ...clamp,
                    easing: Easing.out(Easing.cubic),
                });

                return (
                    <div
                        key={`${index}-${item}`}
                        style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: size * 0.45,
                            opacity: progress,
                            transform: `translateX(${(1 - progress) * -size * 0.6}px)`,
                        }}
                    >
                        <svg width={size * 1.15} height={size * 1.15} viewBox="0 0 24 24" style={{ flex: 'none' }}>
                            <circle cx="12" cy="12" r="12" fill={accent} />
                            <path
                                d="M6.5 12.5l3.6 3.6 7.4-8"
                                fill="none"
                                stroke={textOn(accent)}
                                strokeWidth="2.8"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                                pathLength={1}
                                strokeDasharray={1}
                                strokeDashoffset={1 - progress}
                            />
                        </svg>
                        <span style={{ fontSize: size, fontWeight: 700, lineHeight: 1.15 }}>{item}</span>
                    </div>
                );
            })}
        </div>
    );
}

/** A marker line that draws itself under the text. */
export function MarkedText({
    text,
    motion,
    accent,
    style,
}: {
    text: string;
    motion: BeatMotion;
    accent: string;
    style: CSSProperties;
}) {
    const drawn = interpolate(motion.frame, [6, 18], [0, 1], { ...clamp, easing: Easing.inOut(Easing.cubic) });

    return (
        <div style={{ ...style, position: 'relative', display: 'inline-block', paddingBottom: '0.22em' }}>
            {text}
            <svg
                viewBox="0 0 300 24"
                preserveAspectRatio="none"
                style={{ position: 'absolute', left: '-2%', bottom: '-0.12em', width: '104%', height: '0.32em', overflow: 'visible' }}
            >
                <path
                    d="M4 15 C 60 4, 120 20, 178 10 S 270 6, 296 13"
                    fill="none"
                    stroke={accent}
                    strokeWidth={9}
                    strokeLinecap="round"
                    pathLength={1}
                    strokeDasharray={1}
                    strokeDashoffset={1 - drawn}
                    opacity={drawn > 0 ? 1 : 0}
                />
            </svg>
        </div>
    );
}

/** Spring in from below, quick fade out. */
export function Pop({ motion, children, style }: { motion: BeatMotion; children: ReactNode; style?: CSSProperties }) {
    return (
        <div
            style={{
                ...style,
                opacity: Math.min(1, motion.enter * 1.6) * motion.exit,
                transform: `translateY(${(1 - motion.enter) * 70}px) scale(${0.88 + motion.enter * 0.12})`,
            }}
        >
            {children}
        </div>
    );
}
