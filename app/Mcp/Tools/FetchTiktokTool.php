<?php

namespace App\Mcp\Tools;

use App\Mcp\Tools\Concerns\UsesAgentDrafts;
use App\Services\Agent\AgentToolbox;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use InvalidArgumentException;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\ResponseFactory;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;
use RuntimeException;

#[Description('Read a TikTok post from its link (photo carousel or video) to recreate it. Returns a draft_id, the caption, author, views and likes, and the images of each slide (6 frames for a video) so you can read the text on them. Then recreate it: search_images or generate_image for NEW photos (the original photos cannot be reused), build_slideshow with your rewritten text, and create_post to publish. Only tiktok.com links; for any other web page, read it yourself and start at search_images without a draft_id. Needs a paid Slidezz plan.')]
#[Name('fetch_tiktok')]
class FetchTiktokTool extends Tool
{
    use UsesAgentDrafts;

    public function handle(Request $request): Response|ResponseFactory
    {
        $user = $this->draftUser($request);

        if ($user instanceof Response) {
            return $user;
        }

        $validated = $request->validate([
            'url' => ['required', 'string', 'url', 'max:500'],
        ]);

        $draft = $this->draft($user, null, 'MCP: '.$validated['url']);

        if ($draft instanceof Response) {
            return $draft;
        }

        $toolbox = app(AgentToolbox::class);

        try {
            $blocks = $toolbox->execute($draft, 'fetch_tiktok', ['url' => $validated['url']]);
            $post = json_decode((string) ($blocks[0]['text'] ?? ''), true) ?: [];
            $assetIds = array_slice((array) ($post['asset_ids'] ?? []), 0, 12);
            $images = $assetIds === [] ? [] : $toolbox->execute($draft, 'view_assets', ['asset_ids' => $assetIds]);
        } catch (InvalidArgumentException|RuntimeException $e) {
            $draft->delete();

            return Response::error($e->getMessage());
        }

        return Response::make([
            Response::json([
                'draft_id' => $draft->id,
                'type' => $post['type'] ?? null,
                'caption' => $post['caption'] ?? '',
                'author' => $post['author'] ?? '',
                'music_title' => $post['music_title'] ?? '',
                'views' => $post['play_count'] ?? 0,
                'likes' => $post['digg_count'] ?? 0,
                'slide_count' => count($assetIds),
                'next_step' => 'Read the text on each image below, then call search_images (or generate_image) with this draft_id for new photos, and build_slideshow with the rewritten text.',
            ]),
            ...$this->blocksToResponses($images),
        ]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'url' => $schema->string()->description('TikTok post URL, e.g. https://www.tiktok.com/@user/photo/123 or a vm.tiktok.com short link.')->required(),
        ];
    }
}
