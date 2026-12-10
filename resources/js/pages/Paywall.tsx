import { Head, router, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    Check,
    KeyRound,
    Loader2,
    Lock,
    RotateCcw,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import { useTranslation } from 'react-i18next';

type Plan = {
    key: string;
    name: string;
    mode: 'payment' | 'subscription';
    billing_note: string | null;
    credits_note: string | null;
    features: string[];
    currency: 'brl' | 'usd';
    price_label: string | null;
    compare_at: string | null;
    save: string | null;
    highlighted: boolean;
};

type SharedProps = {
    auth?: {
        user?: {
            name?: string;
        };
    };
    pricing?: {
        plans?: Record<string, Plan>;
    };
};

type TabIllustration = () => ReactElement;

function monthlyFromAnnual(label: string, currency: string): string | null {
    let value: number;

    if (currency === 'brl') {
        // Remove currency symbol, thousands separators, then decimal comma.
        const normalized = label
            .replace(/[^\d,.-]/g, '')
            .replace(/\./g, '')
            .replace(',', '.');
        value = parseFloat(normalized);
    } else {
        // USD: remove currency symbol and any thousands commas.
        const normalized = label.replace(/[^\d.]/g, '');
        value = parseFloat(normalized);
    }

    if (Number.isNaN(value) || value <= 0) {
        return null;
    }

    const monthly = value / 12;

    if (currency === 'brl') {
        return 'R$' + monthly.toFixed(2).replace('.', ',');
    }

    return '$' + monthly.toFixed(2);
}

function CarouselIllustration() {
    return (
        <div className="flex items-center justify-center -space-x-6 py-4">
            {[-6, 0, 6].map((deg) => (
                <div
                    key={deg}
                    className={`aspect-[4/5] w-24 rounded-xl bg-white p-3 text-neutral-900 shadow-2xl sm:w-28 ${
                        deg === 0 ? 'z-10' : 'opacity-90'
                    }`}
                    style={{ transform: `rotate(${deg}deg)` }}
                >
                    <div className="h-2.5 w-3/4 rounded-full bg-neutral-800" />
                    <div className="mt-2 flex items-center gap-1">
                        <span className="rounded-full bg-orange-500 px-2 py-0.5 text-[8px] font-bold text-white">
                            viral
                        </span>
                        <span className="h-2 w-8 rounded-full bg-neutral-200" />
                    </div>
                    <div className="mt-2 space-y-1">
                        <div className="h-2 w-full rounded-full bg-neutral-200" />
                        <div className="h-2 w-5/6 rounded-full bg-neutral-200" />
                    </div>
                    <div className="mt-3 flex items-center gap-1.5">
                        <div className="flex items-center gap-1 rounded-full bg-neutral-100 px-2 py-1">
                            <div className="flex -space-x-0.5">
                                <span className="h-1.5 w-1.5 rounded-full bg-purple-400" />
                                <span className="h-1.5 w-1.5 rounded-full bg-blue-400" />
                                <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
                                <span className="h-1.5 w-1.5 rounded-full bg-orange-400" />
                            </div>
                            <span className="text-[8px] font-medium text-neutral-500">
                                @suamarca
                            </span>
                        </div>
                    </div>
                </div>
            ))}
        </div>
    );
}

function TiktokIllustration() {
    return (
        <div className="flex flex-col items-center py-4">
            <div className="relative aspect-[9/16] w-32 rounded-2xl border border-white/20 bg-neutral-900 p-2 shadow-2xl sm:w-40">
                <div className="h-full w-full rounded-xl bg-neutral-800 p-3">
                    <div className="rounded-lg bg-neutral-700 p-2">
                        <p className="text-xs font-bold text-white [text-shadow:0_1px_2px_rgba(0,0,0,0.9),0_0_4px_rgba(0,0,0,0.9)]">
                            Seu próximo carrossel vai explodir
                        </p>
                    </div>
                </div>
                <div className="absolute right-0 bottom-3 left-0 flex justify-center gap-1">
                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                    <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
                    <span className="h-1.5 w-1.5 rounded-full bg-white/40" />
                </div>
            </div>
        </div>
    );
}

function ScheduleIllustration() {
    const rows = [
        { day: 'Seg', time: '09:00', color: 'bg-purple-400' },
        { day: 'Qua', time: '12:00', color: 'bg-blue-400' },
        { day: 'Sex', time: '15:00', color: 'bg-emerald-400' },
        { day: 'Dom', time: '18:00', color: 'bg-orange-400' },
    ];

    return (
        <div className="py-4">
            <div className="space-y-2 rounded-xl bg-neutral-800/60 p-3">
                {rows.map((row, index) => (
                    <div key={index} className="flex items-center gap-2">
                        <div className="flex items-center gap-1 rounded-md bg-neutral-700 px-2 py-1">
                            <span className="text-[10px] font-semibold text-white">
                                {row.day}
                            </span>
                            <span className="text-[10px] text-neutral-400">
                                {row.time}
                            </span>
                        </div>
                        <div className="h-2 flex-1 rounded-full bg-neutral-700" />
                        <div className={`h-5 w-5 rounded ${row.color}`} />
                    </div>
                ))}
            </div>
            <div className="mt-2 flex justify-end">
                <span className="rounded-full bg-gradient-to-r from-purple-500 to-pink-500 px-2 py-0.5 text-[10px] font-semibold text-white">
                    Instagram
                </span>
            </div>
        </div>
    );
}

function BreakdownIllustration() {
    return (
        <div className="py-4">
            <div className="rounded-full bg-neutral-800 px-3 py-2 text-xs text-neutral-300">
                vm.tiktok.com/...
            </div>
            <ArrowRight className="mx-auto my-2 h-5 w-5 rotate-90 text-neutral-500" />
            <div className="rounded-xl bg-neutral-800/60 p-3">
                <div className="text-lg font-bold text-white">
                    4.971.815 views
                </div>
                <div className="mt-2 space-y-1.5 text-xs text-neutral-300">
                    <div>
                        <span className="font-semibold text-white">1.</span>{' '}
                        Gancho
                    </div>
                    <div>
                        <span className="font-semibold text-white">2.</span>{' '}
                        Estrutura
                    </div>
                    <div>
                        <span className="font-semibold text-white">3.</span> CTA
                    </div>
                </div>
            </div>
        </div>
    );
}

export default function Paywall() {
    const { t } = useTranslation();
    const props = usePage<SharedProps>().props;
    const plans = props.pricing?.plans ?? {};
    const firstName = (props.auth?.user?.name ?? '').split(' ')[0] ?? '';

    const initialSelected = plans.annual?.price_label
        ? 'annual'
        : (Object.keys(plans).find((key) => plans[key]?.price_label) ?? '');

    const [activeTab, setActiveTab] = useState<
        'carousel' | 'tiktok' | 'schedule' | 'breakdown'
    >('carousel');
    const [autoRotate, setAutoRotate] = useState(true);
    const [selectedKey, setSelectedKey] = useState<string>(initialSelected);
    const [submitting, setSubmitting] = useState(false);

    // Beta tester code (see BetaCodeController). ?beta=invalid comes from an
    // invite link that could not be redeemed.
    const invalidLink =
        typeof window !== 'undefined' &&
        new URLSearchParams(window.location.search).get('beta') === 'invalid';
    const [codeOpen, setCodeOpen] = useState(invalidLink);
    const [code, setCode] = useState('');
    const [codeError, setCodeError] = useState<string | null>(
        invalidLink ? t('paywall.code.invalid_link') : null,
    );
    const [redeeming, setRedeeming] = useState(false);

    const handleRedeem = (event: React.FormEvent) => {
        event.preventDefault();

        if (!code.trim()) {
            return;
        }

        setRedeeming(true);
        setCodeError(null);
        router.post(
            '/beta/redeem',
            { code },
            {
                onError: (errors) =>
                    setCodeError(errors.code ?? t('paywall.code.invalid_link')),
                onFinish: () => setRedeeming(false),
            },
        );
    };

    // Only plans on sale reach the page (BillingCatalog drops unlisted ones).
    const planKeys = (['weekly', 'monthly', 'annual'] as const).filter(
        (key) => plans[key]?.price_label,
    );

    useEffect(() => {
        if (!autoRotate) {
            return;
        }

        const interval = window.setInterval(() => {
            setActiveTab((current) => {
                const order: Array<
                    'carousel' | 'tiktok' | 'schedule' | 'breakdown'
                > = ['carousel', 'tiktok', 'schedule', 'breakdown'];
                const index = order.indexOf(current);

                return order[(index + 1) % order.length];
            });
        }, 4000);

        return () => window.clearInterval(interval);
    }, [autoRotate]);

    const handleTabClick = (
        key: 'carousel' | 'tiktok' | 'schedule' | 'breakdown',
    ) => {
        setAutoRotate(false);
        setActiveTab(key);
    };

    const handleSubscribe = () => {
        setSubmitting(true);
        router.post(
            '/settings/billing/subscribe',
            { plan: selectedKey },
            {
                onFinish: () => setSubmitting(false),
            },
        );
    };

    const tabs: Array<{
        key: 'carousel' | 'tiktok' | 'schedule' | 'breakdown';
        label: string;
        title: string;
        subtitle: string;
        Illustration: TabIllustration;
    }> = [
        {
            key: 'carousel',
            label: t('paywall.tabs.carousel.label'),
            title: t('paywall.tabs.carousel.title'),
            subtitle: t('paywall.tabs.carousel.subtitle'),
            Illustration: CarouselIllustration,
        },
        {
            key: 'tiktok',
            label: t('paywall.tabs.tiktok.label'),
            title: t('paywall.tabs.tiktok.title'),
            subtitle: t('paywall.tabs.tiktok.subtitle'),
            Illustration: TiktokIllustration,
        },
        {
            key: 'schedule',
            label: t('paywall.tabs.schedule.label'),
            title: t('paywall.tabs.schedule.title'),
            subtitle: t('paywall.tabs.schedule.subtitle'),
            Illustration: ScheduleIllustration,
        },
        {
            key: 'breakdown',
            label: t('paywall.tabs.breakdown.label'),
            title: t('paywall.tabs.breakdown.title'),
            subtitle: t('paywall.tabs.breakdown.subtitle'),
            Illustration: BreakdownIllustration,
        },
    ];

    const activeTabData = tabs.find((tab) => tab.key === activeTab) ?? tabs[0];

    return (
        <>
            <Head title={t('paywall.title')} />

            {/* Fake dashboard background */}
            <div
                aria-hidden="true"
                className="pointer-events-none relative min-h-screen opacity-70 blur-[2px] select-none"
            >
                <div className="px-6 py-8 sm:px-10">
                    <h1 className="text-2xl font-semibold text-neutral-800">
                        {t('paywall.greeting', { name: firstName })}
                    </h1>

                    {/* Stat cards */}
                    <div className="mt-8 grid gap-4 sm:grid-cols-3">
                        {[0, 1, 2].map((index) => (
                            <div
                                key={index}
                                className="animate-pulse rounded-2xl bg-neutral-200 p-6"
                            >
                                <div className="h-3 w-1/3 rounded-full bg-neutral-300" />
                                <div className="mt-3 h-6 w-1/2 rounded-full bg-neutral-300" />
                            </div>
                        ))}
                    </div>

                    {/* 7-column week calendar strip */}
                    <div className="mt-8">
                        <div className="grid grid-cols-7 gap-2">
                            {['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map(
                                (day, index) => (
                                    <div
                                        key={index}
                                        className="flex flex-col items-center gap-2"
                                    >
                                        <span className="text-xs font-medium text-neutral-400">
                                            {day}
                                        </span>
                                        <div className="h-16 w-full animate-pulse rounded-xl bg-neutral-200" />
                                    </div>
                                ),
                            )}
                        </div>
                    </div>

                    {/* Skeleton list rows */}
                    <div className="mt-8 space-y-4">
                        {[0, 1, 2, 3].map((index) => (
                            <div
                                key={index}
                                className="flex animate-pulse items-center gap-4"
                            >
                                <div className="h-10 w-10 rounded-lg bg-neutral-200" />
                                <div className="h-4 w-full max-w-xl rounded-full bg-neutral-200" />
                                <div className="h-4 w-16 rounded-full bg-neutral-200" />
                            </div>
                        ))}
                    </div>
                </div>
            </div>

            {/* Overlay + modal */}
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4 backdrop-blur-sm">
                <div
                    role="dialog"
                    aria-modal="true"
                    className="max-h-[92vh] w-full max-w-5xl overflow-y-auto rounded-3xl bg-white shadow-2xl"
                >
                    <div className="grid md:grid-cols-2">
                        {/* Left preview column (hidden on small screens) */}
                        <div className="hidden rounded-l-3xl bg-neutral-950 p-6 text-white sm:block">
                            <div className="text-xl font-bold">Slidezz</div>

                            <div className="mt-6 flex gap-1 rounded-full bg-neutral-800 p-1">
                                {tabs.map((tab) => (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => handleTabClick(tab.key)}
                                        className={`flex-1 rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                                            activeTab === tab.key
                                                ? 'bg-neutral-950 text-white shadow-sm'
                                                : 'text-neutral-400 hover:text-white'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>

                            <div
                                key={activeTab}
                                className="mt-6 transition-opacity duration-300"
                            >
                                <activeTabData.Illustration />
                                <h3 className="mt-4 font-serif text-xl font-semibold text-white">
                                    {activeTabData.title}
                                </h3>
                                <p className="mt-1 text-sm text-neutral-400">
                                    {activeTabData.subtitle}
                                </p>
                            </div>
                        </div>

                        {/* Right content column */}
                        <div className="p-6 sm:p-8">
                            <h2 className="text-2xl leading-tight font-bold text-neutral-900 sm:text-3xl">
                                {t('paywall.headline_before')}
                                <em className="text-orange-500 italic">
                                    {t('paywall.headline_em')}
                                </em>
                                {t('paywall.headline_after')}
                            </h2>
                            <p className="mt-3 text-neutral-600">
                                {t('paywall.subtitle')}
                            </p>

                            <ul className="mt-6 space-y-3">
                                {[0, 1, 2, 3, 4].map((index) => (
                                    <li
                                        key={index}
                                        className="flex items-start gap-3 text-sm text-neutral-700"
                                    >
                                        <Check className="mt-0.5 h-4 w-4 flex-none text-orange-500" />
                                        {t(`paywall.benefits.${index}`)}
                                    </li>
                                ))}
                            </ul>

                            <div className="mt-6 rounded-2xl bg-neutral-100 p-4">
                                <div className="text-[10px] font-semibold tracking-wider text-neutral-500 uppercase">
                                    {t('paywall.proof.label')}
                                </div>
                                <div className="mt-2 flex items-end gap-2">
                                    <span className="text-3xl font-bold text-neutral-900">
                                        4.971.815
                                    </span>
                                    <span className="text-xs text-neutral-500 uppercase">
                                        {t('paywall.proof.views')}
                                    </span>
                                </div>
                                <p className="mt-1 text-sm text-neutral-600">
                                    {t('paywall.proof.text')}
                                </p>
                            </div>

                            {/* Plan selector */}
                            <div
                                role="radiogroup"
                                className={`mt-6 grid gap-3 ${planKeys.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}
                            >
                                {planKeys.map((key) => {
                                    const plan = plans[key];

                                    if (!plan?.price_label) {
                                        return null;
                                    }

                                    const isSelected = selectedKey === key;
                                    const isAnnual = key === 'annual';
                                    const monthlyPrice = isAnnual
                                        ? monthlyFromAnnual(
                                              plan.price_label,
                                              plan.currency,
                                          )
                                        : null;

                                    let bigPrice = plan.price_label;
                                    let suffix = t('paywall.per_month');
                                    let smallLine = plan.billing_note;

                                    if (key === 'weekly') {
                                        bigPrice = plan.price_label;
                                        suffix = t('paywall.per_week');
                                        smallLine = plan.billing_note;
                                    } else if (key === 'monthly') {
                                        bigPrice = plan.price_label;
                                        suffix = t('paywall.per_month');
                                        smallLine = plan.billing_note;
                                    } else if (isAnnual && monthlyPrice) {
                                        bigPrice = monthlyPrice;
                                        suffix = t('paywall.per_month');
                                        smallLine = t('paywall.annual_total', {
                                            total: plan.price_label,
                                        });
                                    }

                                    return (
                                        <button
                                            key={key}
                                            type="button"
                                            role="radio"
                                            aria-checked={isSelected}
                                            onClick={() => setSelectedKey(key)}
                                            className={`flex flex-col rounded-2xl border-2 p-4 text-left transition ${
                                                isSelected
                                                    ? 'border-neutral-900 bg-neutral-50'
                                                    : 'border-neutral-200 hover:border-neutral-300'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="text-xs font-semibold tracking-wide text-neutral-500 uppercase">
                                                    {plan.name}
                                                </span>
                                                {isAnnual && (
                                                    <span className="rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-600 uppercase">
                                                        {t(
                                                            'paywall.best_value',
                                                        )}
                                                    </span>
                                                )}
                                            </div>
                                            {isAnnual && plan.save && (
                                                <span className="mt-1 w-fit rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                                    {t('paywall.save', {
                                                        save: plan.save,
                                                    })}
                                                </span>
                                            )}
                                            <div className="mt-2 flex items-baseline gap-1 text-neutral-900">
                                                <span className="text-2xl font-bold">
                                                    {bigPrice}
                                                </span>
                                                <span className="text-xs text-neutral-500">
                                                    {suffix}
                                                </span>
                                            </div>
                                            <div className="mt-1 text-xs text-neutral-500">
                                                {smallLine}
                                            </div>
                                            {plan.credits_note && (
                                                <div className="mt-2 text-xs font-medium text-neutral-700">
                                                    {plan.credits_note}
                                                </div>
                                            )}
                                        </button>
                                    );
                                })}
                            </div>

                            <button
                                type="button"
                                disabled={submitting}
                                onClick={handleSubscribe}
                                className="mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-neutral-900 text-base font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-60"
                            >
                                {submitting ? (
                                    <Loader2 className="h-5 w-5 animate-spin" />
                                ) : (
                                    <ArrowRight className="h-5 w-5" />
                                )}
                                {t('paywall.cta')}
                            </button>

                            <div className="mt-4 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-neutral-400">
                                <span className="flex items-center gap-1">
                                    <Lock className="h-3.5 w-3.5" />
                                    {t('paywall.secure')}
                                </span>
                                <span className="flex items-center gap-1">
                                    <RotateCcw className="h-3.5 w-3.5" />
                                    {t('paywall.cancel_anytime')}
                                </span>
                            </div>

                            {codeOpen ? (
                                <form
                                    onSubmit={handleRedeem}
                                    className="mt-5 rounded-2xl border border-neutral-200 p-3"
                                >
                                    <label
                                        htmlFor="beta-code"
                                        className="mb-2 block text-xs font-medium text-neutral-600"
                                    >
                                        {t('paywall.code.label')}
                                    </label>
                                    <div className="flex gap-2">
                                        <input
                                            id="beta-code"
                                            value={code}
                                            onChange={(event) => {
                                                setCode(event.target.value);
                                                setCodeError(null);
                                            }}
                                            placeholder="BETA-XXXXXX"
                                            autoComplete="off"
                                            autoCapitalize="characters"
                                            autoFocus
                                            className="h-10 min-w-0 flex-1 rounded-full border border-neutral-300 px-4 text-sm tracking-wide uppercase outline-none focus:border-neutral-900"
                                        />
                                        <button
                                            type="submit"
                                            disabled={redeeming || !code.trim()}
                                            className="flex h-10 shrink-0 items-center justify-center rounded-full bg-neutral-900 px-4 text-sm font-semibold text-white transition hover:bg-neutral-800 disabled:opacity-50"
                                        >
                                            {redeeming ? (
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : (
                                                t('paywall.code.submit')
                                            )}
                                        </button>
                                    </div>
                                    {codeError && (
                                        <p className="mt-2 text-xs text-red-600">
                                            {codeError}
                                        </p>
                                    )}
                                </form>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => setCodeOpen(true)}
                                    className="mt-5 flex w-full items-center justify-center gap-1.5 text-sm font-medium text-neutral-600 hover:text-neutral-900"
                                >
                                    <KeyRound className="h-4 w-4" />
                                    {t('paywall.code.open')}
                                </button>
                            )}

                            <button
                                type="button"
                                onClick={() => router.post('/logout')}
                                className="mt-3 w-full text-center text-xs text-neutral-400 hover:text-neutral-600"
                            >
                                {t('paywall.logout')}
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}
