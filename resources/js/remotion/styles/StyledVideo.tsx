import type { ComponentType } from 'react';
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from 'remotion';
import { brollAt, BrollLayer } from '../BrollLayer';
import type { Beat, CaptionItem, CaptionsTrack, StyleId, VideoClip, VideoStyle, VideoTimeline } from '../timeline';
import { Checklist, CountUp, fitFontSize, MarkedText, Pop, SANS, textOn, useBeatMotion, useStyleFont } from './graphics';

const INK = '#1B1713';

/*
 * The style layers live above the clip track and run on the video's own clock, so a
 * cut in the middle of a beat never restarts its animation.
 */
export function StyledVideo({
    timeline,
    videoStyle,
    fontBaseUrl,
    Track,
}: {
    timeline: VideoTimeline;
    videoStyle: VideoStyle;
    fontBaseUrl?: string;
    Track: ComponentType<{ clips: VideoClip[]; matte?: boolean }>;
}) {
    const ready = useStyleFont(fontBaseUrl);
    const time = useCurrentFrame() / useVideoConfig().fps;
    const { width, height } = useVideoConfig();
    const { clips, captions } = timeline;
    const { id, accent } = videoStyle;
    const beat = ready ? (timeline.beats ?? []).find((item) => time >= item.start && time < item.end) : undefined;
    const caption = captions?.enabled
        ? captions.items.find((item) => time >= item.start && time < item.end)
        : undefined;
    const giantWord = id === 'backdrop' && beat?.type === 'word' ? beat : undefined;

    if (id === 'paper') {
        const card = { width: width * 0.8, height: height * 0.46 };

        return (
            <AbsoluteFill style={{ backgroundColor: '#F4EADB', fontFamily: SANS, color: INK }}>
                <Grain />
                <div
                    style={{
                        position: 'absolute',
                        top: height * 0.12,
                        height: height * 0.225,
                        left: width * 0.085,
                        right: width * 0.085,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        textAlign: 'center',
                    }}
                >
                    {beat ? (
                        <BeatGraphic key={beat.id} beat={beat} accent={accent} styleId={id} />
                    ) : (
                        caption && <PaperCaption item={caption} />
                    )}
                </div>
                <div
                    style={{
                        position: 'absolute',
                        top: height * 0.36,
                        left: (width - card.width) / 2,
                        ...card,
                        boxSizing: 'border-box',
                        border: `${width * 0.016}px solid #fff`,
                        boxShadow: '0 30px 60px rgba(60,40,20,0.28), 0 6px 14px rgba(60,40,20,0.18)',
                        transform: 'rotate(-1.6deg)',
                        overflow: 'hidden',
                    }}
                >
                    {/* The track keeps the video's own size and is scaled to cover the card, face up. */}
                    <div
                        style={{
                            position: 'absolute',
                            width,
                            height,
                            left: 0,
                            // A selfie has the face a little above the middle of the frame.
                            top: Math.min(0, card.height / 2 - height * 0.44 * (card.width / width)),
                            transformOrigin: 'top left',
                            transform: `scale(${card.width / width})`,
                        }}
                    >
                        <Track clips={clips} />
                        <BrollLayer inserts={timeline.broll} />
                    </div>
                </div>
                {beat && captions && caption && (
                    <StyledCaption captions={captions} item={caption} accent={accent} styleId={id} />
                )}
            </AbsoluteFill>
        );
    }

    return (
        <AbsoluteFill style={{ fontFamily: SANS, color: '#fff' }}>
            <Track clips={clips} />
            <BrollLayer inserts={timeline.broll} />
            {id === 'backdrop' && <WordDim beat={giantWord} />}
            {giantWord && <GiantWord key={giantWord.id} beat={giantWord} accent={accent} />}
            {/* Over a b-roll shot there is no speaker to stand in front of the word. */}
            {giantWord && !brollAt(timeline.broll, time) && <Track clips={clips} matte />}
            {giantWord && <GiantWord key={`${giantWord.id}-veil`} beat={giantWord} accent={accent} veil />}
            <AbsoluteFill
                style={{ background: 'linear-gradient(to bottom, rgba(0,0,0,0) 48%, rgba(0,0,0,0.5) 100%)' }}
            />
            {beat && !giantWord && (
                <div
                    style={{
                        position: 'absolute',
                        left: width * 0.085,
                        right: width * 0.085,
                        // Above the head: lower down it would cover the mouth of whoever is talking.
                        top: height * 0.115,
                        display: 'flex',
                        justifyContent: 'center',
                    }}
                >
                    <BeatGraphic key={beat.id} beat={beat} accent={accent} styleId={id} />
                </div>
            )}
            {captions && caption && (
                <StyledCaption captions={captions} item={caption} accent={accent} styleId={id} />
            )}
        </AbsoluteFill>
    );
}

function Grain() {
    return (
        <svg width="100%" height="100%" style={{ position: 'absolute', opacity: 0.16, mixBlendMode: 'multiply' }}>
            <filter id="paper-grain">
                <feTurbulence type="fractalNoise" baseFrequency="0.7" numOctaves="2" seed="4" />
                <feColorMatrix type="saturate" values="0" />
            </filter>
            <rect width="100%" height="100%" filter="url(#paper-grain)" />
        </svg>
    );
}

/** The room gets darker behind a giant word; the cut-out speaker on top stays lit. */
function WordDim({ beat }: { beat?: Beat }) {
    const { fps } = useVideoConfig();
    const time = useCurrentFrame() / fps;
    const opacity = beat
        ? interpolate(time, [beat.start, beat.start + 0.15, beat.end - 0.2, beat.end], [0, 0.5, 0.5, 0], {
              extrapolateLeft: 'clamp',
              extrapolateRight: 'clamp',
          })
        : 0;

    return <AbsoluteFill style={{ backgroundColor: '#05060a', opacity }} />;
}

/** Solid behind the speaker; `veil` repeats it faintly in front, so a close-up face never hides the word. */
function GiantWord({ beat, accent, veil = false }: { beat: Beat; accent: string; veil?: boolean }) {
    const { width, height } = useVideoConfig();
    const motion = useBeatMotion(beat);
    const words = beat.text.trim().toUpperCase().split(/\s+/);
    const size = Math.min(...words.map((word) => fitFontSize(word, width * 0.86, 120, height * 0.24, -0.045)));

    return (
        <div
            style={{
                position: 'absolute',
                top: height * 0.1,
                left: 0,
                right: 0,
                textAlign: 'center',
                color: accent,
                fontWeight: 900,
                fontSize: size,
                lineHeight: 0.88,
                letterSpacing: '-0.045em',
                opacity: Math.min(1, motion.enter * 2) * motion.exit * (veil ? 0.2 : 1),
                transform: `scale(${1.3 - motion.enter * 0.3})`,
            }}
        >
            {words.map((word, index) => (
                <div key={index}>{word}</div>
            ))}
        </div>
    );
}

function BeatGraphic({ beat, accent, styleId }: { beat: Beat; accent: string; styleId: StyleId }) {
    const { width } = useVideoConfig();
    const motion = useBeatMotion(beat);
    const paper = styleId === 'paper';
    const big = { fontSize: width * 0.088, fontWeight: 900, lineHeight: 1.04, letterSpacing: '-0.035em' };
    const panel = {
        padding: `${width * 0.042}px ${width * 0.055}px`,
        borderRadius: width * 0.045,
        background: 'linear-gradient(145deg, rgba(38,42,56,0.94), rgba(16,18,27,0.94))',
        border: '2px solid rgba(255,255,255,0.18)',
        boxShadow: '0 28px 60px rgba(0,0,0,0.42)',
        boxSizing: 'border-box' as const,
        maxWidth: '100%',
    };

    if (beat.type === 'number') {
        return (
            <Pop motion={motion} style={{ ...(paper ? {} : panel), textAlign: 'center' }}>
                <div
                    style={{
                        ...big,
                        fontSize: fitFontSize(beat.value ?? '', width * 0.68, 60, width * 0.2, -0.035),
                        fontVariantNumeric: 'tabular-nums',
                        color: accent,
                        whiteSpace: 'nowrap',
                    }}
                >
                    <CountUp value={beat.value ?? ''} motion={motion} />
                </div>
                <div style={{ fontSize: width * 0.044, fontWeight: 700, lineHeight: 1.2, marginTop: width * 0.012 }}>
                    {beat.text}
                </div>
            </Pop>
        );
    }

    if (beat.type === 'checklist') {
        return (
            <Pop motion={motion} style={{ ...(paper ? {} : panel), textAlign: 'left', minWidth: width * 0.6 }}>
                {beat.text !== '' && (
                    <div style={{ ...big, fontSize: width * 0.056, letterSpacing: '-0.02em', marginBottom: width * 0.03 }}>
                        {beat.text}
                    </div>
                )}
                <Checklist items={(beat.items ?? []).filter((item) => item.trim() !== '')} motion={motion} accent={accent} size={width * 0.044} />
            </Pop>
        );
    }

    if (beat.type === 'mark') {
        return (
            <Pop motion={motion} style={{ textAlign: 'center' }}>
                <MarkedText
                    text={beat.text}
                    motion={motion}
                    accent={accent}
                    style={{ ...big, textShadow: paper ? undefined : '0 6px 28px rgba(0,0,0,0.65)' }}
                />
            </Pop>
        );
    }

    if (paper) {
        return (
            <Pop motion={motion} style={{ ...big, color: beat.type === 'word' ? accent : INK }}>
                {beat.text}
            </Pop>
        );
    }

    if (beat.type === 'word') {
        return (
            <Pop
                motion={motion}
                style={{
                    ...big,
                    background: accent,
                    color: textOn(accent),
                    padding: `${width * 0.02}px ${width * 0.045}px`,
                    borderRadius: width * 0.03,
                }}
            >
                {beat.text}
            </Pop>
        );
    }

    return (
        <Pop motion={motion} style={{ ...panel, display: 'flex', alignItems: 'center', gap: width * 0.035 }}>
            <div
                style={{
                    flex: 'none',
                    width: width * 0.014,
                    alignSelf: 'stretch',
                    borderRadius: 99,
                    background: accent,
                    transform: `scaleY(${Math.min(1, motion.enter)})`,
                }}
            />
            <div style={{ fontSize: width * 0.058, fontWeight: 800, lineHeight: 1.15, letterSpacing: '-0.02em' }}>
                {beat.text}
            </div>
        </Pop>
    );
}

/** Between beats the paper style sets what is being said in big type. */
function PaperCaption({ item }: { item: CaptionItem }) {
    const { width, fps } = useVideoConfig();
    const time = useCurrentFrame() / fps;

    return (
        <div style={{ fontSize: width * 0.078, fontWeight: 900, lineHeight: 1.08, letterSpacing: '-0.03em' }}>
            {item.words.map((word, index) => (
                <span key={index} style={{ opacity: time >= word.start ? 1 : 0.16 }}>
                    {word.text}{' '}
                </span>
            ))}
        </div>
    );
}

function StyledCaption({
    captions,
    item,
    accent,
    styleId,
}: {
    captions: CaptionsTrack;
    item: CaptionItem;
    accent: string;
    styleId: StyleId;
}) {
    const { width, height, fps } = useVideoConfig();
    const time = useCurrentFrame() / fps;
    const bold = captions.style === 'bold';
    const paper = styleId === 'paper';
    const place = paper || captions.position === 'bottom'
        ? { bottom: height * (paper ? 0.105 : 0.2) }
        : captions.position === 'top'
          ? { top: height * 0.12 }
          : { top: height * 0.56 };

    return (
        <div
            style={{
                position: 'absolute',
                left: width * 0.085,
                right: width * 0.085,
                ...place,
                textAlign: 'center',
                fontSize: width * (bold ? 0.064 : 0.052),
                fontWeight: bold ? 900 : 700,
                lineHeight: 1.18,
                letterSpacing: '-0.015em',
                textTransform: bold ? 'uppercase' : 'none',
                textShadow: paper ? undefined : '0 3px 14px rgba(0,0,0,0.75), 0 0 3px rgba(0,0,0,0.6)',
            }}
        >
            {item.words.map((word, index) => {
                const pop = spring({
                    frame: Math.round((time - word.start) * fps),
                    fps,
                    config: { damping: 14, stiffness: 260, mass: 0.5 },
                });
                const lit = word.highlight || (time >= word.start && time < word.end);

                return (
                    <span
                        key={index}
                        style={{
                            display: 'inline-block',
                            marginRight: '0.26em',
                            color: lit ? accent : undefined,
                            opacity: time >= word.start ? 1 : bold ? 0 : 0.55,
                            transform: bold ? `scale(${0.75 + pop * 0.25})` : undefined,
                        }}
                    >
                        {word.text}
                    </span>
                );
            })}
        </div>
    );
}
