import { Head } from '@inertiajs/react';
import {
    AlertCircle,
    Copy,
    FileVideo,
    Loader2,
    Pencil,
    Search,
    Trash2,
    UploadCloud,
    Wand2,
    X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import UploadProgress from '@/components/broll/upload-progress';
import { useBrollUpload } from '@/components/broll/use-broll-upload';
import { csrfHeaders } from '@/lib/csrf';
import type { BrollClipItem, BrollSummary } from '@/types/broll';

interface BrollProps {
    clips: BrollClipItem[];
    summary: BrollSummary;
    folderKeys: string[];
    uploadLink: string;
}

const NO_FOLDER = '__none__';
const MAX_MOSAIC_THUMBS = 18;

function formatDuration(seconds: number): string {
    const rounded = Math.max(0, Math.round(seconds));
    const minutes = Math.floor(rounded / 60);
    const rest = rounded % 60;

    return `${minutes}:${String(rest).padStart(2, '0')}`;
}

function formatBytes(bytes: number): string {
    if (bytes >= 1024 * 1024 * 1024) {
        return `${(bytes / 1024 / 1024 / 1024).toFixed(1)} GB`;
    }

    if (bytes >= 1024 * 1024) {
        return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
    }

    if (bytes >= 1024) {
        return `${(bytes / 1024).toFixed(0)} KB`;
    }

    return `${bytes} B`;
}

function ClipThumb({ clip }: { clip: BrollClipItem }) {
    const [hovered, setHovered] = useState(false);

    return (
        <div
            className="relative aspect-[9/16] w-full overflow-hidden rounded-xl bg-black"
            onMouseEnter={() => setHovered(true)}
            onMouseLeave={() => setHovered(false)}
        >
            {hovered ? (
                <video
                    src={clip.url}
                    muted
                    autoPlay
                    loop
                    playsInline
                    className="h-full w-full object-cover"
                />
            ) : clip.thumb ? (
                <img
                    src={clip.thumb}
                    alt=""
                    loading="lazy"
                    className="h-full w-full object-cover"
                />
            ) : (
                <div className="flex h-full w-full items-center justify-center text-gray-600">
                    <FileVideo className="h-8 w-8" />
                </div>
            )}

            <span className="absolute bottom-1 right-1 rounded bg-black/60 px-1 text-[10px] leading-4 text-white">
                {formatDuration(clip.duration)}
            </span>
        </div>
    );
}

export default function Broll({
    clips: initialClips,
    summary: initialSummary,
    folderKeys,
    uploadLink,
}: BrollProps) {
    const { t } = useTranslation();
    const [clips, setClips] = useState(initialClips);
    const [summary, setSummary] = useState(initialSummary);
    const [search, setSearch] = useState('');
    const [selectedTag, setSelectedTag] = useState<string | null>(null);
    const [selectedFolder, setSelectedFolder] = useState<string | null>(null);
    const [selectedClipIds, setSelectedClipIds] = useState<Set<number>>(
        new Set(),
    );
    const [moveTarget, setMoveTarget] = useState('');
    const [newFolderName, setNewFolderName] = useState('');
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [renaming, setRenaming] = useState(false);
    const [renameValue, setRenameValue] = useState('');
    const [sorting, setSorting] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);
    const refreshTimerRef = useRef<number | null>(null);

    const refreshList = useCallback(async () => {
        try {
            const response = await fetch('/broll/list', {
                headers: { ...csrfHeaders(), Accept: 'application/json' },
            });

            if (!response.ok) {
                return;
            }

            const data = await response.json();
            setClips(data.clips);
            setSummary(data.summary);
        } catch {
            // Retried on the next polling interval.
        }
    }, []);

    const scheduleRefresh = useCallback(() => {
        if (refreshTimerRef.current) {
            window.clearTimeout(refreshTimerRef.current);
        }

        refreshTimerRef.current = window.setTimeout(() => {
            void refreshList();
            refreshTimerRef.current = null;
        }, 800);
    }, [refreshList]);

    const {
        items: uploadItems,
        add: addFiles,
        retryFailed: retryFailedUploads,
    } = useBrollUpload('/broll', (clip) => {
        setClips((current) =>
            current.some((item) => item.id === clip.id)
                ? current
                : [clip, ...current],
        );
        scheduleRefresh();
    });

    const readyClips = useMemo(
        () => clips.filter((clip) => clip.status === 'ready'),
        [clips],
    );
    const pendingClips = useMemo(
        () => clips.filter((clip) => clip.status === 'pending'),
        [clips],
    );
    const failedClips = useMemo(
        () => clips.filter((clip) => clip.status === 'failed'),
        [clips],
    );
    const bestClips = useMemo(
        () =>
            readyClips.filter(
                (clip) => clip.quality !== null && clip.quality >= 8,
            ),
        [readyClips],
    );

    function openFolder(folder: string | null) {
        setSelectedFolder(folder);
        setSelectedClipIds(new Set());
        setConfirmDelete(false);
        setMoveTarget('');
        setNewFolderName('');
        setRenaming(false);
        setRenameValue('');
    }

    const folderLabel = useCallback(
        (folder: string | null) => {
            if (folder === null) {
                return t('broll.noFolder');
            }

            return folderKeys.includes(folder)
                ? t(`broll.folders.${folder}`)
                : folder;
        },
        [folderKeys, t],
    );

    const folderGroups = useMemo(() => {
        const map = new Map<string | null, BrollClipItem[]>();

        for (const clip of readyClips) {
            const key = clip.folder;
            map.set(key, [...(map.get(key) ?? []), clip]);
        }

        return Array.from(map.entries()).sort(
            (a, b) => b[1].length - a[1].length,
        );
    }, [readyClips]);

    const query = search.trim().toLowerCase();
    const isFiltering = query.length > 0 || selectedTag !== null;

    const searchResults = useMemo(() => {
        if (!isFiltering) {
            return [];
        }

        return readyClips.filter((clip) => {
            if (selectedTag && !clip.tags.includes(selectedTag)) {
                return false;
            }

            if (!query) {
                return true;
            }

            return `${clip.name} ${clip.description ?? ''} ${clip.tags.join(' ')}`
                .toLowerCase()
                .includes(query);
        });
    }, [readyClips, isFiltering, query, selectedTag]);

    const folderOptions = useMemo(() => {
        const customFolders = new Set(
            readyClips
                .map((clip) => clip.folder)
                .filter((folder): folder is string => folder !== null),
        );

        return Array.from(
            new Set([...folderKeys, ...customFolders]),
        ).sort();
    }, [readyClips, folderKeys]);

    const selectedFolderClips = useMemo(() => {
        if (selectedFolder === 'best') {
            return bestClips;
        }

        if (selectedFolder === NO_FOLDER) {
            return readyClips.filter((clip) => clip.folder === null);
        }

        if (selectedFolder === null) {
            return [];
        }

        return readyClips.filter((clip) => clip.folder === selectedFolder);
    }, [selectedFolder, bestClips, readyClips]);

    const selectedFolderTitle =
        selectedFolder === 'best'
            ? t('broll.bestShots')
            : selectedFolder === NO_FOLDER
              ? t('broll.noFolder')
              : selectedFolder !== null
                ? folderLabel(selectedFolder)
                : '';

    useEffect(() => {
        if (summary.pending === 0) {
            return;
        }

        const timer = window.setInterval(() => {
            void refreshList();
        }, 4000);

        return () => window.clearInterval(timer);
    }, [summary.pending, refreshList]);

    const applyMutation = useCallback(
        async (
            url: string,
            method: 'PATCH' | 'DELETE' | 'POST',
            body: Record<string, unknown>,
        ) => {
            const response = await fetch(url, {
                method,
                headers: {
                    ...csrfHeaders(),
                    Accept: 'application/json',
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
            });
            const data = await response.json().catch(() => ({}));

            if (!response.ok) {
                throw new Error(data?.message || t('broll.errorGeneric'));
            }

            setClips(data.clips);
            setSummary(data.summary);

            return data;
        },
        [t],
    );

    function handleFileChange(
        event: React.ChangeEvent<HTMLInputElement>,
    ) {
        if (event.target.files) {
            addFiles(event.target.files);
            event.target.value = '';
        }
    }

    function handleDrop(event: React.DragEvent<HTMLDivElement>) {
        event.preventDefault();
        addFiles(event.dataTransfer.files);
    }

    async function handleCopyLink() {
        try {
            await navigator.clipboard.writeText(uploadLink);
            toast.success(t('broll.copySuccess'));
        } catch {
            toast.error(t('broll.copyFailed'));
        }
    }

    async function handleSort() {
        setSorting(true);

        try {
            await applyMutation('/broll/sort', 'POST', {});
            toast.success(t('broll.sortDone'));
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : t('broll.errorGeneric'),
            );
        } finally {
            setSorting(false);
        }
    }

    function handleSelectAll() {
        setConfirmDelete(false);

        const allSelected =
            selectedFolderClips.length > 0 &&
            selectedFolderClips.every((clip) =>
                selectedClipIds.has(clip.id),
            );

        setSelectedClipIds((current) => {
            const next = new Set(current);

            if (allSelected) {
                selectedFolderClips.forEach((clip) =>
                    next.delete(clip.id),
                );
            } else {
                selectedFolderClips.forEach((clip) => next.add(clip.id));
            }

            return next;
        });
    }

    function toggleClip(id: number) {
        setConfirmDelete(false);

        setSelectedClipIds((current) => {
            const next = new Set(current);

            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }

            return next;
        });
    }

    async function handleMoveSelection() {
        const ids = Array.from(selectedClipIds);

        if (ids.length === 0) {
            toast.error(t('broll.selectAtLeastOne'));

            return;
        }

        let target = moveTarget;

        if (target === '__new__') {
            target = newFolderName.trim();

            if (!target) {
                toast.error(t('broll.newFolderRequired'));

                return;
            }

            if (target.length > 40) {
                toast.error(t('broll.folderMaxLength'));

                return;
            }
        }

        if (!target) {
            toast.error(t('broll.selectFolder'));

            return;
        }

        try {
            await applyMutation('/broll', 'PATCH', {
                ids,
                folder: target,
            });
            toast.success(t('broll.clipsMoved', { count: ids.length }));
            setSelectedClipIds(new Set());
            setMoveTarget('');
            setNewFolderName('');
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : t('broll.errorGeneric'),
            );
        }
    }

    async function handleDeleteSelection() {
        const ids = Array.from(selectedClipIds);

        if (ids.length === 0) {
            toast.error(t('broll.selectAtLeastOne'));

            return;
        }

        if (!confirmDelete) {
            setConfirmDelete(true);

            return;
        }

        try {
            await applyMutation('/broll', 'DELETE', { ids });
            toast.success(t('broll.clipsDeleted', { count: ids.length }));
            setSelectedClipIds(new Set());
            setConfirmDelete(false);
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : t('broll.errorGeneric'),
            );
            setConfirmDelete(false);
        }
    }

    async function handleRenameFolder() {
        if (
            selectedFolder === null ||
            selectedFolder === 'best' ||
            selectedFolder === NO_FOLDER
        ) {
            return;
        }

        const name = renameValue.trim();

        if (!name) {
            toast.error(t('broll.renameEmpty'));

            return;
        }

        if (name.length > 40) {
            toast.error(t('broll.folderMaxLength'));

            return;
        }

        try {
            await applyMutation('/broll/rename', 'PATCH', {
                from: selectedFolder,
                to: name,
            });
            openFolder(name);
            setRenaming(false);
            toast.success(t('broll.renameSuccess'));
        } catch (error) {
            toast.error(
                error instanceof Error
                    ? error.message
                    : t('broll.errorGeneric'),
            );
        }
    }

    return (
        <div
            className="mx-auto w-full max-w-6xl p-6"
            onDragOver={(event) => event.preventDefault()}
            onDrop={handleDrop}
        >
            <Head title={t('broll.title')} />

            <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                <div>
                    <h1 className="text-2xl font-semibold">
                        {t('broll.title')}
                    </h1>
                    <p className="text-sm text-muted-foreground">
                        {t('broll.subtitle')}
                    </p>
                </div>

                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        aria-label={t('broll.uploadClips')}
                        className="flex items-center gap-1.5 rounded-full bg-[#1A2023] px-4 py-2 text-sm font-medium text-white hover:bg-[#2A3438] disabled:opacity-60"
                    >
                        <UploadCloud className="h-4 w-4" />
                        {t('broll.uploadClips')}
                    </button>

                    <button
                        type="button"
                        onClick={handleCopyLink}
                        aria-label={t('broll.copyLink')}
                        className="flex items-center gap-1.5 rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50"
                    >
                        <Copy className="h-4 w-4" />
                        {t('broll.copyLink')}
                    </button>

                    <button
                        type="button"
                        onClick={handleSort}
                        disabled={sorting}
                        aria-label={t('broll.sortAgain')}
                        className="flex items-center gap-1.5 rounded-full border border-gray-200 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                    >
                        {sorting ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                            <Wand2 className="h-4 w-4" />
                        )}
                        {t('broll.sortAgain')}
                    </button>
                </div>
            </div>

            {uploadItems.length > 0 && (
                <div className="mb-4">
                    <UploadProgress
                        items={uploadItems}
                        onRetry={retryFailedUploads}
                    />
                </div>
            )}

            <div className="flex gap-6">
                <main className="min-w-0 flex-1">
                    {pendingClips.length > 0 && (
                        <div className="mb-4 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                            <div className="flex items-center gap-2 text-amber-700">
                                <Loader2 className="h-4 w-4 animate-spin" />
                                <p className="text-sm font-medium">
                                    {t('broll.pendingTitle')}
                                </p>
                                <span className="text-xs">
                                    {t('broll.pendingCount', {
                                        count: pendingClips.length,
                                    })}
                                </span>
                            </div>
                        </div>
                    )}

                    {failedClips.length > 0 && (
                        <div className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4">
                            <p className="text-sm font-medium text-red-700">
                                {t('broll.failedTitle')}
                            </p>

                            <ul className="mt-2 flex flex-col gap-1.5">
                                {failedClips.map((clip) => (
                                    <li
                                        key={clip.id}
                                        className="flex items-start gap-2 text-xs text-red-700"
                                    >
                                        <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                                        <span>
                                            <span className="font-medium">
                                                {clip.name}
                                            </span>
                                            {clip.error
                                                ? `: ${clip.error}`
                                                : ''}
                                        </span>
                                    </li>
                                ))}
                            </ul>
                        </div>
                    )}

                    {readyClips.length === 0 &&
                    pendingClips.length === 0 &&
                    failedClips.length === 0 ? (
                        <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed p-12 text-center text-sm text-muted-foreground">
                            <FileVideo className="h-8 w-8" />
                            <p className="font-medium">
                                {t('broll.emptyTitle')}
                            </p>
                            <p>{t('broll.emptyHint')}</p>
                        </div>
                    ) : isFiltering ? (
                        <section>
                            <div className="mb-3 flex items-center justify-between">
                                <h2 className="text-sm font-semibold">
                                    {t('broll.resultsTitle')}
                                </h2>

                                <button
                                    type="button"
                                    onClick={() => {
                                        setSearch('');
                                        setSelectedTag(null);
                                    }}
                                    className="text-xs text-gray-500 hover:text-gray-700"
                                >
                                    {t('broll.clearFilters')}
                                </button>
                            </div>

                            {searchResults.length === 0 ? (
                                <p className="text-sm text-gray-400">
                                    {t('broll.noResults')}
                                </p>
                            ) : (
                                <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                                    {searchResults.map((clip) => (
                                        <div key={clip.id}>
                                            <ClipThumb clip={clip} />
                                            <p className="mt-1 truncate text-xs">
                                                {clip.name}
                                            </p>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </section>
                    ) : (
                        <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                            {bestClips.length > 0 && (
                                <button
                                    type="button"
                                    onClick={() =>
                                        openFolder('best')
                                    }
                                    className="rounded-2xl border bg-white p-4 text-left shadow-sm hover:border-gray-300"
                                >
                                    <div className="mb-3 flex items-center justify-between gap-2">
                                        <h3 className="truncate text-sm font-semibold text-gray-900">
                                            {t('broll.bestShots')}
                                        </h3>
                                        <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                                            {bestClips.length}
                                        </span>
                                    </div>

                                    <div className="grid grid-cols-6 gap-0.5 overflow-hidden rounded-2xl bg-gray-100">
                                        {bestClips
                                            .slice(0, MAX_MOSAIC_THUMBS)
                                            .map((clip) => (
                                                <img
                                                    key={clip.id}
                                                    src={
                                                        clip.thumb ||
                                                        clip.url
                                                    }
                                                    alt=""
                                                    loading="lazy"
                                                    className="aspect-[9/16] w-full object-cover"
                                                />
                                            ))}
                                    </div>
                                </button>
                            )}

                            {folderGroups.map(([folder, folderClips]) => {
                                const key = folder ?? NO_FOLDER;
                                const label =
                                    folder === null
                                        ? t('broll.noFolder')
                                        : folderLabel(folder);

                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() =>
                                            openFolder(key)
                                        }
                                        className="rounded-2xl border bg-white p-4 text-left shadow-sm hover:border-gray-300"
                                    >
                                        <div className="mb-3 flex items-center justify-between gap-2">
                                            <h3 className="truncate text-sm font-semibold text-gray-900">
                                                {label}
                                            </h3>
                                            <span className="rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                                                {folderClips.length}
                                            </span>
                                        </div>

                                        <div className="grid grid-cols-6 gap-0.5 overflow-hidden rounded-2xl bg-gray-100">
                                            {folderClips
                                                .slice(
                                                    0,
                                                    MAX_MOSAIC_THUMBS,
                                                )
                                                .map((clip) => (
                                                    <img
                                                        key={clip.id}
                                                        src={
                                                            clip.thumb ||
                                                            clip.url
                                                        }
                                                        alt=""
                                                        loading="lazy"
                                                        className="aspect-[9/16] w-full object-cover"
                                                    />
                                                ))}
                                        </div>
                                    </button>
                                );
                            })}
                        </section>
                    )}
                </main>

                <aside className="hidden w-80 shrink-0 flex-col gap-4 lg:flex">
                    <div className="rounded-2xl border bg-white p-4">
                        <h2 className="text-sm font-semibold">
                            {t('broll.summary.title')}
                        </h2>

                        <div className="mt-3 flex flex-col gap-2 text-sm text-gray-600">
                            <span>
                                {t('broll.summary.clipCount', {
                                    count: summary.total,
                                })}
                            </span>
                            <span>
                                {t('broll.summary.readyCount', {
                                    ready: summary.ready,
                                    total: summary.total,
                                })}
                            </span>
                        </div>

                        <div className="mt-2 h-2 rounded-full bg-gray-100">
                            <div
                                className="h-2 rounded-full bg-[#1A2023]"
                                style={{
                                    width: `${
                                        summary.total
                                            ? (summary.ready /
                                                  summary.total) *
                                              100
                                            : 0
                                    }%`,
                                }}
                            />
                        </div>

                        <p className="mt-3 text-xs text-gray-500">
                            {t('broll.summary.storage', {
                                used: formatBytes(summary.bytes),
                                limit: formatBytes(summary.max_bytes),
                            })}
                        </p>

                        <div className="mt-2 h-2 rounded-full bg-gray-100">
                            <div
                                className="h-2 rounded-full bg-[#1A2023]"
                                style={{
                                    width: `${
                                        summary.max_bytes
                                            ? Math.min(
                                                  100,
                                                  (summary.bytes /
                                                      summary.max_bytes) *
                                                      100,
                                              )
                                            : 0
                                    }%`,
                                }}
                            />
                        </div>
                    </div>

                    <div className="rounded-2xl border bg-white p-4">
                        <h2 className="text-sm font-semibold">
                            {t('broll.summary.topTags')}
                        </h2>

                        <div className="mt-3 flex flex-wrap gap-1.5">
                            {summary.top_tags.map((tag) => (
                                <button
                                    key={tag.tag}
                                    type="button"
                                    onClick={() =>
                                        setSelectedTag((current) =>
                                            current === tag.tag
                                                ? null
                                                : tag.tag,
                                        )
                                    }
                                    aria-pressed={selectedTag === tag.tag}
                                    className={`rounded-full px-2.5 py-1 text-xs ${
                                        selectedTag === tag.tag
                                            ? 'bg-[#1A2023] text-white'
                                            : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                    }`}
                                >
                                    {tag.tag}{' '}
                                    <span className="opacity-60">
                                        ({tag.count})
                                    </span>
                                </button>
                            ))}

                            {summary.top_tags.length === 0 && (
                                <p className="text-xs text-gray-400">
                                    {t('broll.noTags')}
                                </p>
                            )}
                        </div>
                    </div>

                    <div className="rounded-2xl border bg-white p-4">
                        <label
                            htmlFor="broll-search"
                            className="text-sm font-semibold"
                        >
                            {t('broll.searchLabel')}
                        </label>

                        <div className="relative mt-2">
                            <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

                            <input
                                id="broll-search"
                                value={search}
                                onChange={(event) =>
                                    setSearch(event.target.value)
                                }
                                placeholder={t('broll.searchPlaceholder')}
                                aria-label={t('broll.searchLabel')}
                                className="w-full rounded-xl border border-gray-200 bg-white pl-9 pr-3 py-2 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
                            />
                        </div>
                    </div>
                </aside>
            </div>

            <input
                ref={fileInputRef}
                type="file"
                accept="video/mp4,video/quicktime,video/webm,.mov"
                multiple
                className="sr-only"
                onChange={handleFileChange}
            />

            {selectedFolder !== null && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                    onClick={() => openFolder(null)}
                >
                    <div
                        className="max-h-[90vh] w-full max-w-5xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
                        onClick={(event) => event.stopPropagation()}
                    >
                        <div className="mb-4 flex items-center justify-between gap-3">
                            <h2 className="text-lg font-semibold">
                                {selectedFolderTitle}
                            </h2>

                            <button
                                type="button"
                                onClick={() => openFolder(null)}
                                aria-label={t('broll.close')}
                                className="rounded p-1 text-gray-400 hover:bg-gray-100"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="mb-4 flex flex-wrap items-center gap-2">
                            <label className="flex items-center gap-2 text-sm text-gray-700">
                                <input
                                    type="checkbox"
                                    checked={
                                        selectedFolderClips.length > 0 &&
                                        selectedFolderClips.every(
                                            (clip) =>
                                                selectedClipIds.has(
                                                    clip.id,
                                                ),
                                        )
                                    }
                                    onChange={handleSelectAll}
                                    aria-label={t('broll.selectAll')}
                                />
                                {t('broll.selectAll')}
                            </label>

                            <div className="ml-auto flex flex-wrap items-center gap-2">
                                <select
                                    value={moveTarget}
                                    onChange={(event) =>
                                        setMoveTarget(event.target.value)
                                    }
                                    className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
                                >
                                    <option value="">
                                        {t('broll.moveToFolder')}
                                    </option>

                                    {folderOptions.map((folder) => (
                                        <option
                                            key={folder}
                                            value={folder}
                                        >
                                            {folderLabel(folder)}
                                        </option>
                                    ))}

                                    <option value="__new__">
                                        {t('broll.newFolder')}
                                    </option>
                                </select>

                                {moveTarget === '__new__' && (
                                    <input
                                        value={newFolderName}
                                        onChange={(event) =>
                                            setNewFolderName(
                                                event.target.value,
                                            )
                                        }
                                        placeholder={t(
                                            'broll.newFolderPlaceholder',
                                        )}
                                        className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
                                    />
                                )}

                                <button
                                    type="button"
                                    onClick={handleMoveSelection}
                                    disabled={selectedClipIds.size === 0}
                                    className="rounded-full bg-[#1A2023] px-3 py-1.5 text-sm font-medium text-white hover:bg-[#2A3438] disabled:opacity-60"
                                >
                                    {t('broll.move')}
                                </button>

                                {!confirmDelete ? (
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setConfirmDelete(true)
                                        }
                                        disabled={
                                            selectedClipIds.size === 0
                                        }
                                        className="flex items-center gap-1.5 rounded-full border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50 disabled:opacity-60"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                        {t('broll.deleteSelected')}
                                    </button>
                                ) : (
                                    <div className="flex items-center gap-2 rounded-full border border-red-200 bg-red-50 px-3 py-1.5 text-sm text-red-700">
                                        <span>
                                            {t('broll.confirmDelete')}
                                        </span>

                                        <button
                                            type="button"
                                            onClick={
                                                handleDeleteSelection
                                            }
                                            className="rounded-full bg-red-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-red-700"
                                        >
                                            {t(
                                                'broll.confirmDeleteButton',
                                            )}
                                        </button>

                                        <button
                                            type="button"
                                            onClick={() =>
                                                setConfirmDelete(false)
                                            }
                                            className="rounded-full border border-red-300 px-2.5 py-1 text-xs font-medium text-red-700 hover:bg-red-100"
                                        >
                                            {t('broll.cancel')}
                                        </button>
                                    </div>
                                )}

                                {selectedFolder !== 'best' &&
                                    selectedFolder !== NO_FOLDER &&
                                    (renaming ? (
                                        <div className="flex items-center gap-2">
                                            <input
                                                value={renameValue}
                                                onChange={(event) =>
                                                    setRenameValue(
                                                        event.target
                                                            .value,
                                                    )
                                                }
                                                placeholder={t(
                                                    'broll.renamePlaceholder',
                                                )}
                                                className="rounded-xl border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
                                            />

                                            <button
                                                type="button"
                                                onClick={
                                                    handleRenameFolder
                                                }
                                                className="rounded-full bg-[#1A2023] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#2A3438]"
                                            >
                                                {t('broll.renameFolder')}
                                            </button>
                                        </div>
                                    ) : (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setRenaming(true);
                                                setRenameValue(
                                                    selectedFolder,
                                                );
                                            }}
                                            className="flex items-center gap-1.5 rounded-full border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
                                        >
                                            <Pencil className="h-3.5 w-3.5" />
                                            {t('broll.renameFolder')}
                                        </button>
                                    ))}
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                            {selectedFolderClips.map((clip) => (
                                <div key={clip.id} className="relative">
                                    <ClipThumb clip={clip} />

                                    <input
                                        type="checkbox"
                                        checked={selectedClipIds.has(
                                            clip.id,
                                        )}
                                        onChange={() =>
                                            toggleClip(clip.id)
                                        }
                                        aria-label={t(
                                            'broll.selectClip',
                                            { name: clip.name },
                                        )}
                                        className="absolute left-1.5 top-1.5 z-10 h-4 w-4 rounded border-gray-300"
                                    />

                                    <p className="mt-1 truncate text-xs">
                                        {clip.name}
                                    </p>
                                </div>
                            ))}

                            {selectedFolderClips.length === 0 && (
                                <p className="col-span-full text-sm text-gray-400">
                                    {t('broll.noClipsInFolder')}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
