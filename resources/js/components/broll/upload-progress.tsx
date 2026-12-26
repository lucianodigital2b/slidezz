import { useTranslation } from 'react-i18next';
import type { BrollUploadItem } from '@/components/broll/use-broll-upload';

interface UploadProgressProps {
    items: BrollUploadItem[];
    onRetry: () => void;
}

export default function UploadProgress({
    items,
    onRetry,
}: UploadProgressProps) {
    const { t } = useTranslation();
    const done = items.filter((item) => item.status === 'done').length;
    const total = items.length;
    const failed = items.filter((item) => item.status === 'error');
    const percent = total > 0 ? Math.round((done / total) * 100) : 0;

    return (
        <div className="rounded-2xl border border-gray-200 bg-white p-4">
            <div className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium text-gray-700">
                    {t('brollUpload.progress', { done, total })}
                </p>
                <span className="text-xs text-gray-400">{percent}%</span>
            </div>

            <div className="mt-2 h-2 w-full rounded-full bg-gray-100">
                <div
                    className="h-2 rounded-full bg-[#1A2023] transition-all"
                    style={{ width: `${percent}%` }}
                />
            </div>

            {failed.length > 0 && (
                <div className="mt-3">
                    <p className="text-xs font-medium text-gray-500">
                        {t('brollUpload.failedTitle')}
                    </p>

                    <ul className="mt-2 flex flex-col gap-1.5">
                        {failed.map((item) => (
                            <li
                                key={item.id}
                                className="flex items-start justify-between gap-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700"
                            >
                                <span className="min-w-0">
                                    <span className="block truncate font-medium">
                                        {item.name}
                                    </span>
                                    <span className="block">
                                        {item.error}
                                    </span>
                                </span>
                            </li>
                        ))}
                    </ul>

                    <button
                        type="button"
                        onClick={onRetry}
                        className="mt-3 rounded-full border border-gray-200 px-3 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50"
                    >
                        {t('brollUpload.retry')}
                    </button>
                </div>
            )}
        </div>
    );
}
