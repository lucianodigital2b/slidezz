/* eslint-disable curly */
import { Head, router, usePage } from '@inertiajs/react';
import Konva from 'konva';
import { Highlighter, Loader2, Sparkles, X } from 'lucide-react';
import { motion, AnimatePresence } from 'motion/react';
import { useEffect, useRef, useState, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import CarouselGenerationController from '@/actions/App/Http/Controllers/CarouselGenerationController';
import SlideProjectController from '@/actions/App/Http/Controllers/SlideProjectController';
import SlideTemplateController from '@/actions/App/Http/Controllers/SlideTemplateController';
import { loadGoogleFont } from '@/utils/google-fonts';
import { csrfHeaders } from '@/lib/csrf';

import {
    SLIDE_W, FORMATS, Format, Tool, isStoreFormat, storeOf,
    SlideEl, Slide, TextEl, ImageEl, CornerKey, SlideCorners, ProfileBadge,
} from '@/components/SlideEditor/types';
import {
    Localizations, applyLocale, exportTargetsFor, fitSlideToTarget, localeFolder, findLocale, resolveTheme,
} from '@/components/SlideEditor/appStore';
import { uid, makeSlide, SHADOW_DEFAULTS, getSafeAreaBounds, getSafeAreaPadding, measuredTextHeight, preserveSingleHighlightRichText } from '@/components/SlideEditor/utils';

import { useUndoRedo } from '@/components/SlideEditor/hooks/useUndoRedo';
import { useSlideManager } from '@/components/SlideEditor/hooks/useSlideManager';
import { useAiGeneration, ImageMode } from '@/components/SlideEditor/hooks/useAiGeneration';
import { useLocalization } from '@/components/SlideEditor/hooks/useLocalization';
import { SCREENSHOT_UPLOADS_KEY, ScreenshotConfig, readUploadedScreenshots, useScreenshotGeneration } from '@/components/SlideEditor/hooks/useScreenshotGeneration';

import { ShapeDef } from '@/components/SlideEditor/shapes';
import { createPdf } from '@/components/SlideEditor/pdf';
import { createZip } from '@/components/SlideEditor/zip';
import { SLIDE_TEMPLATES, TemplateContent, TemplatePreview, resolveTemplateForBrand } from '@/components/SlideEditor/templates';

import { EditorToolbar } from '@/components/SlideEditor/EditorToolbar';
import { requestTikTokDraft } from '@/components/send-to-tiktok-button';
import type { TikTokAccount, TikTokDraftStatus } from '@/components/send-to-tiktok-button';
import { CanvasArea, SLIDE_GAP, slideOffsetX } from '@/components/SlideEditor/CanvasArea';
import { SlideGlobalPanel } from '@/components/SlideEditor/SlideGlobalPanel';
import { SlideRightPanel } from '@/components/SlideEditor/SlideRightPanel';
import { LocalizationPanel } from '@/components/SlideEditor/LocalizationPanel';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

// ─── Types ────────────────────────────────────────────────────────────────────

interface SlideProjectProp {
    id: number;
    title: string;
    caption?: string | null;
    format: Format;
    slides: Slide[];
    localizations?: Localizations | null;
}

interface WizardConfig {
    topic: string;
    style: string;
    template?: string | null;
    slideCount: number;
    imageMode: ImageMode;
    wordHighlight: boolean;
    language?: string;
    imageStyle?: string;
    saveAsTemplate?: boolean;
}

interface FacebookPage {
    id: number;
    handle: string | null;
    avatar: string | null;
}

interface InstagramAccount {
    id: number;
    provider: string;
    handle: string | null;
    avatar: string | null;
    expires_at: string | null;
}

const STORAGE_KEY = 'slidezz_editor_v1';
const LEFT_PANEL_W = 240;
const RIGHT_PANEL_W = 280;

function loadSavedState(): { slides: Slide[]; currentIdx: number; format: Format } | null {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (!raw) return null;
        return JSON.parse(raw);
    } catch {
        return null;
    }
}

// ─── Main Component ───────────────────────────────────────────────────────────

export default function SlideEditor() {
    const { slideProject, wizardConfig, screenshotConfig, instagramAccounts, facebookAccounts, tiktokAccounts, igEnabled, brand } = usePage<{
        slideProject: SlideProjectProp | null;
        wizardConfig?: WizardConfig | null;
        screenshotConfig?: ScreenshotConfig | null;
        instagramAccounts: InstagramAccount[];
        facebookAccounts?: FacebookPage[];
        tiktokAccounts?: TikTokAccount[];
        igEnabled: boolean;
        brand?: { color: string | null; accent: string | null; logoUrl: string | null } | null;
    }>().props;

    const saved = slideProject ?? loadSavedState();

    // ── Undo / Redo ─────────────────────────────────────────────────────────
    const { slides, setSlides, past, future, undo, redo } = useUndoRedo(saved?.slides ?? [makeSlide()]);

    const [currentIdx, setCurrentIdx] = useState(0);
    const [tool, setTool] = useState<Tool>('select');
    const [selectedId, setSelectedId] = useState<string | null>(null);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [format, setFormat] = useState<Format>(saved?.format ?? 'post');
    const { t } = useTranslation();
    const [title, setTitle] = useState(slideProject?.title ?? t('slideEditor.toolbar.untitled'));
    const [caption, setCaption] = useState(slideProject?.caption ?? '');
    const [projectId, setProjectId] = useState<number | null>(slideProject?.id ?? null);
    // Mirror of projectId readable synchronously inside saveProject so chained
    // autosaves can't fire a duplicate POST /store before the state updates.
    const projectIdRef = useRef<number | null>(slideProject?.id ?? null);
    const saveInFlightRef = useRef<Promise<number | null> | null>(null);
    // Guards the wizard auto-generation against React StrictMode's double-invoke.
    const wizardStartedRef = useRef(false);
    const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
    const [templateStatus, setTemplateStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
    const [igAccountId] = useState<number | null>(instagramAccounts?.[0]?.id ?? null);
    const [igPosting, setIgPosting] = useState(false);
    const [fbPosting, setFbPosting] = useState(false);
    const [exportingZip, setExportingZip] = useState(false);
    const [creatingVideo, setCreatingVideo] = useState(false);
    /** Render progress (0-100) while "Download MP4" runs, null when idle. */
    const [mp4Progress, setMp4Progress] = useState<number | null>(null);
    const [elementsOpen, setElementsOpen] = useState(false);
    const [publishAt, setPublishAt] = useState<Date | undefined>(undefined);
    const [selectedCornerId, setSelectedCornerId] = useState<CornerKey | null>(null);

    // ── Store screenshots: locales + store-sized export ─────────────────────
    const isStore = isStoreFormat(format);
    const screenshotTheme = useMemo(
        () => resolveTheme(screenshotConfig?.theme ?? 'midnight', { color: brand?.color ?? null, accent: brand?.accent ?? null }),
        [screenshotConfig?.theme, brand?.color, brand?.accent],
    );
    const {
        localizations, setLocalizations, locales, activeLocale, setActiveLocale,
        addLocale, removeLocale, setLocalizedText,
        translateLocale, translateAll, translating,
        error: localizationError, setError: setLocalizationError,
    } = useLocalization(
        slideProject?.localizations ?? {},
        screenshotConfig?.appName ?? slideProject?.title ?? '',
        screenshotTheme.accent,
    );
    const [localePanelOpen, setLocalePanelOpen] = useState(false);
    const [exportingStore, setExportingStore] = useState(false);
    const [exportProgress, setExportProgress] = useState('');
    const { generate: generateScreenshots, status: screenshotStatus } = useScreenshotGeneration({
        color: brand?.color ?? null,
        accent: brand?.accent ?? null,
    });
    // Guards the screenshot auto-generation against React StrictMode's double-invoke.
    const screenshotStartedRef = useRef(false);

    // ── AI carousel generation ──────────────────────────────────────────────
    const {
        aiModalOpen, setAiModalOpen,
        aiTopic, setAiTopic,
        aiStyle, setAiStyle,
        aiSlideCount, setAiSlideCount,
        aiImageMode, setAiImageMode,
        aiWordHighlight, setAiWordHighlight,
        aiLanguage, setAiLanguage,
        aiImageStyle, setAiImageStyle,
        aiTemplateId, setAiTemplateId,
        aiStatus,
        aiProgress, aiError,
        closeAiModal,
        generateCarousel,
    } = useAiGeneration(slides, setSlides, setCurrentIdx, setSelectedId, format, {
        handle: instagramAccounts?.[0]?.handle ?? '',
        photoUrl: instagramAccounts?.[0]?.avatar ?? '',
    }, {
        color: brand?.color ?? null,
        accent: brand?.accent ?? null,
        logoUrl: brand?.logoUrl ?? null,
    });

    // ── Refs ────────────────────────────────────────────────────────────────
    const stageRef = useRef<Konva.Stage>(null);
    const trRef = useRef<Konva.Transformer>(null);
    const containerRef = useRef<HTMLDivElement>(null);
    const [displayW, setDisplayW] = useState(600);
    const [showSafeAreaGuide, setShowSafeAreaGuide] = useState(false);
    const [fileDragActive, setFileDragActive] = useState(false);
    const dragDepthRef = useRef(0);
    // When 2+ images are dropped at once we hold them here and ask whether each
    // one should become its own slide before placing anything.
    const [imageDropPrompt, setImageDropPrompt] = useState<{ files: File[]; idx: number; x: number; y: number } | null>(null);

    const safeIdx = Math.max(0, Math.min(currentIdx, slides.length - 1));
    useEffect(() => {
        if (currentIdx !== safeIdx) setCurrentIdx(safeIdx);
    }, [currentIdx, safeIdx]);

    const {
        slide, updateSlide,
        addSlide, addSlidesWithElements, deleteSlide, duplicateSlide,
        bringToFront, bringForward, sendBackward, sendToBack,
        addElement, updateElement, deleteElement,
    } = useSlideManager(slides, setSlides, safeIdx, setCurrentIdx, setSelectedId, setTool);

    const slideH = FORMATS[format].h;
    const scale = displayW / SLIDE_W;
    // What the canvas actually paints: the source slides with the active locale's
    // captions swapped in. Editing still targets the source slides (or the
    // locale's overrides, via updateElementLocalized).
    const displaySlides = useMemo(() => applyLocale(slides, localizations, activeLocale), [slides, localizations, activeLocale]);
    const safeAreaBounds = useMemo(() => getSafeAreaBounds(format), [format]);
    const safeAreaPadding = useMemo(() => getSafeAreaPadding(format), [format]);

    // ── Canvas sizing ────────────────────────────────────────────────────────
    // `displayW` describes a single slide; the row is laid out from it plus
    // SLIDE_GAP. We size so up to 2 slides fit across the visible width (and
    // within the height) — fewer slides across means each renders larger; any
    // beyond that scroll horizontally.
    useEffect(() => {
        const recalc = () => {
            if (!containerRef.current) return;
            const { width, height } = containerRef.current.getBoundingClientRect();
            const pad = 56;
            const fmt = FORMATS[format];
            const visible = Math.min(Math.max(1, slides.length), 2);
            const visibleRowW = fmt.w * visible + SLIDE_GAP * (visible - 1);
            const scaleByH = (height - pad) / fmt.h;
            const scaleByW = (width - pad) / visibleRowW;
            const s = Math.min(scaleByH, scaleByW);
            setDisplayW(Math.max(80, Math.round(fmt.w * s)));
        };
        const obs = new ResizeObserver(recalc);
        if (containerRef.current) obs.observe(containerRef.current);
        recalc();
        return () => obs.disconnect();
    }, [format, slides.length]);

    // ── Transformer sync ─────────────────────────────────────────────────────
    useEffect(() => {
        if (!trRef.current || !stageRef.current) return;
        if (!selectedId) { trRef.current.nodes([]); trRef.current.getLayer()?.batchDraw(); return; }
        const node = stageRef.current.findOne(`#${selectedId}`);
        if (node) { trRef.current.nodes([node]); trRef.current.getLayer()?.batchDraw(); }
        else { trRef.current.nodes([]); trRef.current.getLayer()?.batchDraw(); }
    }, [selectedId, slides]);

    // ── Keyboard shortcuts ───────────────────────────────────────────────────
    useEffect(() => {
        const handler = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            const isEditableTarget = !!target && (
                target instanceof HTMLInputElement ||
                target instanceof HTMLTextAreaElement ||
                target instanceof HTMLSelectElement ||
                target.isContentEditable ||
                target.closest('[contenteditable="true"]') !== null
            );

            if (isEditableTarget) return;
            if (editingId) return;
            if ((e.key === 'Delete' || e.key === 'Backspace') && selectedCornerId) {
                handleCornerElDelete();
            } else if ((e.key === 'Delete' || e.key === 'Backspace') && selectedId) {
                deleteElement(selectedId);
            }
            if (e.key === 'Escape') { setSelectedId(null); setEditingId(null); setSelectedCornerId(null); }
            if (e.ctrlKey || e.metaKey) {
                if (e.key.toLowerCase() === 'z') {
                    e.preventDefault();
                    if (e.shiftKey) { redo(); } else { undo(); }
                } else if (e.key.toLowerCase() === 'y') {
                    e.preventDefault();
                    redo();
                }
            }
        };
        window.addEventListener('keydown', handler);
        return () => window.removeEventListener('keydown', handler);
    }, [selectedId, editingId, slide, undo, redo]);

    // ─── Save ────────────────────────────────────────────────────────────────

    async function saveProject(): Promise<number | null> {
        // Chain onto any in-flight save so a second autosave waits for the first
        // to assign a project id, instead of racing it into a duplicate POST /store.
        const previous = saveInFlightRef.current;
        const run = (async (): Promise<number | null> => {
            if (previous) {
                await previous.catch(() => {});
            }
            setSaveStatus('saving');
            const body = { title, caption, format, slides, localizations };
            const csrfToken = (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content ?? '';
            try {
                const existingId = projectIdRef.current;
                if (existingId) {
                    await fetch(SlideProjectController.update(existingId).url, {
                        method: 'PUT',
                        headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
                        body: JSON.stringify(body),
                    });
                    setSaveStatus('saved');
                    return existingId;
                }
                const res = await fetch(SlideProjectController.store().url, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
                    body: JSON.stringify(body),
                });
                const data = await res.json();
                projectIdRef.current = data.id ?? null;
                setProjectId(data.id);
                router.visit(SlideProjectController.edit(data.id).url, { replace: true, preserveState: true });
                setSaveStatus('saved');
                return data.id ?? null;
            } catch {
                setSaveStatus('error');
                return null;
            }
        })();
        saveInFlightRef.current = run;
        try {
            return await run;
        } finally {
            if (saveInFlightRef.current === run) {
                saveInFlightRef.current = null;
            }
        }
    }

    // ─── Save as reusable template ───────────────────────────────────────────
    async function saveAsTemplate(slidesOverride?: Slide[]): Promise<void> {
        const templateSlides = slidesOverride ?? slides;
        if (templateSlides.length === 0) return;
        setTemplateStatus('saving');

        let thumbnail: string | null = null;
        try {
            thumbnail = stageRef.current
                ? renderSlideDataURL(0, { mimeType: 'image/jpeg', quality: 0.7, pixelRatio: 0.35 / scale })
                : null;
        } catch { /* thumbnail is best-effort */ }

        const csrfToken = (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content ?? '';
        try {
            const res = await fetch(SlideTemplateController.store().url, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRF-TOKEN': csrfToken },
                body: JSON.stringify({ title, format, slides: templateSlides, thumbnail }),
            });
            if (!res.ok) throw new Error('save template failed');
            setTemplateStatus('saved');
            setTimeout(() => setTemplateStatus('idle'), 2500);
        } catch {
            setTemplateStatus('error');
            setTimeout(() => setTemplateStatus('idle'), 2500);
        }
    }

    // ─── Auto-save ───────────────────────────────────────────────────────────
    useEffect(() => {
        setSaveStatus('saving');
        const timer = setTimeout(() => { saveProject(); }, 1500);
        return () => clearTimeout(timer);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [slides, format, title, localizations]);

    // ─── Auto-open AI modal from wizard ─────────────────────────────────────
    useEffect(() => {
        if (!wizardConfig) return;
        if (wizardStartedRef.current) return;
        wizardStartedRef.current = true;
        setAiTopic(wizardConfig.topic);
        setAiStyle(wizardConfig.style);
        setAiSlideCount(wizardConfig.slideCount);
        const mode: ImageMode = wizardConfig.imageMode ?? 'mixed';
        setAiImageMode(mode);
        const hl = wizardConfig.wordHighlight ?? true;
        setAiWordHighlight(hl);
        const lang = wizardConfig.language ?? 'Portuguese (Brazil)';
        setAiLanguage(lang);
        const imgStyle = wizardConfig.imageStyle ?? '';
        setAiImageStyle(imgStyle);
        const templateId = wizardConfig.template ?? null;
        setAiTemplateId(templateId);
        setAiModalOpen(true);
        const shouldSaveTemplate = wizardConfig.saveAsTemplate ?? false;
        // A CTA image chosen in the wizard rides across the redirect in sessionStorage
        // (same-tab, survives the Inertia visit). It becomes the final slide.
        const ctaImage = sessionStorage.getItem('wizardCtaImage');
        if (ctaImage) sessionStorage.removeItem('wizardCtaImage');
        generateCarousel(wizardConfig.topic, wizardConfig.style, wizardConfig.slideCount, mode, hl, true, templateId, lang, imgStyle, ctaImage)
            .then((generated) => {
                if (shouldSaveTemplate && generated && generated.length > 0) {
                    // Let the canvas paint the generated slides before snapshotting the thumbnail.
                    setTimeout(() => saveAsTemplate(generated), 400);
                }
            });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ─── Auto-build the store screenshots from the wizard ───────────────────
    useEffect(() => {
        if (!screenshotConfig) return;
        if (screenshotStartedRef.current) return;
        screenshotStartedRef.current = true;

        // The uploaded device shots ride across the wizard→editor redirect in
        // sessionStorage (same tab), like the carousel wizard's CTA image.
        const uploads = readUploadedScreenshots();
        sessionStorage.removeItem(SCREENSHOT_UPLOADS_KEY);

        for (const code of screenshotConfig.locales ?? []) {
            addLocale(code);
        }

        generateScreenshots(screenshotConfig, uploads).then((built) => {
            if (built && built.length > 0) {
                setSlides(built);
                setCurrentIdx(0);
                setSelectedId(null);
            }
        });
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    // ─── Helpers ─────────────────────────────────────────────────────────────

    function getTemplateContent(): TemplateContent {
        const textElements = [...slide.elements]
            .filter((el): el is TextEl => el.type === 'text')
            .sort((a, b) => a.y - b.y || a.x - b.x);
        return {
            eyebrow: textElements[2]?.text || t('slideEditor.elements.investigation'),
            title: textElements[0]?.text || t('slideEditor.elements.title'),
            subtitle: textElements[1]?.text || t('slideEditor.elements.subtitle'),
            caption: textElements[3]?.text || textElements[2]?.text || t('slideEditor.elements.slideDescription'),
        };
    }

    async function applyTemplate(tpl: (typeof SLIDE_TEMPLATES)[number]) {
        await Promise.all([...new Set(tpl.fonts)].map((font) => loadGoogleFont(font)));
        const resolved = resolveTemplateForBrand(tpl, brand?.accent ?? null, brand?.color ?? null);
        const scene = resolved.buildScene(getTemplateContent(), slideH, resolved.accentColor, resolved.background);
        const preservedBackgroundImages = slide.elements
            .filter((el): el is ImageEl => el.type === 'image' && el.isBackground)
            .map((el) => ({ ...el }));
        setSelectedId(null);
        const updates: Partial<Slide> = {
            background: scene.background,
            elements: [...preservedBackgroundImages, ...scene.elements],
        };
        if (tpl.id !== 'twitter-x' && scene.badgeX !== undefined && scene.badgeY !== undefined) {
            updates.profileBadge = {
                enabled: true,
                handle: instagramAccounts?.[0]?.handle ?? '',
                photoUrl: instagramAccounts?.[0]?.avatar ?? '',
                size: 30,
                ...slide.profileBadge,
                style: scene.badgeStyle ?? slide.profileBadge?.style ?? 'glass',
                x: scene.badgeX,
                y: scene.badgeY,
            };
        }
        updateSlide(updates);
    }

    // ─── Stage click ──────────────────────────────────────────────────────────

    function handleStageClick(e: Konva.KonvaEventObject<MouseEvent>) {
        if (elementsOpen) { setElementsOpen(false); return; }
        const target = e.target;
        const targetId = target.id?.() ?? '';
        const groupId = (target.parent as Konva.Node | null)?.id?.() ?? '';
        const isBackgroundImage = slides.some(
            (s) => s.elements.some((el): el is ImageEl => el.type === 'image' && el.isBackground && el.id === groupId),
        );
        const clickedOnEmpty =
            target === target.getStage() ||
            (target.getClassName() === 'Rect' && targetId.startsWith('bg-')) ||
            (isBackgroundImage && tool !== 'select');
        if (tool === 'select') { if (clickedOnEmpty) { setSelectedId(null); setSelectedCornerId(null); } return; }
        if (!clickedOnEmpty) return;

        // Map the pointer to a slide in the row and to that slide's local coords.
        const pos = stageRef.current!.getPointerPosition()!;
        const worldX = pos.x / scale;
        const span = SLIDE_W + SLIDE_GAP;
        const idx = Math.max(0, Math.min(slides.length - 1, Math.floor(worldX / span)));
        const x = worldX - slideOffsetX(idx);
        const y = pos.y / scale;
        if (x < 0 || x > SLIDE_W) return; // clicked in the gap between slides
        setCurrentIdx(idx);

        if (tool === 'text') {
            addElement({
                id: uid(), type: 'text', x, y, width: 400, height: 80, rotation: 0, opacity: 1,
                text: 'Text', fontSize: 48, fontFamily: 'Space Mono', fill: '#111111',
                fontStyle: '', align: 'left', verticalAlign: 'top',
                lineHeight: 1.2, letterSpacing: 0, textDecoration: '', stroke: '#000000',
                strokeWidth: 0, padding: 12, wrap: 'word',
                accentEnabled: false, accentColor: '#FFE156', accentThickness: 6, accentSide: 'left', accentGap: 12,
                ...SHADOW_DEFAULTS,
            }, idx);
            loadGoogleFont('Space Mono');
        } else if (tool === 'rect') {
            addElement({
                id: uid(), type: 'rect', x: x - 100, y: y - 60, width: 200, height: 120,
                rotation: 0, opacity: 1, fill: '#FFE156', stroke: '#000000', strokeWidth: 0,
                cornerRadius: 0, borderStyle: 'solid', dashEnabled: false,
                ...SHADOW_DEFAULTS,
            }, idx);
        } else if (tool === 'circle') {
            addElement({
                id: uid(), type: 'circle', x: x - 60, y: y - 60, width: 120, height: 120,
                rotation: 0, opacity: 1, fill: '#FFE156', stroke: '#000000', strokeWidth: 0,
                cornerRadius: 0, borderStyle: 'solid', dashEnabled: false,
                ...SHADOW_DEFAULTS,
            }, idx);
        } else if (tool === 'button') {
            addElement({
                id: uid(), type: 'button',
                x: x - 240, y: y - 52, width: 480, height: 104,
                rotation: 0, opacity: 1,
                text: 'Follow Now',
                fontSize: 48, fontFamily: 'Space Mono', fontStyle: 'bold', letterSpacing: 0,
                fill: '#111111', bgColor: '#f2f2f2', bgEnabled: true, bgOpacity: 1,
                stroke: '#d9d9d9', strokeWidth: 2, cornerRadius: 16, borderStyle: 'solid', dashEnabled: false,
                paddingX: 60, paddingY: 0, align: 'center',
                iconEnabled: false, icon: '→', iconPosition: 'right',
                ...SHADOW_DEFAULTS,
            }, idx);
            loadGoogleFont('Space Mono');
        }
    }

    function handleStageDragStart(e: Konva.KonvaEventObject<DragEvent>) {
        const target = e.target;
        const targetId = target.id();
        const parentId = target.parent?.id?.() ?? '';
        const isElementDrag = slides.some((s) => s.elements.some((el) => el.id === targetId || el.id === parentId));
        setShowSafeAreaGuide(isElementDrag);
    }

    function handleStageDragEnd() {
        setShowSafeAreaGuide(false);
    }

    // ─── Add elements ─────────────────────────────────────────────────────────

    function addGradientElement() {
        addElement({
            id: uid(), type: 'gradient',
            x: 0, y: Math.round(slideH / 2),
            width: SLIDE_W, height: Math.round(slideH / 2),
            rotation: 0, opacity: 1, color: '#000000', direction: 'bottom',
            ...SHADOW_DEFAULTS,
        });
    }

    function addDefaultTextElement() {
        addElement({
            id: uid(), type: 'text',
            x: Math.round(SLIDE_W / 2 - 200), y: Math.round(slideH / 2 - 40),
            width: 400, height: 80, rotation: 0, opacity: 1,
            text: 'Text', fontSize: 48, fontFamily: 'Space Mono', fill: '#111111',
            fontStyle: '', align: 'center', verticalAlign: 'top',
            lineHeight: 1.2, letterSpacing: 0, textDecoration: '', stroke: '#000000',
            strokeWidth: 0, padding: 12, wrap: 'word',
            accentEnabled: false, accentColor: '#FFE156', accentThickness: 6, accentSide: 'left', accentGap: 12,
            ...SHADOW_DEFAULTS,
        });
        loadGoogleFont('Space Mono');
        setTool('select');
    }

    function addPathElement(def: ShapeDef) {
        const cx = Math.round(SLIDE_W / 2 - def.initW / 2);
        const cy = Math.round(slideH / 2 - def.initH / 2);
        addElement({
            id: uid(), type: 'path',
            x: cx, y: cy, width: def.initW, height: def.initH,
            rotation: 0, opacity: 1,
            data: def.data, dataW: def.dataW, dataH: def.dataH,
            fill: def.fill, stroke: def.stroke, strokeWidth: def.strokeWidth,
            borderStyle: 'solid', dashEnabled: def.dashEnabled ?? false,
            ...SHADOW_DEFAULTS,
        });
        setElementsOpen(false);
    }

    // ─── Image upload + drag-and-drop ─────────────────────────────────────────

    function makeImageEl(src: string, x: number, y: number, width: number, height: number): ImageEl {
        return {
            id: uid(), type: 'image', src,
            x, y, width, height,
            rotation: 0, opacity: 1,
            brightness: 0, contrast: 0, blurRadius: 0, grayscale: false, sepia: false,
            hue: 0, saturation: 0, luminance: 0, pixelSize: 1, noise: 0, enhance: 0,
            red: 255, green: 255, blue: 255,
            overlayEnabled: false, overlayColor: '#000000', overlayOpacity: 1, overlayPreset: 'none',
            isBackground: false, bgSize: 'cover', bgPositionX: 50, bgPositionY: 50,
            ...SHADOW_DEFAULTS,
        };
    }

    // Add an image centered at (centerX, centerY) of slide `idx` (current slide when
    // undefined), scaled to preserve its aspect ratio within half the slide width.
    function placeImageFromSrc(src: string, idx: number | undefined, centerX: number, centerY: number) {
        const img = new Image();
        const place = (nW: number, nH: number) => {
            const maxDim = SLIDE_W * 0.5;
            const r = Math.min(1, maxDim / Math.max(nW, nH));
            const w = Math.round(nW * r);
            const h = Math.round(nH * r);
            const el = makeImageEl(src, Math.round(centerX - w / 2), Math.round(centerY - h / 2), w, h);
            if (idx === undefined) { addElement(el); } else { addElement(el, idx); }
        };
        img.onload = () => place(img.naturalWidth || 400, img.naturalHeight || 400);
        img.onerror = () => place(400, 400);
        img.src = src;
    }

    function handleImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
        const file = e.target.files?.[0];
        if (!file) return;
        const reader = new FileReader();
        reader.onload = () => placeImageFromSrc(reader.result as string, undefined, SLIDE_W / 2, slideH / 2);
        reader.readAsDataURL(file);
        e.target.value = '';
    }

    // Map a screen point (clientX/Y) to a slide index and that slide's local
    // coordinates, mirroring handleStageClick. Returns null when outside any slide.
    function mapClientToSlide(clientX: number, clientY: number): { idx: number; x: number; y: number } | null {
        const stage = stageRef.current;
        if (!stage) return null;
        const rect = stage.container().getBoundingClientRect();
        const px = clientX - rect.left;
        const py = clientY - rect.top;
        if (px < 0 || py < 0 || px > rect.width || py > rect.height) return null;
        const worldX = px / scale;
        const idx = Math.max(0, Math.min(slides.length - 1, Math.floor(worldX / (SLIDE_W + SLIDE_GAP))));
        const x = worldX - slideOffsetX(idx);
        const y = py / scale;
        if (x < 0 || x > SLIDE_W) return null;
        return { idx, x, y };
    }

    function dragHasFiles(e: React.DragEvent): boolean {
        return Array.from(e.dataTransfer?.items ?? []).some((it) => it.kind === 'file');
    }

    function handleFileDragEnter(e: React.DragEvent) {
        if (!dragHasFiles(e)) return;
        e.preventDefault();
        dragDepthRef.current += 1;
        setFileDragActive(true);
    }

    function handleFileDragOver(e: React.DragEvent) {
        if (!dragHasFiles(e)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'copy';
    }

    function handleFileDragLeave() {
        dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
        if (dragDepthRef.current === 0) setFileDragActive(false);
    }

    function handleFileDrop(e: React.DragEvent) {
        dragDepthRef.current = 0;
        setFileDragActive(false);
        const files = Array.from(e.dataTransfer?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (files.length === 0) return;
        e.preventDefault();
        const mapped = mapClientToSlide(e.clientX, e.clientY);
        const idx = mapped?.idx ?? safeIdx;
        const baseX = mapped?.x ?? SLIDE_W / 2;
        const baseY = mapped?.y ?? slideH / 2;
        // A single image just lands where it was dropped. Two or more let the user
        // choose between stacking them on one slide or spreading one per slide.
        if (files.length < 2) {
            placeImagesOnSlide(files, idx, baseX, baseY);
            return;
        }
        setImageDropPrompt({ files, idx, x: baseX, y: baseY });
    }

    // Place every dropped image on a single slide, staggered so they don't land
    // exactly on top of each other.
    function placeImagesOnSlide(files: File[], idx: number, baseX: number, baseY: number) {
        files.forEach((file, i) => {
            const reader = new FileReader();
            reader.onload = () => placeImageFromSrc(reader.result as string, idx, baseX + i * 24, baseY + i * 24);
            reader.readAsDataURL(file);
        });
    }

    // Read a File into a data URL plus its natural dimensions.
    function readImageFile(file: File): Promise<{ src: string; w: number; h: number }> {
        return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onload = () => {
                const src = reader.result as string;
                const img = new Image();
                img.onload = () => resolve({ src, w: img.naturalWidth || 400, h: img.naturalHeight || 400 });
                img.onerror = () => resolve({ src, w: 400, h: 400 });
                img.src = src;
            };
            reader.onerror = () => resolve({ src: '', w: 400, h: 400 });
            reader.readAsDataURL(file);
        });
    }

    // Turn each dropped image into its own new slide, the image fit (contained)
    // and centered within the slide. Inserts them after the current slide.
    async function placeImagesAsSlides(files: File[]) {
        const loaded = await Promise.all(files.map(readImageFile));
        const newSlides: Slide[] = loaded
            .filter((im) => im.src)
            .map((im) => {
                const r = Math.min(SLIDE_W / im.w, slideH / im.h, 1);
                const w = Math.round(im.w * r);
                const h = Math.round(im.h * r);
                const x = Math.round((SLIDE_W - w) / 2);
                const y = Math.round((slideH - h) / 2);
                const el = makeImageEl(im.src, x, y, w, h);
                return { ...makeSlide(slide.background), elements: [el] } as Slide;
            });
        addSlidesWithElements(newSlides);
    }

    // ─── Text inline editing ──────────────────────────────────────────────────

    function startEditing(el: TextEl) {
        const stage = stageRef.current!;
        const node = stage.findOne(`#${el.id}`) as Konva.Text;
        if (!node) return;
        setEditingId(el.id);

        const absPos = node.getAbsolutePosition();
        const stageBox = stage.container().getBoundingClientRect();
        const textarea = document.createElement('textarea');
        document.body.appendChild(textarea);
        Object.assign(textarea.style, {
            position: 'fixed',
            top: `${stageBox.top + absPos.y}px`,
            left: `${stageBox.left + absPos.x}px`,
            width: `${el.width * scale}px`,
            minHeight: `${el.fontSize * scale}px`,
            fontSize: `${el.fontSize * scale}px`,
            fontFamily: el.fontFamily,
            fontStyle: el.fontStyle,
            textDecoration: el.textDecoration,
            textAlign: el.align,
            color: el.fill,
            lineHeight: String(el.lineHeight),
            letterSpacing: `${el.letterSpacing}px`,
            background: 'transparent',
            border: '1px dashed #5A8FC2',
            outline: 'none',
            resize: 'none',
            padding: '0',
            zIndex: '9999',
            overflow: 'hidden',
        });
        textarea.value = el.text;
        textarea.focus();

        const finish = () => {
            const nextText = textarea.value;
            const nextRichText = preserveSingleHighlightRichText(el.text, nextText, el.richText, el.fill);
            updateElementLocalized(el.id, { text: nextText, richText: nextRichText } as Partial<TextEl>);
            document.body.removeChild(textarea);
            setEditingId(null);
        };
        textarea.addEventListener('blur', finish);
        textarea.addEventListener('keydown', (ev) => {
            if (ev.key === 'Escape') { document.body.removeChild(textarea); setEditingId(null); }
        });
    }

    // ─── Export ───────────────────────────────────────────────────────────────

    /**
     * Render a single slide from the overview row to a data URL at full
     * resolution. Crops the slide's region out of the wide stage and hides the
     * slide frames / selection handles so they never bleed into the export.
     */
    function renderSlideDataURL(
        idx: number,
        opts: { mimeType?: string; quality?: number; pixelRatio?: number } = {},
    ): string {
        const stage = stageRef.current!;
        const frames = stage.find('.slide-frame');
        frames.forEach((n) => n.hide());
        trRef.current?.nodes([]);
        stage.batchDraw();
        try {
            return stage.toDataURL({
                x: slideOffsetX(idx) * scale,
                y: 0,
                width: SLIDE_W * scale,
                height: slideH * scale,
                pixelRatio: opts.pixelRatio ?? (1 / scale),
                mimeType: opts.mimeType,
                quality: opts.quality,
            });
        } finally {
            frames.forEach((n) => n.show());
            stage.batchDraw();
        }
    }

    /**
     * Download the current slide. Store formats leave at the store's first
     * accepted pixel size, never at the 1080px canvas size — App Store Connect
     * and Play Console reject anything else.
     */
    function exportPNG() {
        if (!stageRef.current) return;
        setSelectedId(null);
        setTimeout(() => {
            const target = exportTargetsFor(format)[0];
            void renderSlideAtSize(safeIdx, target.w, target.h).then((blob) => {
                const url = URL.createObjectURL(blob);
                const link = document.createElement('a');
                link.download = `slide-${safeIdx + 1}-${target.w}x${target.h}.png`;
                link.href = url;
                link.click();
                setTimeout(() => URL.revokeObjectURL(url), 1000);
            }).catch(() => window.alert(t('slideEditor.alerts.exportFailed')));
        }, 50);
    }

    async function exportAllSlidesJpeg(): Promise<Blob[]> {
        if (!stageRef.current) return [];
        setSelectedId(null);
        await new Promise((r) => setTimeout(r, 60));
        const blobs: Blob[] = [];
        for (let i = 0; i < slides.length; i++) {
            const dataUrl = renderSlideDataURL(i, { mimeType: 'image/jpeg', quality: 0.92 });
            const blob = await fetch(dataUrl).then((res) => res.blob());
            blobs.push(blob);
        }
        return blobs;
    }

    // Dev-only: dump the full carousel state for debugging — typography (fonts,
    // sizes, styles, richText, spacing, alignment), images (all props + overlay,
    // base64 stripped to keep the file shareable), backgrounds, the resolved
    // template, and the generation prompt/style/params. Everything needed to
    // reproduce a slide without a screenshot.
    function exportMetadata() {
        const resolvedTemplate = aiTemplateId ? SLIDE_TEMPLATES.find((tpl) => tpl.id === aiTemplateId) ?? null : null;

        const sanitizedSlides = slides.map((s, slideIndex) => ({
            index: slideIndex,
            background: s.background,
            elements: s.elements.map((el) =>
                el.type === 'image'
                    ? {
                        ...el,
                        src: el.src ? `[base64 omitted, ${el.src.length} chars]` : el.src,
                        hasImage: Boolean(el.src),
                    }
                    : el,
            ),
        }));

        const payload = {
            exportedAt: new Date().toISOString(),
            app: 'slidezz-editor',
            project: { id: projectId, title, caption, format, slideW: SLIDE_W, slideH, slideCount: slides.length },
            generation: {
                topic: aiTopic,
                style: aiStyle,
                templateId: aiTemplateId,
                template: resolvedTemplate
                    ? {
                        id: resolvedTemplate.id,
                        name: resolvedTemplate.name,
                        font: resolvedTemplate.font,
                        bodyFont: resolvedTemplate.bodyFont,
                        captionFont: resolvedTemplate.captionFont,
                        background: resolvedTemplate.background,
                        backgroundAlt: resolvedTemplate.backgroundAlt,
                        textColor: resolvedTemplate.textColor,
                        accentColor: resolvedTemplate.accentColor,
                        align: resolvedTemplate.align,
                        letterSpacing: resolvedTemplate.letterSpacing,
                    }
                    : null,
                slideCount: aiSlideCount,
                imageMode: aiImageMode,
                wordHighlight: aiWordHighlight,
                language: aiLanguage,
                wizardConfig: wizardConfig ?? null,
            },
            slides: sanitizedSlides,
        };

        const url = URL.createObjectURL(new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }));
        const link = document.createElement('a');
        link.download = `carousel-metadata-${Date.now()}.json`;
        link.href = url;
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    /** Load a data URL into an <img> so it can be redrawn at the store's exact size. */
    function loadHtmlImage(src: string): Promise<HTMLImageElement> {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error('render failed'));
            img.src = src;
        });
    }

    /**
     * Render one slide at an exact store pixel size. The canvas is authored at
     * 1080px wide and rasterized straight at the size it will be drawn (vector
     * text stays crisp), then centred on the target canvas — the store sizes do
     * not share the canvas aspect, and stretching to fill visibly squashes the
     * design.
     */
    async function renderSlideAtSize(idx: number, targetW: number, targetH: number): Promise<Blob> {
        const fit = fitSlideToTarget(SLIDE_W, slideH, targetW, targetH);
        const dataUrl = renderSlideDataURL(idx, {
            mimeType: 'image/png',
            pixelRatio: (fit.w / SLIDE_W) / scale,
        });
        const img = await loadHtmlImage(dataUrl);

        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error(t('slideEditor.alerts.exportFailed'));

        // Stores expect an opaque screenshot, so paint the slide background first.
        ctx.fillStyle = displaySlides[idx]?.background ?? '#000000';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, fit.x, fit.y, fit.w, fit.h);

        return await new Promise<Blob>((resolve, reject) => {
            canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('render failed'))), 'image/png');
        });
    }

    /**
     * Export the whole set as a ZIP laid out the way App Store Connect / Play
     * Console want it: one folder per locale, one per device size inside it.
     */
    async function exportStoreZip(localeCodes: string[], targetIds: string[]) {
        if (!stageRef.current || exportingStore) return;

        const targets = exportTargetsFor(format).filter((target) => targetIds.includes(target.id));
        if (targets.length === 0 || slides.length === 0) return;

        setExportingStore(true);
        setSelectedId(null);
        const previousLocale = activeLocale;
        const files: { name: string; data: Uint8Array }[] = [];

        try {
            for (const code of localeCodes) {
                const localeCode = code === 'source' ? null : code;
                await setActiveLocale(localeCode);
                // Let React commit the swapped captions and Konva repaint them.
                await new Promise((resolve) => setTimeout(resolve, 260));

                const folder = localeCode ? localeFolder(localeCode, storeOf(format)) : 'source';

                for (const target of targets) {
                    for (let i = 0; i < slides.length; i++) {
                        setExportProgress(`${folder} · ${i + 1}/${slides.length}`);
                        const blob = await renderSlideAtSize(i, target.w, target.h);
                        const name = target.folder === ''
                            ? `${folder}/screen-${String(i + 1).padStart(2, '0')}.png`
                            : `${folder}/${target.folder}/screen-${String(i + 1).padStart(2, '0')}.png`;
                        files.push({ name, data: new Uint8Array(await blob.arrayBuffer()) });
                    }
                }
            }

            const zipName = (title.trim().replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'screenshots') + '-store.zip';
            const url = URL.createObjectURL(createZip(files));
            const link = document.createElement('a');
            link.download = zipName;
            link.href = url;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (e) {
            window.alert(e instanceof Error ? e.message : t('slideEditor.alerts.exportFailed'));
        } finally {
            await setActiveLocale(previousLocale);
            setExportProgress('');
            setExportingStore(false);
        }
    }

    async function exportAllSlidesZip() {
        if (!stageRef.current || exportingZip) return;
        setExportingZip(true);
        try {
            const blobs = await exportAllSlidesJpeg();
            if (blobs.length === 0) throw new Error(t('slideEditor.alerts.exportFailed'));
            const files = await Promise.all(blobs.map(async (blob, i) => ({
                name: `slide-${String(i + 1).padStart(2, '0')}.jpg`,
                data: new Uint8Array(await blob.arrayBuffer()),
            })));
            const zipName = (title.trim().replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'carousel') + '.zip';
            const url = URL.createObjectURL(createZip(files));
            const link = document.createElement('a');
            link.download = zipName;
            link.href = url;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (e) {
            window.alert(e instanceof Error ? e.message : t('slideEditor.alerts.exportFailed'));
        } finally {
            setExportingZip(false);
        }
    }

    // LinkedIn document carousels only accept PDF: one page per slide.
    async function exportAllSlidesPdf() {
        if (!stageRef.current || exportingZip) return;
        setExportingZip(true);
        try {
            const blobs = await exportAllSlidesJpeg();
            if (blobs.length === 0) throw new Error(t('slideEditor.alerts.exportFailed'));
            const pages = await Promise.all(blobs.map(async (blob) => {
                const bitmap = await createImageBitmap(blob);
                const page = { jpeg: new Uint8Array(await blob.arrayBuffer()), width: bitmap.width, height: bitmap.height };
                bitmap.close();
                return page;
            }));
            const pdfName = (title.trim().replace(/[^\w-]+/g, '_').replace(/^_+|_+$/g, '') || 'carousel') + '.pdf';
            const url = URL.createObjectURL(createPdf(pages));
            const link = document.createElement('a');
            link.download = pdfName;
            link.href = url;
            link.click();
            setTimeout(() => URL.revokeObjectURL(url), 1000);
        } catch (e) {
            window.alert(e instanceof Error ? e.message : t('slideEditor.alerts.exportFailed'));
        } finally {
            setExportingZip(false);
        }
    }

    async function publishCarouselToInstagram() {
        if (!igAccountId) return;
        if (slides.length < 2 || slides.length > 10) return;
        if (format !== 'post') { toast.error(t('slideEditor.alerts.switchFormat')); return; }
        setIgPosting(true);
        try {
            const id = (await saveProject()) ?? projectId;
            if (!id) throw new Error('Could not save slideshow before publishing.');
            const blobs = await exportAllSlidesJpeg();
            if (blobs.length !== slides.length) throw new Error('Failed to export slides.');
            const form = new FormData();
            form.append('social_account_id', String(igAccountId));
            form.append('caption', caption);
            if (publishAt) form.append('publish_at', publishAt.toISOString());
            blobs.forEach((blob, idx) => form.append('images[]', blob, `slide-${idx + 1}.jpg`));
            const csrfToken = (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content ?? '';
            const res = await fetch(`/slideshow-editor/${id}/publish/instagram`, {
                method: 'POST',
                headers: { 'X-CSRF-TOKEN': csrfToken },
                body: form,
            });
            let data: any = {};
            try { data = await res.json(); } catch { /* not JSON */ }
            if (!res.ok) throw new Error(data?.message || `Server error: ${res.status}`);
            toast.success(data?.message || 'Posted to Instagram.');
            setPublishAt(undefined);
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Failed to publish to Instagram.');
        } finally {
            setIgPosting(false);
        }
    }

    /** Saves, exports every slide as a JPEG and posts (or schedules) them on a Facebook Page. */
    async function publishSlidesToFacebook(pageId: number) {
        if (slides.length < 1 || slides.length > 10) {
            return;
        }

        setFbPosting(true);

        try {
            const id = (await saveProject()) ?? projectId;

            if (!id) {
                throw new Error('Could not save slideshow before publishing.');
            }

            const blobs = await exportAllSlidesJpeg();

            if (blobs.length !== slides.length) {
                throw new Error('Failed to export slides.');
            }

            const form = new FormData();
            form.append('social_account_id', String(pageId));
            form.append('caption', caption);

            if (publishAt) {
                form.append('publish_at', publishAt.toISOString());
            }

            blobs.forEach((blob, idx) => form.append('images[]', blob, `slide-${idx + 1}.jpg`));

            const csrfToken = (document.querySelector('meta[name="csrf-token"]') as HTMLMetaElement)?.content ?? '';
            const res = await fetch(`/slideshow-editor/${id}/publish/facebook`, {
                method: 'POST',
                headers: { 'X-CSRF-TOKEN': csrfToken },
                body: form,
            });
            const data: { message?: string } = await res.json().catch(() => ({}));

            if (!res.ok) {
                throw new Error(data.message || `Server error: ${res.status}`);
            }

            toast.success(data.message || 'Posted to Facebook.');
            setPublishAt(undefined);
        } catch (e) {
            toast.error(e instanceof Error ? e.message : 'Failed to publish to Facebook.');
        } finally {
            setFbPosting(false);
        }
    }

    /** Saves, exports every slide as a JPEG and sends them to the TikTok inbox as a photo draft. */
    async function sendCarouselToTikTok(accountId: number): Promise<TikTokDraftStatus> {
        const id = (await saveProject()) ?? projectId;
        if (!id) throw new Error(t('slideEditor.alerts.exportFailed'));
        const blobs = await exportAllSlidesJpeg();
        if (blobs.length !== slides.length) throw new Error(t('slideEditor.alerts.exportFailed'));
        const form = new FormData();
        form.append('social_account_id', String(accountId));
        form.append('caption', caption);
        blobs.forEach((blob, idx) => form.append('images[]', blob, `slide-${idx + 1}.jpg`));

        return requestTikTokDraft(`/slideshow-editor/${id}/publish/tiktok`, form);
    }

    /** Saves, exports every slide as a JPEG and opens them as clips in the video editor. */
    async function createVideoFromSlides() {
        if (creatingVideo || slides.length === 0) return;
        setCreatingVideo(true);
        try {
            const id = (await saveProject()) ?? projectId;
            if (!id) throw new Error(t('slideEditor.alerts.videoFailed'));
            const blobs = await exportAllSlidesJpeg();
            if (blobs.length !== slides.length) throw new Error(t('slideEditor.alerts.exportFailed'));
            const form = new FormData();
            blobs.forEach((blob, idx) => form.append('images[]', blob, `slide-${idx + 1}.jpg`));
            const res = await fetch(`/slideshow-editor/${id}/video`, {
                method: 'POST',
                headers: { ...csrfHeaders(), Accept: 'application/json' },
                body: form,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data?.message || t('slideEditor.alerts.videoFailed'));
            router.visit(`/videos/${data.id}`);
        } catch (e) {
            window.alert(e instanceof Error ? e.message : t('slideEditor.alerts.videoFailed'));
            setCreatingVideo(false);
        }
    }

    /**
     * Saves, uploads every slide as a JPEG, queues the MP4 render, follows its progress
     * and downloads the file. The video project stays listed under /videos for later edits.
     */
    async function downloadSlidesMp4() {
        if (mp4Progress !== null || slides.length === 0) return;
        setMp4Progress(0);
        try {
            const id = (await saveProject()) ?? projectId;
            if (!id) throw new Error(t('slideEditor.alerts.mp4Failed'));
            const blobs = await exportAllSlidesJpeg();
            if (blobs.length !== slides.length) throw new Error(t('slideEditor.alerts.exportFailed'));
            const form = new FormData();
            blobs.forEach((blob, idx) => form.append('images[]', blob, `slide-${idx + 1}.jpg`));
            form.append('render', '1');
            const res = await fetch(`/slideshow-editor/${id}/video`, {
                method: 'POST',
                headers: { ...csrfHeaders(), Accept: 'application/json' },
                body: form,
            });
            const data = await res.json().catch(() => ({}));
            if (!res.ok) throw new Error(data?.message || t('slideEditor.alerts.mp4Failed'));

            for (;;) {
                await new Promise((resolve) => setTimeout(resolve, 2000));
                const statusRes = await fetch(`/videos/${data.id}/status`, { headers: { Accept: 'application/json' } });
                if (!statusRes.ok) continue;
                const status = await statusRes.json();
                if (status.status === 'failed') throw new Error(status.render_error || t('slideEditor.alerts.mp4Failed'));
                if (status.status === 'ready') break;
                setMp4Progress(status.render_progress ?? 0);
            }

            window.location.href = `/videos/${data.id}/download`;
        } catch (e) {
            window.alert(e instanceof Error ? e.message : t('slideEditor.alerts.mp4Failed'));
        } finally {
            setMp4Progress(null);
        }
    }

    // ─── Layout rearrangement ─────────────────────────────────────────────────

    function applySlideLayout(elements: SlideEl[], height: number, layoutId: string): SlideEl[] {
        const H = height;
        const PAD = 80;

        const cloned = elements.map((el) => ({ ...el }));

        const imgEl = cloned.find((el): el is ImageEl => el.type === 'image') ?? null;
        const textEls = cloned
            .filter((el): el is TextEl => el.type === 'text')
            .sort((a, b) => (b as TextEl).fontSize - (a as TextEl).fontSize);
        const titleEl = textEls[0] ?? null;
        const descEl  = textEls[1] ?? null;

        const pImg   = (p: Partial<ImageEl>) => { if (imgEl)   Object.assign(imgEl,   p); };
        const pTitle = (p: Partial<TextEl>)  => { if (titleEl) Object.assign(titleEl, p); };
        const pDesc  = (p: Partial<TextEl>)  => { if (descEl)  Object.assign(descEl,  p); };

        // Where the description should start so it sits flush under the title's REAL
        // (measured) height — keeps title + body tight instead of a fixed gap that
        // leaves a hole under short titles. Uses the title's current font.
        const STACK_GAP = Math.round(H * 0.018);
        const descTopBelowTitle = (titleY: number, titleW: number) =>
            titleEl
                ? titleY + measuredTextHeight(titleEl.text, titleEl.fontFamily, titleEl.fontStyle, titleEl.fontSize, titleEl.lineHeight, titleEl.letterSpacing, titleW) + STACK_GAP
                : titleY;

        const fullW = SLIDE_W - PAD * 2;

        switch (layoutId) {
            case 'bg_photo': {
                const tY = Math.round(H * 0.52);
                pImg({ x: 0, y: 0, width: SLIDE_W, height: H, isBackground: true, bgSize: 'cover', opacity: 1, cornerRadius: 0 });
                pTitle({ x: PAD, y: tY, width: fullW, height: Math.round(H * 0.28), opacity: 1 });
                const dY = descTopBelowTitle(tY, fullW);
                pDesc({ x: PAD, y: dY, width: fullW, height: Math.max(60, (H - PAD) - dY), opacity: 1 });
                break;
            }
            case 'photo_top': {
                const tY = Math.round(H * 0.46);
                pImg({ x: PAD, y: PAD, width: fullW, height: Math.round(H * 0.40), isBackground: false, cornerRadius: 40, bgSize: 'cover', opacity: 1 });
                pTitle({ x: PAD, y: tY, width: fullW, height: Math.round(H * 0.24), opacity: 1 });
                const dY = descTopBelowTitle(tY, fullW);
                pDesc({ x: PAD, y: dY, width: fullW, height: Math.max(60, (H - PAD) - dY), opacity: 1 });
                break;
            }
            case 'photo_bottom': {
                const tY = PAD;
                const imgY = Math.round(H * 0.55);
                pTitle({ x: PAD, y: tY, width: fullW, height: Math.round(H * 0.22), opacity: 1 });
                const dY = descTopBelowTitle(tY, fullW);
                pDesc({ x: PAD, y: dY, width: fullW, height: Math.max(60, imgY - STACK_GAP - dY), opacity: 1 });
                pImg({ x: PAD, y: imgY, width: fullW, height: Math.round(H * 0.38), isBackground: false, cornerRadius: 40, bgSize: 'cover', opacity: 1 });
                break;
            }
            case 'text_photo_text':
                // Title and description are deliberately split by the image — left as-is.
                pTitle({ x: PAD, y: PAD, width: fullW, height: Math.round(H * 0.16), opacity: 1 });
                pImg({ x: PAD, y: Math.round(H * 0.22), width: fullW, height: Math.round(H * 0.38), isBackground: false, cornerRadius: 40, bgSize: 'cover', opacity: 1 });
                pDesc({ x: PAD, y: Math.round(H * 0.64), width: fullW, height: Math.round(H * 0.28), opacity: 1 });
                break;
            case 'photo_left': {
                const tX = Math.round(SLIDE_W * 0.54);
                const tW = Math.round(SLIDE_W * 0.42);
                const tY = Math.round(H * 0.28);
                pImg({ x: 0, y: 0, width: Math.round(SLIDE_W * 0.48), height: H, isBackground: false, cornerRadius: 0, bgSize: 'cover', opacity: 1 });
                pTitle({ x: tX, y: tY, width: tW, height: Math.round(H * 0.24), opacity: 1 });
                const dY = descTopBelowTitle(tY, tW);
                pDesc({ x: tX, y: dY, width: tW, height: Math.max(60, (H - PAD) - dY), opacity: 1 });
                break;
            }
            case 'text_only': {
                const tY = Math.round(H * 0.20);
                pImg({ opacity: 0 });
                pTitle({ x: PAD, y: tY, width: fullW, height: Math.round(H * 0.28), opacity: 1 });
                const dY = descTopBelowTitle(tY, fullW);
                pDesc({ x: PAD, y: dY, width: fullW, height: Math.max(60, (H - PAD) - dY), opacity: 1 });
                break;
            }
            case 'image_only':
                pImg({ x: 0, y: 0, width: SLIDE_W, height: H, isBackground: true, bgSize: 'cover', opacity: 1, cornerRadius: 0 });
                pTitle({ opacity: 0 });
                pDesc({ opacity: 0 });
                break;
        }

        return cloned;
    }

    function handleLayoutApply(layoutId: string) {
        updateSlide({ elements: applySlideLayout(slide.elements, slideH, layoutId) });
    }

    // ─── Corner element editing ───────────────────────────────────────────────

    const CORNER_FS = 28;

    function makeCornerTextEl(key: CornerKey, corners: NonNullable<Slide['corners']>): TextEl {
        const cfg = corners[key];
        return {
            id: `corner-${key}`,
            type: 'text',
            x: 0, y: 0, width: 600, height: 80,
            rotation: 0, opacity: 1,
            text: cfg.text,
            fontSize: cfg.fontSize ?? CORNER_FS,
            fontFamily: cfg.fontFamily ?? 'Poppins',
            fill: cfg.color,
            fontStyle: cfg.fontStyle ?? '',
            align: 'left', verticalAlign: 'top',
            lineHeight: 1.2, letterSpacing: cfg.letterSpacing ?? 0,
            textDecoration: '',
            stroke: '#000000', strokeWidth: 0, padding: 0, wrap: 'word',
            accentEnabled: false, accentColor: '#FFE156', accentThickness: 6, accentSide: 'left', accentGap: 12,
            ...SHADOW_DEFAULTS,
        };
    }

    function handleCornerElChange(patch: Partial<SlideEl>) {
        if (!selectedCornerId) return;
        const corners: NonNullable<SlideCorners> = slide.corners ?? {
            topLeft: { text: '', enabled: false, color: '#111111' },
            topRight: { text: '', enabled: false, color: '#111111' },
            bottomLeft: { text: '', enabled: false, color: '#111111' },
            bottomRight: { text: '', enabled: false, color: '#111111' },
            show: true, showDots: false, bottomRightIcon: 'none',
        };
        const tp = patch as Partial<TextEl>;
        const cp: Partial<typeof corners[CornerKey]> = {};
        if (tp.text !== undefined) cp.text = tp.text;
        if (tp.fill !== undefined) cp.color = tp.fill;
        if (tp.fontFamily !== undefined) cp.fontFamily = tp.fontFamily;
        if (tp.fontSize !== undefined) cp.fontSize = tp.fontSize;
        if (tp.fontStyle !== undefined) cp.fontStyle = tp.fontStyle;
        if (tp.letterSpacing !== undefined) cp.letterSpacing = tp.letterSpacing;
        updateSlide({ corners: { ...corners, [selectedCornerId]: { ...corners[selectedCornerId], ...cp } } });
    }

    function handleCornerElDelete() {
        if (!selectedCornerId || !slide.corners) return;
        updateSlide({
            corners: { ...slide.corners, [selectedCornerId]: { ...slide.corners[selectedCornerId], text: '', enabled: false } },
        });
        setSelectedCornerId(null);
    }

    function selectCorner(key: CornerKey) {
        setSelectedCornerId(key);
        setSelectedId(null);
    }

    // ─── Derived ──────────────────────────────────────────────────────────────

    const displaySlide = displaySlides[safeIdx] ?? slide;

    const selectedEl = selectedCornerId && slide.corners
        ? makeCornerTextEl(selectedCornerId, slide.corners)
        : (displaySlide.elements.find((el) => el.id === selectedId) ?? null);

    /**
     * Text edits made while a locale is active belong to that locale, not to the
     * source deck — everything else (position, color, size) stays shared.
     */
    function updateElementLocalized(id: string, patch: Partial<SlideEl>) {
        if (activeLocale) {
            const { text, richText: _richText, ...rest } = patch as Partial<TextEl>;
            if (text !== undefined) {
                setLocalizedText(activeLocale, id, text);
                if (Object.keys(rest).length > 0) updateElement(id, rest as Partial<SlideEl>);
                return;
            }
        }
        updateElement(id, patch);
    }

    function cloneCorners(corners: Slide['corners']): Slide['corners'] {
        if (!corners) return undefined;
        return {
            ...corners,
            topLeft: { ...corners.topLeft },
            topRight: { ...corners.topRight },
            bottomLeft: { ...corners.bottomLeft },
            bottomRight: { ...corners.bottomRight },
        };
    }

    function applyCornersToAll(corners: NonNullable<Slide['corners']>) {
        setSlides((prev) => prev.map((slideItem) => ({
            ...slideItem,
            corners: cloneCorners(corners),
        })));
    }

    function applyBadgeToAll(badge: ProfileBadge) {
        setSlides((prev) => prev.map((slideItem) => ({
            ...slideItem,
            profileBadge: { ...badge },
        })));
    }

    // ─── Render ───────────────────────────────────────────────────────────────

    return (
        <>
            <Head title={t('slideEditor.pageTitle')} />
            <div
                className="relative flex flex-col overflow-hidden"
                style={{ height: '100vh' }}
                onDragEnter={handleFileDragEnter}
                onDragOver={handleFileDragOver}
                onDragLeave={handleFileDragLeave}
                onDrop={handleFileDrop}
            >

                <EditorToolbar
                    pastLength={past.length}
                    futureLength={future.length}
                    onUndo={undo}
                    onRedo={redo}
                    selectedId={selectedId}
                    onBringToFront={() => selectedId && bringToFront(selectedId)}
                    onBringForward={() => selectedId && bringForward(selectedId)}
                    onSendBackward={() => selectedId && sendBackward(selectedId)}
                    onSendToBack={() => selectedId && sendToBack(selectedId)}
                    onImageUpload={handleImageUpload}
                    onAddGradient={addGradientElement}
                    title={title}
                    onTitleChange={setTitle}
                    saveStatus={saveStatus}
                    onSave={saveProject}
                    templateStatus={templateStatus}
                    onSaveAsTemplate={() => saveAsTemplate()}
                    format={format}
                    onFormatChange={setFormat}
                    onExportPNG={exportPNG}
                    onExportAllZip={exportAllSlidesZip}
                    onExportAllPdf={exportAllSlidesPdf}
                    onExportMetadata={exportMetadata}
                    exportingZip={exportingZip}
                    isStoreFormat={isStore}
                    localeCount={locales.length}
                    activeLocale={activeLocale}
                    onOpenLocalization={() => setLocalePanelOpen(true)}
                    onExportStore={() => setLocalePanelOpen(true)}
                    onCreateVideo={createVideoFromSlides}
                    creatingVideo={creatingVideo}
                    onDownloadMp4={downloadSlidesMp4}
                    mp4Progress={mp4Progress}
                    instagramAccounts={instagramAccounts}
                    igEnabled={igEnabled}
                    igPosting={igPosting}
                    slidesCount={slides.length}
                    publishAt={publishAt}
                    onPublishAtChange={setPublishAt}
                    onPublishToInstagram={publishCarouselToInstagram}
                    facebookAccounts={facebookAccounts ?? []}
                    fbPosting={fbPosting}
                    onPublishToFacebook={publishSlidesToFacebook}
                    tiktokAccounts={tiktokAccounts ?? []}
                    onSendToTikTok={sendCarouselToTikTok}
                />

                <div className="flex flex-1 overflow-hidden">

                    {/* Left: Slide global properties */}
                    <div className="shrink-0 overflow-hidden" style={{ width: LEFT_PANEL_W }}>
                        <SlideGlobalPanel
                            slide={slide}
                            slideIdx={safeIdx}
                            onBackgroundChange={(color) => updateSlide({ background: color })}
                            onAddText={addDefaultTextElement}
                            onSelectElement={(id) => { setTool('select'); setSelectedId(id); setSelectedCornerId(null); }}
                            onDeleteElement={(id) => deleteElement(id)}
                            onCornersChange={(c) => updateSlide({ corners: c })}
                            onApplyCornersToAll={applyCornersToAll}
                            caption={caption}
                            onCaptionChange={setCaption}
                            igEnabled={igEnabled}
                            selectedCornerId={selectedCornerId}
                            onCornerSelect={selectCorner}
                            defaultHandle={instagramAccounts?.[0]?.handle ?? null}
                            onProfileBadgeChange={(badge: ProfileBadge) => updateSlide({ profileBadge: badge })}
                            onApplyBadgeToAll={applyBadgeToAll}
                            onLayoutApply={handleLayoutApply}
                        />
                    </div>

                    {/* Center: Canvas — every slide in a row, all editable */}
                    <CanvasArea
                        slides={displaySlides}
                        currentIdx={safeIdx}
                        slideH={slideH}
                        scale={scale}
                        containerRef={containerRef}
                        stageRef={stageRef}
                        trRef={trRef}
                        tool={tool}
                        onToolChange={setTool}
                        selectedId={selectedId}
                        onSelectElement={(idx, id) => { setCurrentIdx(idx); setSelectedId(id); setSelectedCornerId(null); }}
                        editingId={editingId}
                        showSafeAreaGuide={showSafeAreaGuide}
                        safeAreaBounds={safeAreaBounds}
                        safeAreaPadding={safeAreaPadding}
                        elementsOpen={elementsOpen}
                        onElementsOpenChange={setElementsOpen}
                        onPrevSlide={() => { setCurrentIdx((i) => Math.max(0, i - 1)); setSelectedId(null); setSelectedCornerId(null); }}
                        onNextSlide={() => { setCurrentIdx((i) => Math.min(slides.length - 1, i + 1)); setSelectedId(null); setSelectedCornerId(null); }}
                        onStageClick={handleStageClick}
                        onStageDragStart={handleStageDragStart}
                        onStageDragEnd={handleStageDragEnd}
                        onAddPath={addPathElement}
                        onStartEditing={startEditing}
                        onElementChange={updateElementLocalized}
                        onBadgeMove={(idx, x, y) => {
                            setSlides((prev) => prev.map((s, i) => (
                                i === idx && s.profileBadge ? { ...s, profileBadge: { ...s.profileBadge, x, y } } : s
                            )));
                        }}
                    />

                    {/* Right: Thumbnails + Editing Layer */}
                    <div className="shrink-0 overflow-hidden" style={{ width: RIGHT_PANEL_W }}>
                        <SlideRightPanel
                            slides={displaySlides}
                            currentIdx={safeIdx}
                            format={format}
                            selectedEl={selectedEl}
                            onSelectSlide={(idx) => { setCurrentIdx(idx); setSelectedId(null); }}
                            onAddSlide={addSlide}
                            onDuplicateSlide={duplicateSlide}
                            onDeleteSlide={deleteSlide}
                            onElementChange={(patch) => {
                                if (selectedCornerId) { handleCornerElChange(patch); }
                                else if (selectedId) { updateElementLocalized(selectedId, patch); }
                            }}
                            onElementDelete={() => {
                                if (selectedCornerId) { handleCornerElDelete(); }
                                else if (selectedId) { deleteElement(selectedId); }
                            }}
                        />
                    </div>
                </div>

                <LocalizationPanel
                    open={localePanelOpen}
                    onClose={() => { setLocalePanelOpen(false); setLocalizationError(''); }}
                    slides={slides}
                    format={format}
                    localizations={localizations}
                    locales={locales}
                    activeLocale={activeLocale}
                    translating={translating}
                    error={localizationError}
                    exporting={exportingStore}
                    exportProgress={exportProgress}
                    onAddLocale={addLocale}
                    onRemoveLocale={removeLocale}
                    onActivateLocale={setActiveLocale}
                    onTranslateLocale={(code) => translateLocale(code, slides)}
                    onTranslateAll={() => translateAll(slides)}
                    onEditText={setLocalizedText}
                    onExport={exportStoreZip}
                />

                {/* Drag-and-drop hint while dragging image files over the editor */}
                {fileDragActive && (
                    <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center border-2 border-dashed border-violet-400 bg-violet-500/10">
                        <div className="rounded-xl bg-gray-900/90 px-4 py-2 text-sm font-medium text-white shadow-lg">
                            {t('slideEditor.dragDrop.hint')}
                        </div>
                    </div>
                )}

                {/* Ask how to place multiple dropped images: one per slide, or all on this slide */}
                <Dialog open={!!imageDropPrompt} onOpenChange={(open) => { if (!open) setImageDropPrompt(null); }}>
                    <DialogContent className="sm:max-w-md">
                        <DialogHeader>
                            <DialogTitle>{t('slideEditor.dragDrop.splitTitle')}</DialogTitle>
                            <DialogDescription>
                                {t('slideEditor.dragDrop.splitDescription', { count: imageDropPrompt?.files.length ?? 0 })}
                            </DialogDescription>
                        </DialogHeader>
                        <DialogFooter className="gap-2 sm:gap-2">
                            <Button
                                variant="outline"
                                onClick={() => {
                                    const p = imageDropPrompt;
                                    setImageDropPrompt(null);
                                    if (p) placeImagesOnSlide(p.files, p.idx, p.x, p.y);
                                }}
                            >
                                {t('slideEditor.dragDrop.splitKeep')}
                            </Button>
                            <Button
                                onClick={() => {
                                    const p = imageDropPrompt;
                                    setImageDropPrompt(null);
                                    if (p) void placeImagesAsSlides(p.files);
                                }}
                            >
                                {t('slideEditor.dragDrop.splitEach')}
                            </Button>
                        </DialogFooter>
                    </DialogContent>
                </Dialog>
            </div>

            {/* ── Store screenshot build status ────────────────────────────── */}
            <AnimatePresence>
                {screenshotStatus !== 'idle' && screenshotStatus !== 'error' && (
                    <motion.div
                        initial={{ y: 80, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 80, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                        className="fixed bottom-6 left-1/2 z-50 flex w-80 -translate-x-1/2 items-center gap-2.5 rounded-xl border border-white/10 bg-gray-900/95 px-4 py-3 shadow-xl backdrop-blur-sm"
                    >
                        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-white" />
                        <span className="flex-1 truncate text-sm font-medium text-gray-200">
                            {screenshotStatus === 'writing'
                                ? t('appScreenshots.status.writing')
                                : t('appScreenshots.status.building')}
                        </span>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── AI Generation status bar ─────────────────────────────────── */}
            <AnimatePresence>
                {aiModalOpen && (aiStatus === 'generating' || aiStatus === 'imaging') && (
                    <motion.div
                        initial={{ y: 80, opacity: 0 }}
                        animate={{ y: 0, opacity: 1 }}
                        exit={{ y: 80, opacity: 0 }}
                        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
                        className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 w-80 bg-gray-900/95 border border-white/10 rounded-xl px-4 py-3 shadow-xl backdrop-blur-sm flex flex-col gap-2"
                    >
                        <div className="flex items-center gap-2.5">
                            <Loader2 className="w-3.5 h-3.5 text-violet-400 animate-spin shrink-0" />
                            <span className="text-sm font-medium text-gray-200 truncate flex-1">
                                {aiStatus === 'generating'
                                    ? 'Generating carousel...'
                                    : `Slide ${aiProgress.length} of ${aiSlideCount} — generating images`}
                            </span>
                            {aiStatus === 'imaging' && (
                                <span className="text-xs font-medium text-gray-500 shrink-0">
                                    {Math.round((aiProgress.length / aiSlideCount) * 100)}%
                                </span>
                            )}
                        </div>
                        {aiStatus === 'imaging' && (
                            <>
                                <div className="h-px bg-white/10 rounded-full overflow-hidden">
                                    <motion.div
                                        className="h-full bg-violet-500 rounded-full"
                                        initial={{ width: 0 }}
                                        animate={{ width: `${Math.round((aiProgress.length / aiSlideCount) * 100)}%` }}
                                        transition={{ duration: 0.5, ease: 'easeOut' }}
                                    />
                                </div>
                                <p className="text-xs font-medium text-gray-600">Images appear in the canvas as they're ready</p>
                            </>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>

            {/* ── AI Modal (idle / error) ──────────────────────────────────── */}
            <AnimatePresence>
            {aiModalOpen && (aiStatus === 'idle' || aiStatus === 'error') && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    transition={{ duration: 0.18 }}
                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm"
                >
                    <motion.div
                        initial={{ opacity: 0, scale: 0.93, y: 24 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.93, y: 24 }}
                        transition={{ type: 'spring', stiffness: 340, damping: 28 }}
                        className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4 overflow-hidden">
                        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-violet-50 to-indigo-50">
                            <div className="flex items-center gap-2">
                                <Sparkles className="w-5 h-5 text-violet-600" />
                                <h2 className="text-base font-medium text-gray-800">{t('slideEditor.ai.modalTitle')}</h2>
                            </div>
                            <button onClick={closeAiModal} className="p-1 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-600 transition-colors">
                                <X className="w-4 h-4" />
                            </button>
                        </div>
                        <div className="px-6 py-5 space-y-4">
                            <div>
                                <label className="block text-xs font-medium text-gray-600 mb-1.5">{t('slideEditor.ai.topicLabel')}</label>
                                <textarea
                                    value={aiTopic}
                                    onChange={(e) => setAiTopic(e.target.value)}
                                    placeholder={t('slideEditor.ai.topicPlaceholder')}
                                    rows={3}
                                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400 resize-none"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-gray-600 mb-1.5">{t('slideEditor.ai.visualStyleLabel')}</label>
                                <div className="grid grid-cols-2 gap-1.5 max-h-60 overflow-y-auto pr-0.5">
                                    {SLIDE_TEMPLATES.map((tpl) => (
                                        <button
                                            key={tpl.id}
                                            type="button"
                                            onClick={() => setAiTemplateId(aiTemplateId === tpl.id ? null : tpl.id)}
                                            className={`text-left rounded-xl border-2 p-2 transition-all ${aiTemplateId === tpl.id ? 'border-violet-500 bg-violet-50' : 'border-gray-200 hover:border-gray-300 bg-white'}`}
                                        >
                                            <div className="relative w-full rounded-lg overflow-hidden mb-1.5" style={{ aspectRatio: '1' }}>
                                                <TemplatePreview id={tpl.id} />
                                            </div>
                                            <p className="text-[10px] font-medium text-gray-700 leading-tight">{tpl.name}</p>
                                            {tpl.description && (
                                                <p className="text-[9px] font-medium text-gray-400 mt-0.5 leading-tight line-clamp-2">{tpl.description}</p>
                                            )}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-gray-600 mb-1.5">{t('slideEditor.ai.styleLabel')}</label>
                                <input
                                    value={aiStyle}
                                    onChange={(e) => setAiStyle(e.target.value)}
                                    placeholder={t('slideEditor.ai.stylePlaceholder')}
                                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400"
                                />
                            </div>
                            {aiImageMode !== 'none' && (
                                <div>
                                    <label className="block text-xs font-medium text-gray-600 mb-1.5">{t('slideEditor.ai.imageStyleLabel')}</label>
                                    <input
                                        value={aiImageStyle}
                                        onChange={(e) => setAiImageStyle(e.target.value)}
                                        placeholder={t('slideEditor.ai.imageStylePlaceholder')}
                                        className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-violet-400"
                                    />
                                </div>
                            )}
                            <div>
                                <label className="block text-xs font-medium text-gray-600 mb-1.5">{t('slideEditor.ai.slideCountLabel')}</label>
                                <div className="flex items-center gap-3">
                                    <input
                                        type="range" min={2} max={10} value={aiSlideCount}
                                        onChange={(e) => setAiSlideCount(Number(e.target.value))}
                                        className="flex-1 accent-violet-600"
                                    />
                                    <span className="text-sm font-medium text-violet-700 w-6 text-center">{aiSlideCount}</span>
                                </div>
                            </div>
                            <div className="flex items-center justify-between">
                                <div className="flex items-center gap-1.5">
                                    <Highlighter className="w-3.5 h-3.5 text-gray-500" />
                                    <span className="text-xs font-medium text-gray-600">{t('slideEditor.ai.wordHighlight')}</span>
                                </div>
                                <button type="button" onClick={() => setAiWordHighlight(!aiWordHighlight)}
                                    className={`relative inline-flex h-5 w-9 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ${aiWordHighlight ? 'bg-violet-600' : 'bg-gray-200'}`}>
                                    <span className={`pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ${aiWordHighlight ? 'translate-x-4' : 'translate-x-0'}`} />
                                </button>
                            </div>
                            {aiStatus === 'error' && (
                                <p className="text-xs text-red-500 bg-red-50 rounded-lg px-3 py-2">{aiError}</p>
                            )}
                            <motion.button
                                onClick={() => generateCarousel()}
                                disabled={!aiTopic.trim()}
                                whileHover={{ scale: 1.02 }}
                                whileTap={{ scale: 0.97 }}
                                transition={{ type: 'spring', stiffness: 400, damping: 20 }}
                                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl bg-gradient-to-r from-violet-600 to-indigo-600 text-white text-sm font-medium hover:from-violet-700 hover:to-indigo-700 disabled:opacity-50 disabled:cursor-not-allowed transition-all">
                                <Sparkles className="w-4 h-4" /> {t('slideEditor.ai.generateBtn')}
                            </motion.button>
                        </div>
                    </motion.div>
                </motion.div>
            )}
            </AnimatePresence>
        </>
    );
}
