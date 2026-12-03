<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;
use Laravel\Passport\RefreshToken;
use Laravel\Passport\Token as OAuthToken;
use Laravel\Sanctum\PersonalAccessToken;

class ApiTokensController extends Controller
{
    /**
     * Show the user's personal access tokens (used to connect MCP clients such
     * as Claude Code).
     */
    public function edit(Request $request): Response
    {
        $tokens = $request->user()->tokens()
            ->latest()
            ->get(['id', 'name', 'last_used_at', 'created_at'])
            ->map(fn (PersonalAccessToken $token): array => [
                'id' => $token->id,
                'name' => $token->name,
                'last_used_at' => $token->last_used_at?->diffForHumans(),
                'created_at' => $token->created_at->diffForHumans(),
            ]);

        return Inertia::render('settings/api-tokens', [
            'tokens' => $tokens,
            'connectedApps' => $this->connectedApps($request),
            // The plaintext token is flashed exactly once, right after creation.
            'newToken' => $request->session()->get('newToken'),
            'mcpUrl' => rtrim(config('app.url'), '/').'/mcp',
        ]);
    }

    /**
     * Create a new personal access token and flash its plaintext value once.
     */
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'name' => ['required', 'string', 'max:100'],
        ]);

        $token = $request->user()->createToken($validated['name']);

        return to_route('api-tokens.edit')->with('newToken', $token->plainTextToken);
    }

    /**
     * Revoke one of the user's tokens.
     */
    public function destroy(Request $request, string $token): RedirectResponse
    {
        $request->user()->tokens()->whereKey($token)->delete();

        Inertia::flash('toast', ['type' => 'success', 'message' => __('Token revogado.')]);

        return to_route('api-tokens.edit');
    }

    /**
     * Disconnect an OAuth app (claude.ai, ChatGPT...): revoke every access and
     * refresh token it holds for this user.
     */
    public function disconnect(Request $request, string $client): RedirectResponse
    {
        $tokenIds = OAuthToken::query()
            ->where('user_id', $request->user()->id)
            ->where('client_id', $client)
            ->pluck('id');

        OAuthToken::query()->whereIn('id', $tokenIds)->update(['revoked' => true]);
        RefreshToken::query()->whereIn('access_token_id', $tokenIds)->update(['revoked' => true]);

        Inertia::flash('toast', ['type' => 'success', 'message' => __('App desconectado.')]);

        return to_route('api-tokens.edit');
    }

    /**
     * OAuth apps that currently hold a live token for the user, one row per
     * client (each connector registers its own client at /oauth/register).
     *
     * @return list<array{id: string, name: string, connected_at: string}>
     */
    private function connectedApps(Request $request): array
    {
        return OAuthToken::query()
            ->with('client:id,name,created_at')
            ->where('user_id', $request->user()->id)
            ->where('revoked', false)
            ->whereHas('refreshToken', fn ($query) => $query
                ->where('revoked', false)
                ->where('expires_at', '>', now()))
            ->get()
            ->groupBy('client_id')
            ->map(fn ($tokens, string $clientId): array => [
                'id' => $clientId,
                'name' => $tokens->first()->client?->name ?? 'App',
                'connected_at' => ($tokens->first()->client?->created_at ?? $tokens->min('created_at'))->diffForHumans(),
            ])
            ->values()
            ->all();
    }
}
