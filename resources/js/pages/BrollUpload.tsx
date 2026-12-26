import { Head } from '@inertiajs/react';
import { FileVideo, UploadCloud } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import UploadProgress from '@/components/broll/upload-progress';
import { useBrollUpload } from '@/components/broll/use-broll-upload';

interface BrollUploadProps {
    uploadUrl: string;
}

export default function BrollUpload({ uploadUrl }: BrollUploadProps) {
    const { t } = useTranslation();
    const inputRef = useRef<HTMLInputElement>(null);
    const { items, add, retryFailed, totals } = useBrollUpload(uploadUrl);
    const [started, setStarted] = useState(false);
    const success =
        items.length > 0 &&
        totals.total > 0 &&
        totals.done === totals.total &&
        totals.failed === 0;

    function handleFileChange(
        event: React.ChangeEvent<HTMLInputElement>,
    ) {
        if (event.target.files && event.target.files.length > 0) {
            add(event.target.files);
            setStarted(true);
            event.target.value = '';
        }
    }

    return (
        <div className="min-h-screen bg-gray-50 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-gray-900">
            <Head title={t('brollUpload.title')} />

            <div className="mx-auto flex min-h-[calc(100vh-2.5rem)] w-full max-w-md flex-col">
                <div className="flex flex-1 flex-col items-center justify-center py-8">
                    <h1 className="text-center text-2xl font-semibold">
                        {t('brollUpload.title')}
                    </h1>
                    <p className="mt-2 text-sm text-gray-500">
                        {t('brollUpload.acceptedFormats')}
                    </p>

                    {/* Outside the branches: "send more" opens it from the success screen too. */}
                    <input
                        ref={inputRef}
                        type="file"
                        accept="video/mp4,video/quicktime,video/webm,.mov"
                        multiple
                        className="sr-only"
                        onChange={handleFileChange}
                    />

                    {success ? (
                        <div className="mt-8 w-full rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                            <FileVideo className="mx-auto h-10 w-10 text-emerald-600" />
                            <p className="mt-3 text-sm font-medium text-emerald-700">
                                {t('brollUpload.success', {
                                    count: totals.done,
                                })}
                            </p>

                            <button
                                type="button"
                                onClick={() => {
                                    setStarted(false);
                                    inputRef.current?.click();
                                }}
                                className="mt-4 rounded-full bg-[#1A2023] px-4 py-2 text-sm font-medium text-white hover:bg-[#2A3438]"
                            >
                                {t('brollUpload.sendMore')}
                            </button>
                        </div>
                    ) : (
                        <>
                            <div className="mt-8 w-full">
                                <button
                                    type="button"
                                    onClick={() =>
                                        inputRef.current?.click()
                                    }
                                    className="flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-gray-300 bg-white px-6 py-12 text-center hover:border-gray-400"
                                >
                                    <UploadCloud className="h-10 w-10 text-gray-400" />
                                    <span className="text-sm font-medium">
                                        {started
                                            ? t(
                                                  'brollUpload.chooseMore',
                                              )
                                            : t(
                                                  'brollUpload.chooseFiles',
                                              )}
                                    </span>
                                    <span className="text-xs text-gray-400">
                                        {t('brollUpload.dropHint')}
                                    </span>
                                </button>
                            </div>

                            {items.length > 0 && (
                                <div className="mt-4 w-full">
                                    <UploadProgress
                                        items={items}
                                        onRetry={retryFailed}
                                    />
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
