<?php

namespace App\Mcp\Tools\Concerns;

use App\Models\AgentConversation;
use App\Models\User;
use App\Models\Workspace;
use App\Services\Agent\AgentToolbox;
use InvalidArgumentException;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\ResponseFactory;
use RuntimeException;

/**
 * MCP access to the /agent design tools. A "draft" is an AgentConversation with no
 * messages: it only holds the assets and the slideshow, so it stays out of the /agent list.
 */
trait UsesAgentDrafts
{
    /**
     * The authenticated user with a paid plan, or an error response.
     */
    protected function draftUser(Request $request): User|Response
    {
        $user = $request->user();

        if (! $user) {
            return Response::error('Unauthenticated. Provide a valid Slidezz personal access token as a Bearer token.');
        }

        if (! $user->hasPremiumAccess()) {
            return Response::error('Creating carousels needs a paid Slidezz plan. Upgrade at '.route('billing.edit'));
        }

        return $user;
    }

    /**
     * The draft with this id, or a new one when no id is given.
     */
    protected function draft(User $user, ?int $draftId, string $title): AgentConversation|Response
    {
        if ($draftId) {
            $draft = AgentConversation::where('user_id', $user->id)->find($draftId);

            return $draft ?? Response::error('Draft not found.');
        }

        $workspace = Workspace::where('owner_id', $user->id)->first();

        if (! $workspace) {
            return Response::error('No workspace found for this account.');
        }

        return AgentConversation::create([
            'user_id' => $user->id,
            'workspace_id' => $workspace->id,
            'title' => mb_substr($title, 0, 120),
            'status' => 'idle',
        ]);
    }

    /**
     * Run an agent tool and turn its content blocks into MCP responses.
     *
     * @param  array<string, mixed>  $input
     * @param  array<string, mixed>  $summary  Sent first, as JSON, merged with the draft id.
     */
    protected function runAgentTool(AgentConversation $draft, string $tool, array $input, array $summary = []): ResponseFactory|Response
    {
        try {
            $blocks = app(AgentToolbox::class)->execute($draft, $tool, $input);
        } catch (InvalidArgumentException|RuntimeException $e) {
            return Response::error($e->getMessage());
        }

        $draft->touch();

        return Response::make([
            Response::json(['draft_id' => $draft->id, ...$summary]),
            ...$this->blocksToResponses($blocks),
        ]);
    }

    /**
     * @param  list<array<string, mixed>>  $blocks
     * @return list<Response>
     */
    protected function blocksToResponses(array $blocks): array
    {
        $responses = [];

        foreach ($blocks as $block) {
            if (($block['type'] ?? null) === 'image') {
                $data = base64_decode((string) ($block['source']['data'] ?? ''), true);

                if ($data !== false && $data !== '') {
                    $responses[] = Response::image($data, (string) ($block['source']['media_type'] ?? 'image/jpeg'));
                }
            } elseif (($block['type'] ?? null) === 'text') {
                $responses[] = Response::text((string) $block['text']);
            }
        }

        return $responses;
    }
}
