<?php

namespace Tests\Concerns;

use App\Models\User;

/**
 * Puts every user created in the test on INTERNAL_USER_IDS, for tests of
 * internal tools (Analytics, UGC campaigns, store screenshots) that are not
 * about the gate itself. Call grantInternalTools() in setUp().
 */
trait GrantsInternalTools
{
    protected function grantInternalTools(): void
    {
        config(['services.internal.user_ids' => '']);

        User::created(function (User $user): void {
            $ids = (string) config('services.internal.user_ids');
            config(['services.internal.user_ids' => ltrim($ids.','.$user->id, ',')]);
        });
    }
}
