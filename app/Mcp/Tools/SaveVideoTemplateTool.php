<?php

namespace App\Mcp\Tools;

use App\Mcp\Tools\Concerns\ManagesVideos;
use App\Models\VideoProject;
use App\Services\Video\VideoStyles;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;

#[Description('Save an edited video timeline as a custom video template.')]
#[Name('save_video_template')]
class SaveVideoTemplateTool extends Tool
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
            'name' => ['required', 'string', 'max:255'],
        ]);

        try {
            $video = VideoProject::where('workspace_id', $workspace->id)
                ->findOrFail($validated['video_id']);

            $template = app(VideoStyles::class)->saveFrom($video, $validated['name']);

            if ($template === null) {
                return Response::error('This video has no style yet, so there is nothing to save.');
            }

            return Response::json(['template' => $template, 'next_step' => 'Use template.ref in create_video for the next recordings.']);
        } catch (ModelNotFoundException $e) {
            return Response::error('Not found.');
        }
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'video_id' => $schema->integer()->min(1)->required(),
            'name' => $schema->string()->max(255)->required(),
        ];
    }
}
