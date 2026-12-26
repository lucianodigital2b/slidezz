import { Star } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { BrollClipItem } from '@/types/broll';

/**
 * Resting and hovered pose of each clip, by how many peek out of the folder. They turn
 * around their base, like the stems of a bouquet, so the tops open into an arc.
 */
const POSES: Record<number, string[]> = {
    1: ['-rotate-3 group-hover:-translate-y-[6%] group-hover:rotate-0'],
    2: [
        '-translate-x-[30%] -rotate-10 group-hover:-translate-x-[34%] group-hover:-rotate-14',
        'translate-x-[30%] rotate-10 group-hover:translate-x-[34%] group-hover:rotate-14',
    ],
    3: [
        '-translate-x-[46%] translate-y-[7%] -rotate-18 group-hover:-translate-x-[52%] group-hover:-rotate-23',
        'translate-x-[46%] translate-y-[7%] rotate-18 group-hover:translate-x-[52%] group-hover:rotate-23',
        'group-hover:-translate-y-[7%]',
    ],
};

interface FolderCardProps {
    label: string;
    countLabel: string;
    clips: BrollClipItem[];
    featured?: boolean;
    onOpen: () => void;
}

/** A folder with its clips peeking out behind a frosted front, which takes its color from them. */
export function FolderCard({
    label,
    countLabel,
    clips,
    featured = false,
    onOpen,
}: FolderCardProps) {
    const peeking = clips.slice(0, 3);
    const poses = POSES[peeking.length] ?? [];

    return (
        <button
            type="button"
            onClick={onOpen}
            className="group relative block aspect-[6/5] w-full rounded-3xl text-left outline-none focus-visible:ring-2 focus-visible:ring-[#1A2023] focus-visible:ring-offset-4"
        >
            <svg
                viewBox="0 0 240 200"
                aria-hidden="true"
                className={cn(
                    'absolute inset-0 h-full w-full',
                    featured ? 'text-[#EC8F6A]' : 'text-[#DDBF8A]',
                )}
            >
                <path
                    fill="currentColor"
                    d="M0 50a14 14 0 0 1 14-14h56c7 0 11 2 15 7l6 8c4 5 8 7 15 7h120a14 14 0 0 1 14 14v114a14 14 0 0 1-14 14H14a14 14 0 0 1-14-14Z"
                />
            </svg>

            {peeking.map((clip, index) => (
                <div
                    key={clip.id}
                    className="absolute inset-x-0 top-0 mx-auto w-[32%]"
                >
                    <div
                        className={cn(
                            'aspect-[9/14] origin-bottom overflow-hidden rounded-xl bg-gray-200 shadow-[0_6px_16px_rgba(26,32,35,0.18)] ring-3 ring-white transition-transform duration-300 ease-out motion-reduce:transition-none',
                            poses[index],
                        )}
                    >
                        {clip.thumb && (
                            <img
                                src={clip.thumb}
                                alt=""
                                loading="lazy"
                                className="h-full w-full object-cover"
                            />
                        )}
                    </div>
                </div>
            ))}

            <div
                className={cn(
                    'absolute inset-x-0 bottom-0 flex h-[54%] flex-col justify-end rounded-2xl border border-white/60 p-4 shadow-[0_-4px_16px_rgba(26,32,35,0.07)] backdrop-blur-md',
                    featured ? 'bg-linear-to-b from-[#FBC5AD]/90 to-[#F5A685]/95' : 'bg-linear-to-b from-[#F8E8C9]/90 to-[#EFD6A6]/95',
                )}
            >
                <h3 className="flex items-center gap-1.5 text-[15px] font-semibold text-gray-900">
                    {featured && (
                        <Star
                            aria-hidden="true"
                            className="h-4 w-4 shrink-0 fill-[#E8440A] text-[#E8440A]"
                        />
                    )}
                    <span className="truncate">{label}</span>
                </h3>
                <p className="text-xs text-gray-700">{countLabel}</p>
            </div>
        </button>
    );
}
