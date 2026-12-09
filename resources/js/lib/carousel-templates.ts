import { NICHE_TEMPLATE_IDS } from './niche-templates';

/** The hand-built classic templates (labels live in createCarousel.templates.<id>). */
export const CLASSIC_TEMPLATE_IDS = [
    'editorial-press',
    'noir-manifesto',
    'dark-cards',
    'pop-magazine',
    'twitter-x',
    'acid-brutalist',
    'documentary',
    'ticket',
] as const;

/** Carousel templates offered by the AI wizard: the classics, then the niche skins. */
export const TEMPLATE_IDS: readonly string[] = [...CLASSIC_TEMPLATE_IDS, ...NICHE_TEMPLATE_IDS];

export type TemplateId = string;

/** Template pre-selected when the workspace has no saved choice. */
export const DEFAULT_TEMPLATE_ID: TemplateId = 'editorial-press';

export function isTemplateId(value: unknown): value is TemplateId {
    return typeof value === 'string' && (TEMPLATE_IDS as readonly string[]).includes(value);
}
