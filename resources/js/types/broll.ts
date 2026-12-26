export interface BrollClipItem {
    id: number;
    name: string;
    url: string;
    thumb: string | null;
    duration: number;
    orientation: string;
    status: 'pending' | 'ready' | 'failed';
    error: string | null;
    folder: string | null;
    description: string | null;
    tags: string[];
    quality: number | null;
    best_start: number;
    used_count: number;
}

export interface BrollSummary {
    total: number;
    ready: number;
    pending: number;
    failed: number;
    bytes: number;
    max_bytes: number;
    max_clips: number;
    folders: Array<{ key: string; count: number }>;
    top_tags: Array<{ tag: string; count: number }>;
}
