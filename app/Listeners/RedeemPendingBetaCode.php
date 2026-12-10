<?php

namespace App\Listeners;

use App\Http\Controllers\BetaCodeController;
use App\Models\User;
use App\Services\Billing\BetaCodeRedeemer;
use Illuminate\Auth\Events\Login;
use Illuminate\Validation\ValidationException;

/**
 * Redeems the code kept in the session by a /beta/{code} link once the guest
 * signs up or logs in (registration logs the user in, so Login covers both).
 */
class RedeemPendingBetaCode
{
    public function __construct(private BetaCodeRedeemer $redeemer) {}

    public function handle(Login $event): void
    {
        $request = request();

        if (! $request->hasSession() || ! $event->user instanceof User) {
            return;
        }

        $code = $request->session()->pull(BetaCodeController::SESSION_KEY);

        if (! is_string($code) || $code === '') {
            return;
        }

        try {
            $this->redeemer->redeem($event->user, $code);
        } catch (ValidationException) {
            // Used up or already redeemed: the user lands on the paywall as usual.
        }
    }
}
