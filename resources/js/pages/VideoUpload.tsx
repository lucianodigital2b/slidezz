import { Head } from '@inertiajs/react';
import { FileVideo, Loader2, UploadCloud } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { csrfHeaders } from '@/lib/csrf';

interface VideoUploadProps {
    title: string;
    uploadUrl: string;
    alreadyUploaded: boolean;
}

type UploadStatus = 'idle' | 'uploading' | 'success' | 'error';

export default function VideoUpload({ title, uploadUrl, alreadyUploaded }: VideoUploadProps) {
    const { t } = useTranslation();
    const [file, setFile] = useState<File | null>(null);
    const [progress, setProgress] = useState(0);
    const [status, setStatus] = useState<UploadStatus>(
        alreadyUploaded ? 'error' : 'idle',
    );
    const [errorMessage, setErrorMessage] = useState<string>(
        alreadyUploaded ? t('videoUpload.errorAlreadyUploaded') : '',
    );
    const inputRef = useRef<HTMLInputElement>(null);

    function upload(selected: File) {
        setStatus('uploading');
        setProgress(0);

        const form = new FormData();
        form.append('file', selected);

        const xhr = new XMLHttpRequest();
        xhr.open('POST', uploadUrl);
        xhr.setRequestHeader('Accept', 'application/json');

        const csrf = csrfHeaders();
        Object.entries(csrf).forEach(([key, value]) =>
            xhr.setRequestHeader(key, value),
        );

        xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
                setProgress(Math.round((event.loaded / event.total) * 100));
            }
        };

        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                setStatus('success');
                setProgress(100);

                return;
            }

            setStatus('error');

            if (xhr.status === 403) {
                setErrorMessage(t('videoUpload.errorExpired'));

                return;
            }

            if (xhr.status === 409) {
                setErrorMessage(t('videoUpload.errorAlreadyUploaded'));

                return;
            }

            if (xhr.status === 413) {
                setErrorMessage(t('videoUpload.errorTooLarge'));

                return;
            }

            let message = t('videoUpload.errorOther');

            try {
                const data = JSON.parse(xhr.responseText);

                if (data.message) {
                    message = data.message;
                }
            } catch {
                // Keep the generic message.
            }

            setErrorMessage(message);
        };

        xhr.onerror = () => {
            setStatus('error');
            setErrorMessage(t('videoUpload.errorOther'));
        };

        xhr.send(form);
    }

    function handleFileChange(event: React.ChangeEvent<HTMLInputElement>) {
        const selected = event.target.files?.[0];

        if (!selected) {
            return;
        }

        if (selected.size > 500 * 1024 * 1024) {
            setFile(null);
            setStatus('error');
            setErrorMessage(t('videoUpload.errorTooLarge'));

            return;
        }

        setFile(selected);
        setStatus('idle');
        setErrorMessage('');
        upload(selected);
    }

    return (
        <div className="min-h-screen bg-gray-50 px-4 pt-[max(1.25rem,env(safe-area-inset-top))] pb-[max(1.25rem,env(safe-area-inset-bottom))] text-gray-900">
            <Head title={title} />

            <div className="mx-auto flex min-h-[calc(100vh-2.5rem)] w-full max-w-md flex-col">
                <div className="flex flex-1 flex-col items-center justify-center py-8">
                    <h1 className="text-center text-2xl font-semibold">
                        {title}
                    </h1>
                    <p className="mt-2 text-sm text-gray-500">
                        {t('videoUpload.acceptedFormats')}
                    </p>

                    {status === 'success' ? (
                        <div className="mt-8 w-full rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center">
                            <FileVideo className="mx-auto h-10 w-10 text-emerald-600" />
                            <p className="mt-3 text-sm font-medium text-emerald-700">
                                {t('videoUpload.success')}
                            </p>
                        </div>
                    ) : (
                        <>
                            <div className="mt-8 w-full">
                                <input
                                    ref={inputRef}
                                    type="file"
                                    accept="video/mp4,video/quicktime,video/webm"
                                    className="sr-only"
                                    onChange={handleFileChange}
                                    disabled={status === 'uploading'}
                                />
                                <button
                                    type="button"
                                    onClick={() => inputRef.current?.click()}
                                    disabled={status === 'uploading'}
                                    className="flex w-full flex-col items-center gap-3 rounded-2xl border-2 border-dashed border-gray-300 bg-white px-6 py-12 text-center hover:border-gray-400 disabled:opacity-60"
                                >
                                    <UploadCloud className="h-10 w-10 text-gray-400" />
                                    <span className="text-sm font-medium">
                                        {file
                                            ? file.name
                                            : t('videoUpload.chooseFile')}
                                    </span>
                                    {file && (
                                        <span className="text-xs text-gray-400">
                                            {(file.size / 1024 / 1024).toFixed(
                                                1,
                                            )}{' '}
                                            MB
                                        </span>
                                    )}
                                </button>
                            </div>

                            {status === 'uploading' && (
                                <div className="mt-4 w-full">
                                    <div className="h-2 w-full rounded-full bg-gray-100">
                                        <div
                                            className="h-2 rounded-full bg-[#1A2023] transition-all"
                                            style={{ width: `${progress}%` }}
                                        />
                                    </div>
                                    <p className="mt-2 flex items-center justify-center gap-1.5 text-xs text-gray-500">
                                        <Loader2 className="h-3 w-3 animate-spin" />
                                        {t('videoUpload.uploading', {
                                            progress,
                                        })}
                                    </p>
                                </div>
                            )}

                            {status === 'error' && errorMessage && (
                                <div className="mt-4 w-full rounded-xl border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700">
                                    {errorMessage}
                                </div>
                            )}
                        </>
                    )}
                </div>
            </div>
        </div>
    );
}
