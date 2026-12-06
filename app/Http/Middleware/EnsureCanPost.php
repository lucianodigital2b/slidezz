<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Gates social-posting routes (see User::canPost). With the `tiktok`
 * argument (EnsureCanPost::class.':tiktok') it checks User::canUseTikTok,
 * which still needs the per-user `can_post` flag; with `instagram-auto-reply`
 * it checks User::canUseInstagramAutoReply. Generating and downloading
 * stay open to everyone.
 */
class EnsureCanPost
{
    public const MESSAGE = 'A postagem automática ainda não está liberada na sua conta. Baixe o carrossel e poste pelo app da rede.';

    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next, ?string $network = null): Response
    {
        $user = $request->user();
        $allowed = match ($network) {
            'tiktok' => $user?->canUseTikTok(),
            'instagram-auto-reply' => $user?->canUseInstagramAutoReply(),
            default => $user?->canPost(),
        };

        if (! $allowed) {
            if ($request->expectsJson()) {
                return response()->json([
                    'error' => 'posting_disabled',
                    'message' => self::MESSAGE,
                ], 403);
            }

            if ($request->isMethod('GET')) {
                return redirect()->route('dashboard')->with('error', self::MESSAGE);
            }

            abort(403, self::MESSAGE);
        }

        return $next($request);
    }
}
