import { Link } from '@inertiajs/react';
import {
    FileVideo,
    Loader2,
    Plus,
    Replace,
    Search,
    Trash2,
    Wand2,
    X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { BrollInsert } from '@/remotion/timeline';
import type { BrollClipItem } from '@/types/broll';

interface BrollPanelProps {
    inserts: BrollInsert[];
    clips: BrollClipItem[];
    folderKeys: string[];
    totalDuration: number;
    suggesting: boolean;
    onSuggest: () => void;
    onChange: (inserts: BrollInsert[]) => void;
    onSeek: (seconds: number) => void;
    getCurrentTime: () => number;
}

const MIN_BROLL_SECONDS = 1;
const MAX_BROLL_SECONDS = 8;

function round1(value: number): number {
    return Math.round(value * 10) / 10;
}

export function BrollPanel({
    inserts,
    clips,
    folderKeys,
    totalDuration,
    suggesting,
    onSuggest,
    onChange,
    onSeek,
    getCurrentTime,
}: BrollPanelProps) {
    const { t } = useTranslation();
    const [pickerMode, setPickerMode] = useState<
        { mode: 'add' } | { mode: 'swap'; insertId: string } | null
    >(null);
    const [search, setSearch] = useState('');
    const [folder, setFolder] = useState('all');
    const [drafts, setDrafts] = useState<
        Record<string, { start: string; end: string }>
    >({});

    const readyClips = useMemo(
        () => clips.filter((clip) => clip.status === 'ready'),
        [clips],
    );

    const sortedInserts = useMemo(
        () => [...inserts].sort((a, b) => a.start - b.start),
        [inserts],
    );

    const folderOptions = useMemo(() => {
        const customFolders = new Set(
            readyClips
                .map((clip) => clip.folder)
                .filter((folder): folder is string => folder !== null),
        );

        return Array.from(
            new Set(['all', ...folderKeys, ...customFolders]),
        ).sort();
    }, [readyClips, folderKeys]);

    function folderLabel(value: string) {
        if (value === 'all') {
            return t('videoEditor.broll.pickerAllFolders');
        }

        return folderKeys.includes(value)
            ? t(`broll.folders.${value}`)
            : value;
    }

    const filteredClips = useMemo(() => {
        const query = search.trim().toLowerCase();

        return readyClips.filter((clip) => {
            if (folder !== 'all' && clip.folder !== folder) {
                return false;
            }

            if (!query) {
                return true;
            }

            return `${clip.name} ${clip.description ?? ''} ${clip.tags.join(' ')}`
                .toLowerCase()
                .includes(query);
        });
    }, [readyClips, search, folder]);

    function openAddPicker() {
        setPickerMode({ mode: 'add' });
        setSearch('');
        setFolder('all');
    }

    function openSwapPicker(insertId: string) {
        setPickerMode({ mode: 'swap', insertId });
        setSearch('');
        setFolder('all');
    }

    function sanitizeInsertTimes(
        insert: BrollInsert,
        startValue: number,
        endValue: number,
    ) {
        const index = sortedInserts.findIndex(
            (candidate) => candidate.id === insert.id,
        );

        if (index < 0) {
            return null;
        }

        const previous =
            index > 0 ? sortedInserts[index - 1] : null;
        const next =
            index < sortedInserts.length - 1
                ? sortedInserts[index + 1]
                : null;

        const minStart = previous ? previous.end : 0;
        const maxEnd = next ? next.start : totalDuration;

        if (maxEnd - minStart < MIN_BROLL_SECONDS) {
            return null;
        }

        let start = round1(
            Math.min(
                Math.max(startValue, minStart),
                maxEnd - MIN_BROLL_SECONDS,
            ),
        );
        const duration = round1(
            Math.min(
                Math.max(endValue - startValue, MIN_BROLL_SECONDS),
                MAX_BROLL_SECONDS,
            ),
        );
        let end = round1(start + duration);

        if (end > maxEnd) {
            end = round1(maxEnd);
            start = round1(
                Math.max(
                    minStart,
                    end -
                        Math.min(
                            MAX_BROLL_SECONDS,
                            Math.max(
                                MIN_BROLL_SECONDS,
                                end - minStart,
                            ),
                        ),
                ),
            );
        }

        if (
            end - start < MIN_BROLL_SECONDS ||
            end - start > MAX_BROLL_SECONDS + 0.01
        ) {
            return null;
        }

        return { start: round1(start), end: round1(end) };
    }

    function commitInsertDraft(insert: BrollInsert) {
        const draft = drafts[insert.id];

        if (!draft) {
            return;
        }

        const start = Number(draft.start);
        const end = Number(draft.end);

        if (!Number.isFinite(start) || !Number.isFinite(end)) {
            setDrafts((current) => {
                const next = { ...current };
                delete next[insert.id];

                return next;
            });

            return;
        }

        const sanitized = sanitizeInsertTimes(insert, start, end);
        const clip = clips.find((candidate) => candidate.id === insert.clipId);
        const available = clip?.duration ?? MAX_BROLL_SECONDS;

        if (sanitized && sanitized.end - sanitized.start > available) {
            sanitized.end = Math.floor((sanitized.start + available) * 10) / 10;
        }

        if (!sanitized) {
            toast.error(t('videoEditor.broll.cannotFit'));
            setDrafts((current) => {
                const next = { ...current };
                delete next[insert.id];

                return next;
            });

            return;
        }

        onChange(
            inserts.map((candidate) =>
                candidate.id === insert.id
                    ? {
                          ...candidate,
                          start: sanitized.start,
                          end: sanitized.end,
                          trimStart: Math.max(
                              0,
                              Math.min(
                                  candidate.trimStart,
                                  available - (sanitized.end - sanitized.start),
                              ),
                          ),
                      }
                    : candidate,
            ),
        );

        setDrafts((current) => {
            const next = { ...current };
            delete next[insert.id];

            return next;
        });
    }

    function setDraftValue(
        insertId: string,
        field: 'start' | 'end',
        value: string,
    ) {
        setDrafts((current) => {
            const baseInsert = inserts.find(
                (candidate) => candidate.id === insertId,
            );
            const existing = current[insertId] ?? {
                start: String(baseInsert?.start ?? 0),
                end: String(baseInsert?.end ?? 0),
            };

            return {
                ...current,
                [insertId]: {
                    ...existing,
                    [field]: value,
                },
            };
        });
    }

    function ensureDraft(insert: BrollInsert) {
        setDrafts((current) =>
            current[insert.id]
                ? current
                : {
                      ...current,
                      [insert.id]: {
                          start: String(insert.start),
                          end: String(insert.end),
                      },
                  },
        );
    }

    function handleClipPicked(clip: BrollClipItem) {
        if (!pickerMode) {
            return;
        }

        if (pickerMode.mode === 'add') {
            addInsertAtCurrentTime(clip);
        } else {
            swapInsertClip(pickerMode.insertId, clip);
        }
    }

    function addInsertAtCurrentTime(clip: BrollClipItem) {
        const current = round1(Math.max(0, getCurrentTime()));
        const hasOverlap = sortedInserts.some(
            (insert) =>
                current >= insert.start && current < insert.end,
        );

        if (hasOverlap) {
            toast.error(t('videoEditor.broll.overlap'));

            return;
        }

        const next = sortedInserts.find(
            (insert) => insert.start >= current,
        );
        const nextStart = next ? next.start : totalDuration;
        const room = nextStart - current;

        if (room < MIN_BROLL_SECONDS) {
            toast.error(t('videoEditor.broll.noRoom'));

            return;
        }

        const length = round1(
            Math.min(3, clip.duration, room, MAX_BROLL_SECONDS),
        );

        if (length < MIN_BROLL_SECONDS) {
            toast.error(t('videoEditor.broll.noRoom'));

            return;
        }

        const end = round1(current + length);
        const trimStart = round1(
            Math.min(
                clip.best_start || 0,
                Math.max(0, clip.duration - length),
            ),
        );

        onChange([
            ...inserts,
            {
                id: crypto.randomUUID(),
                clipId: clip.id,
                src: clip.url,
                start: current,
                end,
                trimStart,
            },
        ]);

        setPickerMode(null);
        toast.success(t('videoEditor.broll.added'));
    }

    function swapInsertClip(insertId: string, clip: BrollClipItem) {
        const insert = inserts.find(
            (candidate) => candidate.id === insertId,
        );

        if (!insert) {
            return;
        }

        const index = sortedInserts.findIndex(
            (candidate) => candidate.id === insertId,
        );
        const next =
            index >= 0 && index < sortedInserts.length - 1
                ? sortedInserts[index + 1]
                : null;
        const nextStart = next ? next.start : totalDuration;
        const room = nextStart - insert.start;

        if (room < MIN_BROLL_SECONDS) {
            toast.error(t('videoEditor.broll.noRoom'));

            return;
        }

        const length = round1(
            Math.min(insert.end - insert.start, clip.duration, room),
        );

        if (length < MIN_BROLL_SECONDS) {
            toast.error(t('videoEditor.broll.noRoom'));

            return;
        }

        const end = round1(insert.start + length);
        const trimStart = round1(
            Math.min(
                clip.best_start || 0,
                Math.max(0, clip.duration - length),
            ),
        );

        onChange(
            inserts.map((candidate) =>
                candidate.id === insertId
                    ? {
                          ...candidate,
                          clipId: clip.id,
                          src: clip.url,
                          end,
                          trimStart,
                      }
                    : candidate,
            ),
        );

        setPickerMode(null);
        toast.success(t('videoEditor.broll.swapped'));
    }

    function removeInsert(insertId: string) {
        onChange(
            inserts.filter((candidate) => candidate.id !== insertId),
        );
    }

    return (
        <div className="flex flex-col gap-3">
            <p className="text-sm font-semibold">{t('videoEditor.broll.title')}</p>
            <button
                type="button"
                onClick={onSuggest}
                disabled={suggesting}
                className="flex items-center justify-center gap-1.5 rounded-full bg-[#1A2023] px-3 py-2 text-sm font-medium text-white hover:bg-[#2A3438] disabled:opacity-60"
            >
                {suggesting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                    <Wand2 className="h-4 w-4" />
                )}
                {t('videoEditor.broll.suggest')}
            </button>

            {clips.length === 0 ? (
                <Link
                    href="/broll"
                    className="text-xs text-gray-500 hover:underline"
                >
                    {t('videoEditor.broll.libraryEmpty')}
                </Link>
            ) : readyClips.length === 0 ? (
                <p className="text-xs text-gray-400">
                    {t('videoEditor.broll.noReadyClips')}
                </p>
            ) : null}

            <div className="flex flex-col gap-2">
                {sortedInserts.length === 0 && (
                    <p className="text-xs text-gray-400">
                        {t('videoEditor.broll.emptyState')}
                    </p>
                )}

                {sortedInserts.map((insert) => {
                    const clip = clips.find(
                        (candidate) => candidate.id === insert.clipId,
                    );
                    const draft = drafts[insert.id] ?? {
                        start: String(insert.start),
                        end: String(insert.end),
                    };

                    return (
                        <div
                            key={insert.id}
                            className="rounded-xl border border-gray-100 p-3"
                        >
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => onSeek(insert.start)}
                                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                                >
                                    {clip?.thumb ? (
                                        <img
                                            src={clip.thumb}
                                            alt=""
                                            className="h-10 w-7 rounded object-cover"
                                        />
                                    ) : (
                                        <div className="h-10 w-7 rounded bg-gray-100" />
                                    )}

                                    <span className="min-w-0">
                                        <span className="block truncate text-xs font-medium">
                                            {clip?.name ??
                                                t('videoEditor.broll.missingClip')}
                                        </span>
                                        <span className="text-xs text-gray-400">
                                            {t('videoEditor.broll.duration', {
                                                seconds: (
                                                    insert.end -
                                                    insert.start
                                                ).toFixed(1),
                                            })}
                                        </span>
                                    </span>
                                </button>

                                <button
                                    type="button"
                                    onClick={() =>
                                        openSwapPicker(insert.id)
                                    }
                                    title={t('videoEditor.broll.swap')}
                                    className="rounded p-1 text-gray-400 hover:bg-gray-100"
                                >
                                    <Replace className="h-3.5 w-3.5" />
                                </button>

                                <button
                                    type="button"
                                    onClick={() =>
                                        removeInsert(insert.id)
                                    }
                                    title={t('videoEditor.broll.remove')}
                                    className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            </div>

                            <div className="mt-2 grid grid-cols-2 gap-2">
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-500">
                                        {t('videoEditor.broll.start')}
                                    </label>

                                    <input
                                        type="number"
                                        min={0}
                                        max={totalDuration}
                                        step={0.1}
                                        value={draft.start}
                                        onFocus={() =>
                                            ensureDraft(insert)
                                        }
                                        onChange={(event) =>
                                            setDraftValue(
                                                insert.id,
                                                'start',
                                                event.target.value,
                                            )
                                        }
                                        onBlur={() =>
                                            commitInsertDraft(insert)
                                        }
                                        onKeyDown={(event) => {
                                            if (event.key === 'Enter') {
                                                event.preventDefault();
                                                commitInsertDraft(insert);
                                            }
                                        }}
                                        className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
                                    />
                                </div>

                                <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-500">
                                        {t('videoEditor.broll.end')}
                                    </label>

                                    <input
                                        type="number"
                                        min={0}
                                        max={totalDuration}
                                        step={0.1}
                                        value={draft.end}
                                        onFocus={() =>
                                            ensureDraft(insert)
                                        }
                                        onChange={(event) =>
                                            setDraftValue(
                                                insert.id,
                                                'end',
                                                event.target.value,
                                            )
                                        }
                                        onBlur={() =>
                                            commitInsertDraft(insert)
                                        }
                                        onKeyDown={(event) => {
                                            if (event.key === 'Enter') {
                                                event.preventDefault();
                                                commitInsertDraft(insert);
                                            }
                                        }}
                                        className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
                                    />
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            <button
                type="button"
                onClick={openAddPicker}
                className="flex items-center justify-center gap-1.5 rounded-lg border border-dashed border-gray-200 px-3 py-2 text-xs text-gray-500 hover:border-gray-400"
            >
                <Plus className="h-3.5 w-3.5" />
                {t('videoEditor.broll.add')}
            </button>

            {pickerMode && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
                    <div className="max-h-[85vh] w-full max-w-3xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
                        <div className="mb-4 flex items-center justify-between">
                            <h3 className="text-lg font-semibold">
                                {t('videoEditor.broll.pickerTitle')}
                            </h3>

                            <button
                                type="button"
                                onClick={() => setPickerMode(null)}
                                className="rounded p-1 text-gray-400 hover:bg-gray-100"
                            >
                                <X className="h-5 w-5" />
                            </button>
                        </div>

                        <div className="mb-3 grid gap-2 sm:grid-cols-2">
                            <div className="relative">
                                <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />

                                <input
                                    value={search}
                                    onChange={(event) =>
                                        setSearch(event.target.value)
                                    }
                                    placeholder={t(
                                        'videoEditor.broll.pickerSearchPlaceholder',
                                    )}
                                    className="w-full rounded-lg border border-gray-200 bg-white pl-9 pr-2.5 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
                                />
                            </div>

                            <select
                                value={folder}
                                onChange={(event) =>
                                    setFolder(event.target.value)
                                }
                                className="w-full rounded-lg border border-gray-200 bg-white px-2.5 py-1.5 text-sm text-gray-900 focus:border-gray-400 focus:outline-none"
                            >
                                {folderOptions.map((option) => (
                                    <option
                                        key={option}
                                        value={option}
                                    >
                                        {folderLabel(option)}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                            {filteredClips.map((clip) => (
                                <button
                                    key={clip.id}
                                    type="button"
                                    onClick={() =>
                                        handleClipPicked(clip)
                                    }
                                    className="text-left"
                                >
                                    <div className="aspect-[9/16] w-full overflow-hidden rounded-xl bg-black">
                                        {clip.thumb ? (
                                            <img
                                                src={clip.thumb}
                                                alt=""
                                                loading="lazy"
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            <div className="flex h-full items-center justify-center text-gray-600">
                                                <FileVideo className="h-6 w-6" />
                                            </div>
                                        )}
                                    </div>

                                    <span className="mt-1 block truncate text-xs">
                                        {clip.name}
                                    </span>
                                </button>
                            ))}

                            {filteredClips.length === 0 && (
                                <p className="col-span-full text-sm text-gray-400">
                                    {t('videoEditor.broll.noReadyClips')}
                                </p>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
