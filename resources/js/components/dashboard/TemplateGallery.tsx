import { Search, X, Check } from 'lucide-react';
import { useEffect, useRef, useState, useMemo, useCallback } from 'react';
import { useTranslation } from 'react-i18next';

import type {
    BuildContext,
    SlideData,
} from '@/components/SlideEditor/slideBuilders';
import { buildSlideFromData } from '@/components/SlideEditor/slideBuilders';
import { SlideThumbnail } from '@/components/SlideEditor/SlideThumbnail';
import { SLIDE_TEMPLATES } from '@/components/SlideEditor/templates';
import type { Slide } from '@/components/SlideEditor/types';
import type { NicheCategory } from '@/lib/niche-templates';
import {
    getNicheSkin,
    isNicheTemplateId,
} from '@/lib/niche-templates';
import { loadGoogleFont } from '@/utils/google-fonts';

const CLASSIC_SAMPLE = {
    pt: {
        cover: {
            title: '5 hábitos de quem posta todo dia',
            highlight: ['5 hábitos', 'posta todo dia'],
        },
        content: {
            title: 'Planeje seu conteúdo semanalmente',
            body: 'Separar uma hora por semana para planejar posts evita bloqueios criativos e mantém consistência.',
            highlightBody: ['Planejar posts', 'consistência'],
        },
        cta: {
            title: 'Quer transformar seu perfil?',
            body: 'Comece hoje com um planejamento simples.',
        },
    },
    en: {
        cover: {
            title: '5 habits of people who post daily',
            highlight: ['5 habits', 'post daily'],
        },
        content: {
            title: 'Plan your content weekly',
            body: 'Setting aside one hour per week to plan posts avoids creative blocks and keeps consistency.',
            highlightBody: ['Plan posts', 'consistency'],
        },
        cta: {
            title: 'Want to transform your profile?',
            body: 'Start today with a simple plan.',
        },
    },
};

const ALL_CATEGORIES: (NicheCategory | 'classic' | 'all')[] = [
    'all',
    'saude',
    'negocios',
    'beleza',
    'lifestyle',
    'educacao',
    'tech',
    'classic',
];

const BUILD_CTX: BuildContext = {
    format: 'post',
    badgeIdentity: { handle: 'seuperfil', photoUrl: '' },
    brand: { color: '', accent: '', logoUrl: null },
};

function buildDeckForTemplate(
    templateId: string,
    lang: 'pt' | 'en',
    imageUrl: string | null = null,
): Slide[] {
    const template = SLIDE_TEMPLATES.find((t) => t.id === templateId);

    if (!template) {
        return [];
    }

    const skin = getNicheSkin(templateId);
    const sample = skin ? skin.sample[lang] : CLASSIC_SAMPLE[lang];

    const layouts: ('hook_hero' | 'standard' | 'cta_closing')[] = [
        'hook_hero',
        'standard',
        'cta_closing',
    ];
    const slides: Slide[] = [];

    layouts.forEach((layout, i) => {
        const isCover = i === 0;
        const isContent = i === 1;
        const isCta = i === 2;

        let title = '';
        let description = '';
        let highlightWords: string[] = [];
        let highlightBody: string[] = [];

        if (isCover) {
            title = sample.cover.title;
            highlightWords = sample.cover.highlight;
        } else if (isContent) {
            title = sample.content.title;
            description = sample.content.body;
            highlightBody = sample.content.highlightBody;
        } else if (isCta) {
            title = sample.cta.title;
            description = sample.cta.body;
        }

        const data: SlideData = {
            title,
            description,
            imagePrompt: '',
            highlightWords,
            highlightBody,
            highlightColor: undefined,
            highlightGradient: undefined,
        };

        const bgBase64: string | null = isCover ? imageUrl : null;
        const slide = buildSlideFromData(
            { ...BUILD_CTX, lang },
            data,
            bgBase64,
            template,
            layout,
            i,
            3,
            'background',
            template.name,
            null,
        );
        slides.push(slide);
    });

    return slides;
}

/** Whether a sample photo is actually on the server (cached per URL). */
const photoProbes = new Map<string, Promise<boolean>>();

function probePhoto(url: string): Promise<boolean> {
    let probe = photoProbes.get(url);

    if (!probe) {
        probe = new Promise<boolean>((resolve) => {
            const img = new Image();
            img.onload = () => resolve(true);
            img.onerror = () => resolve(false);
            img.src = url;
        });
        photoProbes.set(url, probe);
    }

    return probe;
}

/** Builds the 3-slide sample deck; the cover falls back to a solid color when the photo is missing. */
async function buildSampleDeck(
    templateId: string,
    lang: 'pt' | 'en',
): Promise<Slide[]> {
    const skin = getNicheSkin(templateId);
    const photo =
        skin && (await probePhoto(skin.samplePhoto)) ? skin.samplePhoto : null;

    return buildDeckForTemplate(templateId, lang, photo);
}

function TemplateCard({
    templateId,
    templateName,
    categoryLabel,
    lang,
    value,
    onSelect,
    onBuilt,
}: {
    templateId: string;
    templateName: string;
    categoryLabel: string;
    lang: 'pt' | 'en';
    value: string;
    onSelect: (id: string) => void;
    onBuilt: (id: string, deck: Slide[]) => void;
}) {
    const { t } = useTranslation();
    const cardRef = useRef<HTMLDivElement>(null);
    const [inView, setInView] = useState(false);
    const [deck, setDeck] = useState<Slide[] | null>(null);
    const builtRef = useRef(false);

    useEffect(() => {
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting && !inView) {
                        setInView(true);
                    }
                });
            },
            { rootMargin: '200px' },
        );

        if (cardRef.current) {
            observer.observe(cardRef.current);
        }

        return () => observer.disconnect();
    }, []);

    useEffect(() => {
        if (!inView || builtRef.current || deck) {
            return;
        }

        builtRef.current = true;
        void buildSampleDeck(templateId, lang).then((builtDeck) => {
            setDeck(builtDeck);
            onBuilt(templateId, builtDeck);
        });
    }, [inView, lang, deck, templateId, onBuilt]);

    const selected = value === templateId;

    return (
        <div
            ref={cardRef}
            className="group relative cursor-pointer overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-[#E8E7E2] transition-shadow hover:shadow-md"
            onClick={() => onSelect(templateId)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelect(templateId);
                }
            }}
            aria-label={t('templateGallery.use')}
        >
            <div className="aspect-[1080/1350] overflow-hidden">
                {deck && deck.length > 0 ? (
                    <SlideThumbnail slide={deck[0]} format="post" />
                ) : (
                    <div className="h-full w-full animate-pulse bg-gradient-to-b from-[#F3F1EC] to-[#E9E7E1]" />
                )}
            </div>
            <div className="p-3">
                <div className="flex items-start justify-between gap-2">
                    <div>
                        <p className="text-sm font-semibold text-[#1A1A1A]">
                            {templateName}
                        </p>
                        <p className="mt-0.5 text-xs font-medium text-[#888880]">
                            {categoryLabel}
                        </p>
                    </div>
                    {selected && (
                        <span className="flex items-center gap-1 rounded-full bg-[#1A1A1A] px-2 py-1 text-[11px] font-bold text-white">
                            <Check className="size-3" />
                            {t('templateGallery.inUse')}
                        </span>
                    )}
                </div>
            </div>
            {selected && (
                <div className="pointer-events-none absolute inset-0 rounded-2xl ring-2 ring-[#1A1A1A]" />
            )}
        </div>
    );
}

export default function TemplateGallery({
    value,
    onSelect,
}: {
    value: string;
    onSelect: (id: string) => void;
}) {
    const { t, i18n } = useTranslation();
    const lang: 'pt' | 'en' = i18n.language.startsWith('pt') ? 'pt' : 'en';

    const [search, setSearch] = useState('');
    const [category, setCategory] = useState<'all' | NicheCategory | 'classic'>(
        'all',
    );
    const [fontsLoaded, setFontsLoaded] = useState(false);
    const [modalOpen, setModalOpen] = useState<string | null>(null);
    const [builtDecks, setBuiltDecks] = useState<Record<string, Slide[]>>({});

    const allFonts = useMemo(() => {
        const fonts = new Set<string>();
        SLIDE_TEMPLATES.forEach((template) => {
            template.fonts.forEach((f) => fonts.add(f));
        });

        return Array.from(fonts);
    }, []);

    useEffect(() => {
        Promise.all(allFonts.map((f) => loadGoogleFont(f))).finally(() =>
            setFontsLoaded(true),
        );
    }, [allFonts]);

    const filteredTemplates = useMemo(() => {
        const searchLower = search.trim().toLowerCase();

        // Niche templates first: they're what makes the gallery feel made for the user.
        const ordered = [...SLIDE_TEMPLATES].sort((a, b) => Number(isNicheTemplateId(b.id)) - Number(isNicheTemplateId(a.id)));

        return ordered.filter((template) => {
            const isNiche = isNicheTemplateId(template.id);
            const skin = isNiche ? getNicheSkin(template.id) : undefined;

            let matchesCategory = true;

            if (category === 'classic') {
                matchesCategory = !isNiche;
            } else if (category !== 'all') {
                matchesCategory = isNiche && skin?.category === category;
            }

            if (!searchLower) {
                return matchesCategory;
            }

            let searchText = template.name.toLowerCase();

            if (skin) {
                searchText += ` ${skin.tag.pt.toLowerCase()} ${skin.tag.en.toLowerCase()} ${skin.keywords.join(' ').toLowerCase()}`;
            }

            return matchesCategory && searchText.includes(searchLower);
        });
    }, [search, category]);

    const openModal = (templateId: string) => {
        setModalOpen(templateId);

        // If deck not built yet, build it now
        if (!builtDecks[templateId]) {
            void buildSampleDeck(templateId, lang).then((builtDeck) => {
                setBuiltDecks((prev) => ({ ...prev, [templateId]: builtDeck }));
            });
        }
    };

    const closeModal = useCallback(() => {
        setModalOpen(null);
    }, []);

    useEffect(() => {
        if (!modalOpen) {
            return;
        }

        const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeModal();
        document.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';

        return () => {
            document.removeEventListener('keydown', onKey);
            document.body.style.overflow = '';
        };
    }, [modalOpen, closeModal]);

    const handleCardBuilt = useCallback((id: string, deck: Slide[]) => {
        setBuiltDecks((prev) => ({ ...prev, [id]: deck }));
    }, []);

    const modalTemplate = modalOpen
        ? SLIDE_TEMPLATES.find((t) => t.id === modalOpen)
        : null;
    const modalSkin =
        modalTemplate && isNicheTemplateId(modalTemplate.id)
            ? getNicheSkin(modalTemplate.id)
            : null;
    const modalDeck = modalOpen ? builtDecks[modalOpen] : null;

    const categoryOptions = ALL_CATEGORIES;

    return (
        <div className="mt-10">
            <div className="mb-4">
                <h2 className="text-xl font-semibold text-[#1A1A1A]">
                    {t('templateGallery.title')}
                </h2>
                <p className="mt-1 text-sm text-[#888880]">
                    {t('templateGallery.subtitle')}
                </p>
            </div>

            <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                    <Search className="absolute top-1/2 left-3 size-4 -translate-y-1/2 text-[#888880]" />
                    <input
                        type="search"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t('templateGallery.searchPlaceholder')}
                        className="w-full rounded-full border border-[#E8E7E2] bg-white py-2 pr-4 pl-9 text-sm text-[#1A1A1A] placeholder-[#9A9A94] outline-none focus:border-[#CFCEC8]"
                    />
                </div>
                <div className="flex flex-wrap gap-2">
                    {categoryOptions.map((cat) => (
                        <button
                            key={cat}
                            type="button"
                            onClick={() => setCategory(cat)}
                            className={`rounded-full px-3 py-1.5 text-[13px] font-medium transition-colors ${
                                category === cat
                                    ? 'bg-[#1A1A1A] text-white'
                                    : 'bg-[#F4F3EF] text-[#555550] hover:bg-[#ECEAE4]'
                            }`}
                        >
                            {t(`templateGallery.categories.${cat}`)}
                        </button>
                    ))}
                </div>
            </div>

            {!fontsLoaded ? (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                    {Array.from({ length: 8 }).map((_, i) => (
                        <div
                            key={i}
                            className="aspect-[1080/1350] animate-pulse rounded-2xl bg-[#F4F3EF]"
                        />
                    ))}
                </div>
            ) : (
                <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
                    {filteredTemplates.map((template) => {
                        const isNiche = isNicheTemplateId(template.id);
                        const skin = isNiche
                            ? getNicheSkin(template.id)
                            : undefined;
                        const categoryLabel = isNiche
                            ? t(
                                  `templateGallery.categories.${skin?.category ?? 'all'}`,
                              )
                            : t('templateGallery.categories.classic');
                        const templateName = isNiche
                            ? t(`createCarousel.templates.${template.id}.name`)
                            : template.name;

                        return (
                            <TemplateCard
                                key={template.id}
                                templateId={template.id}
                                templateName={templateName}
                                categoryLabel={categoryLabel}
                                lang={lang}
                                value={value}
                                onSelect={openModal}
                                onBuilt={handleCardBuilt}
                            />
                        );
                    })}
                </div>
            )}

            {filteredTemplates.length === 0 && fontsLoaded && (
                <p className="mt-6 text-center text-sm text-[#888880]">
                    {t('templateGallery.empty')}
                </p>
            )}

            {modalTemplate && (
                <div
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
                    role="dialog"
                    aria-modal="true"
                    aria-label={t('templateGallery.title')}
                    onClick={closeModal}
                >
                    <div
                        className="relative w-full max-w-5xl rounded-2xl bg-white p-6 shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <button
                            type="button"
                            onClick={closeModal}
                            aria-label={t('templateGallery.close')}
                            className="absolute top-4 right-4 flex size-9 items-center justify-center rounded-full text-[#888880] transition-colors hover:bg-[#F4F3EF] hover:text-[#1A1A1A]"
                        >
                            <X className="size-5" />
                        </button>

                        <div>
                            <h3 className="text-xl font-semibold text-[#1A1A1A]">
                                {t(
                                    `createCarousel.templates.${modalTemplate.id}.name`,
                                    { defaultValue: modalTemplate.name },
                                )}
                            </h3>
                            {modalSkin && (
                                <p className="mt-1 text-sm text-[#888880]">
                                    {t(
                                        `templateGallery.categories.${modalSkin.category}`,
                                    )}
                                </p>
                            )}
                        </div>

                        <div className="mt-5 overflow-x-auto pb-2">
                            <div className="flex min-w-max gap-4 sm:grid sm:min-w-0 sm:grid-cols-3">
                                {modalDeck ? (
                                    modalDeck.map((slide, idx) => (
                                        <div
                                            key={slide.id}
                                            className="w-[260px] shrink-0 sm:w-auto"
                                        >
                                            <p className="mb-2 text-xs font-bold tracking-wider text-[#888880] uppercase">
                                                {t(
                                                    `templateGallery.roles.${idx === 0 ? 'cover' : idx === 1 ? 'content' : 'cta'}`,
                                                )}
                                            </p>
                                            <div className="overflow-hidden rounded-xl ring-1 ring-[#E8E7E2]">
                                                <SlideThumbnail
                                                    slide={slide}
                                                    format="post"
                                                />
                                            </div>
                                        </div>
                                    ))
                                ) : (
                                    <div className="flex h-64 w-full items-center justify-center">
                                        <div className="animate-pulse text-sm text-[#888880]">
                                            ...
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="mt-6 flex justify-end">
                            <button
                                type="button"
                                onClick={() => {
                                    onSelect(modalTemplate.id);
                                    closeModal();
                                }}
                                className="inline-flex items-center gap-2 rounded-full bg-[#1A1A1A] px-5 py-2.5 text-sm font-bold text-white transition-colors hover:bg-[#333]"
                            >
                                <Check className="size-4" />
                                {t('templateGallery.use')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
