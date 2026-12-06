import { Head, router, useForm } from '@inertiajs/react';
import {
    CheckCircle2,
    Loader2,
    MessageSquareReply,
    Pause,
    Pencil,
    Play,
    Plus,
    Trash2,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { csrfHeaders } from '@/lib/csrf';

interface Account {
    id: number;
    handle: string;
    avatar: string | null;
}

interface Post {
    social_account_id: number;
    platform_post_id: string;
    caption: string | null;
    thumbnail_url: string | null;
    posted_at: string | null;
}

interface ReplyRule {
    id: number;
    name: string;
    status: 'active' | 'paused';
    social_account: Account | null;
    platform_post_id: string | null;
    keywords: string[];
    dm_message: string;
    public_reply: string | null;
    sent_count: number;
    failed_count: number;
}

interface RecentReply {
    id: number;
    rule_name: string | null;
    commenter_username: string | null;
    comment_text: string | null;
    status: 'pending' | 'sent' | 'failed' | 'skipped';
    error: string | null;
    created_at: string | null;
}

interface Props {
    rules: ReplyRule[];
    instagramAccounts: Account[];
    posts: Post[];
    recentReplies: RecentReply[];
}

function rulePayload(
    rule: ReplyRule,
    overrides: Partial<Record<string, unknown>> = {},
) {
    return {
        social_account_id: rule.social_account?.id ?? null,
        name: rule.name,
        platform_post_id: rule.platform_post_id,
        keywords: rule.keywords,
        dm_message: rule.dm_message,
        public_reply: rule.public_reply,
        status: rule.status,
        ...overrides,
    };
}

export default function AutoReplies({
    rules,
    instagramAccounts,
    posts,
    recentReplies,
}: Props) {
    const { t, i18n } = useTranslation();
    const [dialogOpen, setDialogOpen] = useState(false);
    const [editing, setEditing] = useState<ReplyRule | null>(null);

    const locale = i18n.language?.toLowerCase().startsWith('en')
        ? 'en-US'
        : 'pt-BR';

    function openCreate() {
        setEditing(null);
        setDialogOpen(true);
    }

    function openEdit(rule: ReplyRule) {
        setEditing(rule);
        setDialogOpen(true);
    }

    function toggleStatus(rule: ReplyRule) {
        router.put(
            `/auto-replies/${rule.id}`,
            rulePayload(rule, {
                status: rule.status === 'active' ? 'paused' : 'active',
            }),
            { headers: csrfHeaders(), preserveScroll: true },
        );
    }

    function remove(rule: ReplyRule) {
        if (!window.confirm(t('autoReplies.confirmDelete'))) {
            return;
        }

        router.delete(`/auto-replies/${rule.id}`, {
            headers: csrfHeaders(),
            preserveScroll: true,
        });
    }

    return (
        <>
            <Head title={t('autoReplies.title')} />

            <div className="px-6 py-6">
                <div className="mb-10 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <h1 className="mb-1 text-xl font-semibold text-gray-900">
                            {t('autoReplies.title')}
                        </h1>
                        <p className="max-w-2xl text-sm text-gray-500">
                            {t('autoReplies.subtitle')}
                        </p>
                    </div>
                    <Button
                        onClick={openCreate}
                        disabled={instagramAccounts.length === 0}
                        className="rounded-full bg-[#1A2023] text-white hover:bg-[#2A3438]"
                    >
                        <Plus className="h-4 w-4" />
                        {t('autoReplies.newRule')}
                    </Button>
                </div>

                {rules.length === 0 ? (
                    <div className="flex flex-col items-center justify-center gap-4 py-20">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100">
                            <MessageSquareReply className="h-5 w-5 text-gray-400" />
                        </div>
                        <p className="max-w-sm text-center text-sm text-gray-400">
                            {instagramAccounts.length === 0
                                ? t('autoReplies.noAccounts')
                                : t('autoReplies.empty')}
                        </p>
                    </div>
                ) : (
                    <div className="space-y-4">
                        {rules.map((rule) => (
                            <RuleCard
                                key={rule.id}
                                rule={rule}
                                post={
                                    posts.find(
                                        (post) =>
                                            post.platform_post_id ===
                                            rule.platform_post_id,
                                    ) ?? null
                                }
                                onToggle={() => toggleStatus(rule)}
                                onEdit={() => openEdit(rule)}
                                onDelete={() => remove(rule)}
                            />
                        ))}
                    </div>
                )}

                <section className="mt-12">
                    <h2 className="mb-3 text-sm font-medium text-gray-900">
                        {t('autoReplies.recent')}
                    </h2>
                    {recentReplies.length === 0 ? (
                        <p className="text-sm text-gray-400">
                            {t('autoReplies.recentEmpty')}
                        </p>
                    ) : (
                        <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
                            {recentReplies.map((reply) => (
                                <li
                                    key={reply.id}
                                    className="flex items-start gap-3 px-4 py-3 text-sm"
                                >
                                    <ReplyStatusIcon status={reply.status} />
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-gray-900">
                                            <span className="font-medium">
                                                @
                                                {reply.commenter_username ??
                                                    '?'}
                                            </span>{' '}
                                            <span className="text-gray-600">
                                                {reply.comment_text}
                                            </span>
                                        </p>
                                        <p className="mt-0.5 truncate text-xs text-gray-400">
                                            {t(
                                                `autoReplies.status.${reply.status}`,
                                            )}
                                            {reply.rule_name
                                                ? ` · ${reply.rule_name}`
                                                : ''}
                                            {reply.error
                                                ? ` · ${reply.error}`
                                                : ''}
                                        </p>
                                    </div>
                                    <span className="shrink-0 text-xs text-gray-400">
                                        {reply.created_at
                                            ? new Date(
                                                  reply.created_at,
                                              ).toLocaleString(locale, {
                                                  day: '2-digit',
                                                  month: 'short',
                                                  hour: '2-digit',
                                                  minute: '2-digit',
                                              })
                                            : ''}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </section>
            </div>

            <RuleDialog
                key={editing?.id ?? 'new'}
                open={dialogOpen}
                onOpenChange={setDialogOpen}
                rule={editing}
                accounts={instagramAccounts}
                posts={posts}
            />
        </>
    );
}

function RuleCard({
    rule,
    post,
    onToggle,
    onEdit,
    onDelete,
}: {
    rule: ReplyRule;
    post: Post | null;
    onToggle: () => void;
    onEdit: () => void;
    onDelete: () => void;
}) {
    const { t } = useTranslation();
    const isActive = rule.status === 'active';

    return (
        <div className="rounded-xl border border-gray-200 bg-white p-5">
            <div className="flex flex-wrap items-start justify-between gap-4">
                <div className="flex min-w-0 gap-4">
                    {post?.thumbnail_url && (
                        <img
                            src={post.thumbnail_url}
                            alt=""
                            className="h-16 w-16 shrink-0 rounded-lg object-cover"
                        />
                    )}
                    <div className="min-w-0">
                        <div className="mb-1 flex items-center gap-2">
                            <h3 className="text-sm font-medium text-gray-900">
                                {rule.name}
                            </h3>
                            <span
                                className={`rounded-full px-2 py-0.5 text-xs ${
                                    isActive
                                        ? 'bg-green-50 text-green-700'
                                        : 'bg-gray-100 text-gray-500'
                                }`}
                            >
                                {isActive
                                    ? t('autoReplies.active')
                                    : t('autoReplies.paused')}
                            </span>
                        </div>

                        <div className="mb-2 flex flex-wrap items-center gap-1.5">
                            {rule.keywords.length === 0 ? (
                                <span className="text-xs text-gray-500">
                                    {t('autoReplies.anyComment')}
                                </span>
                            ) : (
                                rule.keywords.map((keyword) => (
                                    <span
                                        key={keyword}
                                        className="rounded-md bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-700 uppercase"
                                    >
                                        {keyword}
                                    </span>
                                ))
                            )}
                        </div>

                        <p className="line-clamp-2 max-w-xl text-sm text-gray-500">
                            {rule.dm_message}
                        </p>

                        <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-gray-400">
                            {rule.social_account && (
                                <span>@{rule.social_account.handle}</span>
                            )}
                            <span>
                                {rule.platform_post_id
                                    ? post?.caption
                                        ? post.caption.slice(0, 40)
                                        : t('autoReplies.onePost')
                                    : t('autoReplies.allPosts')}
                            </span>
                            <span>
                                {t('autoReplies.sent', {
                                    count: rule.sent_count,
                                })}
                            </span>
                            {rule.failed_count > 0 && (
                                <span className="text-red-500">
                                    {t('autoReplies.failed', {
                                        count: rule.failed_count,
                                    })}
                                </span>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onToggle}
                        title={
                            isActive
                                ? t('autoReplies.pause')
                                : t('autoReplies.resume')
                        }
                    >
                        {isActive ? (
                            <Pause className="h-4 w-4" />
                        ) : (
                            <Play className="h-4 w-4" />
                        )}
                    </Button>
                    <Button
                        variant="outline"
                        size="sm"
                        onClick={onEdit}
                        title={t('autoReplies.edit')}
                    >
                        <Pencil className="h-4 w-4" />
                    </Button>
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={onDelete}
                        title={t('autoReplies.delete')}
                    >
                        <Trash2 className="h-4 w-4 text-gray-400" />
                    </Button>
                </div>
            </div>
        </div>
    );
}

function ReplyStatusIcon({ status }: { status: RecentReply['status'] }) {
    if (status === 'sent') {
        return (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-green-600" />
        );
    }

    if (status === 'failed') {
        return <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-500" />;
    }

    if (status === 'skipped') {
        return <XCircle className="mt-0.5 h-4 w-4 shrink-0 text-gray-300" />;
    }

    return (
        <Loader2 className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-gray-400" />
    );
}

function RuleDialog({
    open,
    onOpenChange,
    rule,
    accounts,
    posts,
}: {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    rule: ReplyRule | null;
    accounts: Account[];
    posts: Post[];
}) {
    const { t } = useTranslation();

    const form = useForm({
        social_account_id: rule?.social_account?.id ?? accounts[0]?.id ?? null,
        name: rule?.name ?? '',
        platform_post_id: rule?.platform_post_id ?? (null as string | null),
        keywords: rule?.keywords ?? ([] as string[]),
        dm_message: rule?.dm_message ?? '',
        public_reply: rule?.public_reply ?? '',
        status: rule?.status ?? 'active',
    });

    const [keywords, setKeywords] = useState(
        (rule?.keywords ?? ['link']).join(', '),
    );

    const accountPosts = posts.filter(
        (post) => post.social_account_id === form.data.social_account_id,
    );

    function submit(event: React.FormEvent) {
        event.preventDefault();

        form.transform((data) => ({
            ...data,
            keywords: keywords
                .split(',')
                .map((keyword) => keyword.trim())
                .filter(Boolean),
        }));

        const options = {
            headers: csrfHeaders(),
            preserveScroll: true,
            onSuccess: () => onOpenChange(false),
        };

        if (rule) {
            form.put(`/auto-replies/${rule.id}`, options);
        } else {
            form.post('/auto-replies', options);
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-lg">
                <form onSubmit={submit}>
                    <DialogHeader>
                        <DialogTitle>
                            {rule
                                ? t('autoReplies.dialog.editTitle')
                                : t('autoReplies.dialog.createTitle')}
                        </DialogTitle>
                        <DialogDescription>
                            {t('autoReplies.dialog.description')}
                        </DialogDescription>
                    </DialogHeader>

                    <div className="my-5 space-y-4">
                        <div>
                            <Label htmlFor="rule-name">
                                {t('autoReplies.dialog.name')}
                            </Label>
                            <Input
                                id="rule-name"
                                value={form.data.name}
                                onChange={(e) =>
                                    form.setData('name', e.target.value)
                                }
                                placeholder={t(
                                    'autoReplies.dialog.namePlaceholder',
                                )}
                                required
                            />
                            {form.errors.name && (
                                <p className="mt-1 text-xs text-red-600">
                                    {form.errors.name}
                                </p>
                            )}
                        </div>

                        {accounts.length > 1 && (
                            <div>
                                <Label>{t('autoReplies.dialog.account')}</Label>
                                <div className="mt-1 flex flex-wrap gap-1.5">
                                    {accounts.map((account) => (
                                        <OptionChip
                                            key={account.id}
                                            active={
                                                form.data.social_account_id ===
                                                account.id
                                            }
                                            onClick={() => {
                                                form.setData((data) => ({
                                                    ...data,
                                                    social_account_id:
                                                        account.id,
                                                    platform_post_id: null,
                                                }));
                                            }}
                                        >
                                            @{account.handle}
                                        </OptionChip>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div>
                            <Label>{t('autoReplies.dialog.post')}</Label>
                            <div className="mt-1 grid max-h-52 grid-cols-5 gap-1.5 overflow-y-auto">
                                <button
                                    type="button"
                                    onClick={() =>
                                        form.setData('platform_post_id', null)
                                    }
                                    className={`flex aspect-square items-center justify-center rounded-lg border p-1 text-center text-xs ${
                                        form.data.platform_post_id === null
                                            ? 'border-[#1A1A1A] bg-[#1A1A1A] text-white'
                                            : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
                                    }`}
                                >
                                    {t('autoReplies.allPosts')}
                                </button>
                                {accountPosts.map((post) => (
                                    <button
                                        key={post.platform_post_id}
                                        type="button"
                                        title={post.caption ?? ''}
                                        onClick={() =>
                                            form.setData(
                                                'platform_post_id',
                                                post.platform_post_id,
                                            )
                                        }
                                        className={`aspect-square overflow-hidden rounded-lg border-2 bg-gray-100 ${
                                            form.data.platform_post_id ===
                                            post.platform_post_id
                                                ? 'border-[#1A1A1A]'
                                                : 'border-transparent hover:border-gray-300'
                                        }`}
                                    >
                                        {post.thumbnail_url ? (
                                            <img
                                                src={post.thumbnail_url}
                                                alt=""
                                                className="h-full w-full object-cover"
                                            />
                                        ) : (
                                            <span className="line-clamp-3 p-1 text-[10px] text-gray-500">
                                                {post.caption}
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>
                            {accountPosts.length === 0 && (
                                <p className="mt-1 text-xs text-gray-400">
                                    {t('autoReplies.dialog.noPosts')}
                                </p>
                            )}
                        </div>

                        <div>
                            <Label htmlFor="rule-keywords">
                                {t('autoReplies.dialog.keywords')}
                            </Label>
                            <Input
                                id="rule-keywords"
                                value={keywords}
                                onChange={(e) => setKeywords(e.target.value)}
                                placeholder={t(
                                    'autoReplies.dialog.keywordsPlaceholder',
                                )}
                            />
                            <p className="mt-1 text-xs text-gray-400">
                                {t('autoReplies.dialog.keywordsHint')}
                            </p>
                        </div>

                        <div>
                            <Label htmlFor="rule-dm">
                                {t('autoReplies.dialog.dmMessage')}
                            </Label>
                            <Textarea
                                id="rule-dm"
                                value={form.data.dm_message}
                                onChange={(e) =>
                                    form.setData('dm_message', e.target.value)
                                }
                                rows={4}
                                maxLength={1000}
                                placeholder={t(
                                    'autoReplies.dialog.dmPlaceholder',
                                )}
                                className="resize-none"
                                required
                            />
                            <p className="mt-1 text-right text-xs text-gray-400">
                                {form.data.dm_message.length}/1000
                            </p>
                            {form.errors.dm_message && (
                                <p className="mt-1 text-xs text-red-600">
                                    {form.errors.dm_message}
                                </p>
                            )}
                        </div>

                        <div>
                            <Label htmlFor="rule-public">
                                {t('autoReplies.dialog.publicReply')}
                            </Label>
                            <Input
                                id="rule-public"
                                value={form.data.public_reply}
                                onChange={(e) =>
                                    form.setData('public_reply', e.target.value)
                                }
                                maxLength={300}
                                placeholder={t(
                                    'autoReplies.dialog.publicReplyPlaceholder',
                                )}
                            />
                        </div>

                        {form.errors.social_account_id && (
                            <p className="text-xs text-red-600">
                                {form.errors.social_account_id}
                            </p>
                        )}
                    </div>

                    <DialogFooter>
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                        >
                            {t('autoReplies.dialog.cancel')}
                        </Button>
                        <Button
                            type="submit"
                            disabled={
                                form.processing ||
                                form.data.social_account_id === null
                            }
                            className="rounded-full bg-[#1A2023] text-white hover:bg-[#2A3438]"
                        >
                            {form.processing && (
                                <Loader2 className="h-4 w-4 animate-spin" />
                            )}
                            {rule
                                ? t('autoReplies.dialog.save')
                                : t('autoReplies.dialog.create')}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

function OptionChip({
    active,
    onClick,
    children,
}: {
    active: boolean;
    onClick: () => void;
    children: React.ReactNode;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`rounded-lg border px-3 py-1.5 text-sm transition-colors ${
                active
                    ? 'border-[#1A1A1A] bg-[#1A1A1A] text-white'
                    : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
            }`}
        >
            {children}
        </button>
    );
}
