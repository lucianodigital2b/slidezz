import { Head, router, useForm } from '@inertiajs/react';
import i18n from 'i18next';
import {
    Calendar as CalendarIcon,
    ChevronLeft,
    ChevronRight,
    List,
    Grid,
    Plus,
    CheckCircle2,
    AlertCircle,
    XCircle,
    Copy,
    Trash2,
    CalendarClock,
    Check,
    ListChecks,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
    FacebookIcon,
    InstagramIcon,
    TikTokIcon,
} from '@/components/social-icons';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import { schedule } from '@/routes';
import {
    bulk as bulkSchedule,
    destroy as destroySchedule,
    duplicate as duplicateSchedule,
    store as storeSchedule,
    update as updateSchedule,
} from '@/routes/schedule';

interface ScheduleItem {
    id: number;
    group_id: string;
    status: string;
    publish_at: string;
    error_log: string | null;
    /** Id of the public TikTok post, set once the creator posts the inbox draft. */
    public_post_id: string | null;
    content_project: {
        id: number;
        title: string;
        video_url: string | null;
        caption: string;
        images: string[];
    };
    social_account: {
        id: number;
        handle: string;
        provider: string;
        avatar: string | null;
    };
}

interface SocialAccountOption {
    id: number;
    handle: string;
    provider: string;
    avatar: string | null;
}

interface ContentProjectOption {
    id: number;
    title: string;
    type: string;
    video_url: string | null;
}

interface DraftItem {
    id: number;
    title: string;
    type: string;
    updated_at: string;
    images: string[];
    video_url: string | null;
}

interface Props {
    schedules: ScheduleItem[];
    queue: ScheduleItem[];
    sent: ScheduleItem[];
    drafts: DraftItem[];
    socialAccounts: SocialAccountOption[];
    contentProjects: ContentProjectOption[];
    month: number;
    year: number;
    range: 'week' | 'month';
    rangeStart: string;
    statuses: string[];
    counts: {
        queue: number;
        drafts: number;
        sent: number;
    };
}

// One post scheduled to several accounts: one row per account sharing a group_id.
// `lead` carries the content and time, and its id addresses the whole group on the server.
interface PostGroup {
    key: string;
    lead: ScheduleItem;
    members: ScheduleItem[];
}

// TikTok and Instagram both cut captions at 2,200 characters.
const CAPTION_MAX = 2200;

const isMemberMovable = (s: ScheduleItem) =>
    s.status === 'pending' || s.status === 'failed';

// Movable = can change its date; published/publishing posts can only be duplicated.
const isMovable = (g: PostGroup) => g.members.some(isMemberMovable);

// Accounts can only change while no account has published the post yet.
const isEditable = (g: PostGroup) => g.members.every(isMemberMovable);

// TikTok only takes drafts (MEDIA_UPLOAD): "published" there means the draft
// reached the creator's inbox. It is live only once public_post_id is linked.
const isInTikTokInbox = (s: ScheduleItem) =>
    s.status === 'published' &&
    s.social_account.provider === 'tiktok' &&
    !s.public_post_id;

const groupStatus = (g: PostGroup) => {
    if (g.members.some((m) => m.status === 'failed')) {
        return 'failed';
    }

    if (g.members.every((m) => m.status === 'published')) {
        return g.members.some(isInTikTokInbox) ? 'inbox' : 'published';
    }

    if (g.members.some((m) => m.status === 'publishing')) {
        return 'publishing';
    }

    return 'pending';
};

const groupByPost = (items: ScheduleItem[]): PostGroup[] => {
    const groups = new Map<string, PostGroup>();

    for (const item of items) {
        const group = groups.get(item.group_id);

        if (group) {
            group.members.push(item);
        } else {
            groups.set(item.group_id, {
                key: item.group_id,
                lead: item,
                members: [item],
            });
        }
    }

    return [...groups.values()];
};

// Dates and times follow the app language, not the browser's.
const appLocale = () => (i18n.language === 'en' ? 'en-US' : 'pt-BR');

const capitalize = (text: string) =>
    text.charAt(0).toUpperCase() + text.slice(1);

const dateKey = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');

    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

const filterGroups = (
    groups: PostGroup[],
    calendarFilter: 'all' | 'drafts' | 'scheduled' | 'sent',
) =>
    groups.filter((g) =>
        g.members.some((s) => {
            if (calendarFilter === 'all') {
                return true;
            }

            if (calendarFilter === 'scheduled') {
                return s.status === 'pending' || s.status === 'publishing';
            }

            return s.status === calendarFilter;
        }),
    );

function ProviderBadge({ provider }: { provider: string }) {
    if (provider === 'tiktok') {
        return (
            <span
                className="inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-black text-white"
                title="TikTok"
            >
                <TikTokIcon className="size-2.5" />
            </span>
        );
    }

    if (provider === 'instagram') {
        return (
            <span
                className="inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-gradient-to-tr from-[#F77737] via-[#FD1D1D] to-[#833AB4] text-white"
                title="Instagram"
            >
                <InstagramIcon className="size-2.5" />
            </span>
        );
    }

    if (provider === 'facebook') {
        return (
            <span
                className="inline-flex size-4 shrink-0 items-center justify-center rounded-[4px] bg-[#0866FF] text-white"
                title="Facebook"
            >
                <FacebookIcon className="size-2.5" />
            </span>
        );
    }

    return null;
}

function PostChip({
    group,
    busy,
    onOpen,
    onDragEnd,
    compact = false,
    selected = false,
    selectMode = false,
    onToggleSelect,
}: {
    group: PostGroup;
    busy: boolean;
    onOpen: (group: PostGroup) => void;
    onDragEnd: () => void;
    compact?: boolean;
    selected?: boolean;
    selectMode?: boolean;
    onToggleSelect?: (group: PostGroup) => void;
}) {
    const { t } = useTranslation();
    const status = groupStatus(group);
    const failed = group.members.filter((m) => m.status === 'failed');
    const providers = [
        ...new Set(group.members.map((m) => m.social_account.provider)),
    ];
    const handles = group.members
        .map((m) => `@${m.social_account.handle}`)
        .join(', ');

    return (
        <div
            draggable={!busy && !selectMode}
            onDragStart={(e) => {
                e.dataTransfer.setData(
                    'text/schedule-id',
                    String(group.lead.id),
                );
                e.dataTransfer.effectAllowed = isMovable(group)
                    ? 'copyMove'
                    : 'copy';
            }}
            onDragEnd={onDragEnd}
            onClick={(e) => {
                // Ctrl/Cmd+click selects without entering select mode first.
                if (selectMode || e.ctrlKey || e.metaKey) {
                    e.preventDefault();
                    onToggleSelect?.(group);

                    return;
                }

                onOpen(group);
            }}
            className={`relative flex shrink-0 items-start gap-1.5 truncate rounded border p-1.5 text-xs shadow-sm hover:brightness-95 ${selectMode ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'} ${
                status === 'published'
                    ? 'border-green-200 bg-green-50 text-green-800'
                    : status === 'inbox'
                      ? 'border-amber-200 bg-amber-50 text-amber-800'
                      : status === 'failed'
                        ? 'border-red-300 bg-red-50 text-red-800'
                        : 'border-blue-200 bg-blue-50 text-blue-800'
            } ${selected ? 'ring-2 ring-gray-900 ring-inset' : ''}`}
        >
            {failed.length > 0 && (
                <TooltipProvider delayDuration={100}>
                    <Tooltip>
                        <TooltipTrigger asChild>
                            <div className="absolute -top-1.5 -right-1.5 z-10 cursor-help rounded-full border border-red-100 bg-white shadow-sm">
                                <AlertCircle
                                    className="h-3.5 w-3.5 text-red-500"
                                    fill="currentColor"
                                    stroke="white"
                                />
                            </div>
                        </TooltipTrigger>
                        <TooltipContent className="max-w-[250px] border-red-200 bg-red-50 text-xs break-words text-red-900 shadow-md">
                            <div className="flex items-start gap-2">
                                <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />
                                <div className="flex flex-col gap-1">
                                    <p className="font-semibold">
                                        {t('schedule.publishFailed')}
                                    </p>
                                    {failed.map((m) => (
                                        <p
                                            key={m.id}
                                            className="text-red-800/90"
                                        >
                                            {group.members.length > 1 && (
                                                <span className="font-medium">
                                                    @{m.social_account.handle}
                                                    :{' '}
                                                </span>
                                            )}
                                            {m.error_log ||
                                                t('schedule.unknownError')}
                                        </p>
                                    ))}
                                </div>
                            </div>
                        </TooltipContent>
                    </Tooltip>
                </TooltipProvider>
            )}
            {selected && <Check className="mt-0.5 h-3 w-3 shrink-0" />}
            {providers.map((p) => (
                <ProviderBadge key={p} provider={p} />
            ))}
            <div className="min-w-0 flex-1">
                <div
                    className="truncate font-medium"
                    title={`${group.lead.content_project.title} · ${handles}`}
                >
                    {formatTime(group.lead.publish_at)} -{' '}
                    {group.lead.content_project.title}
                </div>
                {!compact && (
                    <div className="mt-1 flex flex-wrap gap-1">
                        {group.members.map((m) => (
                            <span
                                key={m.id}
                                className="max-w-full truncate rounded-sm bg-white/80 px-1 text-[10px] font-semibold"
                            >
                                @{m.social_account.handle}
                            </span>
                        ))}
                    </div>
                )}
            </div>
        </div>
    );
}

// Falls back to the handle's initials when there is no avatar or the image
// fails to load (expired CDN links are common).
function AccountAvatar({
    src,
    handle,
}: {
    src: string | null;
    handle: string;
}) {
    const [failed, setFailed] = useState(false);

    if (src && !failed) {
        return (
            <img
                src={src}
                alt=""
                onError={() => setFailed(true)}
                className="h-6 w-6 shrink-0 rounded-full object-cover"
            />
        );
    }

    return (
        <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gray-100 text-[10px] font-semibold text-gray-600">
            {handle.slice(0, 2).toUpperCase()}
        </div>
    );
}

function AccountPicker({
    accounts,
    selected,
    onChange,
    disabled = false,
    showSelectAll = true,
}: {
    accounts: SocialAccountOption[];
    selected: number[];
    onChange: (ids: number[]) => void;
    disabled?: boolean;
    showSelectAll?: boolean;
}) {
    const { t } = useTranslation();

    if (accounts.length === 0) {
        return (
            <p className="text-xs text-gray-500">{t('schedule.noAccounts')}</p>
        );
    }

    const allSelected = accounts.every((a) => selected.includes(a.id));

    return (
        <div className="flex flex-col gap-1">
            {showSelectAll && accounts.length > 1 && !disabled && (
                <button
                    type="button"
                    className="self-end text-xs font-medium text-gray-500 hover:text-gray-900"
                    onClick={() =>
                        onChange(allSelected ? [] : accounts.map((a) => a.id))
                    }
                >
                    {allSelected
                        ? t('schedule.clear')
                        : t('schedule.selectAll')}
                </button>
            )}
            <div className="flex max-h-48 flex-col gap-0.5 overflow-y-auto rounded-md border border-input p-1">
                {accounts.map((account) => {
                    const checked = selected.includes(account.id);

                    return (
                        <label
                            key={account.id}
                            className={`flex items-center gap-2.5 rounded px-2 py-1.5 text-sm ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer hover:bg-gray-50'}`}
                        >
                            <Checkbox
                                checked={checked}
                                disabled={disabled}
                                onCheckedChange={() =>
                                    onChange(
                                        checked
                                            ? selected.filter(
                                                  (id) => id !== account.id,
                                              )
                                            : [...selected, account.id],
                                    )
                                }
                            />
                            <AccountAvatar
                                src={account.avatar}
                                handle={account.handle}
                            />
                            <span className="truncate">@{account.handle}</span>
                            <ProviderBadge provider={account.provider} />
                        </label>
                    );
                })}
            </div>
        </div>
    );
}

// "Today", "Tomorrow", "Yesterday" or "Wed, 14 Oct", in the browser's timezone.
const dayLabel = (d: Date) => {
    const startOf = (x: Date) =>
        new Date(x.getFullYear(), x.getMonth(), x.getDate()).getTime();
    const diff = Math.round((startOf(d) - startOf(new Date())) / 86_400_000);

    if (diff === 0) {
        return i18n.t('schedule.today');
    }

    if (diff === 1) {
        return i18n.t('schedule.tomorrow');
    }

    if (diff === -1) {
        return i18n.t('schedule.yesterday');
    }

    return d.toLocaleDateString(appLocale(), {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
        ...(d.getFullYear() !== new Date().getFullYear()
            ? { year: 'numeric' }
            : {}),
    });
};

// Consecutive runs of items on the same local day, in the order given.
function byDay<T>(items: T[], dateOf: (item: T) => Date) {
    const days: { key: string; label: string; items: T[] }[] = [];

    for (const item of items) {
        const d = dateOf(item);
        const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
        const last = days[days.length - 1];

        if (last?.key === key) {
            last.items.push(item);
        } else {
            days.push({ key, label: dayLabel(d), items: [item] });
        }
    }

    return days;
}

const formatTime = (iso: string) =>
    new Date(iso).toLocaleTimeString(appLocale(), {
        hour: '2-digit',
        minute: '2-digit',
    });

// Labels live in schedule.status.<key>.
const STATUS_PILL: Record<string, string> = {
    pending: 'bg-blue-50 text-blue-700',
    publishing: 'bg-[#F4F6F7] text-[#1A2023]',
    failed: 'bg-red-50 text-red-700',
    inbox: 'bg-amber-50 text-amber-700',
    published: 'bg-green-50 text-green-700',
};

/** Week view: minute the cursor points at in an hour cell, 0 in its top half and 30 in its bottom half. */
function halfHourAt(e: React.DragEvent<HTMLElement>): 0 | 30 {
    const rect = e.currentTarget.getBoundingClientRect();

    return e.clientY - rect.top > rect.height / 2 ? 30 : 0;
}

function Thumb({ src, video }: { src?: string; video?: string | null }) {
    if (src) {
        return (
            <img
                src={src}
                alt=""
                loading="lazy"
                className="h-12 w-9 shrink-0 rounded border border-gray-200 object-cover"
            />
        );
    }

    // Video posts have no slides: the first frame stands in for the cover.
    return video ? (
        <video
            src={`${video}#t=0.1`}
            muted
            playsInline
            preload="metadata"
            className="pointer-events-none h-12 w-9 shrink-0 rounded border border-gray-200 bg-gray-100 object-cover"
        />
    ) : (
        <div className="h-12 w-9 shrink-0 rounded border border-gray-200 bg-gray-100" />
    );
}

function DayHeader({ label, count }: { label: string; count: number }) {
    const { t } = useTranslation();

    return (
        <div className="sticky top-0 z-10 flex items-center justify-between border-y border-gray-200 bg-gray-50 px-6 py-2">
            <span className="text-sm font-semibold text-gray-900">{label}</span>
            <span className="text-xs text-gray-500">
                {t('schedule.postCount', { count })}
            </span>
        </div>
    );
}

function PostRow({
    group,
    onOpen,
    selected = false,
    selectMode = false,
    onToggleSelect,
}: {
    group: PostGroup;
    onOpen: (group: PostGroup) => void;
    selected?: boolean;
    selectMode?: boolean;
    onToggleSelect?: (group: PostGroup) => void;
}) {
    const { t } = useTranslation();
    const statusKey =
        groupStatus(group) in STATUS_PILL ? groupStatus(group) : 'pending';
    const failed = group.members.filter((m) => m.status === 'failed');
    const providers = [
        ...new Set(group.members.map((m) => m.social_account.provider)),
    ];

    return (
        <button
            type="button"
            aria-pressed={selectMode ? selected : undefined}
            onClick={(e) => {
                if (selectMode || e.ctrlKey || e.metaKey) {
                    onToggleSelect?.(group);

                    return;
                }

                onOpen(group);
            }}
            className={`flex w-full items-center gap-4 border-b border-gray-100 px-6 py-3 text-left transition-colors hover:bg-gray-50 ${selected ? 'bg-gray-50' : 'bg-white'}`}
        >
            {selectMode && (
                // A look-alike, not the Checkbox component: a button can't hold a button.
                <span
                    aria-hidden
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-[4px] border shadow-xs ${selected ? 'border-gray-900 bg-gray-900 text-white' : 'border-input bg-background'}`}
                >
                    {selected && <Check className="h-3 w-3" />}
                </span>
            )}
            <Thumb
                src={group.lead.content_project.images[0]}
                video={group.lead.content_project.video_url}
            />
            <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-gray-900">
                    {group.lead.content_project.title}
                </p>
                <div className="mt-1 flex min-w-0 items-center gap-1.5 text-xs text-gray-500">
                    {providers.map((p) => (
                        <span
                            key={p}
                            className="rounded-sm border border-gray-200"
                        >
                            <ProviderBadge provider={p} />
                        </span>
                    ))}
                    <span className="truncate">
                        {group.members
                            .map((m) => `@${m.social_account.handle}`)
                            .join(', ')}
                    </span>
                </div>
                {failed.length > 0 && (
                    <p className="mt-1 truncate text-xs text-red-600">
                        {failed[0].error_log || t('schedule.unknownError')}
                    </p>
                )}
            </div>
            <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_PILL[statusKey]}`}
            >
                {t(`schedule.status.${statusKey}`)}
            </span>
            <span className="w-14 shrink-0 text-right text-sm text-gray-700 tabular-nums">
                {formatTime(group.lead.publish_at)}
            </span>
        </button>
    );
}

// Value for <input type="datetime-local"> in the browser's timezone.
const toLocalInput = (d: Date) => {
    const pad = (n: number) => String(n).padStart(2, '0');

    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export default function Schedule({
    schedules = [],
    queue = [],
    sent = [],
    drafts = [],
    range = 'week',
    rangeStart,
    counts,
    contentProjects = [],
    socialAccounts = [],
}: Props) {
    const { t, i18n: i18nInstance } = useTranslation();
    // Recompute the date labels when the language changes.
    const language = i18nInstance.language;
    const [view, setView] = useState<'calendar' | 'list'>('calendar');
    const [listTab, setListTab] = useState<'queue' | 'drafts' | 'sent'>(
        'queue',
    );
    const [calendarFilter, setCalendarFilter] = useState<
        'all' | 'drafts' | 'scheduled' | 'sent'
    >('all');
    const [isModalOpen, setIsModalOpen] = useState(false);
    const [preview, setPreview] = useState<PostGroup | null>(null);
    const [copied, setCopied] = useState(false);
    const [previewAt, setPreviewAt] = useState('');
    const [previewAccounts, setPreviewAccounts] = useState<number[]>([]);
    const [previewCaption, setPreviewCaption] = useState('');
    const [confirmDelete, setConfirmDelete] = useState(false);
    const [busy, setBusy] = useState(false);
    const [dragOverKey, setDragOverKey] = useState<string | null>(null);
    // Dropped posts show at their new time right away (group_id → ISO time);
    // the entry goes away once the server answers, and a failure puts it back.
    const [optimisticTimes, setOptimisticTimes] = useState<
        Record<string, string>
    >({});
    const [accountFilter, setAccountFilter] = useState<number | 'all'>('all');
    // Bulk actions: lead ids of the selected posts.
    const [selectMode, setSelectMode] = useState(false);
    const [pickedIds, setSelected] = useState<number[]>([]);
    const [bulkTime, setBulkTime] = useState('');
    const [bulkTimeOpen, setBulkTimeOpen] = useState(false);
    const [bulkAccounts, setBulkAccounts] = useState<number[]>([]);
    const [bulkAccountsOpen, setBulkAccountsOpen] = useState(false);
    const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
    // The server decides what the calendar covers; navigation changes it.
    const calendarRange = range;
    const [now, setNow] = useState(new Date());
    const weekScrollRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        const id = window.setInterval(() => setNow(new Date()), 60_000);

        return () => window.clearInterval(id);
    }, []);

    // Ignore selected posts that no longer exist (deleted, merged) after a reload.
    const selected = useMemo(() => {
        const ids = new Set(
            [...schedules, ...queue, ...sent, ...drafts].map((s) => s.id),
        );

        return pickedIds.filter((id) => ids.has(id));
    }, [pickedIds, schedules, queue, sent, drafts]);

    const clearBulk = () => {
        setSelected([]);
        setSelectMode(false);
        setBulkTimeOpen(false);
        setBulkAccountsOpen(false);
        setConfirmBulkDelete(false);
    };

    // Esc leaves select mode, unless it is closing a dialog.
    useEffect(() => {
        const onKeyDown = (event: KeyboardEvent) => {
            if (
                event.key === 'Escape' &&
                !document.querySelector('[role="dialog"]')
            ) {
                clearBulk();
            }
        };

        window.addEventListener('keydown', onKeyDown);

        return () => window.removeEventListener('keydown', onKeyDown);
    }, []);

    const toggleSelect = (group: PostGroup) => {
        setSelectMode(true);
        setConfirmBulkDelete(false);
        setSelected((current) =>
            current.includes(group.lead.id)
                ? current.filter((id) => id !== group.lead.id)
                : [...current, group.lead.id],
        );
    };

    const today = now;

    const rangeStartDate = useMemo(() => {
        const [y, m, d] = rangeStart.split('-').map(Number);

        return new Date(y, m - 1, d);
    }, [rangeStart]);

    const weekDays = useMemo(
        () =>
            Array.from(
                { length: 7 },
                (_, i) =>
                    new Date(
                        rangeStartDate.getFullYear(),
                        rangeStartDate.getMonth(),
                        rangeStartDate.getDate() + i,
                    ),
            ),
        [rangeStartDate],
    );

    // The server sends the range's posts; each lands on its local day here.
    const groupsByDay = useMemo(() => {
        const days: Record<string, ScheduleItem[]> = {};

        for (const original of schedules) {
            // Only members the server will move (not published ones) jump ahead.
            const movedTo =
                isMemberMovable(original) && optimisticTimes[original.group_id];
            const item = movedTo
                ? { ...original, publish_at: movedTo }
                : original;
            const key = dateKey(new Date(item.publish_at));
            (days[key] ??= []).push(item);
        }

        return Object.fromEntries(
            Object.entries(days).map(([key, items]) => [
                key,
                groupByPost(items),
            ]),
        ) as Record<string, PostGroup[]>;
    }, [schedules, optimisticTimes]);

    // Queue runs from the next post on, Sent from the latest back: both come
    // ordered from the server, and grouping keeps that order.
    const listDays = useMemo(() => {
        const rows = (listTab === 'sent' ? sent : queue).filter(
            (s) =>
                accountFilter === 'all' ||
                s.social_account.id === accountFilter,
        );

        return byDay(groupByPost(rows), (g) => new Date(g.lead.publish_at));
    }, [listTab, queue, sent, accountFilter]);

    const draftDays = useMemo(
        () => byDay(drafts, (d) => new Date(d.updated_at)),
        [drafts],
    );

    const openPreview = (group: PostGroup) => {
        setPreview(group);
        setPreviewAt(toLocalInput(new Date(group.lead.publish_at)));
        setPreviewAccounts(group.members.map((m) => m.social_account.id));
        setPreviewCaption(group.lead.content_project.caption);
        setConfirmDelete(false);
    };

    // A video post (no slides) opens with the video in a column on the left.
    const previewVideo =
        preview && preview.lead.content_project.images.length === 0
            ? preview.lead.content_project.video_url
            : null;

    // Accounts offered in the preview: the connected ones plus any the post already uses.
    const previewAccountOptions = useMemo(() => {
        if (!preview) {
            return [];
        }

        const options = [...socialAccounts];

        for (const member of preview.members) {
            if (!options.some((a) => a.id === member.social_account.id)) {
                options.push(member.social_account);
            }
        }

        return options;
    }, [preview, socialAccounts]);
    const allPreviewAccounts = previewAccountOptions.every((a) =>
        previewAccounts.includes(a.id),
    );

    const sameIds = (a: number[], b: number[]) =>
        a.length === b.length && a.every((id) => b.includes(id));

    const requestOptions = (onSuccess?: () => void) => ({
        preserveScroll: true,
        preserveState: true,
        onStart: () => setBusy(true),
        onFinish: () => setBusy(false),
        onSuccess: () => onSuccess?.(),
        onError: (errs: Record<string, string>) => {
            toast.error(Object.values(errs)[0] ?? t('schedule.somethingWrong'));
        },
    });

    const submitBulk = (
        action: 'delete' | 'time' | 'accounts',
        payload: { time?: string; social_account_ids?: number[] } = {},
    ) => {
        router.post(
            bulkSchedule().url,
            { schedule_ids: selected, action, ...payload },
            requestOptions(() => {
                clearBulk();
                setBulkTime('');
                setBulkAccounts([]);
            }),
        );
    };

    // publish_at goes to the server as UTC ISO, so the local time picked is the time it posts.
    // Optimistic: the post jumps to its new slot at once and the save runs in
    // the background (async, so moving several in a row never cancels one).
    // Only a failure speaks up, and puts the post back where it was.
    const moveTo = (group: PostGroup, when: Date) => {
        const groupId = group.key;
        const iso = when.toISOString();
        // A second drop of the same post overrides this one; only the latest clears it.
        const settle = () =>
            setOptimisticTimes((current) => {
                if (current[groupId] !== iso) {
                    return current;
                }

                const next = { ...current };
                delete next[groupId];

                return next;
            });
        const fail = (message?: string) => {
            settle();
            toast.error(message ?? t('schedule.moveFailed'));
        };

        setOptimisticTimes((current) => ({ ...current, [groupId]: iso }));

        router.patch(
            updateSchedule(group.lead.id).url,
            { publish_at: iso },
            {
                async: true,
                preserveScroll: true,
                preserveState: true,
                onSuccess: settle,
                onError: (errs: Record<string, string>) =>
                    fail(Object.values(errs)[0]),
                onHttpException: () => {
                    fail();

                    return false;
                },
                onNetworkError: () => {
                    fail();

                    return false;
                },
                onCancel: settle,
            },
        );
    };

    // What the preview form changed against the post as loaded.
    const previewChanges = (group: PostGroup) => ({
        time:
            new Date(previewAt).getTime() !==
            new Date(group.lead.publish_at).getTime(),
        accounts: !sameIds(
            previewAccounts,
            group.members.map((m) => m.social_account.id),
        ),
        caption: previewCaption !== group.lead.content_project.caption,
    });

    const savePreview = (group: PostGroup) => {
        const payload: {
            publish_at?: string;
            social_account_ids?: number[];
            caption?: string;
        } = {};
        const when = new Date(previewAt);
        const changed = previewChanges(group);

        if (changed.time) {
            payload.publish_at = when.toISOString();
        }

        if (changed.accounts) {
            payload.social_account_ids = previewAccounts;
            // Accounts added to a failed post go out at the time shown, so send it along.
            payload.publish_at = when.toISOString();
        }

        if (changed.caption) {
            payload.caption = previewCaption;
        }

        router.patch(
            updateSchedule(group.lead.id).url,
            payload,
            requestOptions(() => setPreview(null)),
        );
    };

    const duplicateTo = (
        group: PostGroup,
        when: Date,
        onSuccess?: () => void,
    ) => {
        router.post(
            duplicateSchedule(group.lead.id).url,
            { publish_at: when.toISOString() },
            requestOptions(onSuccess),
        );
    };

    const deleteItem = (group: PostGroup) => {
        router.delete(
            destroySchedule(group.lead.id).url,
            requestOptions(() => setPreview(null)),
        );
    };

    const handleDrop = (
        e: React.DragEvent,
        target: Date,
        keepTime: boolean,
        // Week view: the half of the hour cell the post was dropped on (0 or 30).
        minutes?: number,
    ) => {
        e.preventDefault();
        setDragOverKey(null);

        const id = Number(e.dataTransfer.getData('text/schedule-id'));
        const item = Object.values(groupsByDay)
            .flat()
            .find((g) => g.lead.id === id);

        if (!item) {
            return;
        }

        const original = new Date(item.lead.publish_at);
        const when = keepTime
            ? new Date(
                  target.getFullYear(),
                  target.getMonth(),
                  target.getDate(),
                  original.getHours(),
                  original.getMinutes(),
              )
            : new Date(
                  target.getFullYear(),
                  target.getMonth(),
                  target.getDate(),
                  target.getHours(),
                  minutes ?? original.getMinutes(),
              );
        const copy = e.altKey || e.ctrlKey || e.metaKey || !isMovable(item);

        if (!copy && when.getTime() === original.getTime()) {
            return;
        }

        if (when <= new Date()) {
            toast.error(t('schedule.timePassed'));

            return;
        }

        if (copy) {
            duplicateTo(item, when);
        } else {
            moveTo(item, when);
        }
    };

    const copyCaption = async (caption: string) => {
        await navigator.clipboard.writeText(caption);
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
    };

    const { data, setData, post, processing, errors, reset, transform } =
        useForm({
            content_project_id: '',
            social_account_ids: (socialAccounts.length === 1
                ? [socialAccounts[0].id]
                : []) as number[],
            publish_at: '',
        });

    // The picker shows local time; the server gets UTC so the post goes out at the time picked.
    transform((form) => ({
        ...form,
        publish_at: form.publish_at
            ? new Date(form.publish_at).toISOString()
            : '',
    }));

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        post(storeSchedule().url, {
            onSuccess: () => {
                setIsModalOpen(false);
                reset();
            },
        });
    };

    const monthLabel = useMemo(
        () =>
            capitalize(
                rangeStartDate.toLocaleDateString(appLocale(), {
                    month: 'long',
                    year: 'numeric',
                }),
            ),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [rangeStartDate, language],
    );

    // Sunday-first short weekday names for the month header.
    const weekdayNames = useMemo(
        () =>
            Array.from({ length: 7 }, (_, i) =>
                new Date(2023, 0, 1 + i).toLocaleDateString(appLocale(), {
                    weekday: 'short',
                }),
            ),
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [language],
    );

    const weekLabel = useMemo(() => {
        const first = weekDays[0];
        const last = weekDays[6];
        const sameMonthYear =
            first.getFullYear() === last.getFullYear() &&
            first.getMonth() === last.getMonth();

        if (sameMonthYear) {
            return capitalize(
                first.toLocaleDateString(appLocale(), {
                    month: 'long',
                    year: 'numeric',
                }),
            );
        }

        const firstLabel = capitalize(
            first.toLocaleDateString(appLocale(), { month: 'short' }),
        );
        const lastLabel = capitalize(
            last.toLocaleDateString(appLocale(), { month: 'short' }),
        );

        if (first.getFullYear() === last.getFullYear()) {
            return `${firstLabel} - ${lastLabel} ${last.getFullYear()}`;
        }

        return `${firstLabel} ${first.getFullYear()} - ${lastLabel} ${last.getFullYear()}`;
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [weekDays, language]);

    const navigate = (delta: number) => {
        if (calendarRange === 'week') {
            const d = new Date(rangeStartDate);
            d.setDate(d.getDate() + delta * 7);
            router.get(
                schedule.url(),
                { range: 'week', date: dateKey(d) },
                {
                    preserveState: true,
                    replace: true,
                },
            );

            return;
        }

        const d = new Date(
            rangeStartDate.getFullYear(),
            rangeStartDate.getMonth() + delta,
            1,
        );
        router.get(
            schedule.url(),
            { range: 'month', date: dateKey(d) },
            {
                preserveState: true,
                replace: true,
            },
        );
    };

    const goToday = () => {
        router.get(
            schedule.url(),
            { range: calendarRange, date: dateKey(today) },
            {
                preserveState: true,
                replace: true,
            },
        );
    };

    const changeRange = (newRange: 'week' | 'month') => {
        if (newRange === calendarRange) {
            return;
        }

        let date = rangeStart;

        if (calendarRange === 'month' && newRange === 'week') {
            const [y, m] = rangeStart.split('-').map(Number);

            if (today.getFullYear() === y && today.getMonth() === m - 1) {
                date = dateKey(today);
            }
        }

        router.get(
            schedule.url(),
            { range: newRange, date },
            {
                preserveState: true,
                replace: true,
            },
        );
    };

    const calendarCells = useMemo(() => {
        const y = rangeStartDate.getFullYear();
        const m = rangeStartDate.getMonth();
        const firstDayOfMonth = new Date(y, m, 1).getDay();
        const daysInMonth = new Date(y, m + 1, 0).getDate();
        const cells: (Date | null)[] = [];

        for (let i = 0; i < firstDayOfMonth; i++) {
            cells.push(null);
        }

        for (let d = 1; d <= daysInMonth; d++) {
            cells.push(new Date(y, m, d));
        }

        const remainingCells = 42 - cells.length;

        for (let i = 0; i < remainingCells; i++) {
            cells.push(null);
        }

        return cells;
    }, [rangeStartDate]);

    useEffect(() => {
        if (view !== 'calendar' || calendarRange !== 'week') {
            return;
        }

        const current = new Date();
        const todayKey = dateKey(current);
        const hasToday = weekDays.some((day) => dateKey(day) === todayKey);
        const topHour = hasToday ? Math.max(0, current.getHours() - 1) : 7;

        const row = weekScrollRef.current?.querySelector<HTMLElement>(
            `[data-hour="${topHour}"]`,
        );

        if (weekScrollRef.current && row) {
            weekScrollRef.current.scrollTop = row.offsetTop;
        }
    }, [view, calendarRange, rangeStart, weekDays]);

    return (
        <>
            <Head title={t('schedule.title')} />

            <div className="flex h-full min-h-screen flex-col bg-white font-sans text-gray-900">
                {/* Top Navigation Bar */}
                <div className="flex items-center justify-between border-b border-gray-100 px-6 py-4">
                    <div className="flex items-center gap-3">
                        <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gray-100">
                            <Grid className="h-4 w-4 text-gray-700" />
                        </div>
                        <h1 className="text-lg font-semibold text-gray-900">
                            {t('schedule.title')}
                        </h1>
                    </div>

                    <div className="flex items-center gap-3">
                        <button className="p-2 text-gray-400 transition-colors hover:text-gray-600">
                            <CheckCircle2 className="h-5 w-5" />
                        </button>
                        <Button
                            type="button"
                            variant="outline"
                            aria-pressed={selectMode}
                            className={
                                selectMode
                                    ? 'border-gray-900 bg-gray-900 text-white hover:bg-gray-800 hover:text-white'
                                    : undefined
                            }
                            onClick={() =>
                                selectMode ? clearBulk() : setSelectMode(true)
                            }
                        >
                            <ListChecks className="mr-2 h-4 w-4" />
                            {selectMode
                                ? t('schedule.done')
                                : t('schedule.select')}
                        </Button>
                        <div className="flex rounded-lg border border-gray-200 bg-gray-50 p-1">
                            <button
                                onClick={() => setView('list')}
                                className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${view === 'list' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
                            >
                                <List className="h-4 w-4" />{' '}
                                {t('schedule.list')}
                            </button>
                            <button
                                onClick={() => setView('calendar')}
                                className={`flex items-center gap-2 rounded-md px-3 py-1.5 text-sm font-medium transition-colors ${view === 'calendar' ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-900'}`}
                            >
                                <CalendarIcon className="h-4 w-4" />{' '}
                                {t('schedule.calendar')}
                            </button>
                        </div>
                        <Button
                            className="ml-2 rounded-full bg-[#1A2023] text-white hover:bg-[#2A3438]"
                            onClick={() => setIsModalOpen(true)}
                        >
                            <Plus className="mr-2 h-4 w-4" />{' '}
                            {t('schedule.newPost')}
                        </Button>
                    </div>
                </div>

                {view === 'calendar' ? (
                    <>
                        {/* Sub Navigation Bar */}
                        <div className="flex items-center justify-between border-b border-gray-100 bg-white px-6 py-3">
                            <div className="flex items-center gap-4">
                                <div className="flex items-center gap-1">
                                    <button
                                        aria-label={t('schedule.previous')}
                                        onClick={() => navigate(-1)}
                                        className="rounded p-1 text-gray-500 transition-colors hover:bg-gray-100"
                                    >
                                        <ChevronLeft className="h-4 w-4" />
                                    </button>
                                    <button
                                        aria-label={t('schedule.next')}
                                        onClick={() => navigate(1)}
                                        className="rounded p-1 text-gray-500 transition-colors hover:bg-gray-100"
                                    >
                                        <ChevronRight className="h-4 w-4" />
                                    </button>
                                </div>

                                <span className="text-sm font-semibold text-gray-900">
                                    {calendarRange === 'month'
                                        ? monthLabel
                                        : weekLabel}
                                </span>

                                <button
                                    onClick={goToday}
                                    className="rounded-md border border-gray-200 bg-white px-3 py-1 text-sm font-medium text-gray-600 transition-colors hover:bg-gray-50"
                                >
                                    {t('schedule.today')}
                                </button>

                                <select
                                    value={calendarRange}
                                    onChange={(e) =>
                                        changeRange(
                                            e.target.value as 'week' | 'month',
                                        )
                                    }
                                    className="flex cursor-pointer items-center gap-2 bg-transparent font-medium text-gray-500 transition-colors outline-none hover:text-gray-900"
                                >
                                    <option value="week">
                                        {t('schedule.week')}
                                    </option>
                                    <option value="month">
                                        {t('schedule.month')}
                                    </option>
                                </select>
                            </div>

                            <div className="flex items-center gap-6 text-sm text-gray-500">
                                <select
                                    value={calendarFilter}
                                    onChange={(e) =>
                                        setCalendarFilter(
                                            e.target.value as
                                                | 'all'
                                                | 'drafts'
                                                | 'scheduled'
                                                | 'sent',
                                        )
                                    }
                                    className="flex cursor-pointer items-center gap-2 bg-transparent font-medium text-gray-500 transition-colors outline-none hover:text-gray-900"
                                >
                                    <option value="all">
                                        {t('schedule.filterAll')}
                                    </option>
                                    <option value="drafts">
                                        {t('schedule.filterDrafts')}
                                    </option>
                                    <option value="scheduled">
                                        {t('schedule.filterScheduled')}
                                    </option>
                                    <option value="sent">
                                        {t('schedule.filterSent')}
                                    </option>
                                </select>
                            </div>
                        </div>

                        {/* Calendar Grid Area */}
                        <div className="flex flex-1 flex-col overflow-hidden bg-white">
                            {calendarRange === 'month' ? (
                                <>
                                    {/* Days Header */}
                                    <div className="grid grid-cols-7 border-b border-gray-200 bg-gray-50">
                                        {weekdayNames.map((day) => (
                                            <div
                                                key={day}
                                                className="border-r border-gray-200 py-2 text-center text-xs font-semibold tracking-wider text-gray-500 uppercase last:border-r-0"
                                            >
                                                {day}
                                            </div>
                                        ))}
                                    </div>

                                    {/* Calendar Grid */}
                                    <div className="grid flex-1 grid-cols-7 grid-rows-[repeat(6,minmax(110px,auto))] gap-px overflow-y-auto bg-gray-200">
                                        {calendarCells.map((dayDate, index) => {
                                            const isTodayCell =
                                                !!dayDate &&
                                                dateKey(dayDate) ===
                                                    dateKey(today);
                                            const dayKey = dayDate
                                                ? dateKey(dayDate)
                                                : null;
                                            const dayGroups = dayDate
                                                ? filterGroups(
                                                      groupsByDay[
                                                          dayKey ?? ''
                                                      ] ?? [],
                                                      calendarFilter,
                                                  )
                                                : [];
                                            const isPastDay =
                                                !!dayDate &&
                                                new Date(
                                                    dayDate.getFullYear(),
                                                    dayDate.getMonth(),
                                                    dayDate.getDate(),
                                                    23,
                                                    59,
                                                ) < today;

                                            return (
                                                <div
                                                    key={dayKey ?? index}
                                                    onDragOver={(e) => {
                                                        if (
                                                            !dayDate ||
                                                            isPastDay
                                                        ) {
                                                            return;
                                                        }

                                                        e.preventDefault();
                                                        e.dataTransfer.dropEffect =
                                                            e.altKey ||
                                                            e.ctrlKey ||
                                                            e.metaKey
                                                                ? 'copy'
                                                                : 'move';

                                                        if (
                                                            dragOverKey !==
                                                            dayKey
                                                        ) {
                                                            setDragOverKey(
                                                                dayKey,
                                                            );
                                                        }
                                                    }}
                                                    onDragLeave={(e) => {
                                                        if (
                                                            !e.currentTarget.contains(
                                                                e.relatedTarget as Node,
                                                            )
                                                        ) {
                                                            setDragOverKey(
                                                                null,
                                                            );
                                                        }
                                                    }}
                                                    onDrop={(e) =>
                                                        dayDate &&
                                                        !isPastDay &&
                                                        handleDrop(
                                                            e,
                                                            dayDate,
                                                            true,
                                                        )
                                                    }
                                                    className={`min-h-[100px] p-2 ${dayDate && dragOverKey === dayKey ? 'bg-[#1A2023]/10 ring-2 ring-[#1A2023]/30 ring-inset' : dayDate ? 'bg-white hover:bg-gray-50/50' : 'bg-gray-50/50'} group relative flex flex-col gap-1 transition-colors`}
                                                >
                                                    {dayDate && (
                                                        <>
                                                            <div className="mb-1 flex items-start justify-between">
                                                                <span
                                                                    className={`flex h-7 w-7 items-center justify-center rounded-full text-sm font-medium ${isTodayCell ? 'bg-[#1A2023] text-white' : 'text-gray-700'}`}
                                                                >
                                                                    {dayDate.getDate()}
                                                                </span>
                                                                <button
                                                                    onClick={() => {
                                                                        if (
                                                                            isPastDay &&
                                                                            !isTodayCell
                                                                        ) {
                                                                            return;
                                                                        }

                                                                        const defaultTime =
                                                                            isTodayCell
                                                                                ? toLocalInput(
                                                                                      new Date(
                                                                                          today.getTime() +
                                                                                              60 *
                                                                                                  60 *
                                                                                                  1000,
                                                                                      ),
                                                                                  )
                                                                                : toLocalInput(
                                                                                      new Date(
                                                                                          dayDate.getFullYear(),
                                                                                          dayDate.getMonth(),
                                                                                          dayDate.getDate(),
                                                                                          12,
                                                                                          0,
                                                                                      ),
                                                                                  );

                                                                        setData(
                                                                            'publish_at',
                                                                            defaultTime,
                                                                        );
                                                                        setIsModalOpen(
                                                                            true,
                                                                        );
                                                                    }}
                                                                    className={`p-1 transition-opacity ${
                                                                        isPastDay &&
                                                                        !isTodayCell
                                                                            ? 'cursor-not-allowed opacity-0'
                                                                            : 'text-gray-400 opacity-0 group-hover:opacity-100 hover:text-[#1A2023]'
                                                                    }`}
                                                                >
                                                                    <Plus className="h-4 w-4" />
                                                                </button>
                                                            </div>
                                                            <div className="mt-1 flex flex-col gap-1.5 pb-1">
                                                                {dayGroups.map(
                                                                    (group) => (
                                                                        <PostChip
                                                                            selected={selected.includes(
                                                                                group
                                                                                    .lead
                                                                                    .id,
                                                                            )}
                                                                            selectMode={
                                                                                selectMode
                                                                            }
                                                                            onToggleSelect={
                                                                                toggleSelect
                                                                            }
                                                                            key={
                                                                                group.key
                                                                            }
                                                                            group={
                                                                                group
                                                                            }
                                                                            busy={
                                                                                busy
                                                                            }
                                                                            onOpen={
                                                                                openPreview
                                                                            }
                                                                            onDragEnd={() =>
                                                                                setDragOverKey(
                                                                                    null,
                                                                                )
                                                                            }
                                                                        />
                                                                    ),
                                                                )}
                                                            </div>
                                                        </>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </>
                            ) : (
                                <>
                                    {/* Week view header */}
                                    <div className="flex border-b border-gray-200 bg-white">
                                        <div className="w-16 shrink-0 border-r border-gray-100" />
                                        {weekDays.map((day) => {
                                            const isTodayColumn =
                                                dateKey(day) === dateKey(today);

                                            return (
                                                <div
                                                    key={dateKey(day)}
                                                    className={`flex-1 border-r border-gray-100 px-2 py-3 text-center last:border-r-0 ${
                                                        isTodayColumn
                                                            ? 'border-b-2 border-[#1A2023] font-semibold text-gray-900'
                                                            : 'text-gray-500'
                                                    }`}
                                                >
                                                    <span className="text-sm">
                                                        {capitalize(
                                                            day.toLocaleDateString(
                                                                appLocale(),
                                                                {
                                                                    weekday:
                                                                        'long',
                                                                },
                                                            ),
                                                        )}
                                                    </span>
                                                    <span className="ml-2 text-sm">
                                                        {day.getDate()}
                                                    </span>
                                                </div>
                                            );
                                        })}
                                    </div>

                                    {/* Week view body */}
                                    <div
                                        ref={weekScrollRef}
                                        className="relative max-h-[calc(100vh-16rem)] flex-1 overflow-y-auto"
                                    >
                                        {Array.from(
                                            { length: 24 },
                                            (_, hour) => {
                                                const hourLabel =
                                                    appLocale() === 'en-US'
                                                        ? new Date(
                                                              2000,
                                                              0,
                                                              1,
                                                              hour,
                                                          ).toLocaleTimeString(
                                                              'en-US',
                                                              {
                                                                  hour: 'numeric',
                                                              },
                                                          )
                                                        : `${String(hour).padStart(2, '0')}:00`;

                                                return (
                                                    <div
                                                        key={hour}
                                                        data-hour={hour}
                                                        className="flex min-h-20 border-b border-gray-100 last:border-b-0"
                                                    >
                                                        <div className="w-16 shrink-0 border-r border-gray-100 pt-0.5 pr-2 text-right text-[11px] text-gray-400">
                                                            {hourLabel}
                                                        </div>
                                                        {weekDays.map((day) => {
                                                            const dayKey =
                                                                dateKey(day);
                                                            const cellKey = `${dayKey}-${hour}`;
                                                            const isTodayColumn =
                                                                dayKey ===
                                                                dateKey(today);
                                                            const isPastCell =
                                                                new Date(
                                                                    day.getFullYear(),
                                                                    day.getMonth(),
                                                                    day.getDate(),
                                                                    hour,
                                                                    59,
                                                                ) < today;
                                                            const isNowHour =
                                                                isTodayColumn &&
                                                                hour ===
                                                                    today.getHours();
                                                            const defaultTime =
                                                                isNowHour
                                                                    ? toLocalInput(
                                                                          new Date(
                                                                              today.getTime() +
                                                                                  60 *
                                                                                      60 *
                                                                                      1000,
                                                                          ),
                                                                      )
                                                                    : toLocalInput(
                                                                          new Date(
                                                                              day.getFullYear(),
                                                                              day.getMonth(),
                                                                              day.getDate(),
                                                                              hour,
                                                                              0,
                                                                          ),
                                                                      );
                                                            const cellGroups =
                                                                filterGroups(
                                                                    groupsByDay[
                                                                        dayKey
                                                                    ] ?? [],
                                                                    calendarFilter,
                                                                )
                                                                    .filter(
                                                                        (g) =>
                                                                            new Date(
                                                                                g
                                                                                    .lead
                                                                                    .publish_at,
                                                                            ).getHours() ===
                                                                            hour,
                                                                    )
                                                                    .sort(
                                                                        (
                                                                            a,
                                                                            b,
                                                                        ) =>
                                                                            new Date(
                                                                                a
                                                                                    .lead
                                                                                    .publish_at,
                                                                            ).getTime() -
                                                                            new Date(
                                                                                b
                                                                                    .lead
                                                                                    .publish_at,
                                                                            ).getTime(),
                                                                    );

                                                            return (
                                                                <div
                                                                    key={
                                                                        cellKey
                                                                    }
                                                                    onDragOver={(
                                                                        e,
                                                                    ) => {
                                                                        if (
                                                                            isPastCell
                                                                        ) {
                                                                            return;
                                                                        }

                                                                        e.preventDefault();
                                                                        e.dataTransfer.dropEffect =
                                                                            e.altKey ||
                                                                            e.ctrlKey ||
                                                                            e.metaKey
                                                                                ? 'copy'
                                                                                : 'move';

                                                                        const halfKey = `${cellKey}:${halfHourAt(e)}`;

                                                                        if (
                                                                            dragOverKey !==
                                                                            halfKey
                                                                        ) {
                                                                            setDragOverKey(
                                                                                halfKey,
                                                                            );
                                                                        }
                                                                    }}
                                                                    onDragLeave={(
                                                                        e,
                                                                    ) => {
                                                                        if (
                                                                            !e.currentTarget.contains(
                                                                                e.relatedTarget as Node,
                                                                            )
                                                                        ) {
                                                                            setDragOverKey(
                                                                                null,
                                                                            );
                                                                        }
                                                                    }}
                                                                    onDrop={(
                                                                        e,
                                                                    ) => {
                                                                        if (
                                                                            isPastCell
                                                                        ) {
                                                                            return;
                                                                        }

                                                                        handleDrop(
                                                                            e,
                                                                            new Date(
                                                                                day.getFullYear(),
                                                                                day.getMonth(),
                                                                                day.getDate(),
                                                                                hour,
                                                                            ),
                                                                            false,
                                                                            halfHourAt(
                                                                                e,
                                                                            ),
                                                                        );
                                                                    }}
                                                                    className={`group relative flex min-w-0 flex-1 flex-col gap-1 border-r border-gray-100 p-1 transition-colors last:border-r-0 ${
                                                                        isPastCell
                                                                            ? 'bg-gray-50/60'
                                                                            : 'bg-white'
                                                                    }`}
                                                                >
                                                                    {dragOverKey?.startsWith(
                                                                        `${cellKey}:`,
                                                                    ) && (
                                                                        <div
                                                                            className={`pointer-events-none absolute inset-x-0 z-10 flex h-1/2 items-start justify-end bg-[#1A2023]/10 ring-2 ring-[#1A2023]/30 ring-inset ${dragOverKey.endsWith(':30') ? 'bottom-0' : 'top-0'}`}
                                                                        >
                                                                            <span className="m-1 rounded bg-[#1A2023] px-1.5 py-0.5 text-[10px] font-medium text-white tabular-nums">
                                                                                {String(
                                                                                    hour,
                                                                                ).padStart(
                                                                                    2,
                                                                                    '0',
                                                                                )}

                                                                                :
                                                                                {dragOverKey.endsWith(
                                                                                    ':30',
                                                                                )
                                                                                    ? '30'
                                                                                    : '00'}
                                                                            </span>
                                                                        </div>
                                                                    )}
                                                                    <div className="flex flex-col gap-1 pr-5 pb-1">
                                                                        {cellGroups.map(
                                                                            (
                                                                                group,
                                                                            ) => (
                                                                                <PostChip
                                                                                    selected={selected.includes(
                                                                                        group
                                                                                            .lead
                                                                                            .id,
                                                                                    )}
                                                                                    selectMode={
                                                                                        selectMode
                                                                                    }
                                                                                    onToggleSelect={
                                                                                        toggleSelect
                                                                                    }
                                                                                    key={
                                                                                        group.key
                                                                                    }
                                                                                    group={
                                                                                        group
                                                                                    }
                                                                                    busy={
                                                                                        busy
                                                                                    }
                                                                                    onOpen={
                                                                                        openPreview
                                                                                    }
                                                                                    onDragEnd={() =>
                                                                                        setDragOverKey(
                                                                                            null,
                                                                                        )
                                                                                    }
                                                                                    compact
                                                                                />
                                                                            ),
                                                                        )}
                                                                    </div>
                                                                    {!isPastCell && (
                                                                        <button
                                                                            onClick={() => {
                                                                                setData(
                                                                                    'publish_at',
                                                                                    defaultTime,
                                                                                );
                                                                                setIsModalOpen(
                                                                                    true,
                                                                                );
                                                                            }}
                                                                            className="absolute top-1 right-1 z-10 p-1 text-gray-400 opacity-0 group-hover:opacity-100 hover:text-[#1A2023]"
                                                                        >
                                                                            <Plus className="h-4 w-4" />
                                                                        </button>
                                                                    )}
                                                                    {isNowHour && (
                                                                        <div
                                                                            className="pointer-events-none absolute inset-x-0 z-10"
                                                                            style={{
                                                                                top: `${
                                                                                    ((today.getMinutes() +
                                                                                        today.getSeconds() /
                                                                                            60) /
                                                                                        60) *
                                                                                    100
                                                                                }%`,
                                                                            }}
                                                                        >
                                                                            <div className="absolute left-0 h-2 w-2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-red-500" />
                                                                            <div className="absolute right-0 left-0 h-[2px] bg-red-500" />
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            );
                                                        })}
                                                    </div>
                                                );
                                            },
                                        )}
                                    </div>
                                </>
                            )}
                        </div>
                    </>
                ) : (
                    <>
                        {/* List View Navigation Bar */}
                        <div className="flex items-center justify-between border-b border-gray-100 bg-white px-6 py-3">
                            <div className="flex items-center gap-6">
                                <button
                                    className={`-mb-3 border-b-2 pb-3 text-sm font-medium transition-colors ${listTab === 'queue' ? 'border-black text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
                                    onClick={() => setListTab('queue')}
                                >
                                    {t('schedule.queue')}{' '}
                                    <span className="ml-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                                        {counts.queue}
                                    </span>
                                </button>
                                <button
                                    className={`-mb-3 border-b-2 pb-3 text-sm font-medium transition-colors ${listTab === 'drafts' ? 'border-black text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
                                    onClick={() => setListTab('drafts')}
                                >
                                    {t('schedule.drafts')}{' '}
                                    <span className="ml-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                                        {counts.drafts}
                                    </span>
                                </button>
                                <button
                                    className={`-mb-3 border-b-2 pb-3 text-sm font-medium transition-colors ${listTab === 'sent' ? 'border-black text-gray-900' : 'border-transparent text-gray-500 hover:text-gray-900'}`}
                                    onClick={() => setListTab('sent')}
                                >
                                    {t('schedule.sent')}{' '}
                                    <span className="ml-1.5 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                                        {counts.sent}
                                    </span>
                                </button>
                            </div>

                            {listTab !== 'drafts' &&
                                socialAccounts.length > 1 && (
                                    <select
                                        value={accountFilter}
                                        onChange={(e) =>
                                            setAccountFilter(
                                                e.target.value === 'all'
                                                    ? 'all'
                                                    : Number(e.target.value),
                                            )
                                        }
                                        className="cursor-pointer bg-transparent text-sm font-medium text-gray-500 transition-colors outline-none hover:text-gray-900"
                                    >
                                        <option value="all">
                                            {t('schedule.allAccounts')}
                                        </option>
                                        {socialAccounts.map((a) => (
                                            <option key={a.id} value={a.id}>
                                                @{a.handle}
                                            </option>
                                        ))}
                                    </select>
                                )}
                        </div>

                        {listTab !== 'drafts' && listDays.length > 0 && (
                            <div className="flex-1 overflow-y-auto pb-20">
                                {listDays.map((day) => (
                                    <section key={day.key}>
                                        <DayHeader
                                            label={day.label}
                                            count={day.items.length}
                                        />
                                        {day.items.map((group) => (
                                            <PostRow
                                                selected={selected.includes(
                                                    group.lead.id,
                                                )}
                                                selectMode={selectMode}
                                                onToggleSelect={toggleSelect}
                                                key={group.key}
                                                group={group}
                                                onOpen={openPreview}
                                            />
                                        ))}
                                    </section>
                                ))}
                            </div>
                        )}

                        {listTab === 'drafts' && draftDays.length > 0 && (
                            <div className="flex-1 overflow-y-auto pb-20">
                                {draftDays.map((day) => (
                                    <section key={day.key}>
                                        <DayHeader
                                            label={day.label}
                                            count={day.items.length}
                                        />
                                        {day.items.map((draft) => (
                                            <button
                                                key={draft.id}
                                                type="button"
                                                onClick={() => {
                                                    setData(
                                                        'content_project_id',
                                                        String(draft.id),
                                                    );
                                                    setIsModalOpen(true);
                                                }}
                                                className="flex w-full items-center gap-4 border-b border-gray-100 bg-white px-6 py-3 text-left transition-colors hover:bg-gray-50"
                                            >
                                                <Thumb
                                                    src={draft.images[0]}
                                                    video={draft.video_url}
                                                />
                                                <p className="min-w-0 flex-1 truncate text-sm font-medium text-gray-900">
                                                    {draft.title}
                                                </p>
                                                <span className="shrink-0 rounded-full bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">
                                                    {t('schedule.draft')}
                                                </span>
                                                <span className="w-14 shrink-0 text-right text-sm text-gray-700 tabular-nums">
                                                    {formatTime(
                                                        draft.updated_at,
                                                    )}
                                                </span>
                                            </button>
                                        ))}
                                    </section>
                                ))}
                            </div>
                        )}

                        {/* List View Empty State */}
                        {(listTab === 'drafts' ? draftDays : listDays)
                            .length === 0 && (
                            <div className="flex flex-1 flex-col items-center justify-center bg-gray-50/50 pb-20">
                                <div className="flex max-w-sm flex-col items-center text-center">
                                    {/* Stacked Cards Illustration */}
                                    <div className="relative mb-8 flex h-48 w-64 justify-center">
                                        <div className="absolute inset-x-0 bottom-0 flex flex-col items-center gap-3">
                                            {[1, 2, 3].map((i) => (
                                                <div
                                                    key={i}
                                                    className={`relative flex h-16 w-56 items-center rounded-lg border border-gray-200 bg-white p-3 shadow-sm z-${10 + i}`}
                                                >
                                                    <div className="flex flex-1 flex-col gap-2">
                                                        <div className="h-1.5 w-3/4 rounded-full bg-gray-200" />
                                                        <div className="h-1.5 w-1/2 rounded-full bg-gray-100" />
                                                    </div>
                                                    <div className="ml-4 h-10 w-10 rounded-md bg-gray-100" />
                                                </div>
                                            ))}
                                        </div>
                                        {/* Abstract curved arrow */}
                                        <svg
                                            className="absolute top-1/4 -right-4 h-32 w-12 text-gray-300"
                                            fill="none"
                                            viewBox="0 0 48 128"
                                            stroke="currentColor"
                                        >
                                            <path
                                                strokeLinecap="round"
                                                strokeLinejoin="round"
                                                strokeWidth="1.5"
                                                d="M24 8L32 0L40 8M32 0v64c0 17.673-14.327 32-32 32"
                                            />
                                        </svg>
                                    </div>

                                    <h3 className="mb-2 text-base font-semibold text-gray-900">
                                        {listTab === 'sent'
                                            ? t('schedule.emptySentTitle')
                                            : listTab === 'drafts'
                                              ? t('schedule.emptyDraftsTitle')
                                              : t('schedule.emptyQueueTitle')}
                                    </h3>
                                    <p className="mb-6 text-sm text-gray-500">
                                        {listTab === 'sent'
                                            ? t('schedule.emptySentHint')
                                            : t('schedule.emptyQueueHint')}
                                    </p>

                                    <Button
                                        className="rounded-full border border-[#1A2023]/25 bg-[#1A2023] font-semibold text-white shadow-sm hover:bg-[#2A3438]"
                                        onClick={() => setIsModalOpen(true)}
                                    >
                                        <Plus className="mr-2 h-4 w-4" />{' '}
                                        {t('schedule.newPost')}
                                    </Button>
                                </div>
                            </div>
                        )}
                    </>
                )}
            </div>

            {selectMode && (
                <div
                    role="toolbar"
                    aria-label={t('schedule.bulkActions')}
                    className="fixed bottom-6 left-1/2 z-40 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 flex-wrap items-center gap-1 rounded-xl border bg-background p-1.5 shadow-lg"
                >
                    <span className="px-3 text-sm font-medium tabular-nums">
                        {selected.length === 0
                            ? t('schedule.clickToSelect')
                            : t('schedule.selectedCount', {
                                  count: selected.length,
                              })}
                    </span>
                    <div className="mx-1 h-5 w-px bg-gray-200" />
                    {bulkTimeOpen ? (
                        <div className="flex items-center gap-1">
                            <input
                                type="time"
                                aria-label={t('schedule.newTime')}
                                value={bulkTime}
                                autoFocus
                                onChange={(e) => setBulkTime(e.target.value)}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter' && bulkTime) {
                                        submitBulk('time', { time: bulkTime });
                                    }
                                }}
                                className="h-8 rounded-md border border-input bg-background px-2 text-sm shadow-xs focus:ring-2 focus:ring-ring focus:outline-none"
                            />
                            <Button
                                type="button"
                                size="sm"
                                disabled={
                                    busy || !bulkTime || selected.length === 0
                                }
                                onClick={() =>
                                    submitBulk('time', { time: bulkTime })
                                }
                            >
                                {t('schedule.apply')}
                            </Button>
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => setBulkTimeOpen(false)}
                            >
                                {t('schedule.cancel')}
                            </Button>
                        </div>
                    ) : (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            disabled={busy || selected.length === 0}
                            onClick={() => {
                                setBulkTimeOpen(true);
                                setConfirmBulkDelete(false);
                            }}
                        >
                            <CalendarClock className="mr-1.5 h-4 w-4" />
                            {t('schedule.changeTime')}
                        </Button>
                    )}
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        disabled={busy || selected.length === 0}
                        onClick={() => {
                            setBulkAccountsOpen(true);
                            setConfirmBulkDelete(false);
                        }}
                    >
                        <Users className="mr-1.5 h-4 w-4" />
                        {t('schedule.changeAccounts')}
                    </Button>
                    <Button
                        type="button"
                        variant={confirmBulkDelete ? 'destructive' : 'ghost'}
                        size="sm"
                        className={
                            confirmBulkDelete
                                ? undefined
                                : 'text-red-600 hover:bg-red-50 hover:text-red-700'
                        }
                        disabled={busy || selected.length === 0}
                        onClick={() =>
                            confirmBulkDelete
                                ? submitBulk('delete')
                                : setConfirmBulkDelete(true)
                        }
                    >
                        <Trash2 className="mr-1.5 h-4 w-4" />
                        {confirmBulkDelete
                            ? t('schedule.deleteCount', {
                                  count: selected.length,
                              })
                            : t('schedule.delete')}
                    </Button>
                    <div className="mx-1 h-5 w-px bg-gray-200" />
                    <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        aria-label={t('schedule.leaveSelect')}
                        onClick={clearBulk}
                    >
                        <X className="h-4 w-4" />
                    </Button>
                </div>
            )}

            <Dialog open={bulkAccountsOpen} onOpenChange={setBulkAccountsOpen}>
                <DialogContent className="sm:max-w-md">
                    <DialogHeader>
                        <DialogTitle>
                            {t('schedule.changeAccounts')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('schedule.changeAccountsDescription', {
                                count: selected.length,
                            })}
                        </DialogDescription>
                    </DialogHeader>
                    <AccountPicker
                        accounts={socialAccounts}
                        selected={bulkAccounts}
                        onChange={setBulkAccounts}
                        disabled={busy}
                    />
                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            disabled={busy}
                            onClick={() => setBulkAccountsOpen(false)}
                        >
                            {t('schedule.cancel')}
                        </Button>
                        <Button
                            type="button"
                            disabled={busy || bulkAccounts.length === 0}
                            onClick={() =>
                                submitBulk('accounts', {
                                    social_account_ids: bulkAccounts,
                                })
                            }
                        >
                            {t('schedule.apply')}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            <Dialog
                open={preview !== null}
                onOpenChange={(open) => !open && setPreview(null)}
            >
                <DialogContent
                    side={previewVideo ? 'center' : 'bottom'}
                    className={
                        previewVideo
                            ? 'flex h-[min(88vh,860px)] flex-col overflow-hidden rounded-2xl pb-0 sm:max-w-4xl'
                            : 'flex flex-col overflow-hidden pb-0'
                    }
                    onOpenAutoFocus={(e) => e.preventDefault()}
                >
                    {preview && (
                        <>
                            <div
                                className={
                                    previewVideo
                                        ? 'flex min-h-0 flex-1 flex-col gap-6 sm:flex-row sm:gap-10'
                                        : 'contents'
                                }
                            >
                                {previewVideo && (
                                    <video
                                        key={previewVideo}
                                        src={previewVideo}
                                        controls
                                        playsInline
                                        preload="metadata"
                                        className="mx-auto aspect-[9/16] h-[40vh] w-auto shrink-0 rounded-2xl bg-black object-contain sm:mx-0 sm:mb-6 sm:h-auto sm:max-h-full sm:self-stretch"
                                    />
                                )}
                                <div
                                    className={
                                        previewVideo
                                            ? 'flex min-h-0 min-w-0 flex-1 flex-col gap-4'
                                            : 'contents'
                                    }
                                >
                                    <DialogHeader>
                                        <DialogTitle>
                                            {preview.lead.content_project.title}
                                        </DialogTitle>
                                        <DialogDescription>
                                            {new Date(
                                                preview.lead.publish_at,
                                            ).toLocaleString(appLocale(), {
                                                dateStyle: 'short',
                                                timeStyle: 'short',
                                            })}{' '}
                                            ·{' '}
                                            {preview.members.length === 1
                                                ? `@${preview.lead.social_account.handle} · ${t(`schedule.status.${groupStatus(preview)}`)}`
                                                : t('schedule.accountsCount', {
                                                      count: preview.members
                                                          .length,
                                                  })}
                                        </DialogDescription>
                                    </DialogHeader>
                                    <div
                                        className={`flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto pb-6 ${previewVideo ? 'pr-1' : '-mx-6 px-6 sm:-mx-10 sm:px-10'}`}
                                    >
                                        {preview.lead.content_project.images
                                            .length > 0 && (
                                            <div className="flex justify-center gap-3">
                                                {preview.lead.content_project.images.map(
                                                    (src, i) => (
                                                        <a
                                                            key={i}
                                                            href={src}
                                                            target="_blank"
                                                            rel="noreferrer"
                                                            className="min-w-0 flex-1"
                                                            style={{
                                                                maxWidth:
                                                                    'calc(58vh * 9 / 16)',
                                                            }}
                                                        >
                                                            <img
                                                                src={src}
                                                                alt={t(
                                                                    'schedule.slideAlt',
                                                                    {
                                                                        number:
                                                                            i +
                                                                            1,
                                                                    },
                                                                )}
                                                                className="h-auto w-full rounded-lg border border-gray-200"
                                                            />
                                                        </a>
                                                    ),
                                                )}
                                            </div>
                                        )}
                                        <div
                                            className={
                                                previewVideo
                                                    ? 'grid gap-6'
                                                    : 'grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]'
                                            }
                                        >
                                            <section className="flex flex-col gap-2">
                                                <div className="flex h-8 items-center justify-between">
                                                    <label
                                                        htmlFor="preview_caption"
                                                        className="text-sm font-medium"
                                                    >
                                                        {t('schedule.caption')}
                                                    </label>
                                                    {previewCaption && (
                                                        <Button
                                                            type="button"
                                                            variant="ghost"
                                                            size="sm"
                                                            className="h-8 text-gray-600"
                                                            onClick={() =>
                                                                copyCaption(
                                                                    previewCaption,
                                                                )
                                                            }
                                                        >
                                                            {copied ? (
                                                                <Check className="mr-1.5 h-3.5 w-3.5" />
                                                            ) : (
                                                                <Copy className="mr-1.5 h-3.5 w-3.5" />
                                                            )}
                                                            {copied
                                                                ? t(
                                                                      'schedule.copied',
                                                                  )
                                                                : t(
                                                                      'schedule.copy',
                                                                  )}
                                                        </Button>
                                                    )}
                                                </div>
                                                {isMovable(preview) ? (
                                                    <>
                                                        <Textarea
                                                            id="preview_caption"
                                                            value={
                                                                previewCaption
                                                            }
                                                            maxLength={
                                                                CAPTION_MAX
                                                            }
                                                            rows={6}
                                                            disabled={busy}
                                                            onChange={(e) =>
                                                                setPreviewCaption(
                                                                    e.target
                                                                        .value,
                                                                )
                                                            }
                                                            placeholder={t(
                                                                'schedule.noCaption',
                                                            )}
                                                            className="min-h-36 resize-y text-sm leading-relaxed"
                                                        />
                                                        <p className="text-right text-xs text-gray-400 tabular-nums">
                                                            {
                                                                previewCaption.length
                                                            }
                                                            /{CAPTION_MAX}
                                                        </p>
                                                    </>
                                                ) : (
                                                    <pre className="min-h-36 overflow-y-auto rounded-md border border-input bg-gray-50 px-3 py-2 font-sans text-sm leading-relaxed whitespace-pre-wrap text-gray-800">
                                                        {preview.lead
                                                            .content_project
                                                            .caption ||
                                                            t(
                                                                'schedule.noCaption',
                                                            )}
                                                    </pre>
                                                )}
                                            </section>

                                            <div className="flex flex-col gap-3">
                                                <section className="flex flex-col gap-2">
                                                    <div className="flex h-8 items-center justify-between">
                                                        <span className="text-sm font-medium">
                                                            {t(
                                                                'schedule.accounts',
                                                            )}
                                                        </span>
                                                        {isEditable(preview) &&
                                                            previewAccountOptions.length >
                                                                1 && (
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="sm"
                                                                    className="h-8 text-gray-600"
                                                                    disabled={
                                                                        busy
                                                                    }
                                                                    onClick={() =>
                                                                        setPreviewAccounts(
                                                                            allPreviewAccounts
                                                                                ? []
                                                                                : previewAccountOptions.map(
                                                                                      (
                                                                                          a,
                                                                                      ) =>
                                                                                          a.id,
                                                                                  ),
                                                                        )
                                                                    }
                                                                >
                                                                    {allPreviewAccounts
                                                                        ? t(
                                                                              'schedule.clear',
                                                                          )
                                                                        : t(
                                                                              'schedule.selectAll',
                                                                          )}
                                                                </Button>
                                                            )}
                                                    </div>
                                                    {isEditable(preview) ? (
                                                        <AccountPicker
                                                            accounts={
                                                                previewAccountOptions
                                                            }
                                                            selected={
                                                                previewAccounts
                                                            }
                                                            onChange={
                                                                setPreviewAccounts
                                                            }
                                                            disabled={busy}
                                                            showSelectAll={
                                                                false
                                                            }
                                                        />
                                                    ) : (
                                                        <ul className="flex flex-col gap-0.5 rounded-md border border-input p-1">
                                                            {preview.members.map(
                                                                (m) => (
                                                                    <li
                                                                        key={
                                                                            m.id
                                                                        }
                                                                        className="flex flex-col gap-0.5 px-2 py-1.5 text-sm"
                                                                    >
                                                                        <div className="flex items-center gap-2.5">
                                                                            <AccountAvatar
                                                                                src={
                                                                                    m
                                                                                        .social_account
                                                                                        .avatar
                                                                                }
                                                                                handle={
                                                                                    m
                                                                                        .social_account
                                                                                        .handle
                                                                                }
                                                                            />
                                                                            <span className="truncate">
                                                                                @
                                                                                {
                                                                                    m
                                                                                        .social_account
                                                                                        .handle
                                                                                }
                                                                            </span>
                                                                            <ProviderBadge
                                                                                provider={
                                                                                    m
                                                                                        .social_account
                                                                                        .provider
                                                                                }
                                                                            />
                                                                            <span
                                                                                className={`ml-auto rounded-full px-2 py-0.5 text-xs ${isInTikTokInbox(m) ? 'bg-amber-50 text-amber-700' : m.status === 'published' ? 'bg-green-50 text-green-700' : m.status === 'failed' ? 'bg-red-50 text-red-700' : 'bg-blue-50 text-blue-700'}`}
                                                                            >
                                                                                {t(
                                                                                    `schedule.status.${isInTikTokInbox(m) ? 'inbox' : m.status}`,
                                                                                )}
                                                                            </span>
                                                                        </div>
                                                                        {isInTikTokInbox(
                                                                            m,
                                                                        ) && (
                                                                            <p className="text-xs text-amber-700">
                                                                                {t(
                                                                                    'schedule.inboxNotLive',
                                                                                    {
                                                                                        handle: m
                                                                                            .social_account
                                                                                            .handle,
                                                                                    },
                                                                                )}
                                                                            </p>
                                                                        )}
                                                                        {m.error_log && (
                                                                            <p className="text-xs text-red-600">
                                                                                {
                                                                                    m.error_log
                                                                                }
                                                                            </p>
                                                                        )}
                                                                    </li>
                                                                ),
                                                            )}
                                                        </ul>
                                                    )}
                                                    {isEditable(preview) &&
                                                        previewAccounts.length ===
                                                            0 && (
                                                            <p className="text-xs text-[#1A2023]">
                                                                {t(
                                                                    'schedule.pickOneAccount',
                                                                )}
                                                            </p>
                                                        )}
                                                    {isEditable(preview) &&
                                                        preview.members
                                                            .filter(
                                                                (m) =>
                                                                    m.error_log,
                                                            )
                                                            .map((m) => (
                                                                <p
                                                                    key={m.id}
                                                                    className="text-xs text-red-600"
                                                                >
                                                                    {preview
                                                                        .members
                                                                        .length >
                                                                        1 && (
                                                                        <span className="font-medium">
                                                                            @
                                                                            {
                                                                                m
                                                                                    .social_account
                                                                                    .handle
                                                                            }

                                                                            :{' '}
                                                                        </span>
                                                                    )}
                                                                    {
                                                                        m.error_log
                                                                    }
                                                                </p>
                                                            ))}
                                                </section>

                                                <p className="text-xs leading-relaxed text-gray-500">
                                                    {isEditable(preview)
                                                        ? t(
                                                              'schedule.hintEditable',
                                                          )
                                                        : isMovable(preview)
                                                          ? t(
                                                                'schedule.hintPartlyPublished',
                                                            )
                                                          : t(
                                                                `schedule.onlyDuplicate.${groupStatus(preview) === 'publishing' || groupStatus(preview) === 'inbox' ? groupStatus(preview) : 'published'}`,
                                                            )}
                                                </p>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div
                                className={`-mx-6 flex shrink-0 items-center gap-2 border-t bg-background px-6 py-4 ${previewVideo ? '' : 'sm:-mx-10 sm:px-10'}`}
                            >
                                {preview.members.some(
                                    (m) => m.status !== 'publishing',
                                ) && (
                                    <Button
                                        type="button"
                                        variant={
                                            confirmDelete
                                                ? 'destructive'
                                                : 'ghost'
                                        }
                                        className={
                                            confirmDelete
                                                ? undefined
                                                : 'text-red-600 hover:bg-red-50 hover:text-red-700'
                                        }
                                        disabled={busy}
                                        onClick={() =>
                                            confirmDelete
                                                ? deleteItem(preview)
                                                : setConfirmDelete(true)
                                        }
                                    >
                                        <Trash2 className="mr-1.5 h-4 w-4" />
                                        {confirmDelete
                                            ? t('schedule.confirmDelete')
                                            : t('schedule.delete')}
                                    </Button>
                                )}
                                <div className="ml-auto flex flex-wrap items-center justify-end gap-2">
                                    <label
                                        htmlFor="preview_publish_at"
                                        className="mr-1 text-sm text-gray-500"
                                    >
                                        {t('schedule.publishAt')}
                                    </label>
                                    <input
                                        type="datetime-local"
                                        id="preview_publish_at"
                                        value={previewAt}
                                        min={toLocalInput(new Date())}
                                        onChange={(e) =>
                                            setPreviewAt(e.target.value)
                                        }
                                        className="mr-2 flex h-9 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-xs focus:ring-2 focus:ring-ring focus:outline-none"
                                    />
                                    <Button
                                        type="button"
                                        variant="outline"
                                        disabled={busy || !previewAt}
                                        onClick={() =>
                                            duplicateTo(
                                                preview,
                                                new Date(previewAt),
                                                () => setPreview(null),
                                            )
                                        }
                                    >
                                        <Copy className="mr-1.5 h-4 w-4" />
                                        {t('schedule.duplicate')}
                                    </Button>
                                    {isMovable(preview) && (
                                        <Button
                                            type="button"
                                            disabled={
                                                busy ||
                                                !previewAt ||
                                                previewAccounts.length === 0 ||
                                                !Object.values(
                                                    previewChanges(preview),
                                                ).some(Boolean)
                                            }
                                            onClick={() => savePreview(preview)}
                                        >
                                            <CalendarClock className="mr-1.5 h-4 w-4" />
                                            {t('schedule.saveChanges')}
                                        </Button>
                                    )}
                                </div>
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            <Dialog open={isModalOpen} onOpenChange={setIsModalOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <form onSubmit={handleSubmit}>
                        <DialogHeader>
                            <DialogTitle>
                                {t('schedule.newPostTitle')}
                            </DialogTitle>
                            <DialogDescription>
                                {t('schedule.newPostDescription')}
                            </DialogDescription>
                        </DialogHeader>
                        <div className="grid gap-4 py-4">
                            <div className="flex flex-col gap-2">
                                <label
                                    htmlFor="content_project"
                                    className="text-sm font-medium"
                                >
                                    {t('schedule.contentProject')}
                                </label>
                                <select
                                    id="content_project"
                                    value={data.content_project_id}
                                    onChange={(e) =>
                                        setData(
                                            'content_project_id',
                                            e.target.value,
                                        )
                                    }
                                    className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                                    required
                                >
                                    <option value="" disabled>
                                        {t('schedule.selectProject')}
                                    </option>
                                    {contentProjects.map((project) => (
                                        <option
                                            key={project.id}
                                            value={project.id}
                                        >
                                            {project.title} ({project.type})
                                        </option>
                                    ))}
                                </select>
                                {errors.content_project_id && (
                                    <p className="text-xs text-red-500">
                                        {errors.content_project_id}
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-col gap-2">
                                <span className="text-sm font-medium">
                                    {t('schedule.socialAccounts')}
                                </span>
                                <AccountPicker
                                    accounts={socialAccounts}
                                    selected={data.social_account_ids}
                                    onChange={(ids) =>
                                        setData('social_account_ids', ids)
                                    }
                                />
                                {errors.social_account_ids && (
                                    <p className="text-xs text-red-500">
                                        {errors.social_account_ids}
                                    </p>
                                )}
                            </div>

                            <div className="flex flex-col gap-2">
                                <label
                                    htmlFor="publish_at"
                                    className="text-sm font-medium"
                                >
                                    {t('schedule.publishDateTime')}
                                </label>
                                <input
                                    type="datetime-local"
                                    id="publish_at"
                                    value={data.publish_at}
                                    min={toLocalInput(new Date())}
                                    onChange={(e) =>
                                        setData('publish_at', e.target.value)
                                    }
                                    className="flex h-10 w-full items-center justify-between rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background placeholder:text-muted-foreground focus:ring-2 focus:ring-ring focus:ring-offset-2 focus:outline-none disabled:cursor-not-allowed disabled:opacity-50"
                                    required
                                />
                                {errors.publish_at && (
                                    <p className="text-xs text-red-500">
                                        {errors.publish_at}
                                    </p>
                                )}
                            </div>
                        </div>
                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setIsModalOpen(false)}
                            >
                                {t('schedule.cancel')}
                            </Button>
                            <Button
                                type="submit"
                                disabled={
                                    processing ||
                                    data.social_account_ids.length === 0
                                }
                                className="rounded-full bg-[#1A2023] text-white hover:bg-[#2A3438]"
                            >
                                {processing
                                    ? t('schedule.scheduling')
                                    : data.social_account_ids.length > 1
                                      ? t('schedule.scheduleToAccounts', {
                                            count: data.social_account_ids
                                                .length,
                                        })
                                      : t('schedule.schedulePost')}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}
