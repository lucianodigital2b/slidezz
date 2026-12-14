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

#[Description('Generate one new 9:16 image with AI and keep it in a draft, for a slide where no Pinterest photo fits. Spends 1 image credit unless the user has their own Gemini key. Returns the asset_id and the image. Pass the draft_id from fetch_tiktok or search_images; without one a new draft is created. Needs a paid Slidezz plan.')]
#[Name('generate_image')]
class GenerateImageTool extends Tool
{
    use UsesAgentDrafts;

    public function handle(Request $request): Response|ResponseFactory
    {
        $user = $this->draftUser($request);

        if ($user instanceof Response) {
            return $user;
        }

        $validated = $request->validate([
            'prompt' => ['required', 'string', 'max:2000'],
            'draft_id' => ['nullable', 'integer'],
        ]);

        $draft = $this->draft($user, $validated['draft_id'] ?? null, 'MCP: '.$validated['prompt']);

        if ($draft instanceof Response) {
            return $draft;
        }

        return $this->runAgentTool($draft, 'generate_image', ['prompt' => $validated['prompt']]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'prompt' => $schema->string()->description('Scene description for the image. No text in the image: the slide text is added by build_slideshow.')->required(),
            'draft_id' => $schema->integer()->description('Draft to keep the image in. Omit to start a new draft.')->nullable(),
        ];
    }
}
