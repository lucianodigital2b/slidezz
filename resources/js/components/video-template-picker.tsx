import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { csrfHeaders } from '@/lib/csrf';
import type { StyleId } from '@/remotion/timeline';

export interface TemplateItem {
    ref: string;
    name: string;
    name_en: string;
    style: StyleId;
    accent: string;
    caption_style: 'bold' | 'clean';
    custom: boolean;
}

function TemplateThumbnail({
    style,
    accent,
}: {
    style: StyleId | null;
    accent?: string;
}) {
    if (style === null) {
        return (
            <div className="flex aspect-[9/16] flex-col items-center justify-center rounded-lg border-2 border-dashed border-gray-200 bg-white text-gray-400">
                <span className="text-2xl leading-none">+</span>
            </div>
        );
    }

    if (style === 'backdrop') {
        return (
            <div className="relative aspect-[9/16] overflow-hidden rounded-lg bg-[#16181D]">
                <div className="absolute inset-0 flex items-center justify-center">
                    <span
                        className="text-5xl leading-none font-black tracking-tight uppercase"
                        style={{ color: accent ?? '#C6FF3D' }}
                    >
                        Aa
                    </span>
                </div>
                <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-black/60 to-transparent" />
                <div className="absolute bottom-4 left-1/2 h-10 w-8 -translate-x-1/2 rounded-full bg-black/50" />
            </div>
        );
    }

    if (style === 'cards') {
        return (
            <div className="relative aspect-[9/16] overflow-hidden rounded-lg bg-[#111827]">
                <div
                    className="absolute top-4 right-3 left-3 rounded-xl border border-white/20 bg-white/10 p-2 backdrop-blur"
                    style={{ boxShadow: `0 0 0 1px ${accent ?? '#5B8CFF'}` }}
                >
                    <div className="h-2 w-3/4 rounded bg-white/70" />
                    <div className="mt-1.5 h-1.5 w-1/2 rounded bg-white/40" />
                </div>
                <div className="absolute right-3 bottom-4 left-3 rounded-xl border border-white/20 bg-white/10 p-2 backdrop-blur">
                    <div
                        className="h-2 w-1/2 rounded"
                        style={{ backgroundColor: accent ?? '#5B8CFF' }}
                    />
                    <div className="mt-1.5 h-1.5 w-3/4 rounded bg-white/40" />
                </div>
            </div>
        );
    }

    return (
        <div className="relative aspect-[9/16] overflow-hidden rounded-lg bg-[#F5EBDD]">
            <div className="absolute inset-3 rotate-[-3deg] rounded-lg border border-white bg-[#1A2023] shadow-lg">
                <div className="h-full w-full rounded-lg bg-gradient-to-br from-[#2A3438] to-[#1A2023]" />
            </div>
            <div
                className="absolute top-1/2 left-4 h-4 w-24 -translate-y-1/2 rounded-full"
                style={{ backgroundColor: accent ?? '#E4572E' }}
            />
        </div>
    );
}

interface VideoTemplatePickerProps {
    templates: TemplateItem[];
    selectedRef: string | null;
    onSelect: (ref: string | null) => void;
}

export default function VideoTemplatePicker({
    templates,
    selectedRef,
    onSelect,
}: VideoTemplatePickerProps) {
    const { t, i18n } = useTranslation();
    const [deleted, setDeleted] = useState<string[]>([]);

    async function handleDelete(template: TemplateItem) {
        if (
            !window.confirm(
                t('videoTemplatePicker.confirmDelete', { name: template.name }),
            )
        ) {
            return;
        }

        const response = await fetch(
            `/video-templates/${template.ref.replace('custom:', '')}`,
            {
                method: 'DELETE',
                headers: { ...csrfHeaders(), Accept: 'application/json' },
            },
        );

        if (!response.ok) {
            toast.error(t('videoTemplatePicker.deleteFailed'));

            return;
        }

        setDeleted((current) => [...current, template.ref]);

        if (selectedRef === template.ref) {
            onSelect(null);
        }
    }

    return (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(6rem,1fr))] gap-3">
            <label className="block cursor-pointer">
                <input
                    type="radio"
                    name="video-template-picker"
                    value=""
                    checked={selectedRef === null}
                    onChange={() => onSelect(null)}
                    className="sr-only"
                />
                <div
                    className={`rounded-xl border-2 bg-white ${
                        selectedRef === null
                            ? 'border-[#1A2023]'
                            : 'border-transparent ring-1 ring-gray-200'
                    }`}
                >
                    <TemplateThumbnail style={null} />
                    <span className="block truncate px-2 py-2 text-sm font-medium text-gray-700">
                        {t('videoTemplatePicker.noStyle')}
                    </span>
                </div>
            </label>

            {templates
                .filter((template) => !deleted.includes(template.ref))
                .map((template) => {
                    const name =
                        i18n.language !== 'pt'
                            ? template.name_en
                            : template.name;

                    return (
                        <div key={template.ref} className="relative">
                            <label className="block cursor-pointer">
                                <input
                                    type="radio"
                                    name="video-template-picker"
                                    value={template.ref}
                                    checked={selectedRef === template.ref}
                                    onChange={() => onSelect(template.ref)}
                                    className="sr-only"
                                />
                                <div
                                    className={`rounded-xl border-2 bg-white ${
                                        selectedRef === template.ref
                                            ? 'border-[#1A2023]'
                                            : 'border-transparent ring-1 ring-gray-200'
                                    }`}
                                >
                                    <TemplateThumbnail
                                        style={template.style}
                                        accent={template.accent}
                                    />
                                    <span className="block truncate px-2 py-2 text-sm font-medium text-gray-700">
                                        {name}
                                    </span>
                                </div>
                            </label>
                            {template.custom && (
                                <button
                                    type="button"
                                    onClick={(event) => {
                                        event.stopPropagation();
                                        handleDelete(template);
                                    }}
                                    title={t('videoTemplatePicker.delete')}
                                    className="absolute top-2 right-2 rounded-lg bg-black/60 p-1.5 text-white hover:bg-red-600"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>
                    );
                })}
        </div>
    );
}
