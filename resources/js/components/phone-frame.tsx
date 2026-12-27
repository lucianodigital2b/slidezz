import {
    BatteryFull,
    Bookmark,
    CirclePlay,
    Disc3,
    Ellipsis,
    Heart,
    Home,
    MessageCircle,
    Plus,
    Search,
    Send,
    Signal,
    UserRound,
    Wifi,
} from 'lucide-react';
import type { ReactNode } from 'react';

interface PhoneFrameProps {
    /** App interface drawn over the video, to see what it would cover. */
    ui?: 'none' | 'reels' | 'tiktok';
    handle?: string;
    caption?: string;
    children: ReactNode;
}

const ICON = 'h-[7cqw] w-[7cqw] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]';

function PostCopy({ handle, caption }: Pick<PhoneFrameProps, 'handle' | 'caption'>) {
    return (
        <div className="absolute bottom-[3cqw] left-[4cqw] w-[70cqw] text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.6)]">
            <p className="truncate text-[3.7cqw] font-semibold">{handle}</p>
            <p className="mt-[0.8cqw] truncate text-[3.5cqw]">{caption}</p>
        </div>
    );
}

/** What each app puts over the lower part of the video. */
function AppOverlay({ ui, handle, caption }: Omit<PhoneFrameProps, 'children'>) {
    const tiktok = ui === 'tiktok';

    return (
        <>
            <div className="absolute right-[3cqw] bottom-[5cqw] flex flex-col items-center gap-[5.5cqw] text-white">
                {tiktok && <div className="h-[11cqw] w-[11cqw] rounded-full border-[0.4cqw] border-white bg-gray-400" />}
                <Heart className={ICON} fill={tiktok ? 'currentColor' : 'none'} />
                <MessageCircle className={ICON} fill={tiktok ? 'currentColor' : 'none'} />
                {tiktok && <Bookmark className={ICON} fill="currentColor" />}
                <Send className={ICON} />
                {tiktok ? <Disc3 className="h-[10cqw] w-[10cqw]" /> : <Ellipsis className={ICON} />}
                {!tiktok && <div className="h-[7cqw] w-[7cqw] rounded-[1.6cqw] border-[0.4cqw] border-white bg-gray-400" />}
            </div>
            <PostCopy handle={handle} caption={caption} />
        </>
    );
}

function TabBar({ ui }: { ui: 'reels' | 'tiktok' }) {
    const icon = 'h-[6.6cqw] w-[6.6cqw]';

    return (
        <div className="flex h-[13cqw] items-center justify-around px-[3cqw] text-white">
            <Home className={icon} />
            {ui === 'reels' ? <CirclePlay className={icon} /> : <Search className={icon} />}
            {ui === 'reels' ? <Send className={icon} /> : <Plus className="h-[8cqw] w-[11cqw] rounded-[2cqw] bg-white p-[1cqw] text-black" />}
            {ui === 'reels' ? <Search className={icon} /> : <MessageCircle className={icon} />}
            <UserRound className={icon} />
        </div>
    );
}

/**
 * Frame height for a width of 100: the bezels (5) and the 9:16 video on the 95 left, plus
 * the app's bar (19) when there is one.
 */
const FRAME_HEIGHT = 5 + (95 * 16) / 9;
const TAB_BAR_HEIGHT = 19;

/**
 * An iPhone around a 9:16 video. A real iPhone screen is taller than 9:16, which would leave
 * a black band under the video or crop its sides, so the frame is only as tall as what it
 * shows. Sizes are in container units, so the frame scales as a whole.
 */
export function PhoneFrame({ ui = 'none', handle, caption, children }: PhoneFrameProps) {
    return (
        <div className="relative h-full max-w-full" style={{ aspectRatio: `100 / ${FRAME_HEIGHT + (ui === 'none' ? 0 : TAB_BAR_HEIGHT)}`, containerType: 'size' }}>
            {/* Side buttons */}
            <div aria-hidden className="absolute top-[36cqw] -left-[0.7cqw] h-[7cqw] w-[1.4cqw] rounded-l bg-[#3b3e42]" />
            <div aria-hidden className="absolute top-[50cqw] -left-[0.7cqw] h-[13cqw] w-[1.4cqw] rounded-l bg-[#3b3e42]" />
            <div aria-hidden className="absolute top-[67cqw] -left-[0.7cqw] h-[13cqw] w-[1.4cqw] rounded-l bg-[#3b3e42]" />
            <div aria-hidden className="absolute top-[55cqw] -right-[0.7cqw] h-[21cqw] w-[1.4cqw] rounded-r bg-[#3b3e42]" />

            <div className="absolute inset-0 rounded-[15.5cqw] bg-gradient-to-br from-[#6d7176] via-[#2f3236] to-[#54585d] p-[0.8cqw] shadow-xl">
                <div className="h-full w-full rounded-[14.8cqw] bg-black p-[1.7cqw]">
                    <div className="relative flex h-full w-full flex-col overflow-hidden rounded-[13.2cqw] bg-black">
                        <div className="relative w-full shrink-0" style={{ aspectRatio: '9 / 16' }}>
                            {children}
                            {ui !== 'none' && (
                                <div aria-hidden className="pointer-events-none absolute inset-0">
                                    <AppOverlay ui={ui} handle={handle} caption={caption} />
                                </div>
                            )}
                        </div>

                        {ui !== 'none' && (
                            <div aria-hidden className="pointer-events-none">
                                <TabBar ui={ui} />
                            </div>
                        )}

                        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 text-white">
                            <div className="flex items-center justify-between px-[8cqw] pt-[3.9cqw] drop-shadow-[0_1px_2px_rgba(0,0,0,0.45)]">
                                <span className="text-[4.2cqw] leading-[6cqw] font-semibold">9:41</span>
                                <span className="flex items-center gap-[1cqw]">
                                    <Signal className="h-[4.2cqw] w-[4.2cqw]" />
                                    <Wifi className="h-[4.2cqw] w-[4.2cqw]" />
                                    <BatteryFull className="h-[5.6cqw] w-[5.6cqw]" />
                                </span>
                            </div>
                            <div className="absolute top-[2.7cqw] left-1/2 h-[8.8cqw] w-[30cqw] -translate-x-1/2 rounded-full bg-black" />
                        </div>

                        <div aria-hidden className="pointer-events-none absolute bottom-[1.9cqw] left-1/2 h-[1.2cqw] w-[33cqw] -translate-x-1/2 rounded-full bg-white/90" />
                    </div>
                </div>
            </div>
        </div>
    );
}
