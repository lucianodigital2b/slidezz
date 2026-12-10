<?php

namespace App\Http\Controllers;

use App\Models\BetaCode;
use App\Services\Billing\BetaCodeRedeemer;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class BetaCodeController extends Controller
{
    /** Session key for a code opened from a /beta/{code} link before signup. */
    public const SESSION_KEY = 'beta_code';

    /**
     * Code typed on the paywall (or anywhere else in the app).
     */
    public function redeem(Request $request, BetaCodeRedeemer $redeemer): RedirectResponse
    {
        $validated = $request->validate(['code' => ['required', 'string', 'max:64']]);

        $redeemer->redeem($request->user(), $validated['code']);

        return redirect()->route('dashboard');
    }

    /**
     * Invite link: a logged-in user redeems right away; a guest keeps the code
     * in the session and goes to signup (RedeemPendingBetaCode redeems it on
     * login/registration).
     */
    public function link(Request $request, string $code, BetaCodeRedeemer $redeemer): RedirectResponse
    {
        $code = BetaCode::normalize($code);
        $user = $request->user();

        if (! $user) {
            if (BetaCode::where('code', $code)->first()?->isUsable()) {
                $request->session()->put(self::SESSION_KEY, $code);
            }

            return redirect()->route('register');
        }

        try {
            $redeemer->redeem($user, $code);
        } catch (ValidationException) {
            // Already premium (e.g. used the code before): nothing to show.
            return $user->hasPremiumAccess()
                ? redirect()->route('dashboard')
                : redirect()->route('dashboard', ['beta' => 'invalid']);
        }

        return redirect()->route('dashboard');
    }

    /**
     * Internal admin: list and create codes.
     */
    public function index(): Response
    {
        $codes = BetaCode::with(['users' => fn ($q) => $q->select('users.id', 'users.email')])
            ->latest('id')
            ->limit(300)
            ->get()
            ->map(fn (BetaCode $code) => [
                'id' => $code->id,
                'code' => $code->code,
                'link' => $code->link(),
                'note' => $code->note,
                'days' => $code->days,
                'credits' => $code->credits,
                'max_uses' => $code->max_uses,
                'uses' => $code->uses,
                'expires_at' => $code->expires_at?->toDateString(),
                'disabled' => $code->disabled_at !== null,
                'usable' => $code->isUsable(),
                'redeemed_by' => $code->users->pluck('email')->all(),
                'created_at' => $code->created_at->toDateString(),
            ]);

        return Inertia::render('BetaCodes', ['codes' => $codes]);
    }

    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'count' => ['required', 'integer', 'min:1', 'max:200'],
            'code' => ['nullable', 'string', 'regex:/^[A-Za-z0-9-]{4,32}$/', function ($attribute, $value, $fail) {
                if (filled($value) && BetaCode::where('code', BetaCode::normalize($value))->exists()) {
                    $fail('Esse código já existe.');
                }
            }],
            'note' => ['nullable', 'string', 'max:255'],
            'days' => ['required', 'integer', 'min:1', 'max:3650'],
            'credits' => ['required', 'integer', 'min:0', 'max:10000'],
            'max_uses' => ['nullable', 'integer', 'min:1', 'max:100000'],
            'expires_at' => ['nullable', 'date', 'after:today'],
        ]);

        BetaCode::issue(collect($validated)->except('count')->all(), (int) $validated['count']);

        return redirect()->route('beta-codes.index');
    }

    public function toggle(BetaCode $betaCode): RedirectResponse
    {
        $betaCode->update(['disabled_at' => $betaCode->disabled_at ? null : now()]);

        return redirect()->route('beta-codes.index');
    }
}
