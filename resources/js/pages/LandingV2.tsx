import { Head, Link, usePage } from '@inertiajs/react';
import {
    ArrowRight,
    ArrowUp,
    Bot,
    Copy as CopyIcon,
    Download,
    FileText,
    Film,
    ImageIcon,
    Instagram,
    Link2,
    MessageSquare,
    Minus,
    Palette,
    PenLine,
    Plus,
    Repeat,
    Sparkles,
    Type,
    Wand2,
    Youtube,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { AnimatePresence, MotionConfig, motion, stagger } from 'motion/react';
import type { Variants } from 'motion/react';
import { useEffect, useState } from 'react';
import type { CSSProperties, ReactNode } from 'react';
import AppLogoIcon from '@/components/app-logo-icon';
import PricingCards from '@/components/pricing/PricingCards';
import type { PricingCardPlan } from '@/components/pricing/PricingCards';
import { cn } from '@/lib/utils';
import { dashboard, login, register } from '@/routes';

/*
 * Landing (home, / and /br). Grid lines, numbered mono labels, Fraunces italic
 * accent word, inline icon chips, pill buttons, dark integrations band.
 * Example posts are our own AI photos + live HTML text, so they translate.
 */

type Locale = 'pt' | 'en';

const MUTED = '#777169';
const BLUE = '#0062FF';

const FONTS_HREF =
    'https://fonts.bunny.net/css?family=fraunces:400i,500i|newsreader:400,500,400i,500i|eb-garamond:500,600|source-serif-4:300,400,400i|geist-mono:400,500';

/* ------------------------------------------------------------------ */
/* Slides                                                              */
/* ------------------------------------------------------------------ */

const SANS = 'Inter, ui-sans-serif, system-ui, sans-serif';
const SOFT_SHADOW =
    '0 0 0.3em rgb(0 0 0 / 0.75), 0 0.05em 0.12em rgb(0 0 0 / 0.7)';
const STROKE: CSSProperties = {
    fontFamily: SANS,
    WebkitTextStroke: '0.14em #000',
    paintOrder: 'stroke fill',
    textShadow: '0 0.05em 0.35em rgb(0 0 0 / 0.7)',
};
const GARAMOND: CSSProperties = {
    fontFamily: "'EB Garamond', Georgia, serif",
    textShadow:
        '0 0 0.08em #000, 0 0 0.22em rgb(0 0 0 / 0.9), 0 0 0.5em rgb(0 0 0 / 0.75), 0 0 1em rgb(0 0 0 / 0.5)',
};
const NEWSREADER: CSSProperties = {
    fontFamily: "'Newsreader', Georgia, serif",
    fontWeight: 500,
    textShadow: '0 0 0.4em rgb(0 0 0 / 0.45), 0 0.04em 0.12em rgb(0 0 0 / 0.4)',
};
const SOURCE_SERIF = "'Source Serif 4', Georgia, serif";

type Slide = { img: string; overlay: (l: Locale) => ReactNode };
type Post = { id: string; ratio: '3/4' | '4/5'; slides: Slide[] };

const L = (l: Locale, pt: ReactNode, en: ReactNode) => (l === 'pt' ? pt : en);

/*
 * Motion (motion-doctrine): one direction for the whole page, everything
 * arrives from below, riding the scroll. Titles are a waterfall entry
 * (words whip up, binary opacity, gaps shrink); blocks rise on expo.out.
 * No idle loops: after arriving, the product UI itself keeps moving.
 */
const EXPO_OUT = [0.16, 1, 0.3, 1] as const;
const EXPO_IN = [0.7, 0, 0.84, 0] as const;
const VIEW = { once: true, margin: '0px 0px -15% 0px' } as const;
const WORD: Variants = {
    hidden: { opacity: 0, y: 48 },
    show: {
        opacity: 1,
        y: 0,
        transition: {
            y: { duration: 0.24, ease: EXPO_OUT },
            opacity: { duration: 0 },
        },
    },
};
const RISE: Variants = {
    hidden: { opacity: 0, y: 32 },
    show: {
        opacity: 1,
        y: 0,
        transition: {
            y: { duration: 0.7, ease: EXPO_OUT },
            opacity: { duration: 0.3 },
        },
    },
};
/** Parent that releases its children with shrinking gaps. */
const cascade = (gap = 0.04, startDelay = 0): Variants => ({
    hidden: {},
    show: {
        transition: {
            delayChildren: stagger(gap, { startDelay, ease: 'easeOut' }),
        },
    },
});
const inView = {
    initial: 'hidden',
    whileInView: 'show',
    viewport: VIEW,
} as const;

/** A block that rises into place the first time it scrolls into view. */
function Reveal({
    children,
    className,
}: {
    children: ReactNode;
    className?: string;
}) {
    return (
        <motion.div className={className} variants={RISE} {...inView}>
            {children}
        </motion.div>
    );
}
const img = (name: string) => `/landing/slideshows/${name}.jpg`;

function Floating({
    left,
    top,
    rotate = 0,
    style,
    width,
    children,
}: {
    left: string;
    top: string;
    rotate?: number;
    style: CSSProperties;
    width?: string;
    children: ReactNode;
}) {
    return (
        <p
            className={cn(
                'absolute text-center',
                width ? 'text-balance' : 'whitespace-nowrap',
            )}
            style={{
                left,
                top,
                width,
                transform: `translate(-50%, -50%) rotate(${rotate}deg)`,
                ...style,
            }}
        >
            {children}
        </p>
    );
}

const POSTS: Post[] = [
    {
        id: 'quotes',
        ratio: '4/5',
        slides: [
            {
                img: img('quotes-cover'),
                overlay: (l) => (
                    <>
                        <div
                            className="absolute inset-0"
                            style={{
                                background:
                                    'linear-gradient(to top, rgb(0 0 0 / 0.5), rgb(0 0 0 / 0.22) 30%, transparent 55%)',
                            }}
                        />
                        <p
                            className="absolute text-right whitespace-pre-line"
                            style={{
                                fontFamily: SOURCE_SERIF,
                                top: '4cqw',
                                right: '3.6cqw',
                                fontSize: '2.6cqw',
                                lineHeight: 1.32,
                            }}
                        >
                            {L(l, 'Cultura\nFilosofia', 'Culture\nPhilosophy')}
                        </p>
                        <div
                            className="absolute inset-x-0 text-center"
                            style={{ bottom: '14.6cqw' }}
                        >
                            <p
                                className="whitespace-nowrap"
                                style={{
                                    ...NEWSREADER,
                                    letterSpacing: '-0.03em',
                                    fontSize: '11cqw',
                                    lineHeight: 1,
                                }}
                            >
                                {L(
                                    l,
                                    'Como viver a vida',
                                    'How to live a life',
                                )}
                            </p>
                            <p
                                className="flex items-center justify-center"
                                style={{
                                    fontFamily: SOURCE_SERIF,
                                    fontSize: '2.6cqw',
                                    marginTop: '2.2cqw',
                                    gap: '2.8cqw',
                                }}
                            >
                                <span>Anthony Bourdain</span>
                                <span>|</span>
                                <span>1956–2018</span>
                            </p>
                        </div>
                    </>
                ),
            },
            {
                img: img('quotes-n2'),
                overlay: (l) => (
                    <div
                        className="absolute inset-x-0 px-[7cqw] text-center"
                        style={{
                            ...NEWSREADER,
                            top: '14.4cqw',
                            letterSpacing: '-0.05em',
                        }}
                    >
                        <p
                            className="text-balance"
                            style={{ fontSize: '8.6cqw', lineHeight: 1.04 }}
                        >
                            {L(
                                l,
                                <>
                                    Deixa <em>acontecer.</em>
                                </>,
                                <>
                                    Let it happen <em>to you.</em>
                                </>,
                            )}
                        </p>
                    </div>
                ),
            },
        ],
    },
    {
        id: 'cal',
        ratio: '3/4',
        slides: [
            {
                img: img('cal-1'),
                overlay: (l) => (
                    <div
                        className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-[6cqw] text-center font-semibold"
                        style={{ fontFamily: SANS, textShadow: SOFT_SHADOW }}
                    >
                        <p
                            className="text-balance"
                            style={{
                                fontSize: '9.8cqw',
                                lineHeight: 1.1,
                                letterSpacing: '-0.02em',
                            }}
                        >
                            {L(
                                l,
                                '“você tá com uma cara tão saudável”',
                                '“you look so healthy lately”',
                            )}
                        </p>
                        <p style={{ fontSize: '5.2cqw', marginTop: '2.6cqw' }}>
                            {L(
                                l,
                                'obrigada, finalmente tô comendo direito',
                                'thanks, i finally eat enough',
                            )}
                        </p>
                    </div>
                ),
            },
            {
                img: img('cal-2'),
                overlay: (l) => {
                    const s: CSSProperties = {
                        fontFamily: SANS,
                        fontWeight: 700,
                        fontSize: '5.4cqw',
                        textShadow: SOFT_SHADOW,
                    };

                    return (
                        <>
                            <p
                                className="absolute inset-x-0 top-[4%] text-center font-semibold"
                                style={{
                                    fontFamily: SANS,
                                    fontSize: '8.6cqw',
                                    letterSpacing: '-0.02em',
                                    textShadow: SOFT_SHADOW,
                                }}
                            >
                                {L(l, 'café da manhã', 'breakfast')}
                            </p>
                            <Floating left="24%" top="13%" style={s}>
                                {L(l, '+antioxidantes', '+antioxidants')}
                            </Floating>
                            <Floating left="30%" top="47%" style={s}>
                                {L(l, '+vitamina c', '+vitamin c')}
                            </Floating>
                            <Floating left="73%" top="37%" style={s}>
                                {L(l, '+proteína', '+protein')}
                            </Floating>
                            <Floating
                                left="76%"
                                top="55%"
                                rotate={-8}
                                style={s}
                            >
                                {L(l, '+fibras', '+fibre')}
                            </Floating>
                        </>
                    );
                },
            },
        ],
    },
    {
        id: 'study',
        ratio: '3/4',
        slides: [
            {
                img: img('study-1'),
                overlay: (l) => (
                    <div
                        className="absolute inset-x-0 top-[9%] px-[6cqw] text-center font-extrabold"
                        style={STROKE}
                    >
                        <p
                            className="text-balance"
                            style={{
                                fontSize: '9.4cqw',
                                lineHeight: 1.14,
                                letterSpacing: '-0.01em',
                            }}
                        >
                            {L(
                                l,
                                <>
                                    Os{' '}
                                    <span style={{ color: '#c79bff' }}>
                                        métodos de estudo
                                    </span>{' '}
                                    que salvaram minhas notas esse ano:
                                </>,
                                <>
                                    The{' '}
                                    <span style={{ color: '#c79bff' }}>
                                        study methods
                                    </span>{' '}
                                    that carried my grades this year:
                                </>,
                            )}
                        </p>
                    </div>
                ),
            },
            {
                img: img('study-2'),
                overlay: (l) => (
                    <div
                        className="absolute inset-x-0 top-[9%] px-[6cqw] text-center font-extrabold"
                        style={STROKE}
                    >
                        <p
                            style={{
                                fontSize: '10.4cqw',
                                lineHeight: 1.14,
                                color: '#ff7a7a',
                            }}
                        >
                            {L(l, 'Recordação ativa', 'Active recall')}
                        </p>
                        <div
                            className="font-bold"
                            style={{ fontSize: '6.6cqw', lineHeight: 1.22 }}
                        >
                            <p style={{ marginTop: '6cqw' }}>
                                {L(
                                    l,
                                    'Funciona melhor pra:',
                                    'Works best for:',
                                )}
                            </p>
                            <p style={{ marginTop: '1.4cqw' }}>
                                {L(l, 'História', 'History')}
                            </p>
                            <p style={{ marginTop: '1.4cqw' }}>
                                {L(l, 'Anatomia', 'Anatomy')}
                            </p>
                        </div>
                    </div>
                ),
            },
        ],
    },
    {
        id: 'notes',
        ratio: '4/5',
        slides: [
            {
                img: img('quotes-n1'),
                overlay: (l) => (
                    <div
                        className="absolute inset-x-0 px-[7cqw] text-center"
                        style={{
                            ...NEWSREADER,
                            top: '14.4cqw',
                            letterSpacing: '-0.06em',
                        }}
                    >
                        <p
                            className="whitespace-nowrap"
                            style={{ fontSize: '11.9cqw', lineHeight: 1 }}
                        >
                            {L(
                                l,
                                <>
                                    Notas pra <em>mim.</em>
                                </>,
                                <>
                                    Notes to <em>self.</em>
                                </>,
                            )}
                        </p>
                        <p
                            style={{
                                fontSize: '3.4cqw',
                                fontWeight: 400,
                                letterSpacing: '-0.01em',
                                marginTop: '1cqw',
                            }}
                        >
                            {L(
                                l,
                                '(dos livros do Bourdain)',
                                '(from Bourdain’s books)',
                            )}
                        </p>
                    </div>
                ),
            },
            {
                img: img('quotes-1'),
                overlay: (l) => (
                    <>
                        <div className="absolute inset-0 bg-black/70" />
                        <div
                            className="absolute"
                            style={{
                                fontFamily: SOURCE_SERIF,
                                left: '8cqw',
                                right: '8cqw',
                                top: '8cqw',
                            }}
                        >
                            <p
                                className="italic"
                                style={{ fontSize: '6.4cqw', lineHeight: 1.2 }}
                            >
                                {L(
                                    l,
                                    'Coma o que os locais comem.',
                                    'Eat where the locals eat.',
                                )}
                            </p>
                            <p
                                className="font-light"
                                style={{
                                    fontSize: '4.4cqw',
                                    lineHeight: 1.5,
                                    marginTop: '6cqw',
                                }}
                            >
                                {L(
                                    l,
                                    'Sente no balcão, peça o que está na mesa do lado e pergunte o nome do prato. A melhor refeição da viagem quase nunca está no guia.',
                                    'Sit at the counter, order what the next table is having and ask what it is called. The best meal of the trip is rarely in the guidebook.',
                                )}
                            </p>
                        </div>
                    </>
                ),
            },
        ],
    },
    {
        id: 'plates',
        ratio: '3/4',
        slides: [
            {
                img: img('plates-1'),
                overlay: (l) => (
                    <div
                        className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-[6cqw] text-center"
                        style={GARAMOND}
                    >
                        <p
                            className="font-semibold text-balance"
                            style={{
                                fontSize: '12.4cqw',
                                lineHeight: 1,
                                letterSpacing: '-0.01em',
                            }}
                        >
                            {L(
                                l,
                                'Comer no ritmo do seu ciclo',
                                'Eating for Your Cycle',
                            )}
                        </p>
                        <p
                            className="font-medium"
                            style={{ fontSize: '5.4cqw', marginTop: '1.6cqw' }}
                        >
                            {L(
                                l,
                                'um prato pra cada fase',
                                'a plate for every phase',
                            )}
                        </p>
                    </div>
                ),
            },
            {
                img: img('plates-2'),
                overlay: (l) => {
                    const s: CSSProperties = {
                        ...GARAMOND,
                        fontWeight: 600,
                        fontSize: '4.5cqw',
                        lineHeight: 1.12,
                    };

                    return (
                        <>
                            <div
                                className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-[6cqw] text-center font-semibold"
                                style={GARAMOND}
                            >
                                <p style={{ fontSize: '5cqw', lineHeight: 1 }}>
                                    {L(l, 'Dia 1–5', 'Day 1–5')}
                                </p>
                                <p
                                    className="text-balance"
                                    style={{
                                        fontSize: '11.2cqw',
                                        lineHeight: 1,
                                        marginTop: '1cqw',
                                    }}
                                >
                                    {L(l, 'Fase menstrual', 'Menstrual Phase')}
                                </p>
                            </div>
                            <Floating
                                left="31%"
                                top="24%"
                                width="38cqw"
                                style={s}
                            >
                                {L(
                                    l,
                                    'batata-doce pra carbo lento e potássio',
                                    'sweet potato for slow carbs and potassium',
                                )}
                            </Floating>
                            <Floating
                                left="71%"
                                top="34%"
                                width="38cqw"
                                style={s}
                            >
                                {L(
                                    l,
                                    'bife pra repor o ferro',
                                    'steak to rebuild your iron',
                                )}
                            </Floating>
                        </>
                    );
                },
            },
        ],
    },
    {
        id: 'duo',
        ratio: '4/5',
        slides: [
            {
                img: img('duo-1'),
                overlay: (l) => (
                    <>
                        <div
                            className="absolute inset-0"
                            style={{
                                background:
                                    'radial-gradient(ellipse 90% 55% at 50% 50%, rgb(0 0 0 / 0.5), transparent), linear-gradient(rgb(0 0 0 / 0.26), rgb(0 0 0 / 0.26))',
                            }}
                        />
                        <div
                            className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-[6cqw] text-center font-extrabold"
                            style={STROKE}
                        >
                            <p
                                className="text-balance"
                                style={{ fontSize: '8.8cqw', lineHeight: 1.14 }}
                            >
                                {L(
                                    l,
                                    'como amar sua namorada ansiosa (e não perder ela)',
                                    'how to love your anxious girlfriend (and actually keep her)',
                                )}
                            </p>
                        </div>
                    </>
                ),
            },
            {
                img: img('duo-2'),
                overlay: (l) => (
                    <>
                        <div
                            className="absolute inset-0"
                            style={{
                                background:
                                    'radial-gradient(ellipse 90% 55% at 50% 50%, rgb(0 0 0 / 0.5), transparent), linear-gradient(rgb(0 0 0 / 0.26), rgb(0 0 0 / 0.26))',
                            }}
                        />
                        <div
                            className="absolute inset-x-0 top-1/2 -translate-y-1/2 px-[6cqw] text-center font-extrabold"
                            style={STROKE}
                        >
                            <p style={{ fontSize: '8.8cqw', lineHeight: 1.14 }}>
                                {L(
                                    l,
                                    '1. conta o plano pra ela.',
                                    '1. tell her the plan.',
                                )}
                            </p>
                            <div
                                className="font-bold"
                                style={{ fontSize: '5.7cqw', lineHeight: 1.22 }}
                            >
                                <p style={{ marginTop: '5cqw' }}>
                                    {L(l, '“chego às 7”', '“home by 7”')}
                                </p>
                                <p style={{ marginTop: '1.6cqw' }}>
                                    {L(
                                        l,
                                        '“te ligo depois da academia”',
                                        '“call you after the gym”',
                                    )}
                                </p>
                                <p style={{ marginTop: '1.6cqw' }}>
                                    {L(
                                        l,
                                        '“o jantar hoje é por minha conta”',
                                        '“dinner’s on me tonight”',
                                    )}
                                </p>
                                <p
                                    className="text-balance"
                                    style={{ marginTop: '5cqw' }}
                                >
                                    {L(
                                        l,
                                        'saber o que vem depois é o que acalma ela.',
                                        'knowing what comes next is what calms her down.',
                                    )}
                                </p>
                            </div>
                        </div>
                    </>
                ),
            },
        ],
    },
];

const postById = (id: string) => POSTS.find((p) => p.id === id)!;

/** One slideshow post: photo + live text, crossfades between its slides. */
function PostCard({
    post,
    locale,
    index = 0,
    className,
    dots = true,
}: {
    post: Post;
    locale: Locale;
    index?: number;
    className?: string;
    dots?: boolean;
}) {
    return (
        <div
            className={cn(
                'relative shrink-0 overflow-hidden rounded-[20px] bg-neutral-900 text-white ring-1 ring-black/10',
                className,
            )}
            style={{
                aspectRatio: post.ratio,
                containerType: 'inline-size',
            }}
        >
            {post.slides.map((slide, i) => (
                <div
                    key={slide.img}
                    className="absolute inset-0 transition-opacity duration-700"
                    style={{ opacity: i === index ? 1 : 0 }}
                    aria-hidden={i !== index}
                >
                    <img
                        src={slide.img}
                        alt=""
                        draggable={false}
                        loading="lazy"
                        className="absolute inset-0 size-full object-cover"
                    />
                    {slide.overlay(locale)}
                </div>
            ))}
            {dots && (
                <p className="absolute inset-x-0 bottom-[3.4cqw] flex justify-center gap-[1.4cqw]">
                    {[0, 1, 2, 3, 4].map((d) => (
                        <span
                            key={d}
                            className={cn(
                                'size-[1.7cqw] rounded-full bg-white shadow-[0_0_0_0.5px_rgb(0_0_0/0.3),0_1px_2px_rgb(0_0_0/0.3)] transition-opacity',
                                d === index ? 'opacity-100' : 'opacity-60',
                            )}
                        />
                    ))}
                </p>
            )}
        </div>
    );
}

/** Advances every `ms`, paused when the user prefers reduced motion. */
function useTick(ms: number) {
    const [tick, setTick] = useState(0);

    useEffect(() => {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
            return;
        }

        const id = window.setInterval(() => setTick((t) => t + 1), ms);

        return () => window.clearInterval(id);
    }, [ms]);

    return tick;
}

/* ------------------------------------------------------------------ */
/* Copy                                                                */
/* ------------------------------------------------------------------ */

type ChipTone = 'green' | 'purple' | 'blue' | 'rose' | 'amber';
type Seg = string | { px: string } | { chip: LucideIcon; tone: ChipTone };
type Faq = { question: string; answer: string };
type TabKey = 'viral' | 'idea' | 'editor' | 'photos' | 'brand' | 'export';

const FEATURES_PT = [
    'Carrosséis ilimitados',
    'Imagens com IA no seu estilo',
    'IA pra textos e legendas',
    'Editor slide a slide',
    'PNG, PDF pro LinkedIn e vídeo MP4',
    'Imagens ilimitadas com sua chave Gemini (opcional)',
];

const FEATURES_EN = [
    'Unlimited carousels',
    'AI images in your style',
    'AI for copy and captions',
    'Slide-by-slide editor',
    'PNG, LinkedIn PDF and MP4 video',
    'Unlimited images with your own Gemini key (optional)',
];

const pt = {
    nav: {
        links: [
            { label: 'Plataforma', href: '#plataforma' },
            { label: 'Modelos', href: '#modelos' },
            { label: 'Agente', href: '#agente' },
            { label: 'Preços', href: '#precos' },
            { label: 'FAQ', href: '#faq' },
        ],
        login: 'Entrar',
        signup: 'Criar conta',
        app: 'Ir para o app',
    },
    hero: {
        title: [{ px: 'Slideshows' }, ' que viralizam.'] as Seg[],
        sub: 'Carrossel, slideshow e vídeo pro TikTok, Instagram e LinkedIn. Cole um link, um tema ou uma ideia e a IA monta a semana toda.',
        cta: 'Quero minha semana pronta',
    },
    editor: {
        back: 'Slideshows',
        project: 'Comer no ritmo do seu ciclo',
        export: 'Exportar',
        slides: 'Slides',
        text: 'Texto',
        font: 'Fonte',
        size: 'Tamanho',
        color: 'Cor',
        photo: 'Foto',
        swap: 'Trocar foto',
        ask: 'Peça qualquer coisa pro agente do Slidezz...',
        agent: 'Agente',
        user: 'Faz um slideshow de 6 slides sobre comer no ritmo do ciclo. Fotos de prato, fonte serifada.',
        reply: 'Pronto: 6 slides com foto e texto. Revisa e exporta quando quiser.',
        cardKicker: 'SLIDESHOW · 6 SLIDES',
        cardTitle: 'Comer no ritmo do seu ciclo',
        open: 'Abrir',
        edit: 'Editar',
    },
    platform: {
        label: '[01] A plataforma',
        title: [
            { px: 'Tudo' },
            ' pra postar ',
            { chip: Sparkles, tone: 'green' },
            'todo dia, num ',
            { chip: Bot, tone: 'purple' },
            'lugar só.',
        ] as Seg[],
        sub: 'Ideia, texto, foto, design e exportação no mesmo editor. Você para de pular entre cinco apps pra fazer um post.',
        cta: 'Ver a plataforma',
        tabs: [
            {
                key: 'viral',
                icon: Repeat,
                title: 'Recrie um viral',
                body: 'Cole o link de um post do TikTok que bombou. O Slidezz entende o formato e refaz no seu nicho, com seu texto e suas fotos.',
            },
            {
                key: 'idea',
                icon: Wand2,
                title: 'Ideia vira post',
                body: 'Digite um tema, cole um vídeo do YouTube, um post do Instagram ou um artigo. Sai o slideshow com texto, foto e design.',
            },
            {
                key: 'editor',
                icon: PenLine,
                title: 'Editor slide a slide',
                body: 'A IA monta, você troca texto, fonte, cor e foto em cada slide. Sem refazer do zero.',
            },
            {
                key: 'photos',
                icon: ImageIcon,
                title: 'Fotos sem procurar',
                body: 'A IA gera as imagens no estilo do post ou puxa do Pinterest. Se preferir, sobe as suas.',
            },
            {
                key: 'brand',
                icon: Palette,
                title: 'Com a cara da sua marca',
                body: 'Sua cor, sua cor de destaque e seu logo aplicados nos modelos.',
            },
            {
                key: 'export',
                icon: Download,
                title: 'Todas as redes',
                body: 'Feed 4:5, vertical 9:16, PDF pro LinkedIn e vídeo MP4 pros Reels, TikTok e Shorts.',
            },
        ] as { key: TabKey; icon: LucideIcon; title: string; body: string }[],
        visual: {
            url: 'tiktok.com/@criadora/photo/7431…',
            original: 'Original',
            yours: 'Sua versão',
            prompt: 'cafés da manhã que me deixaram com mais energia',
            ready: '6 slides prontos',
            aiTag: 'Gerada por IA',
            pinTag: 'Pinterest',
            mineTag: 'Sua foto',
            brandName: 'LUMA',
            colorLabel: 'Cor',
            accentLabel: 'Destaque',
            logoLabel: 'Logo',
            formats: [
                { title: 'Feed 4:5', sub: 'Instagram e LinkedIn', w: 4, h: 5 },
                {
                    title: 'Vertical 9:16',
                    sub: 'Stories, Reels, TikTok',
                    w: 9,
                    h: 16,
                },
                { title: 'PDF', sub: 'Carrossel do LinkedIn', w: 4, h: 5 },
                { title: 'MP4', sub: 'Slideshow em vídeo', w: 9, h: 16 },
            ],
        },
    },
    gallery: {
        label: '[02] Modelos',
        title: [
            { px: 'Modelos' },
            ' no formato que ',
            { chip: Sparkles, tone: 'amber' },
            'já viraliza.',
        ] as Seg[],
        sub: 'Lista, citação, antes e depois, rotina, receita. Escolhe um modelo e a IA preenche no seu nicho, em 6 idiomas.',
        cta: 'Ver modelos',
        tags: [
            'Slideshow TikTok',
            'Carrossel Instagram',
            'PDF LinkedIn',
            'Vídeo MP4',
            'Citações',
            'Listas',
        ],
    },
    agent: {
        label: '[03] Agente',
        title: [
            { px: 'Peça.' },
            ' O agente faz, ou conecte o ',
            { chip: MessageSquare, tone: 'rose' },
            'Claude.',
        ] as Seg[],
        sub: 'O agente do Slidezz cria e edita seus posts pela conversa. Prefere o Claude? Conecte com um comando e peça o carrossel no meio do chat.',
        cta: 'Falar com o agente',
        prompts: [
            'Faz 7 slides sobre café da manhã proteico',
            'Recria esse viral do TikTok pro meu nicho de skincare',
            'Transforma esse vídeo do YouTube num carrossel',
            'Troca a foto do slide 3 por uma mais clara',
            'Duplica o post de ontem e muda o gancho',
        ],
        terminal: 'Conecte no Claude',
        weekTitle: 'Semana de posts',
        days: ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'],
        weekReady: '7 posts prontos',
        weekNote: 'Você revisa cada um antes de baixar.',
    },
    viral: {
        label: '[04] Recriar viral',
        title: [
            'Recrie ',
            { px: 'qualquer viral' },
            ' ',
            { chip: Repeat, tone: 'blue' },
            'com um link.',
        ] as Seg[],
        sub: 'Cole o link de um post do TikTok. O Slidezz baixa, entende o formato e refaz no seu nicho. Copia o formato, não o conteúdo: texto e fotos saem novos.',
        cta: 'Recriar meu primeiro viral',
        sources: [
            { icon: Film, label: 'TikTok' },
            { icon: Instagram, label: 'Instagram' },
            { icon: Youtube, label: 'YouTube' },
            { icon: FileText, label: 'Artigo' },
            { icon: Sparkles, label: 'Uma ideia' },
            { icon: PenLine, label: 'Do zero' },
        ],
        url: 'tiktok.com/@criadora/photo/7431…',
        original: 'Original',
        yours: 'Sua versão',
        statusTitle: 'Formato copiado',
        status: [
            'Gancho no topo, texto com contorno',
            '5 slides, 1 dica por slide',
            'Fotos novas no seu nicho',
        ],
    },
    pricing: {
        label: '[05] Preços',
        title: [{ px: 'Preços' }, ' simples.'] as Seg[],
        note: 'Checkout seguro (SSL). Sem fidelidade. Cancele quando quiser.',
        featuresTitle: 'O que está incluso:',
        highlightBadge: 'Mais escolhido',
        saveLabel: (save: string) => `Poupe ${save}`,
        plans: [
            {
                key: 'weekly',
                name: 'Semanal',
                billing_note: 'Pagamento único · Acesso por 7 dias',
                per_day: '~R$6,84/dia',
                credits_note: '20 imagens com IA nos 7 dias',
                features: FEATURES_PT,
                price_label: 'R$47,90',
                compare_at: null,
                save: null,
                highlighted: false,
                suffix: '/7 dias',
                cta: 'Quero o Semanal',
            },
            {
                key: 'monthly',
                name: 'Mensal',
                billing_note: 'Cobrado mensalmente · Sem fidelidade',
                per_day: '~R$3,26/dia',
                credits_note: '50 imagens com IA por mês',
                features: FEATURES_PT,
                price_label: 'R$97,90',
                compare_at: null,
                save: null,
                highlighted: false,
                suffix: '/mês',
                cta: 'Assinar Mensal',
            },
            {
                key: 'annual',
                name: 'Anual',
                billing_note: 'Cobrado anualmente · Sem fidelidade',
                per_day: '~R$0,82/dia',
                credits_note: '150 imagens com IA por mês',
                features: FEATURES_PT,
                price_label: 'R$297,90',
                compare_at: 'R$1.174,80',
                save: '75%',
                highlighted: true,
                suffix: '/ano',
                cta: 'Assinar Anual',
            },
        ] as PricingCardPlan[],
        footnote:
            'O Semanal não renova sozinho. Mensal e Anual: cancele quando quiser. Com sua chave Gemini, imagens ilimitadas em qualquer plano.',
    },
    faq: {
        label: '[06] FAQ',
        title: [{ px: 'Perguntas' }, ' frequentes.'] as Seg[],
        items: [
            {
                question: 'O que é o Slidezz?',
                answer: 'Uma ferramenta que cria carrosséis e slideshows com IA: texto, imagens e design. Você baixa pronto e posta em qualquer rede.',
            },
            {
                question: 'Pra quem é?',
                answer: 'Criadores, marcas, lojas, apps, coaches e agências que precisam postar todo dia sem passar o dia fazendo post.',
            },
            {
                question: 'Preciso saber design?',
                answer: 'Não. A IA monta o texto, escolhe o layout e gera as imagens. Se quiser, você ajusta no editor.',
            },
            {
                question: 'É ok copiar o post de outra pessoa?',
                answer: 'O Slidezz copia o formato, não o conteúdo. O texto e as imagens saem novos, feitos pro seu nicho.',
            },
            {
                question: 'O que gasta crédito?',
                answer: 'Só imagem gerada por IA: 1 imagem, 1 crédito. Texto, edição e exportação não gastam. Com sua chave Gemini, as imagens não gastam crédito.',
            },
            {
                question: 'O Slidezz posta sozinho?',
                answer: 'No Instagram, sim: conecte sua conta profissional e publique ou agende o carrossel direto do editor. Pras outras redes, você baixa em PNG, PDF ou MP4 e posta pelo app.',
            },
            {
                question: 'Em quais idiomas?',
                answer: 'Português, inglês, espanhol, alemão, francês e italiano.',
            },
            {
                question: 'Posso cancelar?',
                answer: 'Sim, a assinatura se cancela direto no painel, sem multa.',
            },
        ] as Faq[],
    },
    final: {
        title: 'Comece hoje',
        cta: 'Quero minha semana pronta',
        note: 'Sem fidelidade · Cancele quando quiser',
    },
    footer: {
        tagline: 'Uma semana de posts pra todas as suas redes numa tarde.',
        product: 'Produto',
        account: 'Conta',
        legal: 'Legal',
        legalLinks: [
            { label: 'Termos', href: '/terms' },
            { label: 'Privacidade', href: '/privacy-policy' },
            { label: 'Blog', href: '/blog' },
        ],
        copyright: '© 2026 Slidezz',
    },
};

type Copy = typeof pt;

const en: Copy = {
    nav: {
        links: [
            { label: 'Platform', href: '#plataforma' },
            { label: 'Templates', href: '#modelos' },
            { label: 'Agent', href: '#agente' },
            { label: 'Pricing', href: '#precos' },
            { label: 'FAQ', href: '#faq' },
        ],
        login: 'Log in',
        signup: 'Sign up',
        app: 'Go to app',
    },
    hero: {
        title: [{ px: 'Viral' }, ' Slideshows.'],
        sub: 'Carousels, slideshows and videos for TikTok, Instagram and LinkedIn. Paste a link, a topic or an idea and AI builds your whole week.',
        cta: 'Get my week of posts',
    },
    editor: {
        back: 'Slideshows',
        project: 'Eating for Your Cycle',
        export: 'Export',
        slides: 'Slides',
        text: 'Text',
        font: 'Font',
        size: 'Size',
        color: 'Color',
        photo: 'Photo',
        swap: 'Swap photo',
        ask: 'Ask the Slidezz agent anything...',
        agent: 'Agent',
        user: 'Make a 6-slide slideshow about eating for your cycle. Plate photos, serif font.',
        reply: 'Done: 6 slides with photos and copy. Review and export whenever you like.',
        cardKicker: 'SLIDESHOW · 6 SLIDES',
        cardTitle: 'Eating for Your Cycle',
        open: 'Open',
        edit: 'Edit',
    },
    platform: {
        label: '[01] The platform',
        title: [
            { px: 'Everything' },
            ' you need to post ',
            { chip: Sparkles, tone: 'green' },
            'every day, in ',
            { chip: Bot, tone: 'purple' },
            'one place.',
        ],
        sub: 'Ideas, copy, photos, design and export in one editor. Stop jumping between five apps to make one post.',
        cta: 'Explore the platform',
        tabs: [
            {
                key: 'viral',
                icon: Repeat,
                title: 'Remake a viral post',
                body: 'Paste the link to a TikTok post that blew up. Slidezz reads the format and remakes it for your niche, with your copy and photos.',
            },
            {
                key: 'idea',
                icon: Wand2,
                title: 'Idea to post',
                body: 'Type a topic, paste a YouTube video, an Instagram post or an article. Out comes a slideshow with copy, photos and design.',
            },
            {
                key: 'editor',
                icon: PenLine,
                title: 'Slide-by-slide editor',
                body: 'AI builds it, you change copy, font, color and photo on any slide. No starting over.',
            },
            {
                key: 'photos',
                icon: ImageIcon,
                title: 'Photos without searching',
                body: 'AI generates images in the style of your post or pulls them from Pinterest. Or upload your own.',
            },
            {
                key: 'brand',
                icon: Palette,
                title: 'On brand',
                body: 'Your color, your accent color and your logo applied to every template.',
            },
            {
                key: 'export',
                icon: Download,
                title: 'Every network',
                body: 'Feed 4:5, vertical 9:16, LinkedIn PDF and MP4 video for Reels, TikTok and Shorts.',
            },
        ],
        visual: {
            url: 'tiktok.com/@creator/photo/7431…',
            original: 'Original',
            yours: 'Your version',
            prompt: 'breakfasts that gave me more energy',
            ready: '6 slides ready',
            aiTag: 'AI generated',
            pinTag: 'Pinterest',
            mineTag: 'Your photo',
            brandName: 'LUMA',
            colorLabel: 'Color',
            accentLabel: 'Accent',
            logoLabel: 'Logo',
            formats: [
                {
                    title: 'Feed 4:5',
                    sub: 'Instagram and LinkedIn',
                    w: 4,
                    h: 5,
                },
                {
                    title: 'Vertical 9:16',
                    sub: 'Stories, Reels, TikTok',
                    w: 9,
                    h: 16,
                },
                { title: 'PDF', sub: 'LinkedIn carousel', w: 4, h: 5 },
                { title: 'MP4', sub: 'Video slideshow', w: 9, h: 16 },
            ],
        },
    },
    gallery: {
        label: '[02] Templates',
        title: [
            { px: 'Templates' },
            ' in the formats that ',
            { chip: Sparkles, tone: 'amber' },
            'already go viral.',
        ],
        sub: 'Lists, quotes, before and after, routines, recipes. Pick a template and AI fills it for your niche, in 6 languages.',
        cta: 'Browse templates',
        tags: [
            'TikTok slideshow',
            'Instagram carousel',
            'LinkedIn PDF',
            'MP4 video',
            'Quotes',
            'Lists',
        ],
    },
    agent: {
        label: '[03] Agent',
        title: [
            { px: 'Ask.' },
            ' The agent does it, or connect ',
            { chip: MessageSquare, tone: 'rose' },
            'Claude.',
        ],
        sub: 'The Slidezz agent creates and edits your posts in a chat. Prefer Claude? Connect it with one command and ask for a carousel mid-conversation.',
        cta: 'Talk to the agent',
        prompts: [
            'Make 7 slides about high-protein breakfasts',
            'Remake this TikTok viral for my skincare niche',
            'Turn this YouTube video into a carousel',
            'Swap the photo on slide 3 for a brighter one',
            'Duplicate yesterday’s post and change the hook',
        ],
        terminal: 'Connect to Claude',
        weekTitle: 'Week of posts',
        days: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
        weekReady: '7 posts ready',
        weekNote: 'You review each one before downloading.',
    },
    viral: {
        label: '[04] Remake a viral',
        title: [
            'Remake ',
            { px: 'any viral post' },
            ' ',
            { chip: Repeat, tone: 'blue' },
            'from a link.',
        ],
        sub: 'Paste a TikTok post link. Slidezz downloads it, reads the format and remakes it for your niche. It copies the format, not the content: copy and photos come out new.',
        cta: 'Remake my first viral',
        sources: [
            { icon: Film, label: 'TikTok' },
            { icon: Instagram, label: 'Instagram' },
            { icon: Youtube, label: 'YouTube' },
            { icon: FileText, label: 'Article' },
            { icon: Sparkles, label: 'An idea' },
            { icon: PenLine, label: 'From scratch' },
        ],
        url: 'tiktok.com/@creator/photo/7431…',
        original: 'Original',
        yours: 'Your version',
        statusTitle: 'Format copied',
        status: [
            'Hook up top, outlined text',
            '5 slides, one tip per slide',
            'New photos for your niche',
        ],
    },
    pricing: {
        label: '[05] Pricing',
        title: [{ px: 'Simple' }, ' pricing.'],
        note: 'Secure checkout (SSL). No lock-in. Cancel anytime.',
        featuresTitle: "What's included:",
        highlightBadge: 'Most popular',
        saveLabel: (save: string) => `Save ${save}`,
        plans: [
            {
                key: 'weekly',
                name: 'Weekly',
                billing_note: 'One-time payment · 7 days of access',
                per_day: '~$1.41/day',
                credits_note: '20 AI images for 7 days',
                features: FEATURES_EN,
                price_label: '$9.90',
                compare_at: null,
                save: null,
                highlighted: false,
                suffix: '/7 days',
                cta: 'Get Weekly',
            },
            {
                key: 'monthly',
                name: 'Monthly',
                billing_note: 'Billed monthly · Cancel anytime',
                per_day: '~$0.66/day',
                credits_note: '50 AI images per month',
                features: FEATURES_EN,
                price_label: '$19.90',
                compare_at: null,
                save: null,
                highlighted: false,
                suffix: '/month',
                cta: 'Get Monthly',
            },
            {
                key: 'annual',
                name: 'Annual',
                billing_note: 'Billed yearly · Cancel anytime',
                per_day: '~$0.16/day',
                credits_note: '150 AI images per month',
                features: FEATURES_EN,
                price_label: '$59.90',
                compare_at: '$238.80',
                save: '75%',
                highlighted: true,
                suffix: '/year',
                cta: 'Get Annual',
            },
        ],
        footnote:
            'Weekly does not auto-renew. Monthly and Annual: cancel anytime. With your own Gemini key, images are unlimited on any plan.',
    },
    faq: {
        label: '[06] FAQ',
        title: [{ px: 'Frequently' }, ' asked questions.'],
        items: [
            {
                question: 'What is Slidezz?',
                answer: 'A tool that makes carousels and slideshows with AI: copy, images and design. You download them ready to post on any network.',
            },
            {
                question: 'Who is it for?',
                answer: 'Creators, brands, stores, apps, coaches and agencies who need to post every day without spending the day making posts.',
            },
            {
                question: 'Do I need design skills?',
                answer: 'No. AI writes the copy, picks the layout and makes the images. You can tweak anything in the editor.',
            },
            {
                question: "Is it okay to copy someone else's post?",
                answer: 'Slidezz copies the format, not the content. The copy and images come out new, made for your niche.',
            },
            {
                question: 'What uses credits?',
                answer: "Only AI-generated images: 1 image, 1 credit. Copy, edits and exports are free. With your own Gemini key, images don't use credits.",
            },
            {
                question: 'Does Slidezz post for me?',
                answer: 'On Instagram, yes: connect your professional account and publish or schedule the carousel right from the editor. For other networks, download PNG, PDF or MP4 and post from the app.',
            },
            {
                question: 'Which languages?',
                answer: 'Portuguese, English, Spanish, German, French and Italian.',
            },
            {
                question: 'Can I cancel?',
                answer: 'Yes, cancel your subscription right in the dashboard, no fees.',
            },
        ],
    },
    final: {
        title: 'Start today',
        cta: 'Get my week of posts',
        note: 'No lock-in · Cancel anytime',
    },
    footer: {
        tagline: 'A week of posts for every network in one afternoon.',
        product: 'Product',
        account: 'Account',
        legal: 'Legal',
        legalLinks: [
            { label: 'Terms', href: '/terms' },
            { label: 'Privacy', href: '/privacy-policy' },
            { label: 'Blog', href: '/blog' },
        ],
        copyright: '© 2026 Slidezz',
    },
};

const COPY: Record<Locale, Copy> = { pt, en };

/* ------------------------------------------------------------------ */
/* Type and small parts                                                */
/* ------------------------------------------------------------------ */

/** Accent word in titles: Fraunces italic against the Inter body. */
const ACCENT: CSSProperties = {
    fontFamily: "'Fraunces', Georgia, serif",
    fontStyle: 'italic',
    fontWeight: 500,
};
const MONO = "'Geist Mono', ui-monospace, SFMono-Regular, monospace";

const CHIP_TONES: Record<ChipTone, { bg: string; fg: string }> = {
    green: { bg: 'linear-gradient(#EEF5F1, #CAE0D2)', fg: '#237C49' },
    purple: { bg: 'linear-gradient(#F4EEF8, #DFCDEB)', fg: '#8F60AE' },
    blue: { bg: 'linear-gradient(#EDF3FF, #C9DBFF)', fg: '#0062FF' },
    rose: { bg: 'linear-gradient(#FBEFF0, #F1CDD2)', fg: '#B4455A' },
    amber: { bg: 'linear-gradient(#FBF4E8, #F1DDB8)', fg: '#A86B12' },
};

function Rich({
    segs,
    dark = false,
    split = false,
}: {
    segs: Seg[];
    dark?: boolean;
    /** One motion.span per word, for a waterfall entry driven by a parent. */
    split?: boolean;
}) {
    const word = split ? WORD : undefined;

    return (
        <>
            {segs.map((s, i) => {
                if (typeof s === 'string') {
                    if (!split) {
                        return <span key={i}>{s}</span>;
                    }

                    return (
                        <span key={i}>
                            {s.split(/(\s+)/).map((w, j) =>
                                !w || /^\s+$/.test(w) ? (
                                    w
                                ) : (
                                    <motion.span
                                        key={j}
                                        variants={word}
                                        className="inline-block"
                                    >
                                        {w}
                                    </motion.span>
                                ),
                            )}
                        </span>
                    );
                }

                if ('px' in s) {
                    return (
                        <motion.span
                            key={i}
                            variants={word}
                            className={split ? 'inline-block' : undefined}
                            style={{
                                ...ACCENT,
                                letterSpacing: '-0.02em',
                            }}
                        >
                            {s.px}
                        </motion.span>
                    );
                }

                const tone = CHIP_TONES[s.tone];
                const Icon = s.chip;

                return (
                    <motion.span
                        key={i}
                        variants={word}
                        className="mr-[0.18em] inline-flex h-[0.8em] w-[0.8em] translate-y-[0.08em] items-center justify-center rounded-[0.2em] align-baseline"
                        style={{
                            background: dark
                                ? 'rgb(255 255 255 / 0.1)'
                                : tone.bg,
                            color: dark ? '#fff' : tone.fg,
                        }}
                        aria-hidden
                    >
                        <Icon
                            className="h-[0.5em] w-[0.5em]"
                            strokeWidth={2.4}
                        />
                    </motion.span>
                );
            })}
        </>
    );
}

function Label({
    children,
    dark = false,
}: {
    children: ReactNode;
    dark?: boolean;
}) {
    return (
        <p
            className={cn(
                'text-[11px] tracking-[0.06em] uppercase',
                dark ? 'text-white/50' : 'text-[#A19B93]',
            )}
            style={{ fontFamily: MONO }}
        >
            {children}
        </p>
    );
}

function H2({
    segs,
    dark = false,
    split = false,
}: {
    segs: Seg[];
    dark?: boolean;
    split?: boolean;
}) {
    return (
        <h2
            className={cn(
                'max-w-[760px] text-[34px] leading-[1.08] font-normal tracking-[-0.03em] text-balance sm:text-[44px] lg:text-[54px]',
                dark ? 'text-white' : 'text-[#1C1917]',
            )}
        >
            <Rich segs={segs} dark={dark} split={split} />
        </h2>
    );
}

function PillLink({
    href,
    children,
    dark = false,
}: {
    href: string;
    children: ReactNode;
    dark?: boolean;
}) {
    return (
        <Link
            href={href}
            className={cn(
                'inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium transition-colors',
                dark
                    ? 'bg-white text-[#1C1917] hover:bg-white/85'
                    : 'border border-[#E3E0DC] bg-white text-[#1C1917] hover:bg-[#F5F4F2]',
            )}
        >
            {children}
            <ArrowRight className="h-3.5 w-3.5" />
        </Link>
    );
}

function SectionIntro({
    id,
    label,
    title,
    sub,
    cta,
    href,
    dark = false,
}: {
    id?: string;
    label: string;
    title: Seg[];
    sub?: string;
    cta?: string;
    href: string;
    dark?: boolean;
}) {
    return (
        <motion.div
            id={id}
            className="scroll-mt-20 px-5 pt-14 pb-12 sm:px-8 lg:px-[72px] lg:pt-16 lg:pb-14"
            variants={cascade(0.04)}
            {...inView}
        >
            <motion.div variants={RISE}>
                <Label dark={dark}>{label}</Label>
            </motion.div>
            <div className="mt-10 lg:mt-16">
                <H2 segs={title} dark={dark} split />
            </div>
            {sub && (
                <motion.p
                    variants={RISE}
                    className={cn(
                        'mt-5 max-w-[620px] text-[16px] leading-[1.6] sm:text-[17px]',
                        dark ? 'text-white/60' : 'text-[#777169]',
                    )}
                >
                    {sub}
                </motion.p>
            )}
            {cta && (
                <motion.div className="mt-7" variants={RISE}>
                    <PillLink href={href} dark={dark}>
                        {cta}
                    </PillLink>
                </motion.div>
            )}
        </motion.div>
    );
}

/** The framed column with vertical hairlines, like the reference. */
function Frame({
    children,
    className,
    dark = false,
}: {
    children: ReactNode;
    className?: string;
    dark?: boolean;
}) {
    return (
        <div
            className={cn(
                'mx-auto max-w-[1240px] border-x',
                dark ? 'border-white/10' : 'border-[#ECEAE7]',
                className,
            )}
        >
            {children}
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Hero visuals                                                        */
/* ------------------------------------------------------------------ */

const HERO_ORDER = ['notes', 'cal', 'plates', 'study', 'duo', 'quotes'];
const HERO_OFFSETS = [120, 44, 0, 18, 70, 140];
/** Cards start after the title cascade, with a beat of stillness. */
const HERO_CARDS_AT = 1.05;
const heroCard = (i: number, y: number, rise: number) => ({
    initial: { opacity: 0, y: y + rise },
    animate: { opacity: 1, y },
    transition: {
        y: { duration: 0.8, ease: EXPO_OUT, delay: HERO_CARDS_AT + i },
        opacity: { duration: 0.3, delay: HERO_CARDS_AT + i },
    },
});

function HeroStrip({ locale }: { locale: Locale }) {
    const tick = useTick(2200);
    const active = tick % HERO_ORDER.length;

    return (
        <div className="relative">
            {/* Desktop: arc of cards */}
            <div className="hidden items-start justify-center gap-4 md:flex">
                {HERO_ORDER.map((id, i) => (
                    <motion.div
                        key={id}
                        {...heroCard(
                            Math.abs(i - 2.5) * 0.07,
                            HERO_OFFSETS[i],
                            90,
                        )}
                        className="transition-[translate] duration-500 hover:-translate-y-1"
                    >
                        <PostCard
                            post={postById(id)}
                            locale={locale}
                            index={i === active ? 1 : 0}
                            className="h-[260px] shadow-[0_18px_40px_-18px_rgb(28_25_23/0.35)] lg:h-[312px]"
                        />
                    </motion.div>
                ))}
            </div>
            {/* Mobile: swipe row */}
            <div className="-mx-5 flex snap-x snap-mandatory gap-3 overflow-x-auto px-5 pb-2 [scrollbar-width:none] md:hidden">
                {HERO_ORDER.map((id, i) => (
                    <motion.div
                        key={id}
                        {...heroCard(i * 0.06, 0, 60)}
                        className="snap-center"
                    >
                        <PostCard
                            post={postById(id)}
                            locale={locale}
                            index={i === active ? 1 : 0}
                            className="h-[300px]"
                        />
                    </motion.div>
                ))}
            </div>
        </div>
    );
}

function EditorMock({ c, locale }: { c: Copy; locale: Locale }) {
    const e = c.editor;
    const thumbs = ['plates', 'cal', 'study', 'duo'];

    return (
        <div className="relative mx-auto max-w-[1040px]">
            <div className="overflow-hidden rounded-[14px] border border-[#E6E3DF] bg-white shadow-[0_30px_80px_-30px_rgb(28_25_23/0.35)]">
                {/* Top bar */}
                <div className="flex h-11 items-center justify-between border-b border-[#EEECE9] px-3 text-[12px] text-[#777169]">
                    <div className="flex items-center gap-2">
                        <span className="flex h-6 w-6 items-center justify-center rounded-md bg-[#1C1917] text-white">
                            <AppLogoIcon className="h-3.5 w-3.5" />
                        </span>
                        <span className="hidden sm:inline">{e.back} /</span>
                        <span className="font-medium text-[#1C1917]">
                            {e.project}
                        </span>
                    </div>
                    <span
                        className="rounded-full px-3 py-1 text-[12px] font-medium text-white"
                        style={{ background: BLUE }}
                    >
                        {e.export}
                    </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-[150px_1fr_220px]">
                    {/* Slides list */}
                    <div className="hidden border-r border-[#EEECE9] p-3 md:block">
                        <p className="mb-2 text-[11px] text-[#A19B93]">
                            {e.slides}
                        </p>
                        <div className="space-y-2">
                            {thumbs.map((id, i) => (
                                <div
                                    key={id}
                                    className={cn(
                                        'flex items-center gap-2 rounded-lg p-1.5',
                                        i === 0 && 'bg-[#F3F2F0]',
                                    )}
                                >
                                    <span className="w-3 text-[10px] text-[#A19B93]">
                                        {i + 1}
                                    </span>
                                    <PostCard
                                        post={postById(id)}
                                        locale={locale}
                                        dots={false}
                                        className="h-[64px] rounded-[6px]"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                    {/* Canvas */}
                    <div className="relative flex items-center justify-center bg-[#F6F5F3] px-4 py-8 md:py-10">
                        <div className="relative">
                            <PostCard
                                post={postById('plates')}
                                locale={locale}
                                className="h-[300px] rounded-[10px] sm:h-[360px]"
                            />
                            <div className="pointer-events-none absolute inset-x-[5%] top-[36%] h-[28%] rounded-sm border-[1.5px] border-[#0062FF]">
                                <span
                                    className="absolute -top-5 left-0 rounded px-1.5 py-0.5 text-[10px] font-medium text-white"
                                    style={{ background: BLUE }}
                                >
                                    {e.text}
                                </span>
                                {[
                                    '-left-1 -top-1',
                                    '-right-1 -top-1',
                                    '-left-1 -bottom-1',
                                    '-right-1 -bottom-1',
                                ].map((p) => (
                                    <span
                                        key={p}
                                        className={cn(
                                            'absolute h-2 w-2 rounded-[2px] border border-[#0062FF] bg-white',
                                            p,
                                        )}
                                    />
                                ))}
                            </div>
                        </div>
                    </div>
                    {/* Inspector */}
                    <div className="hidden border-l border-[#EEECE9] p-4 text-[12px] md:block">
                        <p className="mb-3 font-medium text-[#1C1917]">
                            {e.text}
                        </p>
                        <Field label={e.font}>
                            <span
                                style={{ fontFamily: "'EB Garamond', serif" }}
                                className="text-[14px]"
                            >
                                EB Garamond
                            </span>
                        </Field>
                        <Field label={e.size}>
                            <span className="flex items-center gap-2">
                                <Minus className="h-3 w-3" /> 62{' '}
                                <Plus className="h-3 w-3" />
                            </span>
                        </Field>
                        <Field label={e.color}>
                            <span className="flex gap-1.5">
                                {[
                                    '#FFFFFF',
                                    '#1C1917',
                                    '#F4D35E',
                                    '#E07A5F',
                                ].map((col, i) => (
                                    <span
                                        key={col}
                                        className={cn(
                                            'h-4 w-4 rounded-full border border-black/10',
                                            i === 0 &&
                                                'ring-2 ring-[#0062FF] ring-offset-1',
                                        )}
                                        style={{ background: col }}
                                    />
                                ))}
                            </span>
                        </Field>
                        <p className="mt-5 mb-2 font-medium text-[#1C1917]">
                            {e.photo}
                        </p>
                        <div className="flex items-center gap-2 rounded-lg border border-[#EEECE9] p-1.5">
                            <img
                                src={img('plates-1')}
                                alt=""
                                className="h-9 w-9 rounded-md object-cover"
                            />
                            <span className="text-[#777169]">{e.swap}</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Agent card overlapping the editor */}
            <div className="relative z-10 mx-auto mt-4 w-full max-w-[340px] rounded-2xl border border-[#E6E3DF] bg-white p-3 text-[13px] shadow-[0_24px_60px_-20px_rgb(28_25_23/0.4)] md:absolute md:-bottom-24 md:-left-10 md:mt-0">
                <p className="mb-2 px-1 text-[12px] font-medium text-[#1C1917]">
                    {e.agent}
                </p>
                <p className="ml-8 rounded-xl bg-[#F3F2F0] px-3 py-2 text-[#1C1917]">
                    {e.user}
                </p>
                <p className="mt-2 px-1 text-[#57524C]">{e.reply}</p>
                <div className="mt-2 rounded-xl border border-[#EEECE9] p-3">
                    <p
                        className="text-[10px] tracking-[0.06em] text-[#A19B93]"
                        style={{ fontFamily: MONO }}
                    >
                        {e.cardKicker}
                    </p>
                    <p className="mt-1 font-medium text-[#1C1917]">
                        {e.cardTitle}
                    </p>
                    <div className="mt-2.5 flex gap-2">
                        <span className="rounded-full bg-[#1C1917] px-3 py-1 text-[12px] text-white">
                            {e.open}
                        </span>
                        <span className="rounded-full border border-[#E3E0DC] px-3 py-1 text-[12px]">
                            {e.edit}
                        </span>
                    </div>
                </div>
            </div>

            {/* Ask bar */}
            <div className="absolute -bottom-6 left-1/2 hidden w-[380px] -translate-x-1/2 items-center gap-2 rounded-full border border-[#E6E3DF] bg-white py-1.5 pr-1.5 pl-3 text-[13px] text-[#A19B93] shadow-[0_12px_30px_-12px_rgb(28_25_23/0.35)] md:flex">
                <Sparkles className="h-4 w-4 text-[#8F60AE]" />
                <span className="flex-1 truncate">{e.ask}</span>
                <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#1C1917] text-white">
                    <ArrowUp className="h-3.5 w-3.5" />
                </span>
            </div>
        </div>
    );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
    return (
        <div className="mb-2 flex items-center justify-between rounded-lg bg-[#F6F5F3] px-2.5 py-2">
            <span className="text-[#A19B93]">{label}</span>
            <span className="text-[#1C1917]">{children}</span>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Platform tabs                                                       */
/* ------------------------------------------------------------------ */

function TagPill({
    children,
    dark = false,
}: {
    children: ReactNode;
    dark?: boolean;
}) {
    return (
        <span
            className={cn(
                'rounded-full px-2.5 py-1 text-[11px] font-medium backdrop-blur',
                dark ? 'bg-black/60 text-white' : 'bg-white/90 text-[#1C1917]',
            )}
        >
            {children}
        </span>
    );
}

function PlatformVisual({
    tab,
    c,
    locale,
}: {
    tab: TabKey;
    c: Copy;
    locale: Locale;
}) {
    const v = c.platform.visual;

    if (tab === 'viral') {
        return (
            <div className="flex flex-col items-center gap-5">
                <div className="flex items-center gap-2 rounded-full bg-white px-4 py-2 text-[13px] text-[#57524C] shadow-sm">
                    <Link2 className="h-4 w-4" /> {v.url}
                </div>
                <div className="flex items-center gap-3 sm:gap-5">
                    <div className="flex flex-col items-center gap-2">
                        <PostCard
                            post={postById('duo')}
                            locale={locale}
                            className="h-[220px] opacity-80 sm:h-[280px]"
                        />
                        <TagPill>{v.original}</TagPill>
                    </div>
                    <ArrowRight className="h-5 w-5 shrink-0 text-[#777169]" />
                    <div className="flex flex-col items-center gap-2">
                        <PostCard
                            post={postById('study')}
                            locale={locale}
                            className="h-[220px] sm:h-[280px]"
                        />
                        <TagPill>{v.yours}</TagPill>
                    </div>
                </div>
            </div>
        );
    }

    if (tab === 'idea') {
        return (
            <div className="flex w-full max-w-[520px] flex-col items-center gap-6">
                <div className="flex w-full items-center gap-2 rounded-2xl bg-white p-2 pl-4 text-[14px] text-[#1C1917] shadow-sm">
                    <Wand2 className="h-4 w-4 shrink-0 text-[#8F60AE]" />
                    <span className="flex-1 truncate">{v.prompt}</span>
                    <span
                        className="rounded-xl px-3 py-1.5 text-[12px] font-medium text-white"
                        style={{ background: BLUE }}
                    >
                        {v.ready}
                    </span>
                </div>
                <div className="flex items-end justify-center">
                    {['cal', 'plates', 'study'].map((id, i) => (
                        <div
                            key={id}
                            className={cn(i > 0 && '-ml-10')}
                            style={{
                                transform: `rotate(${(i - 1) * 6}deg) translateY(${i === 1 ? -12 : 0}px)`,
                            }}
                        >
                            <PostCard
                                post={postById(id)}
                                locale={locale}
                                index={i === 0 ? 1 : 0}
                                className="h-[210px] shadow-lg sm:h-[260px]"
                            />
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (tab === 'editor') {
        return (
            <div className="flex items-center gap-4">
                <div className="relative">
                    <PostCard
                        post={postById('cal')}
                        locale={locale}
                        className="h-[280px] sm:h-[340px]"
                    />
                    <div className="pointer-events-none absolute inset-x-[4%] top-[33%] h-[34%] rounded-sm border-[1.5px] border-[#0062FF]" />
                </div>
                <div className="hidden w-[170px] space-y-2 rounded-2xl bg-white p-3 text-[12px] shadow-sm sm:block">
                    {[
                        { icon: Type, label: 'Inter Semibold' },
                        { icon: Palette, label: '#FFFFFF' },
                        { icon: ImageIcon, label: c.editor.swap },
                        { icon: Sparkles, label: c.editor.agent },
                    ].map(({ icon: Icon, label }) => (
                        <div
                            key={label}
                            className="flex items-center gap-2 rounded-lg bg-[#F6F5F3] px-2.5 py-2"
                        >
                            <Icon className="h-3.5 w-3.5 text-[#777169]" />{' '}
                            {label}
                        </div>
                    ))}
                </div>
            </div>
        );
    }

    if (tab === 'photos') {
        const pics = [
            { src: 'plates-1', tag: v.aiTag },
            { src: 'cal-1' },
            { src: 'quotes-n2', tag: v.pinTag },
            { src: 'study-2' },
            { src: 'duo-1', tag: v.mineTag },
            { src: 'quotes-cover' },
        ];

        return (
            <div className="grid w-full max-w-[520px] grid-cols-3 gap-2.5">
                {pics.map((p) => (
                    <div
                        key={p.src}
                        className="relative aspect-[4/5] overflow-hidden rounded-xl"
                    >
                        <img
                            src={img(p.src)}
                            alt=""
                            loading="lazy"
                            className="size-full object-cover"
                        />
                        {p.tag && (
                            <span className="absolute top-2 left-2">
                                <TagPill>{p.tag}</TagPill>
                            </span>
                        )}
                    </div>
                ))}
            </div>
        );
    }

    if (tab === 'brand') {
        return (
            <div className="flex items-center gap-5">
                <div className="relative">
                    <PostCard
                        post={postById('notes')}
                        locale={locale}
                        className="h-[280px] sm:h-[330px]"
                    />
                    <span className="absolute top-3 left-3 rounded-md bg-[#F4D35E] px-2 py-0.5 text-[11px] font-bold tracking-[0.12em] text-[#1C1917]">
                        {v.brandName}
                    </span>
                </div>
                <div className="hidden w-[170px] space-y-2 rounded-2xl bg-white p-3 text-[12px] shadow-sm sm:block">
                    {[
                        { label: v.colorLabel, col: '#1C1917' },
                        { label: v.accentLabel, col: '#F4D35E' },
                    ].map((row) => (
                        <div
                            key={row.label}
                            className="flex items-center justify-between rounded-lg bg-[#F6F5F3] px-2.5 py-2"
                        >
                            <span className="text-[#777169]">{row.label}</span>
                            <span
                                className="h-4 w-4 rounded-full border border-black/10"
                                style={{ background: row.col }}
                            />
                        </div>
                    ))}
                    <div className="flex items-center justify-between rounded-lg bg-[#F6F5F3] px-2.5 py-2">
                        <span className="text-[#777169]">{v.logoLabel}</span>
                        <span className="text-[10px] font-bold tracking-[0.12em]">
                            {v.brandName}
                        </span>
                    </div>
                </div>
            </div>
        );
    }

    return (
        <div className="grid w-full max-w-[560px] grid-cols-2 gap-3 sm:grid-cols-4">
            {v.formats.map((f) => (
                <div
                    key={f.title}
                    className="flex flex-col items-center rounded-2xl bg-white p-4 text-center shadow-sm"
                >
                    <div className="flex h-[110px] items-end">
                        <div
                            className="w-[56px] rounded-md bg-gradient-to-b from-[#DCD3F0] to-[#F3D9C7]"
                            style={{
                                aspectRatio: `${f.w}/${f.h}`,
                                width: f.w === 9 ? 58 : 80,
                            }}
                        />
                    </div>
                    <p className="mt-3 text-[13px] font-medium text-[#1C1917]">
                        {f.title}
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#777169]">{f.sub}</p>
                </div>
            ))}
        </div>
    );
}

function PlatformTabs({ c, locale }: { c: Copy; locale: Locale }) {
    const [active, setActive] = useState(0);
    const [paused, setPaused] = useState(false);
    const tabs = c.platform.tabs;

    useEffect(() => {
        if (
            paused ||
            window.matchMedia('(prefers-reduced-motion: reduce)').matches
        ) {
            return;
        }

        const id = window.setTimeout(
            () => setActive((a) => (a + 1) % tabs.length),
            6000,
        );

        return () => window.clearTimeout(id);
    }, [active, paused, tabs.length]);

    return (
        <div className="grid gap-2 border-t border-[#ECEAE7] p-2 lg:grid-cols-[360px_1fr]">
            <div className="flex flex-col gap-2">
                {tabs.map((tab, i) => {
                    const Icon = tab.icon;
                    const on = i === active;

                    return (
                        <button
                            key={tab.key}
                            type="button"
                            onClick={() => {
                                setActive(i);
                                setPaused(true);
                            }}
                            className={cn(
                                'relative overflow-hidden rounded-xl px-5 py-4 text-left transition-colors',
                                on
                                    ? 'bg-white shadow-[0_1px_3px_rgb(28_25_23/0.08)] ring-1 ring-[#ECEAE7]'
                                    : 'bg-[#F6F5F3] hover:bg-[#F1EFEC]',
                            )}
                        >
                            <span className="flex items-center gap-2.5 text-[14px] font-medium text-[#1C1917]">
                                <Icon className="h-4 w-4 text-[#777169]" />
                                {tab.title}
                            </span>
                            {on && (
                                <span className="mt-2 block text-[13px] leading-[1.55] text-[#777169]">
                                    {tab.body}
                                </span>
                            )}
                            {on && !paused && (
                                <span
                                    key={active}
                                    className="absolute bottom-0 left-0 h-[2px] bg-[#1C1917]"
                                    style={{
                                        animation:
                                            'lv2-progress 6s linear forwards',
                                    }}
                                />
                            )}
                        </button>
                    );
                })}
            </div>
            <div
                className="flex min-h-[420px] items-center justify-center overflow-hidden rounded-xl px-4 py-10"
                style={{
                    background:
                        'radial-gradient(120% 90% at 80% 10%, #F6DDE4 0%, transparent 55%), radial-gradient(90% 80% at 10% 90%, #DDE6FA 0%, transparent 60%), #F4F1EE',
                }}
            >
                <PlatformVisual tab={tabs[active].key} c={c} locale={locale} />
            </div>
        </div>
    );
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const ALL_SLIDES: { post: Post; index: number }[] = POSTS.flatMap((post) =>
    post.slides.map((_, index) => ({ post, index })),
);

function Marquee({
    locale,
    reverse = false,
}: {
    locale: Locale;
    reverse?: boolean;
}) {
    const items = reverse ? [...ALL_SLIDES].reverse() : ALL_SLIDES;

    return (
        <div className="overflow-hidden [mask-image:linear-gradient(to_right,transparent,black_6%,black_94%,transparent)]">
            <div
                className="flex w-max gap-3 hover:[animation-play-state:paused] motion-reduce:animate-none"
                style={{
                    animation: `lv2-marquee 70s linear infinite${reverse ? ' reverse' : ''}`,
                }}
            >
                {[...items, ...items].map(({ post, index }, i) => (
                    <PostCard
                        key={i}
                        post={post}
                        locale={locale}
                        index={index}
                        className="h-[260px] sm:h-[300px]"
                    />
                ))}
            </div>
        </div>
    );
}

export default function LandingV2({
    canRegister = true,
    locale = 'pt',
    meta,
}: {
    canRegister?: boolean;
    locale?: Locale;
    meta?: { title: string; description: string };
}) {
    const { auth } = usePage().props as any;
    const ctaHref = (
        auth.user ? dashboard() : canRegister ? register() : login()
    ).url;
    const c = COPY[locale];
    const [openFaq, setOpenFaq] = useState<number | null>(0);

    return (
        <MotionConfig reducedMotion="user">
            <div
                className="min-h-screen overflow-x-clip bg-white text-[#262626]"
                style={{ fontFamily: SANS }}
            >
                <Head title={meta?.title}>
                    {meta?.description && (
                        <meta name="description" content={meta.description} />
                    )}
                    <link rel="stylesheet" href={FONTS_HREF} />
                </Head>
                <style>{`
                @keyframes lv2-marquee { from { transform: translateX(0) } to { transform: translateX(-50%) } }
                @keyframes lv2-progress { from { width: 0 } to { width: 100% } }
            `}</style>

                {/* Nav */}
                <header className="sticky top-0 z-50 border-b border-[#ECEAE7]/70 bg-white/85 backdrop-blur-md">
                    <div className="mx-auto flex h-14 max-w-[1240px] items-center justify-between px-4 sm:px-6">
                        <a
                            href={locale === 'pt' ? '/br' : '/'}
                            className="flex items-center gap-2"
                            aria-label="Slidezz"
                        >
                            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-[#1C1917] text-white">
                                <AppLogoIcon className="h-4 w-4" />
                            </span>
                            <span className="text-[15px] font-semibold tracking-[-0.01em] text-[#1C1917]">
                                Slidezz
                            </span>
                        </a>
                        <nav className="hidden items-center gap-7 text-[14px] text-[#777169] md:flex">
                            {c.nav.links.map((l) => (
                                <a
                                    key={l.href}
                                    href={l.href}
                                    className="transition-colors hover:text-[#1C1917]"
                                >
                                    {l.label}
                                </a>
                            ))}
                        </nav>
                        <div className="flex items-center gap-2">
                            {auth.user ? (
                                <Link
                                    href={dashboard().url}
                                    className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-white"
                                    style={{ background: BLUE }}
                                >
                                    {c.nav.app}
                                </Link>
                            ) : (
                                <>
                                    <Link
                                        href={login().url}
                                        className="rounded-full border border-[#E3E0DC] px-3.5 py-1.5 text-[13px] font-medium text-[#1C1917] hover:bg-[#F5F4F2]"
                                    >
                                        {c.nav.login}
                                    </Link>
                                    <Link
                                        href={ctaHref}
                                        className="rounded-full px-3.5 py-1.5 text-[13px] font-medium text-white hover:opacity-90"
                                        style={{ background: BLUE }}
                                    >
                                        {c.nav.signup}
                                    </Link>
                                </>
                            )}
                        </div>
                    </div>
                </header>

                <main>
                    {/* Hero */}
                    <Frame className="px-5 pt-16 pb-32 sm:px-8 sm:pt-24 md:pb-40">
                        <motion.div
                            className="text-center"
                            variants={cascade(0.06, 0.1)}
                            initial="hidden"
                            animate="show"
                        >
                            <h1 className="text-[52px] leading-[1.05] font-normal tracking-[-0.03em] text-[#1C1917] sm:text-[76px] lg:text-[88px]">
                                <Rich segs={c.hero.title} split />
                            </h1>
                            <motion.p
                                variants={RISE}
                                className="mx-auto mt-5 max-w-[560px] text-[17px] leading-[1.45] sm:text-[22px]"
                                style={{ color: MUTED }}
                            >
                                {c.hero.sub}
                            </motion.p>
                            <motion.div variants={RISE}>
                                <Link
                                    href={ctaHref}
                                    className="mt-8 inline-flex h-10 items-center rounded-full px-5 text-[15px] font-medium text-white transition-opacity hover:opacity-90"
                                    style={{ background: BLUE }}
                                >
                                    {c.hero.cta}
                                </Link>
                            </motion.div>
                        </motion.div>
                        <div className="mt-16 sm:mt-20">
                            <HeroStrip locale={locale} />
                        </div>
                        <Reveal className="relative mt-10 md:mt-[60px]">
                            <EditorMock c={c} locale={locale} />
                        </Reveal>
                    </Frame>

                    {/* [01] Platform */}
                    <div className="border-t border-[#ECEAE7]">
                        <Frame>
                            <SectionIntro
                                id="plataforma"
                                label={c.platform.label}
                                title={c.platform.title}
                                sub={c.platform.sub}
                                cta={c.platform.cta}
                                href={ctaHref}
                            />
                            <Reveal>
                                <PlatformTabs c={c} locale={locale} />
                            </Reveal>
                        </Frame>
                    </div>

                    {/* [02] Templates */}
                    <div className="border-t border-[#ECEAE7]">
                        <Frame>
                            <SectionIntro
                                id="modelos"
                                label={c.gallery.label}
                                title={c.gallery.title}
                                sub={c.gallery.sub}
                                cta={c.gallery.cta}
                                href={ctaHref}
                            />
                        </Frame>
                        <div className="border-t border-[#ECEAE7] bg-[#F6F5F3] py-10">
                            <Reveal className="mx-auto mb-8 flex max-w-[1240px] flex-wrap justify-center gap-1 px-5">
                                <div className="flex flex-wrap justify-center gap-1 rounded-full bg-[#ECEAE7] p-1">
                                    {c.gallery.tags.map((t, i) => (
                                        <span
                                            key={t}
                                            className={cn(
                                                'rounded-full px-3.5 py-1.5 text-[13px]',
                                                i === 0
                                                    ? 'bg-white font-medium text-[#1C1917] shadow-sm'
                                                    : 'text-[#777169]',
                                            )}
                                        >
                                            {t}
                                        </span>
                                    ))}
                                </div>
                            </Reveal>
                            <Reveal className="space-y-3">
                                <Marquee locale={locale} />
                                <Marquee locale={locale} reverse />
                            </Reveal>
                        </div>
                    </div>

                    {/* [03] Agent */}
                    <div className="border-t border-[#ECEAE7]">
                        <Frame>
                            <SectionIntro
                                id="agente"
                                label={c.agent.label}
                                title={c.agent.title}
                                sub={c.agent.sub}
                                cta={c.agent.cta}
                                href={ctaHref}
                            />
                            <motion.div
                                className="grid gap-2 border-t border-[#ECEAE7] p-2 lg:grid-cols-2"
                                variants={cascade(0.12)}
                                {...inView}
                            >
                                <motion.div
                                    className="flex flex-col gap-2"
                                    variants={RISE}
                                >
                                    {c.agent.prompts.map((p, i) => (
                                        <div
                                            key={p}
                                            className="flex items-center gap-3 rounded-xl bg-[#F6F5F3] px-5 py-4 text-[14px] text-[#1C1917]"
                                        >
                                            <span
                                                className="text-[11px] text-[#A19B93]"
                                                style={{ fontFamily: MONO }}
                                            >
                                                0{i + 1}
                                            </span>
                                            {p}
                                        </div>
                                    ))}
                                    <div className="rounded-xl bg-[#1C1917] p-5 text-[13px] text-white">
                                        <p className="mb-3 flex items-center gap-2 text-white/60">
                                            <MessageSquare className="h-4 w-4" />{' '}
                                            {c.agent.terminal}
                                        </p>
                                        <div
                                            className="flex items-center justify-between gap-3 overflow-x-auto rounded-lg bg-white/5 px-3 py-2.5"
                                            style={{ fontFamily: MONO }}
                                        >
                                            <code className="text-[12px] whitespace-nowrap text-[#C9DBFF]">
                                                claude mcp add --transport http
                                                slidezz https://slidezz.app/mcp
                                            </code>
                                            <CopyIcon className="h-3.5 w-3.5 shrink-0 text-white/40" />
                                        </div>
                                    </div>
                                </motion.div>
                                <motion.div
                                    variants={RISE}
                                    className="flex items-center justify-center rounded-xl p-5 sm:p-8"
                                    style={{
                                        background:
                                            'radial-gradient(100% 80% at 90% 0%, #E6DEF6 0%, transparent 60%), radial-gradient(80% 80% at 0% 100%, #F8E3D3 0%, transparent 60%), #F4F1EE',
                                    }}
                                >
                                    <div className="w-full max-w-[460px] rounded-2xl bg-white p-4 shadow-[0_20px_50px_-24px_rgb(28_25_23/0.35)]">
                                        <div className="flex items-center justify-between">
                                            <p className="text-[14px] font-medium text-[#1C1917]">
                                                {c.agent.weekTitle}
                                            </p>
                                            <span className="rounded-full bg-[#EEF5F1] px-2.5 py-1 text-[11px] font-medium text-[#237C49]">
                                                {c.agent.weekReady}
                                            </span>
                                        </div>
                                        <div className="mt-4 grid grid-cols-7 gap-1.5">
                                            {c.agent.days.map((d, i) => {
                                                const slide =
                                                    ALL_SLIDES[
                                                        (i * 2) %
                                                            ALL_SLIDES.length
                                                    ];

                                                return (
                                                    <div
                                                        key={d}
                                                        className="flex flex-col items-center gap-1.5"
                                                    >
                                                        <span
                                                            className="text-[10px] text-[#A19B93]"
                                                            style={{
                                                                fontFamily:
                                                                    MONO,
                                                            }}
                                                        >
                                                            {d}
                                                        </span>
                                                        <PostCard
                                                            post={slide.post}
                                                            locale={locale}
                                                            index={slide.index}
                                                            dots={false}
                                                            className="w-full rounded-[6px]"
                                                        />
                                                    </div>
                                                );
                                            })}
                                        </div>
                                        <p className="mt-4 text-[12px] text-[#777169]">
                                            {c.agent.weekNote}
                                        </p>
                                    </div>
                                </motion.div>
                            </motion.div>
                        </Frame>
                    </div>

                    {/* [04] Viral, dark band */}
                    <div className="border-t border-[#ECEAE7] bg-[#0E0D0C] text-white">
                        <Frame dark>
                            <SectionIntro
                                label={c.viral.label}
                                title={c.viral.title}
                                sub={c.viral.sub}
                                cta={c.viral.cta}
                                href={ctaHref}
                                dark
                            />
                            <motion.div
                                className="grid grid-cols-3 border-t border-white/10 md:grid-cols-6"
                                variants={cascade(0.05)}
                                {...inView}
                            >
                                {c.viral.sources.map(
                                    ({ icon: Icon, label }, i) => (
                                        <motion.div
                                            variants={RISE}
                                            key={label}
                                            className={cn(
                                                'flex h-24 flex-col items-center justify-center gap-2 text-[13px] text-white/70',
                                                i % 3 !== 2 &&
                                                    'border-r border-white/10',
                                                i < 3 &&
                                                    'border-b border-white/10 md:border-b-0',
                                                'md:border-r md:last:border-r-0',
                                            )}
                                        >
                                            <Icon className="h-5 w-5 text-white/80" />
                                            {label}
                                        </motion.div>
                                    ),
                                )}
                            </motion.div>
                            <div className="border-t border-white/10 p-2">
                                <motion.div
                                    variants={RISE}
                                    {...inView}
                                    className="grid items-center gap-8 rounded-xl px-5 py-10 md:grid-cols-[1fr_260px] md:px-12"
                                    style={{
                                        background:
                                            'radial-gradient(90% 90% at 20% 0%, rgb(0 98 255 / 0.22) 0%, transparent 60%), radial-gradient(80% 80% at 100% 100%, rgb(143 96 174 / 0.25) 0%, transparent 60%), #171513',
                                    }}
                                >
                                    <div className="flex flex-col items-center gap-5">
                                        <div className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-[13px] text-white/80">
                                            <Link2 className="h-4 w-4" />{' '}
                                            {c.viral.url}
                                        </div>
                                        <div className="flex items-center gap-3 sm:gap-6">
                                            <div className="flex flex-col items-center gap-2">
                                                <PostCard
                                                    post={postById('duo')}
                                                    locale={locale}
                                                    className="h-[220px] opacity-70 sm:h-[300px]"
                                                />
                                                <TagPill dark>
                                                    {c.viral.original}
                                                </TagPill>
                                            </div>
                                            <ArrowRight className="h-5 w-5 shrink-0 text-white/50" />
                                            <div className="flex flex-col items-center gap-2">
                                                <PostCard
                                                    post={postById('study')}
                                                    locale={locale}
                                                    className="h-[220px] sm:h-[300px]"
                                                />
                                                <TagPill dark>
                                                    {c.viral.yours}
                                                </TagPill>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="rounded-2xl border border-white/10 bg-white/5 p-5 text-[13px]">
                                        <p className="flex items-center gap-2 font-medium">
                                            <span className="h-2 w-2 rounded-full bg-[#4ADE80]" />
                                            {c.viral.statusTitle}
                                        </p>
                                        <ul className="mt-3 space-y-2.5 text-white/65">
                                            {c.viral.status.map((s) => (
                                                <li
                                                    key={s}
                                                    className="flex gap-2"
                                                >
                                                    <span
                                                        className="text-white/35"
                                                        style={{
                                                            fontFamily: MONO,
                                                        }}
                                                    >
                                                        ✓
                                                    </span>
                                                    {s}
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                </motion.div>
                            </div>
                        </Frame>
                    </div>

                    {/* [05] Pricing */}
                    <div className="border-b border-[#ECEAE7]">
                        <Frame>
                            <SectionIntro
                                id="precos"
                                label={c.pricing.label}
                                title={c.pricing.title}
                                href={ctaHref}
                            />
                            <motion.div
                                className="border-t border-[#ECEAE7] px-3 py-10 sm:px-8 lg:px-[72px]"
                                variants={RISE}
                                {...inView}
                            >
                                <PricingCards
                                    plans={c.pricing.plans}
                                    featuresTitle={c.pricing.featuresTitle}
                                    highlightBadge={c.pricing.highlightBadge}
                                    saveLabel={c.pricing.saveLabel}
                                    href={ctaHref}
                                    note={c.pricing.note}
                                />
                                <p
                                    className="mt-6 text-sm"
                                    style={{ color: MUTED }}
                                >
                                    {c.pricing.footnote}
                                </p>
                            </motion.div>
                        </Frame>
                    </div>

                    {/* [06] FAQ */}
                    <Frame>
                        <div
                            id="faq"
                            className="grid scroll-mt-20 gap-10 px-5 py-14 sm:px-8 lg:grid-cols-[1fr_1.3fr] lg:px-[72px] lg:py-20"
                        >
                            <motion.div variants={cascade(0.04)} {...inView}>
                                <motion.div variants={RISE}>
                                    <Label>{c.faq.label}</Label>
                                </motion.div>
                                <div className="mt-10">
                                    <H2 segs={c.faq.title} split />
                                </div>
                            </motion.div>
                            <motion.div
                                className="divide-y divide-[#ECEAE7] border-y border-[#ECEAE7]"
                                variants={cascade(0.04)}
                                {...inView}
                            >
                                {c.faq.items.map((item, i) => {
                                    const open = openFaq === i;

                                    return (
                                        <motion.div
                                            key={item.question}
                                            variants={RISE}
                                        >
                                            <button
                                                type="button"
                                                onClick={() =>
                                                    setOpenFaq(open ? null : i)
                                                }
                                                className="flex w-full items-center justify-between gap-4 py-5 text-left text-[16px] font-medium text-[#1C1917]"
                                                aria-expanded={open}
                                            >
                                                {item.question}
                                                {open ? (
                                                    <Minus className="h-4 w-4 shrink-0" />
                                                ) : (
                                                    <Plus className="h-4 w-4 shrink-0" />
                                                )}
                                            </button>
                                            <AnimatePresence initial={false}>
                                                {open && (
                                                    <motion.div
                                                        key="answer"
                                                        className="-mt-1 overflow-hidden"
                                                        initial={{
                                                            height: 0,
                                                            opacity: 0,
                                                        }}
                                                        animate={{
                                                            height: 'auto',
                                                            opacity: 1,
                                                            transition: {
                                                                height: {
                                                                    duration: 0.4,
                                                                    ease: EXPO_OUT,
                                                                },
                                                                opacity: {
                                                                    duration: 0.25,
                                                                    delay: 0.05,
                                                                },
                                                            },
                                                        }}
                                                        exit={{
                                                            height: 0,
                                                            opacity: 0,
                                                            transition: {
                                                                height: {
                                                                    duration: 0.3,
                                                                    ease: EXPO_IN,
                                                                },
                                                                opacity: {
                                                                    duration: 0.15,
                                                                },
                                                            },
                                                        }}
                                                    >
                                                        <p
                                                            className="pb-5 text-[15px] leading-[1.6]"
                                                            style={{
                                                                color: MUTED,
                                                            }}
                                                        >
                                                            {item.answer}
                                                        </p>
                                                    </motion.div>
                                                )}
                                            </AnimatePresence>
                                        </motion.div>
                                    );
                                })}
                            </motion.div>
                        </div>
                    </Frame>
                </main>

                {/* Final CTA + footer, dark */}
                <footer className="bg-[#0E0D0C] text-white">
                    <div
                        className="border-b border-white/10"
                        style={{
                            backgroundImage:
                                'radial-gradient(rgb(255 255 255 / 0.09) 1px, transparent 1px)',
                            backgroundSize: '22px 22px',
                        }}
                    >
                        <Frame
                            dark
                            className="px-5 py-24 sm:px-8 lg:px-[72px] lg:py-32"
                        >
                            <motion.div variants={cascade(0.07)} {...inView}>
                                <h2
                                    className="text-[64px] leading-none tracking-[-0.02em] sm:text-[96px]"
                                    style={ACCENT}
                                >
                                    <Rich segs={[c.final.title]} split />
                                </h2>
                                <motion.div variants={RISE}>
                                    <Link
                                        href={ctaHref}
                                        className="mt-10 inline-flex h-11 items-center rounded-full px-6 text-[15px] font-medium text-white transition-opacity hover:opacity-90"
                                        style={{ background: BLUE }}
                                    >
                                        {c.final.cta}
                                    </Link>
                                </motion.div>
                                <motion.p
                                    variants={RISE}
                                    className="mt-5 text-[11px] tracking-[0.08em] text-white/45 uppercase"
                                    style={{ fontFamily: MONO }}
                                >
                                    {c.final.note}
                                </motion.p>
                            </motion.div>
                        </Frame>
                    </div>
                    <Frame
                        dark
                        className="grid gap-10 px-5 py-14 sm:px-8 md:grid-cols-[1.4fr_1fr_1fr_1fr] lg:px-[72px]"
                    >
                        <div>
                            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-white text-[#0E0D0C]">
                                <AppLogoIcon className="h-5 w-5" />
                            </span>
                            <p className="mt-4 max-w-[260px] text-[13px] leading-[1.6] text-white/50">
                                {c.footer.tagline}
                            </p>
                        </div>
                        <FooterCol
                            title={c.footer.product}
                            links={c.nav.links}
                        />
                        <FooterCol
                            title={c.footer.account}
                            links={[
                                { label: c.nav.login, href: login().url },
                                { label: c.nav.signup, href: ctaHref },
                            ]}
                        />
                        <FooterCol
                            title={c.footer.legal}
                            links={c.footer.legalLinks}
                        />
                    </Frame>
                    <Frame
                        dark
                        className="border-t border-white/10 px-5 py-6 text-[12px] text-white/40 sm:px-8 lg:px-[72px]"
                    >
                        {c.footer.copyright}
                    </Frame>
                </footer>
            </div>
        </MotionConfig>
    );
}

function FooterCol({
    title,
    links,
}: {
    title: string;
    links: { label: string; href: string }[];
}) {
    return (
        <div>
            <p className="text-[13px] font-medium">{title}</p>
            <ul className="mt-4 space-y-2.5 text-[13px] text-white/50">
                {links.map((l) => (
                    <li key={l.label}>
                        <a
                            href={l.href}
                            className="transition-colors hover:text-white"
                        >
                            {l.label}
                        </a>
                    </li>
                ))}
            </ul>
        </div>
    );
}
