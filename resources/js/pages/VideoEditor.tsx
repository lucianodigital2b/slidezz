import { Head, Link } from '@inertiajs/react';
import { Player } from '@remotion/player';
import type { PlayerRef } from '@remotion/player';
import {
    ArrowLeft, ChevronLeft, ChevronRight, Download, Film, Image as ImageIcon, Loader2, Music, Plus, Trash2, UploadCloud, X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { BrollPanel } from '@/components/broll/broll-panel';
import { PhoneFrame } from '@/components/phone-frame';
import { PlayerControls } from '@/components/player-controls';
import { requestTikTokDraft, SendToTikTokButton } from '@/components/send-to-tiktok-button';
import type { TikTokAccount } from '@/components/send-to-tiktok-button';
import VideoTemplatePicker from '@/components/video-template-picker';
import type { TemplateItem } from '@/components/video-template-picker';
import { csrfHeaders } from '@/lib/csrf';
import { SlidezzVideo } from '@/remotion/SlidezzVideo';
import {
    BEAT_TYPES, CLIP_TRANSITIONS, DEFAULT_ACCENTS, makeBeat, makeClip, MAX_CLIP_SECONDS, MIN_CLIP_SECONDS,
    STYLE_IDS, timelineFrames, VIDEO_FORMATS, VIDEO_FPS,
} from '@/remotion/timeline';
import type {
    Beat, BeatType, BrollInsert, CaptionItem, CaptionsTrack, StyleId, TextPosition, VideoClip, VideoFormat, VideoStyle,
    VideoTimeline,
} from '@/remotion/timeline';
import type { BrollClipItem } from '@/types/broll';

type RenderStatus = 'draft' | 'rendering' | 'ready' | 'failed';

interface VideoProjectProps {
    id: number;
    title: string;
    format: VideoFormat;
    timeline: VideoTimeline;
    status: RenderStatus;
    render_progress: number;
    video_url: string | null;
    render_error: string | null;
    auto_edit_status: string | null;
    auto_edit_error: string | null;
}

interface RenderState {
    status: RenderStatus;
    progress: number;
    videoUrl: string | null;
    error: string | null;
}

interface AutoEditState {
    status: string | null;
    error: string | null;
}

const PHONE_PREVIEWS = ['none', 'phone', 'reels', 'tiktok'] as const;

type PhonePreview = (typeof PHONE_PREVIEWS)[number];

const PHONE_PREVIEW_KEY = 'slidezz-phone-preview';

function savedPhonePreview(): PhonePreview {
    const saved = localStorage.getItem(PHONE_PREVIEW_KEY) as PhonePreview | null;

    return saved && PHONE_PREVIEWS.includes(saved) ? saved : 'phone';
}

const TEXT_POSITIONS: TextPosition[] = ['top', 'center', 'bottom'];

async function requestJson<T>(url: string, init: RequestInit): Promise<T> {
    const response = await fetch(url, {
        ...init,
        headers: { ...csrfHeaders(), Accept: 'application/json', ...init.headers },
    });
    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        throw new Error(data?.message || `HTTP ${response.status}`);
    }

    return data as T;
}

/** Reads a local video's length before upload so the clip starts at its real duration. */
function videoDuration(file: File): Promise<number> {
    return new Promise((resolve) => {
        const video = document.createElement('video');
        const url = URL.createObjectURL(file);
        video.preload = 'metadata';
        video.onloadedmetadata = () => {
            URL.revokeObjectURL(url);
            resolve(Number.isFinite(video.duration) ? video.duration : 5);
        };
        video.onerror = () => {
            URL.revokeObjectURL(url);
            resolve(5);
        };
        video.src = url;
    });
}

function clampSeconds(value: number): number {
    return Math.min(MAX_CLIP_SECONDS, Math.max(MIN_CLIP_SECONDS, Math.round(value * 10) / 10));
}

export default function VideoEditor({ videoProject, tiktokAccounts, videoTemplates, broll }: {
    videoProject: VideoProjectProps;
    tiktokAccounts: TikTokAccount[];
    videoTemplates: TemplateItem[];
    broll: { clips: BrollClipItem[]; folderKeys: string[] } | null;
}) {
    const { t } = useTranslation();
    const [title, setTitle] = useState(videoProject.title);
    const [format, setFormat] = useState<VideoFormat>(videoProject.format);
    const [timeline, setTimeline] = useState<VideoTimeline>(videoProject.timeline);
    const [selectedId, setSelectedId] = useState<string | null>(videoProject.timeline.clips[0]?.id ?? null);
    const [templates, setTemplates] = useState<TemplateItem[]>(videoTemplates);
    const [templateName, setTemplateName] = useState('');
    const [phonePreview, setPhonePreview] = useState<PhonePreview>(savedPhonePreview);
    const [suggestingBroll, setSuggestingBroll] = useState(false);
    const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
    const [uploading, setUploading] = useState(0);
    const [render, setRender] = useState<RenderState>({
        status: videoProject.status,
        progress: videoProject.render_progress,
        videoUrl: videoProject.video_url,
        error: videoProject.render_error,
    });
    const [autoEdit, setAutoEdit] = useState<AutoEditState>({
        status: videoProject.auto_edit_status,
        error: videoProject.auto_edit_error,
    });
    const mediaInputRef = useRef<HTMLInputElement>(null);
    const musicInputRef = useRef<HTMLInputElement>(null);
    const playerRef = useRef<PlayerRef>(null);
    const isFirstRender = useRef(true);
    const pendingSave = useRef<Promise<void> | null>(null);

    const projectUrl = `/videos/${videoProject.id}`;
    const { w, h } = VIDEO_FORMATS[format];
    const durationInFrames = timelineFrames(timeline);
    const totalDuration = durationInFrames / VIDEO_FPS;
    const selectedIndex = timeline.clips.findIndex((clip) => clip.id === selectedId);
    const selectedClip = selectedIndex >= 0 ? timeline.clips[selectedIndex] : null;

    const captions: CaptionsTrack | null = useMemo(() => {
        if (!timeline.captions) {
            return null;
        }

        return timeline.captions;
    }, [timeline.captions]);

    function save(): Promise<void> {
        setSaveStatus('saving');
        const request = requestJson(projectUrl, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ title, format, timeline }),
        })
            .then(() => setSaveStatus('saved'))
            .catch((error: Error) => {
                setSaveStatus('error');
                toast.error(error.message);

                throw error;
            });
        pendingSave.current = request;

        return request;
    }

    // Autosave a moment after the last edit.
    useEffect(() => {
        if (isFirstRender.current) {
            isFirstRender.current = false;

            return;
        }

        setSaveStatus('saving');
        const timer = setTimeout(() => save().catch(() => undefined), 800);

        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [title, format, timeline]);

    // Follow a render that is running (also one already running when the page opened).
    useEffect(() => {
        if (render.status !== 'rendering') {
            return;
        }

        const timer = setInterval(async () => {
            try {
                const data = await requestJson<{
                    status: RenderStatus; render_progress: number; video_url: string | null; render_error: string | null;
                }>(`${projectUrl}/status`, { method: 'GET' });
                setRender({ status: data.status, progress: data.render_progress, videoUrl: data.video_url, error: data.render_error });

                if (data.status === 'failed') {
                    toast.error(t('videoEditor.renderFailed', { error: data.render_error ?? '' }));
                }
            } catch {
                // A dropped poll is retried on the next tick.
            }
        }, 2500);

        return () => clearInterval(timer);
    }, [render.status, projectUrl, t]);

    // Poll the auto-edit status while it is running.
    useEffect(() => {
        if (!autoEdit.status || ['pending', 'transcribing', 'planning', 'matting'].includes(autoEdit.status) === false) {
            return;
        }

        const timer = setInterval(async () => {
            try {
                const data = await requestJson<{
                    status: string; error: string | null; timeline: VideoTimeline | null;
                }>(`${projectUrl}/auto-edit/status`, { method: 'GET' });
                setAutoEdit({ status: data.status, error: data.error });

                if (data.status === 'done' && data.timeline) {
                    setTimeline(data.timeline);
                    setSelectedId(data.timeline.clips[0]?.id ?? null);
                    toast.success(t('autoEdit.done'));
                } else if (data.status === 'failed') {
                    toast.error(t('autoEdit.failed', { error: data.error ?? '' }));
                }
            } catch {
                // retry next tick
            }
        }, 3000);

        return () => clearInterval(timer);
    }, [autoEdit.status, projectUrl, t]);

    function updateClips(update: (clips: VideoClip[]) => VideoClip[]) {
        setTimeline((current) => ({ ...current, clips: update(current.clips) }));
    }

    function updateStyle(patch: Partial<VideoStyle>) {
        setTimeline((current) => current.style ? { ...current, style: { ...current.style, ...patch } } : current);
    }

    function updateBeats(update: (beats: Beat[]) => Beat[]) {
        setTimeline((current) => ({ ...current, beats: update(current.beats ?? []) }));
    }

    function patchBeat(index: number, patch: Partial<Beat>) {
        updateBeats((beats) => beats.map((beat, i) => (i === index ? { ...beat, ...patch } : beat)));
    }

    function addBeat() {
        const currentFrame = playerRef.current?.getCurrentFrame() ?? 0;
        const start = Math.round((currentFrame / VIDEO_FPS) * 10) / 10;
        const beat = makeBeat('word', start, '');
        updateBeats((beats) => [...beats, beat]);
    }

    function removeBeat(index: number) {
        updateBeats((beats) => beats.filter((_, i) => i !== index));
    }

    function clampBeatForDisplay(beat: Beat): Beat {
        return {
            ...beat,
            start: Math.min(beat.start, totalDuration),
            end: Math.min(beat.end, totalDuration),
        };
    }

    function seekToBeat(beat: Beat) {
        const clampedStart = Math.min(beat.start, totalDuration);
        playerRef.current?.seekTo(Math.floor(clampedStart * VIDEO_FPS));
    }

    function choosePhonePreview(value: PhonePreview) {
        setPhonePreview(value);
        localStorage.setItem(PHONE_PREVIEW_KEY, value);
    }

    async function suggestBroll() {
        setSuggestingBroll(true);

        try {
            // The plan is made from the saved timeline, so the last edits go first.
            await save();
            const data = await requestJson<{ broll: BrollInsert[] }>(`${projectUrl}/broll/suggest`, { method: 'POST' });

            setTimeline((current) => ({ ...current, broll: data.broll }));
        } catch (error) {
            toast.error(error instanceof Error ? error.message : String(error));
        } finally {
            setSuggestingBroll(false);
        }
    }

    function applyTemplate(ref: string | null) {
        if (!ref) {
            setTimeline((current) => ({ ...current, style: undefined }));

            return;
        }

        const template = templates.find((item) => item.ref === ref);

        if (template) {
            setTimeline((current) => ({
                ...current,
                style: { id: template.style, accent: template.accent },
                captions: current.captions
                    ? { ...current.captions, style: template.caption_style }
                    : current.captions,
            }));

            return;
        }

        if ((STYLE_IDS as readonly string[]).includes(ref)) {
            setTimeline((current) => ({
                ...current,
                style: { id: ref as StyleId, accent: DEFAULT_ACCENTS[ref as StyleId] },
            }));
        }
    }

    async function saveAsTemplate() {
        const name = templateName.trim();

        if (!name) {
            toast.error(t('videoEditor.templateNamePlaceholder'));

            return;
        }

        if (!timeline.style) {
            toast.error(t('videoEditor.templateSaveFailed'));

            return;
        }

        try {
            // The template is built from the saved timeline, so the last edits go first.
            await save();
            const created = await requestJson<TemplateItem>(`${projectUrl}/save-template`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name }),
            });
            setTemplates((current) => [...current, created]);
            setTemplateName('');
            toast.success(t('videoEditor.templateSaved'));
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t('videoEditor.templateSaveFailed'));
        }
    }

    function patchSelected(patch: Partial<VideoClip>) {
        updateClips((clips) => clips.map((clip) => (clip.id === selectedId ? { ...clip, ...patch } : clip)));
    }

    function moveClip(index: number, direction: -1 | 1) {
        updateClips((clips) => {
            const target = index + direction;

            if (target < 0 || target >= clips.length) {
                return clips;
            }

            const next = [...clips];
            [next[index], next[target]] = [next[target], next[index]];

            return next;
        });
    }

    function removeClip(id: string) {
        updateClips((clips) => clips.filter((clip) => clip.id !== id));
        setSelectedId((current) => (current === id ? null : current));
    }

    async function uploadMedia(file: File): Promise<{ type: 'image' | 'video' | 'audio'; url: string }> {
        const form = new FormData();
        form.append('file', file);

        return requestJson(`${projectUrl}/media`, { method: 'POST', body: form });
    }

    async function addMedia(files: FileList | null) {
        for (const file of Array.from(files ?? [])) {
            setUploading((count) => count + 1);

            try {
                const seconds = file.type.startsWith('video/') ? await videoDuration(file) : null;
                const media = await uploadMedia(file);

                if (media.type === 'audio') {
                    continue;
                }

                const clip = makeClip(media.type, media.url, seconds ? { duration: clampSeconds(seconds) } : {});
                updateClips((clips) => [...clips, clip]);
                setSelectedId(clip.id);
            } catch {
                toast.error(t('videoEditor.uploadFailed', { name: file.name }));
            } finally {
                setUploading((count) => count - 1);
            }
        }
    }

    async function addMusic(file: File | undefined) {
        if (!file) {
            return;
        }

        setUploading((count) => count + 1);

        try {
            const media = await uploadMedia(file);
            setTimeline((current) => ({ ...current, audio: { src: media.url, volume: current.audio?.volume ?? 0.8 } }));
        } catch {
            toast.error(t('videoEditor.uploadFailed', { name: file.name }));
        } finally {
            setUploading((count) => count - 1);
        }
    }

    async function exportVideo() {
        try {
            await (saveStatus === 'saved' && pendingSave.current ? pendingSave.current : save());
            const data = await requestJson<{ status: RenderStatus }>(`${projectUrl}/render`, { method: 'POST' });
            setRender({ status: data.status, progress: 0, videoUrl: null, error: null });
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t('videoEditor.renderFailed', { error: '' }));
        }
    }

    async function retryAutoEdit() {
        try {
            const data = await requestJson<{ status: string }>(`${projectUrl}/auto-edit/retry`, { method: 'POST' });
            setAutoEdit({ status: data.status, error: null });
        } catch (error) {
            toast.error(error instanceof Error ? error.message : t('autoEdit.retryFailed'));
        }
    }

    function updateCaptionItem(index: number, patch: Partial<CaptionItem>) {
        setTimeline((current) => {
            const captions = current.captions;

            if (!captions) {
                return current;
            }

            const items = captions.items.map((item, i) => (i === index ? { ...item, ...patch } : item));

            return { ...current, captions: { ...captions, items } };
        });
    }

    function updateCaptionText(index: number, text: string) {
        const item = timeline.captions?.items[index];

        if (!item) {
            return;
        }

        const words = text.trim().split(/\s+/).filter(Boolean);
        const duration = item.end - item.start;
        const wordDuration = words.length > 0 ? duration / words.length : 0;
        const now = item.start;

        const newWords = words.map((word, wordIndex) => ({
            text: word,
            start: now + wordIndex * wordDuration,
            end: now + (wordIndex + 1) * wordDuration,
            highlight: false,
        }));

        updateCaptionItem(index, {
            text,
            words: newWords,
        });
    }

    // A 4:5 post never fills a phone screen, so the frame is only for vertical videos.
    const framed = format === 'stories' && phonePreview !== 'none';
    const player = timeline.clips.length > 0 ? (
        <Player
            ref={playerRef}
            component={SlidezzVideo}
            inputProps={{ format, timeline, fontBaseUrl: `${window.location.origin}/fonts/breakdown` }}
            durationInFrames={durationInFrames}
            fps={VIDEO_FPS}
            compositionWidth={w}
            compositionHeight={h}
            style={{ width: '100%', height: '100%' }}
            controls={!framed}
            clickToPlay
            acknowledgeRemotionLicense
        />
    ) : (
        <div className="flex h-full items-center justify-center p-6 text-center text-sm text-gray-400">
            {t('videoEditor.emptyTimeline')}
        </div>
    );
    const fieldClass = 'w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none';
    const labelClass = 'mb-1 block text-xs font-medium text-gray-500';

    return (
        <div className="flex h-screen flex-col bg-gray-50 text-gray-900">
            <Head title={title || t('videos.untitled')} />

            {/* Top bar */}
            <header className="flex h-14 shrink-0 items-center gap-3 border-b border-gray-200 bg-white px-4">
                <Link href="/videos" className="flex items-center gap-1.5 rounded-lg px-2 py-1.5 text-sm text-gray-600 hover:bg-gray-100">
                    <ArrowLeft className="h-4 w-4" />
                    <span className="hidden sm:inline">{t('videoEditor.back')}</span>
                </Link>
                <input
                    value={title}
                    onChange={(event) => setTitle(event.target.value)}
                    placeholder={t('videos.untitled')}
                    className="min-w-0 flex-1 rounded-lg px-2 py-1.5 text-sm font-semibold hover:bg-gray-50 focus:bg-gray-50 focus:outline-none"
                />
                <span className="hidden text-xs text-gray-400 sm:inline">
                    {t(`videoEditor.${saveStatus === 'error' ? 'saveError' : saveStatus}`)}
                </span>

                {render.status === 'ready' && render.videoUrl && (
                    <a
                        href={render.videoUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm text-gray-700 hover:bg-gray-100"
                    >
                        <Download className="h-4 w-4" /> {t('videoEditor.download')}
                    </a>
                )}
                {render.status === 'ready' && render.videoUrl && (
                    <SendToTikTokButton
                        accounts={tiktokAccounts}
                        send={(accountId) => requestTikTokDraft(`${projectUrl}/publish/tiktok`, { social_account_id: accountId })}
                    />
                )}
                <button
                    onClick={exportVideo}
                    disabled={render.status === 'rendering' || timeline.clips.length === 0}
                    className="flex items-center gap-1.5 rounded-full bg-[#1A2023] px-3 py-1.5 text-sm text-white transition-colors hover:bg-[#2A3438] disabled:opacity-60"
                >
                    {render.status === 'rendering' ? <Loader2 className="h-4 w-4 animate-spin" /> : <Film className="h-4 w-4" />}
                    {render.status === 'rendering'
                        ? t('videoEditor.rendering', { progress: render.progress })
                        : t('videoEditor.export')}
                </button>
            </header>

            {/* Auto-edit progress */}
            {autoEdit.status === 'awaiting_upload' && (
                <div className="flex items-center justify-center gap-2 border-b border-amber-200 bg-amber-50 px-4 py-2 text-sm text-amber-700">
                    <UploadCloud className="h-4 w-4" />
                    {t('autoEdit.status.awaiting_upload')}
                </div>
            )}

            {autoEdit.status && ['pending', 'transcribing', 'planning', 'matting'].includes(autoEdit.status) && (
                <div className="flex items-center justify-center gap-2 border-b border-gray-200 bg-[#EEF1F3] px-4 py-2 text-sm text-[#1A2023]">
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t(`autoEdit.status.${autoEdit.status}`, { defaultValue: autoEdit.status })}
                </div>
            )}

            {autoEdit.status === 'failed' && (
                <div className="flex items-center justify-between gap-2 border-b border-red-200 bg-red-50 px-4 py-2 text-sm text-red-700">
                    <span>{t('autoEdit.failed', { error: autoEdit.error ?? '' })}</span>
                    <button onClick={retryAutoEdit} className="rounded-lg border border-red-300 px-3 py-1 text-xs font-medium">
                        {t('autoEdit.retry')}
                    </button>
                </div>
            )}

            <div className="flex min-h-0 flex-1">
                {/* Preview */}
                <main className="flex min-w-0 flex-1 flex-col">
                    {format === 'stories' && (
                        <div className="flex shrink-0 items-center justify-center gap-1 pt-3" role="group" aria-label={t('videoEditor.phonePreview.label')}>
                            {PHONE_PREVIEWS.map((value) => (
                                <button
                                    key={value}
                                    type="button"
                                    onClick={() => choosePhonePreview(value)}
                                    aria-pressed={phonePreview === value}
                                    className={`rounded-full px-3 py-1 text-xs ${phonePreview === value ? 'bg-[#1A2023] text-white' : 'text-gray-500 hover:bg-gray-100'}`}
                                >
                                    {t(`videoEditor.phonePreview.${value}`)}
                                </button>
                            ))}
                        </div>
                    )}
                    <div className={`flex min-h-0 flex-1 items-center justify-center ${framed ? 'p-4' : 'p-6'}`}>
                        {framed ? (
                            <PhoneFrame ui={phonePreview === 'phone' ? 'none' : phonePreview} handle={t('videoEditor.phonePreview.handle')} caption={title || t('videos.untitled')}>{player}</PhoneFrame>
                        ) : (
                            <div className="h-full max-w-full overflow-hidden rounded-2xl bg-black shadow-sm" style={{ aspectRatio: `${w} / ${h}` }}>
                                {player}
                            </div>
                        )}
                    </div>

                    {framed && timeline.clips.length > 0 && (
                        <PlayerControls playerRef={playerRef} durationInFrames={durationInFrames} fps={VIDEO_FPS} />
                    )}

                    {/* Timeline */}
                    <div className="shrink-0 border-t border-gray-200 bg-white p-3">
                        <div className="mb-2 flex items-center justify-between text-xs text-gray-500">
                            <span>{t('videoEditor.totalDuration', { seconds: (durationInFrames / VIDEO_FPS).toFixed(1) })}</span>
                            {uploading > 0 && (
                                <span className="flex items-center gap-1">
                                    <Loader2 className="h-3 w-3 animate-spin" /> {t('videoEditor.uploading')}
                                </span>
                            )}
                        </div>
                        <div className="flex gap-2 overflow-x-auto pb-1">
                            {timeline.clips.map((clip, index) => (
                                <button
                                    key={clip.id}
                                    onClick={() => setSelectedId(clip.id)}
                                    className={`group relative h-24 shrink-0 overflow-hidden rounded-lg border-2 bg-black ${clip.id === selectedId ? 'border-[#1A2023]' : 'border-transparent ring-1 ring-black/10'}`}
                                    style={{ width: Math.max(56, Math.min(160, clip.duration * 22)) }}
                                >
                                    {clip.type === 'image' ? (
                                        <img src={clip.src} alt="" className="h-full w-full object-cover" />
                                    ) : (
                                        <video src={clip.src} muted preload="metadata" className="h-full w-full object-cover" />
                                    )}
                                    <span className="absolute bottom-0.5 left-0.5 rounded bg-black/60 px-1 text-[10px] leading-4 text-white">
                                        {clip.duration}s
                                    </span>
                                    <span className="absolute top-0.5 left-0.5 rounded bg-black/60 px-1 text-[10px] leading-4 text-white">
                                        {index + 1}
                                    </span>
                                </button>
                            ))}
                            <button
                                onClick={() => mediaInputRef.current?.click()}
                                className="flex h-24 w-24 shrink-0 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-200 text-xs text-gray-400 hover:border-gray-400 hover:text-gray-600"
                            >
                                <Plus className="h-4 w-4" />
                                {t('videoEditor.addMedia')}
                            </button>
                            <input
                                ref={mediaInputRef}
                                type="file"
                                accept="image/jpeg,image/png,image/webp,video/mp4,video/quicktime,video/webm"
                                multiple
                                className="hidden"
                                onChange={(event) => {
                                    addMedia(event.target.files);
                                    event.target.value = '';
                                }}
                            />
                        </div>
                    </div>
                </main>

                {/* Properties */}
                <aside className="hidden w-72 shrink-0 flex-col gap-4 overflow-y-auto border-l border-gray-200 bg-white p-4 md:flex">
                    <div>
                        <label className={labelClass}>{t('videoEditor.format')}</label>
                        <select value={format} onChange={(event) => setFormat(event.target.value as VideoFormat)} className={fieldClass}>
                            {(Object.keys(VIDEO_FORMATS) as VideoFormat[]).map((key) => (
                                <option key={key} value={key}>{t(`videoEditor.formats.${key}`)}</option>
                            ))}
                        </select>
                    </div>

                    <div className="h-px bg-gray-100" />

                    {/* Style panel */}
                    <div className="flex flex-col gap-3">
                        <p className="text-sm font-semibold">{t('videoEditor.stylePanel')}</p>
                        <VideoTemplatePicker
                            templates={templates}
                            selectedRef={timeline.style?.id ?? null}
                            onSelect={applyTemplate}
                        />
                        {timeline.style && (
                            <>
                                <div>
                                    <label className={labelClass}>{t('videoEditor.accent')}</label>
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="color"
                                            value={timeline.style.accent}
                                            onChange={(event) => updateStyle({ accent: event.target.value })}
                                            className="h-9 w-12 cursor-pointer rounded border border-gray-200 bg-white p-1"
                                        />
                                        <span className="text-xs uppercase text-gray-600">{timeline.style.accent}</span>
                                    </div>
                                </div>

                                <div>
                                    <label className={labelClass}>{t('videoEditor.beats')}</label>
                                    <div className="flex flex-col gap-2">
                                        {(timeline.beats ?? []).map((rawBeat, index) => {
                                            const beat = clampBeatForDisplay(rawBeat);

                                            return (
                                                <div key={rawBeat.id} className="rounded-lg border border-gray-100 p-2">
                                                    <div className="mb-1 flex items-center justify-between">
                                                        <button
                                                            type="button"
                                                            onClick={() => seekToBeat(beat)}
                                                            className="rounded px-1 text-xs font-medium text-gray-600 hover:text-[#1A2023]"
                                                        >
                                                            {t('videoEditor.beatItem', { index: index + 1 })}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() => removeBeat(index)}
                                                            title={t('videoEditor.removeBeat')}
                                                            className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                                                        >
                                                            <Trash2 className="h-3.5 w-3.5" />
                                                        </button>
                                                    </div>

                                                    <div className="grid grid-cols-2 gap-2">
                                                        <div>
                                                            <label className={labelClass}>{t('videoEditor.beatType')}</label>
                                                            <select
                                                                value={beat.type}
                                                                onChange={(event) => patchBeat(index, { type: event.target.value as BeatType })}
                                                                className={fieldClass}
                                                            >
                                                                {BEAT_TYPES.map((type) => (
                                                                    <option key={type} value={type}>{t(`videoEditor.beatTypes.${type}`)}</option>
                                                                ))}
                                                            </select>
                                                        </div>
                                                        <div>
                                                            <label className={labelClass}>{t('videoEditor.beatStart')}</label>
                                                            <input
                                                                type="number"
                                                                min={0}
                                                                step={0.1}
                                                                value={beat.start}
                                                                onChange={(event) => patchBeat(index, { start: Number(event.target.value) || 0 })}
                                                                className={fieldClass}
                                                            />
                                                        </div>
                                                    </div>

                                                    <div>
                                                        <label className={labelClass}>{t('videoEditor.beatText')}</label>
                                                        <textarea
                                                            value={beat.text}
                                                            onChange={(event) => patchBeat(index, { text: event.target.value })}
                                                            rows={2}
                                                            className={fieldClass}
                                                        />
                                                    </div>

                                                    {beat.type === 'number' && (
                                                        <div>
                                                            <label className={labelClass}>{t('videoEditor.beatValue')}</label>
                                                            <input
                                                                value={beat.value ?? ''}
                                                                onChange={(event) => patchBeat(index, { value: event.target.value })}
                                                                className={fieldClass}
                                                            />
                                                        </div>
                                                    )}

                                                    {beat.type === 'checklist' && (
                                                        <div>
                                                            <label className={labelClass}>{t('videoEditor.beatItems')}</label>
                                                            <textarea
                                                                value={(beat.items ?? []).join('\n')}
                                                                onChange={(event) => patchBeat(index, { items: event.target.value.split('\n').slice(0, 4) })}
                                                                rows={3}
                                                                className={fieldClass}
                                                            />
                                                        </div>
                                                    )}

                                                    <div>
                                                        <label className={labelClass}>{t('videoEditor.beatEnd')}</label>
                                                        <input
                                                            type="number"
                                                            min={0}
                                                            step={0.1}
                                                            value={beat.end}
                                                            onChange={(event) => patchBeat(index, { end: Number(event.target.value) || 0 })}
                                                            className={fieldClass}
                                                        />
                                                    </div>
                                                </div>
                                            );
                                        })}
                                        {(timeline.beats ?? []).length === 0 && (
                                            <p className="text-xs text-gray-400">{t('videoEditor.noBeats')}</p>
                                        )}
                                        <button
                                            type="button"
                                            onClick={addBeat}
                                            className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-200 px-3 py-2 text-xs text-gray-500 hover:border-gray-400"
                                        >
                                            <Plus className="h-3.5 w-3.5" /> {t('videoEditor.addBeat')}
                                        </button>
                                    </div>
                                </div>

                                <div>
                                    <label className={labelClass}>{t('videoEditor.saveTemplate')}</label>
                                    <div className="flex gap-2">
                                        <input
                                            value={templateName}
                                            onChange={(event) => setTemplateName(event.target.value)}
                                            placeholder={t('videoEditor.templateNamePlaceholder')}
                                            className={fieldClass}
                                        />
                                        <button
                                            type="button"
                                            onClick={saveAsTemplate}
                                            disabled={!timeline.style || !templateName.trim()}
                                            className="rounded-lg bg-[#1A2023] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#2A3438] disabled:opacity-60"
                                        >
                                            {t('videoEditor.saveTemplate')}
                                        </button>
                                    </div>
                                </div>
                            </>
                        )}
                    </div>

                    {broll && (
                        <>
                            <div className="h-px bg-gray-100" />
                            <BrollPanel
                                inserts={timeline.broll ?? []}
                                clips={broll.clips}
                                folderKeys={broll.folderKeys}
                                totalDuration={totalDuration}
                                suggesting={suggestingBroll}
                                onSuggest={suggestBroll}
                                onChange={(inserts) => setTimeline((current) => ({ ...current, broll: inserts }))}
                                onSeek={(seconds) => playerRef.current?.seekTo(Math.floor(seconds * VIDEO_FPS))}
                                getCurrentTime={() => (playerRef.current?.getCurrentFrame() ?? 0) / VIDEO_FPS}
                            />
                        </>
                    )}

                    <div className="h-px bg-gray-100" />

                    {selectedClip ? (
                        <div className="flex flex-col gap-3">
                            <div className="flex items-center justify-between">
                                <p className="flex items-center gap-1.5 text-sm font-semibold">
                                    {selectedClip.type === 'image' ? <ImageIcon className="h-4 w-4" /> : <Film className="h-4 w-4" />}
                                    {t('videoEditor.clip', { index: selectedIndex + 1 })}
                                </p>
                                <div className="flex gap-1">
                                    <button onClick={() => moveClip(selectedIndex, -1)} disabled={selectedIndex === 0} title={t('videoEditor.moveLeft')} className="rounded p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30">
                                        <ChevronLeft className="h-4 w-4" />
                                    </button>
                                    <button onClick={() => moveClip(selectedIndex, 1)} disabled={selectedIndex === timeline.clips.length - 1} title={t('videoEditor.moveRight')} className="rounded p-1 text-gray-500 hover:bg-gray-100 disabled:opacity-30">
                                        <ChevronRight className="h-4 w-4" />
                                    </button>
                                    <button onClick={() => removeClip(selectedClip.id)} title={t('videoEditor.remove')} className="rounded p-1 text-gray-500 hover:bg-red-50 hover:text-red-600">
                                        <Trash2 className="h-4 w-4" />
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className={labelClass}>{t('videoEditor.duration')}</label>
                                    <input
                                        type="number"
                                        min={MIN_CLIP_SECONDS}
                                        max={MAX_CLIP_SECONDS}
                                        step={0.1}
                                        value={selectedClip.duration}
                                        onChange={(event) => patchSelected({ duration: clampSeconds(Number(event.target.value) || MIN_CLIP_SECONDS) })}
                                        className={fieldClass}
                                    />
                                </div>
                                {selectedClip.type === 'video' && (
                                    <div>
                                        <label className={labelClass}>{t('videoEditor.trimStart')}</label>
                                        <input
                                            type="number"
                                            min={0}
                                            step={0.1}
                                            value={selectedClip.trimStart}
                                            onChange={(event) => patchSelected({ trimStart: Math.max(0, Number(event.target.value) || 0) })}
                                            className={fieldClass}
                                        />
                                    </div>
                                )}
                            </div>

                            {selectedIndex > 0 && (
                                <div>
                                    <label className={labelClass}>{t('videoEditor.transition')}</label>
                                    <select
                                        value={selectedClip.transition}
                                        onChange={(event) => patchSelected({ transition: event.target.value as VideoClip['transition'] })}
                                        className={fieldClass}
                                    >
                                        {CLIP_TRANSITIONS.map((transition) => (
                                            <option key={transition} value={transition}>{t(`videoEditor.transitions.${transition}`)}</option>
                                        ))}
                                    </select>
                                </div>
                            )}

                            <div>
                                <label className={labelClass}>{t('videoEditor.text')}</label>
                                <textarea
                                    value={selectedClip.text}
                                    onChange={(event) => patchSelected({ text: event.target.value })}
                                    placeholder={t('videoEditor.textPlaceholder')}
                                    rows={3}
                                    maxLength={300}
                                    className={fieldClass}
                                />
                            </div>

                            <div>
                                <label className={labelClass}>{t('videoEditor.textPosition')}</label>
                                <div className="grid grid-cols-3 gap-1">
                                    {TEXT_POSITIONS.map((position) => (
                                        <button
                                            key={position}
                                            onClick={() => patchSelected({ textPosition: position })}
                                            className={`rounded-lg border px-2 py-1 text-xs ${selectedClip.textPosition === position ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                                        >
                                            {t(`videoEditor.positions.${position}`)}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {selectedClip.type === 'image' ? (
                                <label className="flex items-center gap-2 text-sm text-gray-700">
                                    <input type="checkbox" checked={selectedClip.zoom} onChange={(event) => patchSelected({ zoom: event.target.checked })} />
                                    {t('videoEditor.zoom')}
                                </label>
                            ) : (
                                <div>
                                    <label className={labelClass}>{t('autoEdit.zoom')}</label>
                                    <div className="grid grid-cols-2 gap-1">
                                        <button
                                            onClick={() => patchSelected({ punchIn: false })}
                                            className={`rounded-lg border px-2 py-1 text-xs ${!selectedClip.punchIn ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                                        >
                                            {t('autoEdit.zoomNone')}
                                        </button>
                                        <button
                                            onClick={() => patchSelected({ punchIn: true })}
                                            className={`rounded-lg border px-2 py-1 text-xs ${selectedClip.punchIn ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                                        >
                                            {t('autoEdit.zoomPunch')}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    ) : (
                        <p className="text-xs text-gray-400">{t('videoEditor.selectClip')}</p>
                    )}

                    <div className="h-px bg-gray-100" />

                    {/* Captions panel */}
                    <div className="flex flex-col gap-2">
                        <p className="text-sm font-semibold">{t('autoEdit.captions')}</p>
                        {!captions ? (
                            <button
                                onClick={() => setTimeline((current) => ({
                                    ...current,
                                    captions: {
                                        enabled: true,
                                        style: 'bold',
                                        position: 'center',
                                        items: [],
                                    },
                                }))}
                                className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-200 px-3 py-2 text-xs text-gray-500 hover:border-gray-400"
                            >
                                <Plus className="h-3.5 w-3.5" /> {t('autoEdit.addCaptions')}
                            </button>
                        ) : (
                            <>
                                <label className="flex items-center gap-2 text-sm text-gray-700">
                                    <input
                                        type="checkbox"
                                        checked={captions.enabled}
                                        onChange={(event) => setTimeline((current) => current.captions ? { ...current, captions: { ...current.captions, enabled: event.target.checked } } : current)}
                                    />
                                    {t('autoEdit.captionsEnabled')}
                                </label>
                                <div>
                                    <label className={labelClass}>{t('autoEdit.captionStyle')}</label>
                                    <select
                                        value={captions.style}
                                        onChange={(event) => setTimeline((current) => current.captions ? { ...current, captions: { ...current.captions, style: event.target.value as CaptionsTrack['style'] } } : current)}
                                        className={fieldClass}
                                    >
                                        <option value="bold">{t('autoEdit.styleBold')}</option>
                                        <option value="clean">{t('autoEdit.styleClean')}</option>
                                    </select>
                                </div>
                                <div>
                                    <label className={labelClass}>{t('autoEdit.captionPosition')}</label>
                                    <div className="grid grid-cols-3 gap-1">
                                        {TEXT_POSITIONS.map((position) => (
                                            <button
                                                key={position}
                                                onClick={() => setTimeline((current) => current.captions ? { ...current, captions: { ...current.captions, position } } : current)}
                                                className={`rounded-lg border px-2 py-1 text-xs ${captions.position === position ? 'border-gray-900 bg-gray-900 text-white' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                                            >
                                                {t(`videoEditor.positions.${position}`)}
                                            </button>
                                        ))}
                                    </div>
                                </div>
                                <div className="flex flex-col gap-1">
                                    {captions.items.map((item, index) => (
                                        <div key={index} className="rounded-lg border border-gray-100 p-2">
                                            <p className="mb-1 text-xs text-gray-400">{t('autoEdit.captionItem', { index: index + 1 })}</p>
                                            <textarea
                                                value={item.text}
                                                onChange={(event) => updateCaptionText(index, event.target.value)}
                                                rows={2}
                                                className={fieldClass}
                                            />
                                        </div>
                                    ))}
                                    {captions.items.length === 0 && (
                                        <p className="text-xs text-gray-400">{t('autoEdit.noCaptions')}</p>
                                    )}
                                </div>
                            </>
                        )}
                    </div>

                    <div className="h-px bg-gray-100" />

                    <div className="flex flex-col gap-2">
                        <p className="flex items-center gap-1.5 text-sm font-semibold">
                            <Music className="h-4 w-4" /> {t('videoEditor.music')}
                        </p>
                        {timeline.audio ? (
                            <>
                                <audio src={timeline.audio.src} controls className="w-full" />
                                <label className={labelClass}>{t('videoEditor.volume')}</label>
                                <input
                                    type="range"
                                    min={0}
                                    max={1}
                                    step={0.05}
                                    value={timeline.audio.volume}
                                    onChange={(event) => setTimeline((current) => (current.audio
                                        ? { ...current, audio: { ...current.audio, volume: Number(event.target.value) } }
                                        : current))}
                                />
                                <button
                                    onClick={() => setTimeline((current) => ({ ...current, audio: null }))}
                                    className="flex items-center gap-1 self-start text-xs text-gray-500 hover:text-red-600"
                                >
                                    <X className="h-3 w-3" /> {t('videoEditor.removeMusic')}
                                </button>
                            </>
                        ) : (
                            <button
                                onClick={() => musicInputRef.current?.click()}
                                className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-200 px-3 py-2 text-xs text-gray-500 hover:border-gray-400"
                            >
                                <Plus className="h-3.5 w-3.5" /> {t('videoEditor.addMusic')}
                            </button>
                        )}
                        <input
                            ref={musicInputRef}
                            type="file"
                            accept="audio/mpeg,audio/mp4,audio/wav,audio/x-m4a,audio/aac"
                            className="hidden"
                            onChange={(event) => {
                                addMusic(event.target.files?.[0]);
                                event.target.value = '';
                            }}
                        />
                    </div>
                </aside>
            </div>
        </div>
    );
}
