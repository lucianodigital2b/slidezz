<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

/**
 * Internal tools (see User::canSeeInternalTools) answer 404 to everyone else,
 * as if the page did not exist.
 */
class EnsureInternalUser
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        abort_unless((bool) $request->user()?->canSeeInternalTools(), 404);

        return $next($request);
    }
}
