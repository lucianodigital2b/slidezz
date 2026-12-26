<?php

namespace App\Mcp\Tools;

use App\Mcp\Tools\Concerns\ManagesVideos;
use App\Models\VideoProject;
use App\Services\Video\VideoStyles;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Validation\Rule;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;

#[Description('Start editing a raw talking-head recording (up to 10 minutes) with a template. Returns an upload link for the user to send the recording; then Slidezz cuts pauses, writes captions and adds the graphics by itself. Needs a paid Slidezz plan.')]
#[Name('create_video')]
class CreateVideoTool extends Tool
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
            'template' => ['required', 'string', 'max:255'],
            'title' => ['nullable', 'string', 'max:255'],
            'format' => ['nullable', Rule::in(VideoProject::FORMATS)],
            'language' => ['nullable', Rule::in(['pt', 'en'])],
            'use_broll' => ['nullable', 'boolean'],
        ]);

        $styles = app(VideoStyles::class);
        $style = $styles->resolve($validated['template'], $workspace->id);

        if ($style === null) {
            return Response::error('Template not found.');
        }

        $video = VideoProject::create([
            'workspace_id' => $workspace->id,
            'title' => (string) ($validated['title'] ?? ''),
            'format' => $validated['format'] ?? $style['format'] ?? 'stories',
            'timeline' => ['clips' => [], 'audio' => null],
            'status' => 'draft',
            'auto_edit_status' => 'awaiting_upload',
            'auto_edit_language' => $validated['language'] ?? null,
            'auto_edit_caption_style' => $style['caption_style'],
            'template' => $validated['template'],
            'use_broll' => ($validated['use_broll'] ?? false) && $user->canSeeInternalTools(),
        ]);

        return Response::json([
            'video_id' => $video->id,
            'upload_url' => $video->uploadLink(),
            'next_step' => 'Give upload_url to the user (it opens on the phone too, works once and expires in 24 hours). When they say the recording was sent, call get_video.',
        ]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'template' => $schema->string()->description('Template reference from list_video_templates, e.g. backdrop or custom:123.')->required(),
            'title' => $schema->string()->max(255)->description('Optional project title.')->nullable(),
            'format' => $schema->string()->description('stories or post.')->nullable(),
            'language' => $schema->string()->description('pt or en.')->nullable(),
            ...(auth()->user()?->canSeeInternalTools() ? [
                'use_broll' => $schema->boolean()->description('Cut to clips of the user\'s own b-roll library (list_broll) where they match what is said.')->nullable(),
            ] : []),
        ];
    }
}
