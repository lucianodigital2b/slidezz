<?php

namespace App\Mcp\Tools;

use App\Enums\SlideTextPreset;
use App\Mcp\Tools\Concerns\UsesAgentDrafts;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Validation\Rule;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\ResponseFactory;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;

#[Description('Render the carousel of a draft: one slide per item, each with its text written over a photo from search_images or generate_image (asset_id). Calling it again on the same draft replaces the carousel. Returns content_project_id, image_urls and the rendered slides so you can check them. To publish, call create_post: on TikTok with content_project_id, on Instagram or a Facebook Page with image_urls. Needs a paid Slidezz plan.')]
#[Name('build_slideshow')]
class BuildSlideshowTool extends Tool
{
    use UsesAgentDrafts;

    public function handle(Request $request): Response|ResponseFactory
    {
        $user = $this->draftUser($request);

        if ($user instanceof Response) {
            return $user;
        }

        $validated = $request->validate([
            'draft_id' => ['required', 'integer'],
            'title' => ['required', 'string', 'max:200'],
            'caption' => ['nullable', 'string', 'max:5000'],
            'preset' => ['nullable', Rule::enum(SlideTextPreset::class)],
            'text_position' => ['nullable', 'in:top,center,bottom'],
            'slides' => ['required', 'array', 'min:2', 'max:10'],
            'slides.*.text' => ['required', 'string', 'max:500'],
            'slides.*.asset_id' => ['required', 'integer'],
        ]);

        $draft = $this->draft($user, $validated['draft_id'], '');

        if ($draft instanceof Response) {
            return $draft;
        }

        $response = $this->runAgentTool($draft, 'build_slideshow', [
            'title' => $validated['title'],
            'caption' => $validated['caption'] ?? '',
            'preset' => $validated['preset'] ?? SlideTextPreset::Classic->value,
            'text_position' => $validated['text_position'] ?? 'center',
            'slides' => $validated['slides'],
        ]);

        if ($response instanceof Response) {
            return $response;
        }

        $project = $draft->refresh()->contentProject;

        return Response::make([
            Response::json([
                'draft_id' => $draft->id,
                'content_project_id' => $project?->id,
                'image_urls' => $project?->script_data['image_urls'] ?? [],
                'caption' => $project?->script_data['caption'] ?? '',
                'next_step' => 'Show the slides to the user. To publish, confirm account, time and caption, then call create_post: TikTok with content_project_id; Instagram or Facebook Page with image_urls.',
            ]),
            ...array_slice($response->responses()->all(), 2),
        ]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'draft_id' => $schema->integer()->description('Draft from fetch_tiktok, search_images or generate_image.')->required(),
            'title' => $schema->string()->description('Internal title of the carousel.')->required(),
            'caption' => $schema->string()->description('Post caption with hashtags, kept for create_post.')->nullable(),
            'preset' => $schema->string()->enum(SlideTextPreset::values())->description('Text style. Defaults to classic (TikTok Sans).'),
            'text_position' => $schema->string()->enum(['top', 'center', 'bottom'])->description('Where the text sits on every slide. Defaults to center.'),
            'slides' => $schema->array()->items($schema->object([
                'text' => $schema->string()->description('Text written on the slide.')->required(),
                'asset_id' => $schema->integer()->description('Photo from search_images or generate_image. Photos from fetch_tiktok are refused.')->required(),
            ]))->min(2)->max(10)->description('Slides in order, 2 to 10.')->required(),
        ];
    }
}
