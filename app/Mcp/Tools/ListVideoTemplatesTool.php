<?php

namespace App\Mcp\Tools;

use App\Mcp\Tools\Concerns\ManagesVideos;
use App\Services\Video\VideoStyles;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('List all video templates available to the workspace. Read-only.')]
#[Name('list_video_templates')]
#[IsReadOnly]
class ListVideoTemplatesTool extends Tool
{
    use ManagesVideos;

    public function handle(Request $request): Response
    {
        $user = $request->user();

        if (($error = $this->rejectUnlessPremium($user)) !== null) {
            return $error;
        }

        $workspace = $this->workspaceFor($user);

        if ($workspace === null) {
            return Response::error('Workspace not found.');
        }

        return Response::json([
            'templates' => app(VideoStyles::class)->all($workspace->id),
        ]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [];
    }
}
