<?php

namespace App\Mcp\Tools;

use App\Exceptions\BrollException;
use App\Jobs\RenderVideoPreviews;
use App\Mcp\Tools\Concerns\ManagesVideos;
use App\Models\VideoProject;
use App\Services\Broll\BrollPlanner;
use App\Services\Video\TimelineRules;
use App\Services\Video\VideoStyles;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Validation\Rule;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;

#[Description('Edit an existing video project: style, accent, captions, title, and beats. Full replacement beats are validated against the timeline.')]
#[Name('edit_video')]
class EditVideoTool extends Tool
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
            'title' => ['nullable', 'string', 'max:255'],
            'accent' => ['nullable', 'string', 'max:7', 'regex:/^#[0-9A-Fa-f]{6}$/'],
            'style' => ['nullable', Rule::in(VideoStyles::STYLE_IDS)],
            'caption_style' => ['nullable', Rule::in(['bold', 'clean'])],
            'caption_position' => ['nullable', Rule::in(VideoProject::TEXT_POSITIONS)],
            'captions_enabled' => ['nullable', 'boolean'],
            'beats' => ['nullable', 'array', 'max:60'],
            'beats.*.id' => ['nullable', 'string', 'max:64'],
            'beats.*.type' => ['required', Rule::in(['word', 'card', 'number', 'checklist', 'mark'])],
            'beats.*.start' => ['required', 'numeric', 'min:0'],
            'beats.*.end' => ['required', 'numeric', 'gt:beats.*.start'],
            'beats.*.text' => ['required', 'string', 'max:80'],
            'beats.*.value' => ['nullable', 'string', 'max:40'],
            'beats.*.items' => ['nullable', 'array', 'min:2', 'max:4'],
            'beats.*.items.*' => ['required', 'string', 'max:40'],
            'remove_beat_ids' => ['nullable', 'array'],
            'remove_beat_ids.*' => ['required', 'string', 'max:64'],
            'suggest_broll' => ['nullable', 'boolean'],
            'broll' => ['nullable', 'array', 'max:40'],
            'broll.*.clip_id' => ['required', 'integer'],
            'broll.*.start' => ['required', 'numeric', 'min:0'],
            'broll.*.end' => ['required', 'numeric', 'gt:broll.*.start'],
        ]);
        $validated = array_filter($validated, fn (mixed $value): bool => $value !== null);

        try {
            $video = VideoProject::where('workspace_id', $workspace->id)
                ->findOrFail($validated['video_id']);

            if ($video->isAutoEditing() || $video->isRendering()) {
                return Response::error('Not allowed while editing or rendering.');
            }

            $timeline = $video->timeline;

            if (empty($timeline['clips'])) {
                return Response::error('This video has no recording yet.');
            }

            if (array_key_exists('title', $validated)) {
                $video->title = (string) $validated['title'];
            }

            if (array_key_exists('style', $validated)) {
                $timeline['style'] = [
                    'id' => $validated['style'],
                    'accent' => $validated['accent'] ?? app(VideoStyles::class)->resolve($validated['style'], $workspace->id)['accent'],
                ];
            }

            if (array_key_exists('accent', $validated)) {
                if (! isset($timeline['style'])) {
                    return Response::error('Timeline has no style.');
                }

                $timeline['style']['accent'] = $validated['accent'];
            }

            $timeline['captions'] ??= ['enabled' => true, 'style' => 'bold', 'position' => 'bottom', 'items' => []];

            if (array_key_exists('caption_style', $validated)) {
                $timeline['captions']['style'] = $validated['caption_style'];
            }

            if (array_key_exists('caption_position', $validated)) {
                $timeline['captions']['position'] = $validated['caption_position'];
            }

            if (array_key_exists('captions_enabled', $validated)) {
                $timeline['captions']['enabled'] = (bool) $validated['captions_enabled'];
            }

            if (array_key_exists('beats', $validated)) {
                $timeline['beats'] = $validated['beats'];
            }

            if (array_key_exists('remove_beat_ids', $validated) && isset($timeline['beats'])) {
                $remove = $validated['remove_beat_ids'];
                $timeline['beats'] = array_values(array_filter(
                    $timeline['beats'],
                    fn (array $beat): bool => ! in_array($beat['id'], $remove, true),
                ));
            }

            if (isset($timeline['beats'])) {
                $problem = TimelineRules::beatsProblem($timeline['beats'], TimelineRules::totalDuration($timeline));

                if ($problem !== null) {
                    return Response::error($problem);
                }
            }

            if ($user->canSeeInternalTools()) {
                if ($validated['suggest_broll'] ?? false) {
                    $timeline['broll'] = app(BrollPlanner::class)->plan($workspace->id, $timeline, TimelineRules::totalDuration($timeline));
                } elseif (array_key_exists('broll', $validated)) {
                    $timeline['broll'] = BrollPlanner::fromAgent($workspace->id, $validated['broll']);
                    $problem = TimelineRules::brollProblem($timeline['broll'], TimelineRules::totalDuration($timeline));

                    if ($problem !== null) {
                        return Response::error($problem);
                    }
                }
            }

            $video->update([
                'title' => $video->title,
                'timeline' => TimelineRules::normalizeTimeline($timeline),
                'preview_status' => isset($timeline['style']) ? 'pending' : $video->preview_status,
                // The MP4 rendered before this edit is out of date.
                'status' => 'draft',
                'render_error' => null,
            ]);

            if (isset($timeline['style'])) {
                RenderVideoPreviews::dispatch($video);
            }

            $nextStep = isset($timeline['style'])
                ? 'Timeline updated. Previews are rendering; poll get_video for preview_urls. Note: a backdrop style only puts the word behind the speaker when the video was created with a backdrop template; otherwise the word goes over the video.'
                : 'Timeline updated.';

            return Response::json([
                'video_id' => $video->id,
                'style' => $timeline['style'] ?? null,
                'beats' => $timeline['beats'] ?? [],
                'broll' => $timeline['broll'] ?? [],
                'preview_status' => $video->preview_status,
                'next_step' => $nextStep,
            ]);
        } catch (BrollException $e) {
            return Response::error($e->getMessage());
        } catch (ModelNotFoundException $e) {
            return Response::error('Not found.');
        }
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'video_id' => $schema->integer()->min(1)->required(),
            'title' => $schema->string()->max(255)->nullable(),
            'accent' => $schema->string()->max(7)->description('#RRGGBB')->nullable(),
            'style' => $schema->string()->description('backdrop, cards or paper.')->nullable(),
            'caption_style' => $schema->string()->description('bold or clean.')->nullable(),
            'caption_position' => $schema->string()->description('top, center or bottom.')->nullable(),
            'captions_enabled' => $schema->boolean()->nullable(),
            'beats' => $schema->array()->items($schema->object([
                'id' => $schema->string()->description('Keep the id of an existing beat; leave out for a new one.'),
                'type' => $schema->string()->enum(['word', 'card', 'number', 'checklist', 'mark'])->description('word: 1-2 giant words. card: short phrase. number: value counting up over a label. checklist: title plus items. mark: underlined phrase.')->required(),
                'start' => $schema->number()->description('Seconds in the edited video.')->required(),
                'end' => $schema->number()->description('Seconds in the edited video, at least 0.8 after start.')->required(),
                'text' => $schema->string()->description('Text on screen, up to 80 characters.')->required(),
                'value' => $schema->string()->description('number only, like 87% or R$ 5.000.'),
                'items' => $schema->array()->items($schema->string())->description('checklist only, 2 to 4 items.'),
            ]))->max(60)->description('Replaces ALL beats: send the full list from get_video with your changes. Beats cannot overlap.')->nullable(),
            'remove_beat_ids' => $schema->array()->items($schema->string())->nullable(),
            ...(auth()->user()?->canSeeInternalTools() ? [
                'suggest_broll' => $schema->boolean()->description('true: Slidezz picks clips of the b-roll library that match what is said, replacing the current ones.')->nullable(),
                'broll' => $schema->array()->items($schema->object([
                    'clip_id' => $schema->integer()->description('Clip id from list_broll.')->required(),
                    'start' => $schema->number()->description('Seconds in the edited video.')->required(),
                    'end' => $schema->number()->description('Seconds in the edited video, 1 to 8 after start.')->required(),
                ]))->max(40)->description('Replaces ALL b-roll inserts; an empty list removes them. They cannot overlap.')->nullable(),
            ] : []),
        ];
    }
}
