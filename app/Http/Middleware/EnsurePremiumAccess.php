<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsurePremiumAccess
{
    /**
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if (
            ! config('services.paywall.hard') ||
            ! $user ||
            $user->hasPremiumAccess() ||
            $user->canSeeInternalTools() ||
            $request->routeIs('dashboard')
        ) {
            return $next($request);
        }

        if ($request->expectsJson() && ! $request->header('X-Inertia')) {
            return response()->json([
                'error' => 'premium_required',
                'message' => 'Assine um plano para continuar.',
            ], 402);
        }

        return redirect()->route('dashboard');
    }
}
