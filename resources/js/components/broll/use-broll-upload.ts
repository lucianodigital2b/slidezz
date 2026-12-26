import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { csrfHeaders } from '@/lib/csrf';
import type { BrollClipItem } from '@/types/broll';

export interface BrollUploadItem {
    id: string;
    name: string;
    size: number;
    progress: number;
    status: 'queued' | 'uploading' | 'done' | 'error';
    error?: string;
}

const MAX_UPLOAD_BYTES = 200 * 1024 * 1024;
const MAX_CONCURRENT = 3;

function isVideoFile(file: File): boolean {
    if (file.type.startsWith('video/')) {
        return true;
    }

    return file.type === '' && file.name.toLowerCase().endsWith('.mov');
}

export function useBrollUpload(
    uploadUrl: string,
    onUploaded?: (clip: BrollClipItem) => void,
) {
    const { t } = useTranslation();
    const [items, setItems] = useState<BrollUploadItem[]>([]);
    const itemsRef = useRef<BrollUploadItem[]>([]);
    const filesRef = useRef<Map<string, File>>(new Map());
    const activeCountRef = useRef(0);
    const onUploadedRef = useRef(onUploaded);

    useEffect(() => {
        onUploadedRef.current = onUploaded;
    }, [onUploaded]);

    function updateItems(
        updater: (current: BrollUploadItem[]) => BrollUploadItem[],
    ) {
        const next = updater(itemsRef.current);
        itemsRef.current = next;
        setItems(next);
    }

    function pump() {
        while (activeCountRef.current < MAX_CONCURRENT) {
            const next = itemsRef.current.find(
                (item) => item.status === 'queued',
            );

            if (!next) {
                break;
            }

            activeCountRef.current += 1;
            void sendItem(next.id);
        }
    }

    function sendItem(id: string) {
        const file = filesRef.current.get(id);
        const item = itemsRef.current.find((candidate) => candidate.id === id);

        if (!file || !item) {
            activeCountRef.current -= 1;
            updateItems((current) =>
                current.map((candidate) =>
                    candidate.id === id
                        ? {
                              ...candidate,
                              status: 'error',
                              error: t('brollUpload.errorOther'),
                          }
                        : candidate,
                ),
            );
            pump();

            return;
        }

        const xhr = new XMLHttpRequest();
        xhr.open('POST', uploadUrl);
        xhr.setRequestHeader('Accept', 'application/json');

        Object.entries(csrfHeaders()).forEach(([key, value]) =>
            xhr.setRequestHeader(key, value),
        );

        xhr.upload.onprogress = (event) => {
            if (!event.lengthComputable) {
                return;
            }

            const progress = Math.round(
                (event.loaded / event.total) * 100,
            );

            updateItems((current) =>
                current.map((candidate) =>
                    candidate.id === id
                        ? { ...candidate, progress }
                        : candidate,
                ),
            );
        };

        xhr.onload = () => {
            activeCountRef.current -= 1;

            let serverMessage: string | undefined;

            try {
                const data = JSON.parse(xhr.responseText);
                serverMessage = data?.message;
            } catch {
                serverMessage = undefined;
            }

            if (xhr.status >= 200 && xhr.status < 300) {
                let uploadedItem: BrollClipItem | undefined;

                try {
                    uploadedItem = JSON.parse(xhr.responseText);
                } catch {
                    uploadedItem = undefined;
                }

                updateItems((current) =>
                    current.map((candidate) =>
                        candidate.id === id
                            ? {
                                  ...candidate,
                                  status: 'done',
                                  progress: 100,
                                  error: undefined,
                              }
                            : candidate,
                    ),
                );

                if (uploadedItem) {
                    onUploadedRef.current?.(uploadedItem);
                }
            } else {
                const fallback =
                    xhr.status === 419
                        ? t('brollUpload.errorExpired')
                        : xhr.status === 403
                          ? t('brollUpload.errorForbidden')
                          : xhr.status === 413
                            ? t('brollUpload.errorTooLarge')
                            : xhr.status === 422
                              ? t('brollUpload.errorLimit')
                              : t('brollUpload.errorOther');

                updateItems((current) =>
                    current.map((candidate) =>
                        candidate.id === id
                            ? {
                                  ...candidate,
                                  status: 'error',
                                  error:
                                      xhr.status === 422
                                          ? serverMessage || fallback
                                          : fallback,
                              }
                            : candidate,
                    ),
                );
            }

            pump();
        };

        xhr.onerror = () => {
            activeCountRef.current -= 1;

            updateItems((current) =>
                current.map((candidate) =>
                    candidate.id === id
                        ? {
                              ...candidate,
                              status: 'error',
                              error: t('brollUpload.errorOther'),
                          }
                        : candidate,
                ),
            );

            pump();
        };

        const form = new FormData();
        form.append('file', file);
        xhr.send(form);
    }

    function add(files: FileList | File[]) {
        const list = Array.from(files ?? []);

        const nextItems: BrollUploadItem[] = list.map((file) => {
            const id = crypto.randomUUID();

            if (file.size > MAX_UPLOAD_BYTES) {
                return {
                    id,
                    name: file.name,
                    size: file.size,
                    progress: 0,
                    status: 'error',
                    error: t('brollUpload.errorTooLarge'),
                };
            }

            if (!isVideoFile(file)) {
                return {
                    id,
                    name: file.name,
                    size: file.size,
                    progress: 0,
                    status: 'error',
                    error: t('brollUpload.errorNotVideo'),
                };
            }

            filesRef.current.set(id, file);

            return {
                id,
                name: file.name,
                size: file.size,
                progress: 0,
                status: 'queued',
            };
        });

        updateItems((current) => [...current, ...nextItems]);
        pump();
    }

    function retryFailed() {
        updateItems((current) =>
            current.map((item) =>
                item.status === 'error'
                    ? {
                          ...item,
                          status: 'queued',
                          progress: 0,
                          error: undefined,
                      }
                    : item,
            ),
        );
        pump();
    }

    useEffect(() => {
        const uploading = items.some(
            (item) =>
                item.status === 'uploading' || item.status === 'queued',
        );

        if (!uploading) {
            return;
        }

        const handler = (event: BeforeUnloadEvent) => {
            event.preventDefault();
            event.returnValue = '';

            return '';
        };

        window.addEventListener('beforeunload', handler);

        return () => window.removeEventListener('beforeunload', handler);
    }, [items]);

    const totals = {
        done: items.filter((item) => item.status === 'done').length,
        total: items.length,
        failed: items.filter((item) => item.status === 'error').length,
    };

    return { items, add, retryFailed, totals };
}
