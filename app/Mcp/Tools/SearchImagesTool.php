<?php

namespace App\Mcp\Tools;

use App\Mcp\Tools\Concerns\UsesAgentDrafts;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\ResponseFactory;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;

#[Description('Search Pinterest for vertical photos for a carousel and keep them in a draft. Returns asset_ids and the photos so you can pick one per slide for build_slideshow. Pass the draft_id from fetch_tiktok; without one a new draft is created (use it to make a carousel from any link or idea). Search in English for better photos. Needs a paid Slidezz plan.')]
#[Name('search_images')]
class SearchImagesTool extends Tool
{
    use UsesAgentDrafts;

    public function handle(Request $request): Response|ResponseFactory
    {
        $user = $this->draftUser($request);

        if ($user instanceof Response) {
            return $user;
        }

        $validated = $request->validate([
            'query' => ['required', 'string', 'max:200'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:8'],
            'draft_id' => ['nullable', 'integer'],
        ]);

        $draft = $this->draft($user, $validated['draft_id'] ?? null, 'MCP: '.$validated['query']);

        if ($draft instanceof Response) {
            return $draft;
        }

        return $this->runAgentTool($draft, 'search_images', [
            'query' => $validated['query'],
            'limit' => $validated['limit'] ?? 4,
        ]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'query' => $schema->string()->description('What the photos should show, e.g. "woman with long curly hair aesthetic".')->required(),
            'limit' => $schema->integer()->description('How many photos (1-8). Defaults to 4.')->min(1)->max(8)->nullable(),
            'draft_id' => $schema->integer()->description('Draft from fetch_tiktok or an earlier search_images call. Omit to start a new draft.')->nullable(),
        ];
    }
}
