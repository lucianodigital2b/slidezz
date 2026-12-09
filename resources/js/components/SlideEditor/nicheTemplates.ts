import type { NicheSkin } from '@/lib/niche-templates';
import { LAYOUT_DEFINITIONS } from './layouts';
import type { SlideTemplate, TemplateScene } from './templates';
import { buildSceneFromLayoutGeneric } from './templates';
import type { TextEl, ShapeEl, PathEl, SlideEl } from './types';
import { uid, SHADOW_DEFAULTS, measuredTextHeight } from './utils';

/** Helper to create a complete TextEl with sane defaults (mirrors templates.tsx). */
function createText(
    overrides: Partial<TextEl> &
        Pick<TextEl, 'text' | 'x' | 'y' | 'width' | 'height'>,
): TextEl {
    return {
        id: uid(),
        type: 'text',
        rotation: 0,
        opacity: 1,
        fontSize: 48,
        fontFamily: 'Inter',
        fill: '#111111',
        fontStyle: '',
        align: 'left',
        verticalAlign: 'top',
        lineHeight: 1.05,
        letterSpacing: 0,
        textDecoration: '',
        stroke: '#000000',
        strokeWidth: 0,
        padding: 0,
        wrap: 'word',
        accentEnabled: false,
        accentColor: '#FFE156',
        accentThickness: 6,
        accentSide: 'left',
        accentGap: 12,
        ...SHADOW_DEFAULTS,
        ...overrides,
    };
}

function createRect(
    overrides: Partial<ShapeEl> &
        Pick<ShapeEl, 'type' | 'x' | 'y' | 'width' | 'height'>,
): ShapeEl {
    return {
        id: uid(),
        rotation: 0,
        opacity: 1,
        fill: '#111111',
        stroke: '#000000',
        strokeWidth: 0,
        cornerRadius: 0,
        borderStyle: 'solid',
        dashEnabled: false,
        ...SHADOW_DEFAULTS,
        ...overrides,
    };
}

function createPath(
    overrides: Partial<PathEl> & Pick<PathEl, 'x' | 'y' | 'width' | 'height'>,
): PathEl {
    return {
        id: uid(),
        type: 'path',
        rotation: 0,
        opacity: 1,
        data: '',
        dataW: 1,
        dataH: 1,
        fill: 'none',
        stroke: '#000000',
        strokeWidth: 0,
        borderStyle: 'solid',
        dashEnabled: false,
        ...SHADOW_DEFAULTS,
        ...overrides,
    };
}

function getContrastText(hexColor: string): string {
    const m = /^#?([0-9a-f]{6})$/i.exec(hexColor);

    if (!m) {
        return '#ffffff';
    }

    const n = parseInt(m[1], 16);
    const r = (n >> 16) & 0xff;
    const g = (n >> 8) & 0xff;
    const b = n & 0xff;
    const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;

    return luminance > 0.6 ? '#000000' : '#ffffff';
}

function pad2(n: number): string {
    return String(n).padStart(2, '0');
}

function counterText(slideIndex: number, totalSlides: number): string {
    return `${pad2(slideIndex + 1)}/${pad2(totalSlides)}`;
}

function findTextElement(
    elements: SlideEl[] | TemplateScene['elements'],
    text: string,
): TextEl | undefined {
    const target = text.trim().toLowerCase();

    if (!target) {
        return undefined;
    }

    return elements.find(
        (el): el is TextEl =>
            el.type === 'text' &&
            (el.text.trim().toLowerCase() === target ||
                el.text.trim().toLowerCase() === target.toUpperCase()),
    );
}

function updateTextFill(
    elements: SlideEl[],
    targetElement: TextEl | undefined,
    newFill: string,
): SlideEl[] {
    if (!targetElement) {
        return elements;
    }

    return elements.map((el) =>
        el === targetElement ? { ...el, fill: newFill } : el,
    );
}

function shiftElementsUp(
    elements: SlideEl[],
    targetElements: (TextEl | undefined)[],
    shift: number,
): SlideEl[] {
    if (shift <= 0) {
        return elements;
    }

    const ids = new Set(targetElements.filter(Boolean).map((el) => el!.id));

    return elements.map((el) =>
        ids.has(el.id)
            ? { ...(el as TextEl), y: (el as TextEl).y - shift }
            : el,
    );
}

function measureTextBottom(el: TextEl): number {
    const padding = el.padding || 0;
    const maxWidth = Math.max(10, el.width - padding * 2);
    const h = measuredTextHeight(
        el.text,
        el.fontFamily,
        el.fontStyle,
        el.fontSize,
        el.lineHeight,
        el.letterSpacing,
        maxWidth,
    );

    return el.y + padding + h + padding;
}

export function buildNicheTemplate(skin: NicheSkin): SlideTemplate {
    const template: SlideTemplate = {
        id: skin.id,
        name: skin.tag.pt,
        background: skin.contentBg,
        backgroundAlt: skin.contentBg,
        textColor: skin.contentText,
        textColorAlt: skin.contentText,
        accentColor: skin.accent,
        font: skin.font,
        bodyFont: skin.bodyFont,
        captionFont: skin.bodyFont,
        fontStyle: skin.fontStyle,
        letterSpacing: skin.letterSpacing,
        align: 'left',
        fonts: Array.from(new Set([skin.font, skin.bodyFont])),
        uppercaseTitle: skin.uppercaseTitle,
        description: `Niche template for ${skin.tag.en}`,
        buildSceneFromLayout(
            content,
            layout,
            slideH,
            slideIndex,
            totalSlides,
            contentBand,
        ) {
            return buildSceneFromLayoutGeneric(
                this as SlideTemplate,
                content,
                layout,
                slideH,
                slideIndex,
                contentBand,
            );
        },
        buildScene(content, slideH) {
            const fallbackContent = {
                eyebrow: '',
                title: content.title,
                subtitle: content.subtitle,
                caption: content.caption,
                description: content.description ?? content.caption,
            };

            return buildSceneFromLayoutGeneric(
                this as SlideTemplate,
                fallbackContent,
                LAYOUT_DEFINITIONS.hook_hero,
                slideH,
                0,
            );
        },
    };

    return template;
}

export function decorateNicheSlide(
    scene: TemplateScene,
    opts: {
        skin: NicheSkin;
        slideIndex: number;
        totalSlides: number;
        slideH: number;
        hasPhoto: boolean;
        title: string;
        description: string;
        lang: 'pt' | 'en';
    },
): TemplateScene {
    const {
        skin,
        slideIndex,
        totalSlides,
        slideH,
        hasPhoto,
        title,
        description,
        lang,
    } = opts;

    let elements: SlideEl[] = [...scene.elements];
    let background = scene.background;

    const isCover = slideIndex === 0;
    const isCta = slideIndex === totalSlides - 1 && totalSlides >= 3;
    const isContent = !isCover && !isCta;

    // Locate original content text elements (they may have been uppercased by the generic builder)
    const titleEl = findTextElement(elements, title);
    const descEl = findTextElement(elements, description);

    // ─── 1. Background and text fills ──────────────────────────────────────
    if (isCover) {
        if (!hasPhoto) {
            background = skin.coverBg;
            elements = updateTextFill(elements, titleEl, '#FFFFFF');
            elements = updateTextFill(elements, descEl, '#FFFFFF');
        }
    } else if (isContent) {
        background = skin.contentBg;
        elements = updateTextFill(elements, titleEl, skin.contentText);
        elements = updateTextFill(elements, descEl, skin.contentText);
    } else if (isCta) {
        background = skin.ctaBg;
        elements = updateTextFill(elements, titleEl, skin.ctaText);
        elements = updateTextFill(elements, descEl, skin.ctaText);
    }

    // ─── 2. Nudge content up if it collides with bottom decorations ────────
    const coverSafeBottom = slideH - 120;
    const ctaButtonTop = slideH - 260;
    const ctaSafeBottom = ctaButtonTop - 40;

    if (isCover && titleEl) {
        const titleBottom = measureTextBottom(titleEl);
        const shift = titleBottom - coverSafeBottom;

        if (shift > 0) {
            elements = shiftElementsUp(elements, [titleEl, descEl], shift);
        }
    } else if (isCta) {
        const titleBottom = titleEl ? measureTextBottom(titleEl) : 0;
        const descBottom = descEl ? measureTextBottom(descEl) : 0;
        const maxBottom = Math.max(titleBottom, descBottom);
        const shift = maxBottom - ctaSafeBottom;

        if (shift > 0) {
            elements = shiftElementsUp(elements, [titleEl, descEl], shift);
        }
    }

    // Re-fetch possibly nudged elements
    const updatedTitleEl = findTextElement(elements, title);

    // ─── 3. Role-specific decorations ──────────────────────────────────────
    const swipeText = lang === 'pt' ? 'ARRASTA →' : 'SWIPE →';

    if (isCover) {
        // Counter top-left
        elements.push(
            createText({
                x: 84,
                y: 96,
                width: 200,
                height: 44,
                text: counterText(slideIndex, totalSlides),
                fontFamily: skin.bodyFont,
                fontSize: 30,
                fontStyle: '600',
                fill: '#ffffff',
                letterSpacing: 2,
                align: 'left',
                verticalAlign: 'top',
            }),
        );

        // Tag pill top-right
        const tagText = skin.tag[lang].toUpperCase();
        // The pill grows with the tag so long niches (EMPREENDEDORISMO) stay on one line.
        const pillW = Math.max(160, Math.round(tagText.length * 26 * 0.72 + 56));
        const pillH = 64;
        const pillX = 1080 - 84 - pillW;
        const pillY = 72;
        const pillTextColor = getContrastText(skin.accent);
        elements.push(
            createRect({
                type: 'rect',
                x: pillX,
                y: pillY,
                width: pillW,
                height: pillH,
                fill: skin.accent,
                cornerRadius: 999,
                strokeWidth: 0,
            }),
        );
        elements.push(
            createText({
                // Konva text doesn't center vertically here: place the line box by hand.
                x: pillX,
                y: pillY + Math.round((pillH - 26) / 2),
                width: pillW,
                height: 26,
                lineHeight: 1,
                wrap: 'none',
                text: tagText,
                fontFamily: skin.bodyFont,
                fontSize: 26,
                fontStyle: '700',
                fill: pillTextColor,
                align: 'center',
                verticalAlign: 'middle',
                letterSpacing: 1.5,
            }),
        );

        // Bottom-right swipe
        elements.push(
            createText({
                x: 1080 - 320,
                y: slideH - 90,
                width: 280,
                height: 60,
                text: swipeText,
                fontFamily: skin.bodyFont,
                fontSize: 28,
                fontStyle: '700',
                fill: '#ffffff',
                align: 'right',
                verticalAlign: 'middle',
                letterSpacing: 2,
            }),
        );

        // Progress dots bottom-center
        const dotSize = 16;
        const dotGap = 12;
        const totalWidth = totalSlides * dotSize + (totalSlides - 1) * dotGap;
        const startX = (1080 - totalWidth) / 2;
        const dotsY = slideH - 70;

        for (let i = 0; i < totalSlides; i++) {
            const dotX = startX + i * (dotSize + dotGap);
            const isCurrent = i === slideIndex;
            elements.push(
                createRect({
                    type: 'circle',
                    x: dotX,
                    y: dotsY,
                    width: dotSize,
                    height: dotSize,
                    fill: isCurrent ? skin.accent : '#ffffff',
                    opacity: isCurrent ? 1 : 0.4,
                    strokeWidth: 0,
                }),
            );
        }
    } else if (isContent) {
        // Tag "NA PRÁTICA" top-left
        elements.push(
            createText({
                x: 96,
                y: 96,
                width: 300,
                height: 36,
                text: lang === 'pt' ? 'NA PRÁTICA' : 'IN PRACTICE',
                fontFamily: skin.bodyFont,
                fontSize: 24,
                fontStyle: '700',
                fill: skin.accent,
                letterSpacing: 3,
                align: 'left',
            }),
        );

        // Accent dash 28px above title
        if (updatedTitleEl) {
            const dashHeight = 8;
            const dashY = updatedTitleEl.y - 28 - dashHeight;
            elements.push(
                createRect({
                    type: 'rect',
                    x: updatedTitleEl.x,
                    y: dashY,
                    width: 72,
                    height: dashHeight,
                    fill: skin.accent,
                    cornerRadius: 4,
                    strokeWidth: 0,
                }),
            );
        }

        // Counter top-right
        elements.push(
            createText({
                x: 1080 - 260,
                y: 96,
                width: 200,
                height: 44,
                text: counterText(slideIndex, totalSlides),
                fontFamily: skin.bodyFont,
                fontSize: 28,
                fontStyle: '600',
                fill: skin.contentText,
                opacity: 0.5,
                align: 'right',
                letterSpacing: 2,
            }),
        );

        // Bottom-right swipe
        elements.push(
            createText({
                x: 1080 - 320,
                y: slideH - 90,
                width: 280,
                height: 60,
                text: swipeText,
                fontFamily: skin.bodyFont,
                fontSize: 28,
                fontStyle: '700',
                fill: skin.contentText,
                opacity: 0.6,
                align: 'right',
            }),
        );
    } else if (isCta) {
        // Outlined button
        const btnY = slideH - 260;
        const btnW = 560;
        const btnH = 104;
        const btnX = (1080 - btnW) / 2;
        elements.push(
            createRect({
                type: 'rect',
                x: btnX,
                y: btnY,
                width: btnW,
                height: btnH,
                fill: 'transparent',
                stroke: skin.ctaText,
                strokeWidth: 4,
                cornerRadius: 999,
            }),
        );

        // Bookmark icon
        const iconW = 36;
        const iconH = 36;
        const btnLabel = lang === 'pt' ? 'SALVAR ESTE POST' : 'SAVE THIS POST';
        // Center icon + label as one group inside the button (label width estimated).
        const labelW = Math.round(btnLabel.length * 32 * 0.66);
        const iconX = btnX + Math.round((btnW - (iconW + 16 + labelW)) / 2);
        const iconY = btnY + (btnH - iconH) / 2;
        elements.push(
            createPath({
                x: iconX,
                y: iconY,
                width: iconW,
                height: iconH,
                data: 'M6 2h12a1 1 0 0 1 1 1v19l-7-4.5L5 22V3a1 1 0 0 1 1-1z',
                dataW: 24,
                dataH: 24,
                fill: 'none',
                stroke: skin.ctaText,
                strokeWidth: 3,
            }),
        );

        // Button text centered
        const textX = iconX + iconW + 16;
        const textW = labelW + 40;
        elements.push(
            createText({
                x: textX,
                y: btnY + Math.round((btnH - 32) / 2),
                width: textW,
                height: 32,
                lineHeight: 1,
                wrap: 'none',
                text: btnLabel,
                fontFamily: skin.bodyFont,
                fontSize: 32,
                fontStyle: '700',
                fill: skin.ctaText,
                align: 'left',
                verticalAlign: 'middle',
                letterSpacing: 2,
            }),
        );

        // Counter top-right
        elements.push(
            createText({
                x: 1080 - 260,
                y: 96,
                width: 200,
                height: 44,
                text: counterText(slideIndex, totalSlides),
                fontFamily: skin.bodyFont,
                fontSize: 28,
                fontStyle: '600',
                fill: skin.ctaText,
                align: 'right',
                letterSpacing: 2,
            }),
        );
    }

    return {
        ...scene,
        background,
        elements,
    };
}
