<?php

namespace App\Mcp\Tools;

use App\Jobs\RenderVideo;
use App\Mcp\Tools\Concerns\ManagesVideos;
use App\Models\VideoProject;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;

#[Description('Queue the MP4 render for a video project. Confirm with the user before rendering.')]
#[Name('render_video')]
class RenderVideoTool extends Tool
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

        $validated = $request->validate([
            'video_id' => ['required', 'integer'],
        ]);

        try {
            $video = VideoProject::where('workspace_id', $workspace->id)
                ->findOrFail($validated['video_id']);

            if ($video->isAutoEditing() || $video->isRendering()) {
                return Response::error('Not allowed while editing or rendering.');
            }

            if (empty($video->timeline['clips'])) {
                return Response::error('Timeline needs at least one clip before rendering.');
            }

            $video->update([
                'status' => 'rendering',
                'render_progress' => 0,
                'render_error' => null,
            ]);

            RenderVideo::dispatch($video);

            return Response::json([
                'video_id' => $video->id,
                'status' => 'rendering',
                'next_step' => 'Rendering started. Poll get_video until status is ready, then use create_post with video_url only after the user confirms.',
            ]);
        } catch (ModelNotFoundException $e) {
            return Response::error('Not found.');
        }
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'video_id' => $schema->integer()->min(1)->required(),
        ];
    }
}
