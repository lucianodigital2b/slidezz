<?php

namespace App\Services\Billing;

use App\Models\BetaCode;
use App\Models\User;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class BetaCodeRedeemer
{
    /**
     * Unlock the app for the code's days (from now, or from the current beta
     * expiry if it is later) and add its credits. One redemption per user and
     * code; the row lock keeps max_uses exact under concurrent redemptions.
     *
     * @throws ValidationException with the message under `code`
     */
    public function redeem(User $user, string $input): BetaCode
    {
        $code = BetaCode::normalize($input);
        $en = $user->locale === 'en';

        return DB::transaction(function () use ($user, $code, $en): BetaCode {
            $beta = $code === '' ? null : BetaCode::where('code', $code)->lockForUpdate()->first();

            if (! $beta || ! $beta->isUsable()) {
                throw ValidationException::withMessages([
                    'code' => $en ? 'Invalid, expired or fully used code.' : 'Código inválido, expirado ou esgotado.',
                ]);
            }

            if ($beta->users()->whereKey($user->id)->exists()) {
                throw ValidationException::withMessages([
                    'code' => $en ? 'You have already used this code.' : 'Você já usou este código.',
                ]);
            }

            $beta->users()->attach($user->id);
            $beta->increment('uses');

            $base = $user->hasBetaAccess() ? $user->beta_expires_at : now();
            $user->forceFill(['beta_expires_at' => $base->copy()->addDays($beta->days)])->save();

            if ($beta->credits > 0) {
                $user->addCredits($beta->credits);
            }

            return $beta;
        });
    }
}
