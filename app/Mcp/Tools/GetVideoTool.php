<?php

namespace App\Mcp\Tools;

use App\Mcp\Tools\Concerns\ManagesVideos;
use App\Models\VideoProject;
use App\Services\Video\TimelineRules;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\Storage;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\ResponseFactory;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('Check the status and details of a video project. Read-only. Use after create_video and upload to poll.')]
#[Name('get_video')]
#[IsReadOnly]
class GetVideoTool extends Tool
{
    use ManagesVideos;

    public function handle(Request $request): Response|ResponseFactory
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

            $data = [
                'status' => $video->mcpStatus(),
                'detail' => $video->auto_edit_error ?? $video->render_error ?? $video->auto_edit_status,
                'render_progress' => $video->render_progress,
                'title' => $video->title,
                'template' => $video->template,
                'duration' => TimelineRules::totalDuration($video->timeline),
                'style' => $video->timeline['style'] ?? null,
                'beats' => $video->timeline['beats'] ?? [],
                'broll' => $video->timeline['broll'] ?? [],
                'transcript' => $video->transcript['text'] ?? null,
                'preview_status' => $video->preview_status,
                'preview_urls' => $video->previewUrls(),
                'video_url' => $video->videoUrl(),
                'edit_url' => url('/videos/'.$video->id),
                'next_step' => $this->nextStep($video),
            ];

            if ($video->preview_status !== 'done') {
                return Response::json($data);
            }

            $disk = Storage::disk(config('filesystems.media_disk'));
            $stills = array_filter(array_map(fn (string $path): ?string => $disk->get($path), $video->preview_paths ?? []));

            return Response::make([
                Response::json($data),
                ...array_map(fn (string $still): Response => Response::image($still, 'image/jpeg'), array_values($stills)),
            ]);
        } catch (ModelNotFoundException $e) {
            return Response::error('Not found.');
        }
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'video_id' => $schema->integer()->description('The video project ID returned by create_video.')->min(1)->required(),
        ];
    }

    private function nextStep(VideoProject $video): string
    {
        return match ($video->mcpStatus()) {
            'awaiting_upload' => 'Wait for the user to say the recording was uploaded, then call get_video again.',
            'editing' => 'Editing takes a few minutes, longer when the speaker is cut out of the background. Call get_video again in about a minute.',
            'edited' => $video->preview_status === 'pending'
                ? 'The edit is done and the preview frames are rendering. Call get_video again in about 30 seconds.'
                : 'Show the preview frames and the list of beats to the user. Change what they ask with edit_video, then call render_video once they approve.',
            'rendering' => 'Rendering is in progress. Poll get_video again shortly.',
            'ready' => 'The MP4 is ready. Confirm with the user before create_post with video_url.',
            'failed' => 'The video pipeline failed. Check detail and decide whether to retry or create a new video.',
            default => 'Review the timeline in the web editor.',
        };
    }
}
