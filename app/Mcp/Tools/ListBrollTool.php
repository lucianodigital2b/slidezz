<?php

namespace App\Mcp\Tools;

use App\Mcp\Tools\Concerns\ManagesVideos;
use App\Models\BrollClip;
use App\Services\Broll\BrollLibrary;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\ResponseFactory;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;
use Laravel\Mcp\Server\Tools\Annotations\IsReadOnly;

#[Description('List the user\'s own b-roll clips, which Slidezz sorts into folders by itself, and get a link to send more (it takes many files at once, also from the phone). Quality 8 or more is a great shot. Read-only.')]
#[Name('list_broll')]
#[IsReadOnly]
class ListBrollTool extends Tool
{
    use ManagesVideos;

    public function shouldRegister(Request $request): bool
    {
        return (bool) $request->user()?->canSeeInternalTools();
    }

    public function handle(Request $request): Response|ResponseFactory
    {
        $user = $request->user();

        if (! $user?->canSeeInternalTools()) {
            return Response::error('Forbidden.');
        }

        if (($error = $this->rejectUnlessPremium($user)) !== null) {
            return $error;
        }

        $workspace = $this->workspaceFor($user);

        if ($workspace === null) {
            return Response::error('Workspace not found.');
        }

        $validated = $request->validate([
            'folder' => ['nullable', 'string', 'max:40'],
            'query' => ['nullable', 'string', 'max:120'],
            'limit' => ['nullable', 'integer', 'min:1', 'max:200'],
        ]);

        $clips = BrollClip::forWorkspace($workspace->id)
            ->latest('id')
            ->get();

        if ($folder = $validated['folder'] ?? null) {
            $clips = $clips->where('folder', $folder);
        }

        if ($query = $validated['query'] ?? null) {
            $needle = mb_strtolower($query);
            $clips = $clips->filter(function (BrollClip $clip) use ($needle): bool {
                $haystack = mb_strtolower(implode(' ', array_filter([
                    $clip->original_name,
                    $clip->description ?? '',
                    implode(' ', (array) $clip->tags),
                ])));

                return $needle !== '' && str_contains($haystack, $needle);
            });
        }

        $limit = (int) ($validated['limit'] ?? 40);
        $library = app(BrollLibrary::class);

        $items = $clips
            ->values()
            ->take($limit)
            ->map(fn (BrollClip $clip): array => [
                'id' => $clip->id,
                'name' => $clip->original_name,
                'folder' => $clip->folder,
                'description' => $clip->description,
                'tags' => $clip->tags ?? [],
                'quality' => $clip->quality,
                'duration' => (float) $clip->duration,
                'thumb' => $clip->thumbUrl(),
                'status' => $clip->status,
            ])
            ->all();

        return Response::json([
            'summary' => $library->summary($workspace->id),
            'clips' => $items,
            'upload_url' => $library->uploadLink($workspace),
            'next_step' => 'Give upload_url to the user to send more clips; they are sorted automatically, call list_broll again until nothing is pending. To use them in a video: create_video with use_broll, or edit_video with suggest_broll or broll. Move, rename, re-sort or delete with organize_broll.',
        ]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'folder' => $schema->string()
                ->description('Restrict to one folder key or custom folder name.')
                ->max(40),
            'query' => $schema->string()
                ->description('Case-insensitive match against name, description and tags.')
                ->max(120),
            'limit' => $schema->integer()
                ->description('Maximum clips to return.')
                ->min(1)
                ->max(200)
                ->default(40),
        ];
    }
}
