<?php

namespace App\Mcp\Tools\Concerns;

use App\Models\User;
use App\Models\Workspace;
use Laravel\Mcp\Response;

trait ManagesVideos
{
    protected function rejectUnlessPremium(?User $user): ?Response
    {
        if (! $user) {
            return Response::error('Unauthenticated. Provide a valid Slidezz personal access token as a Bearer token.');
        }

        if (! $user->hasPremiumAccess()) {
            return Response::error('Editing videos needs a paid Slidezz plan. Upgrade at '.route('billing.edit'));
        }

        return null;
    }

    protected function workspaceFor(User $user): ?Workspace
    {
        return Workspace::where('owner_id', $user->id)->first();
    }
}
