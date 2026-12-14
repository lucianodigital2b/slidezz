import { Link, router, usePage } from '@inertiajs/react';
import { ArrowRight, ChevronDown, Lightbulb, Link2, Loader2, PenLine, SlidersHorizontal, Smartphone, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import CarouselWizardController from '@/actions/App/Http/Controllers/CarouselWizardController';
import TemplateGallery from '@/components/dashboard/TemplateGallery';
import { DEFAULT_TEMPLATE_ID, TEMPLATE_IDS } from '@/lib/carousel-templates';

type Format = 'post' | 'stories';
type ImageMode = 'mixed' | 'background' | 'grid' | 'alternate' | 'none';
type Language = 'Portuguese (Brazil)' | 'English';

interface Idea {
    title: string;
    angle: string;
}

interface IdeasResponse {
    ideas?: Idea[];
    error?: boolean;
}

interface ExtractResponse {
    title?: string;
    topic?: string;
    description?: string;
    error?: string;
}

const FORMAT_OPTIONS: Format[] = ['post', 'stories'];
const SLIDE_COUNT_OPTIONS = [3, 5, 7, 10];
const IMAGE_MODE_OPTIONS: ImageMode[] = ['mixed', 'background', 'grid', 'alternate', 'none'];
const LANGUAGE_OPTIONS: Language[] = ['Portuguese (Brazil)', 'English'];

const languageLabel = (value: Language) => (value === 'English' ? 'English' : 'Português');
const browserLanguage = (lang: string | undefined): Language =>
    lang?.startsWith('en') ? 'English' : 'Portuguese (Brazil)';

const URL_ONLY = /^https?:\/\/\S+$/;

function OptionRow<T extends string | number>({
    label,
    options,
    value,
    optionLabel,
    onSelect,
}: {
    label: string;
    options: readonly T[];
    value: T;
    optionLabel: (option: T) => string;
    onSelect: (option: T) => void;
}) {
    return (
        <div>
            <p className="mb-1.5 text-xs font-medium text-[#888880]">{label}</p>
            <div className="flex flex-wrap gap-1.5">
                {options.map((option) => (
                    <button
                        key={String(option)}
                        type="button"
                        aria-pressed={option === value}
                        onClick={() => onSelect(option)}
                        className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors ${
                            option === value
                                ? 'bg-[#1A1A1A] text-white'
                                : 'bg-[#F4F3EF] text-[#1A1A1A] hover:bg-[#ECEAE4]'
                        }`}
                    >
                        {optionLabel(option)}
                    </button>
                ))}
            </div>
        </div>
    );
}

export default function PostComposer({ defaultTemplate }: { defaultTemplate?: string | null }) {
    const { t, i18n } = useTranslation();
    const { internalTools } = usePage().props;
    const initialTemplate: string =
        defaultTemplate && (TEMPLATE_IDS as readonly string[]).includes(defaultTemplate)
            ? defaultTemplate
            : DEFAULT_TEMPLATE_ID;

    const [text, setText] = useState('');
    const [linkUrl, setLinkUrl] = useState('');
    const [showInspiration, setShowInspiration] = useState(false);
    const [ideas, setIdeas] = useState<Idea[] | null>(null);
    const [ideasLoading, setIdeasLoading] = useState(false);
    const ideasLoaded = useRef(false);

    const [format, setFormat] = useState<Format>('post');
    const [slideCount, setSlideCount] = useState(5);
    const [template, setTemplate] = useState<string>(initialTemplate);
    const [imageMode, setImageMode] = useState<ImageMode>(initialTemplate === 'twitter-x' ? 'grid' : 'mixed');
    const [imageModeTouched, setImageModeTouched] = useState(false);
    // null = follow the UI language (i18n switches to the browser language after hydration).
    const [pickedLanguage, setPickedLanguage] = useState<Language | null>(null);
    const language = pickedLanguage ?? browserLanguage(i18n.language);

    const [settingsOpen, setSettingsOpen] = useState(false);
    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const textareaRef = useRef<HTMLTextAreaElement | null>(null);
    const settingsRef = useRef<HTMLDivElement | null>(null);

    useEffect(() => {
        textareaRef.current?.focus();
    }, []);

    useEffect(() => {
        if (!settingsOpen) {
            return;
        }

        const handleMouseDown = (event: MouseEvent) => {
            if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
                setSettingsOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setSettingsOpen(false);
            }
        };

        document.addEventListener('mousedown', handleMouseDown);
        document.addEventListener('keydown', handleKeyDown);

        return () => {
            document.removeEventListener('mousedown', handleMouseDown);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [settingsOpen]);

    const fetchIdeas = async () => {
        if (ideasLoaded.current || ideasLoading) {
            return;
        }

        setIdeasLoading(true);

        try {
            const lang = browserLanguage(i18n.language);
            const response = await fetch(`/carousel/ideas?lang=${encodeURIComponent(lang)}`, {
                headers: { Accept: 'application/json' },
            });
            const data = (await response.json()) as IdeasResponse;
            setIdeas(response.ok && !data.error ? (data.ideas ?? []) : []);
        } catch {
            setIdeas([]);
        } finally {
            setIdeasLoading(false);
            ideasLoaded.current = true;
        }
    };

    const toggleInspiration = () => {
        setShowInspiration((prev) => !prev);
        void fetchIdeas();
    };

    const pickTemplate = (id: string) => {
        setTemplate(id);

        if (!imageModeTouched) {
            setImageMode(id === 'twitter-x' ? 'grid' : 'mixed');
        }
    };

    const imageModeLabel = (mode: ImageMode) =>
        t(mode === 'none' ? 'slideEditor.ai.imageMode.none' : `slideEditor.ai.imageMode.${mode}Short`);

    const hostname = (url: string) => {
        try {
            return new URL(url).hostname.replace(/^www\./, '');
        } catch {
            return url;
        }
    };

    const handleSubmit = async () => {
        // A link typed (not pasted) into the box is still a link.
        const typedLink = !linkUrl.trim() && URL_ONLY.test(text.trim()) ? text.trim() : '';
        const link = linkUrl.trim() || typedLink;

        if (submitting || (!text.trim() && !link)) {
            return;
        }

        setSubmitting(true);
        setError(null);

        let topic = typedLink ? '' : text.trim();
        let title = '';

        if (link) {
            let type = 'blog';

            try {
                const host = new URL(link).hostname;

                if (host.includes('youtube.com') || host.includes('youtu.be')) {
                    type = 'youtube';
                } else if (host.includes('instagram.com')) {
                    type = 'instagram';
                }
            } catch {
                // An invalid URL is rejected by the server below.
            }

            const csrf = document.querySelector('meta[name="csrf-token"]')?.getAttribute('content') ?? '';

            try {
                const response = await fetch(CarouselWizardController.extractUrl().url, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        Accept: 'application/json',
                        'X-CSRF-TOKEN': csrf,
                    },
                    body: JSON.stringify({ url: link, type }),
                });
                const data = (await response.json().catch(() => null)) as ExtractResponse | null;

                if (!response.ok || !data || data.error) {
                    setError(data?.error ?? t('createCarousel.import.extractError'));
                    setSubmitting(false);

                    return;
                }

                title = data.title ?? '';
                const extracted = data.topic ?? data.description ?? '';
                topic = topic ? `${topic}\n\n${extracted}` : extracted;
            } catch {
                setError(t('createCarousel.import.networkError'));
                setSubmitting(false);

                return;
            }
        } else if (topic.length <= 90 && !topic.includes('\n')) {
            title = topic;
        }

        const params: Record<string, string> = {
            topic,
            format,
            slide_count: String(slideCount),
            template,
            image_mode: imageMode,
            language,
        };

        if (title) {
            params.title = title;
        }

        router.visit(`/carousel/create?${new URLSearchParams(params).toString()}`, {
            onFinish: () => setSubmitting(false),
        });
    };

    const submitDisabled = submitting || (!text.trim() && !linkUrl.trim());
    const settingsSummary = [
        t(`dashboard.composer.format.${format}`),
        t('dashboard.composer.slides', { count: slideCount }),
        t(`createCarousel.templates.${template}.name`),
    ].join(' · ');

    return (
        <div className="mx-auto max-w-[980px] px-6 pt-14 pb-10 sm:px-10">
            <h1 className="text-center font-display text-[clamp(1.9rem,3.6vw,2.6rem)] font-semibold tracking-tight text-[#1A1A1A]">
                {t('dashboard.composer.title')}
            </h1>
            <p className="mt-2 text-center text-[15px] text-[#6B6B66]">{t('dashboard.composer.subtitle')}</p>

            <div className="mt-8 rounded-[28px] bg-white p-4 shadow-[0_2px_6px_rgba(17,17,17,0.04),0_12px_32px_rgba(17,17,17,0.06)] sm:p-5">
                {linkUrl && (
                    <span className="mb-1 ml-2 inline-flex items-center gap-1.5 rounded-full bg-[#F4F3EF] py-1 pr-1.5 pl-3 text-[13px] font-medium text-[#1A1A1A]">
                        <Link2 className="size-3.5" />
                        {hostname(linkUrl)}
                        <button
                            type="button"
                            onClick={() => setLinkUrl('')}
                            aria-label={t('dashboard.composer.removeLink')}
                            className="flex size-5 items-center justify-center rounded-full hover:bg-black/10"
                        >
                            <X className="size-3.5" />
                        </button>
                    </span>
                )}

                <textarea
                    ref={textareaRef}
                    value={text}
                    onChange={(event) => setText(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) {
                            event.preventDefault();
                            void handleSubmit();
                        }
                    }}
                    onPaste={(event) => {
                        const pasted = event.clipboardData.getData('text').trim();

                        if (URL_ONLY.test(pasted)) {
                            event.preventDefault();
                            setLinkUrl(pasted);
                        }
                    }}
                    placeholder={t('dashboard.composer.placeholder')}
                    className="min-h-[96px] w-full resize-none border-0 bg-transparent px-3 py-2 text-[15px] text-[#1A1A1A] shadow-none outline-none placeholder-[#9A9A94] focus:ring-0 focus:outline-none"
                />

                {showInspiration && (
                    <div className="mb-3 px-2">
                        {ideasLoading || ideas === null ? (
                            <div className="flex flex-wrap gap-2">
                                {[0, 1, 2].map((index) => (
                                    <div key={index} className="h-8 w-40 animate-pulse rounded-full bg-[#F4F3EF]" />
                                ))}
                            </div>
                        ) : ideas.length > 0 ? (
                            <div className="flex flex-wrap gap-2">
                                {ideas.map((idea) => (
                                    <button
                                        key={idea.title}
                                        type="button"
                                        onClick={() => {
                                            setText(idea.title);
                                            setShowInspiration(false);
                                            textareaRef.current?.focus();
                                        }}
                                        className="rounded-full border border-[#E8E7E2] px-3 py-1.5 text-left text-sm text-[#1A1A1A] transition-colors hover:border-[#1A1A1A]"
                                    >
                                        {idea.title}
                                    </button>
                                ))}
                            </div>
                        ) : (
                            <p className="text-sm text-[#888880]">{t('dashboard.composer.inspirationEmpty')}</p>
                        )}
                    </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1">
                        <div ref={settingsRef} className="relative min-w-0">
                            <button
                                type="button"
                                onClick={() => setSettingsOpen((prev) => !prev)}
                                aria-expanded={settingsOpen}
                                className="inline-flex max-w-full items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium text-[#555550] transition-colors hover:bg-[#F4F3EF] hover:text-[#1A1A1A]"
                            >
                                <SlidersHorizontal className="size-3.5 shrink-0" />
                                <span className="truncate">{settingsSummary}</span>
                                <ChevronDown
                                    className={`size-3.5 shrink-0 transition-transform ${settingsOpen ? 'rotate-180' : ''}`}
                                />
                            </button>

                            {settingsOpen && (
                                <div className="absolute left-0 z-30 mt-2 flex w-[min(360px,calc(100vw-3rem))] flex-col gap-4 rounded-2xl border border-[#E8E7E2] bg-white p-4 shadow-[0_16px_40px_rgba(0,0,0,0.10)]">
                                    <OptionRow
                                        label={t('dashboard.composer.settings.format')}
                                        options={FORMAT_OPTIONS}
                                        value={format}
                                        optionLabel={(option) => t(`dashboard.composer.format.${option}`)}
                                        onSelect={setFormat}
                                    />
                                    <OptionRow
                                        label={t('dashboard.composer.settings.slides')}
                                        options={SLIDE_COUNT_OPTIONS}
                                        value={slideCount}
                                        optionLabel={String}
                                        onSelect={setSlideCount}
                                    />
                                    <OptionRow
                                        label={t('dashboard.composer.settings.images')}
                                        options={IMAGE_MODE_OPTIONS}
                                        value={imageMode}
                                        optionLabel={imageModeLabel}
                                        onSelect={(option) => {
                                            setImageMode(option);
                                            setImageModeTouched(true);
                                        }}
                                    />
                                    <OptionRow
                                        label={t('dashboard.composer.settings.language')}
                                        options={LANGUAGE_OPTIONS}
                                        value={language}
                                        optionLabel={languageLabel}
                                        onSelect={setPickedLanguage}
                                    />
                                    <div className="flex items-center justify-between gap-3 border-t border-[#F0EFEA] pt-3 text-[13px]">
                                        <span className="min-w-0 truncate text-[#888880]">
                                            {t('dashboard.composer.settings.template')}:{' '}
                                            <span className="font-medium text-[#1A1A1A]">
                                                {t(`createCarousel.templates.${template}.name`)}
                                            </span>
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                setSettingsOpen(false);
                                                document
                                                    .getElementById('template-gallery')
                                                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                                            }}
                                            className="shrink-0 font-medium text-[#1A1A1A] underline underline-offset-2 hover:text-[#555550]"
                                        >
                                            {t('dashboard.composer.settings.changeTemplate')}
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>

                        <button
                            type="button"
                            onClick={toggleInspiration}
                            aria-expanded={showInspiration}
                            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors hover:bg-[#F4F3EF] hover:text-[#1A1A1A] ${
                                showInspiration ? 'bg-[#F4F3EF] text-[#1A1A1A]' : 'text-[#555550]'
                            }`}
                        >
                            <Lightbulb className="size-3.5" />
                            {t('dashboard.composer.inspiration')}
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={() => void handleSubmit()}
                        disabled={submitDisabled}
                        aria-label={t('dashboard.composer.continue')}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-[#1A1A1A] py-2 pr-5 pl-2 text-sm font-bold text-white transition-colors hover:bg-[#333] disabled:opacity-30"
                    >
                        <span className="flex size-7 items-center justify-center rounded-full bg-white/15">
                            {submitting ? (
                                <Loader2 className="size-4 animate-spin" />
                            ) : (
                                <ArrowRight className="size-4" />
                            )}
                        </span>
                        {t('dashboard.composer.continue')}
                    </button>
                </div>

                {error && <p className="mt-3 px-2 text-sm text-red-600">{error}</p>}
            </div>

            <div className="mt-4 flex flex-wrap justify-center gap-x-5 gap-y-2 text-sm font-medium text-[#6B6B66]">
                <Link
                    href="/slideshow-editor/create"
                    className="inline-flex items-center gap-1.5 transition-colors hover:text-[#1A1A1A]"
                >
                    <PenLine className="size-3.5" />
                    {t('dashboard.actions.scratch.button')}
                </Link>
                {internalTools && (
                    <Link
                        href="/app-screenshots/create"
                        className="inline-flex items-center gap-1.5 transition-colors hover:text-[#1A1A1A]"
                    >
                        <Smartphone className="size-3.5" />
                        {t('dashboard.actions.appScreenshots.button')}
                    </Link>
                )}
            </div>

            <div id="template-gallery" className="scroll-mt-6">
                <TemplateGallery
                    value={template}
                    onSelect={(id) => {
                        pickTemplate(id);
                        window.scrollTo({ top: 0, behavior: 'smooth' });
                    }}
                />
            </div>
        </div>
    );
}
