<?php

namespace App\Mcp\Tools;

use App\Exceptions\BrollException;
use App\Mcp\Tools\Concerns\ManagesVideos;
use App\Services\Broll\BrollLibrary;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\ResponseFactory;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;

#[Description('Organize the workspace b-roll library. Move clips between folders, rename a folder, trigger AI re-sorting, or permanently delete clips. Deletion cannot be undone and removes the clips from every timeline in the workspace; confirm with the user first.')]
#[Name('organize_broll')]
class OrganizeBrollTool extends Tool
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
            'action' => ['required', 'string', 'in:move,rename,resort,delete'],
            'clip_ids' => ['required_if:action,move,delete', 'array', 'max:500'],
            'clip_ids.*' => ['integer'],
            'folder' => ['required_if:action,move', 'nullable', 'string', 'max:40'],
            'from' => ['required_if:action,rename', 'nullable', 'string', 'max:40'],
            'to' => ['required_if:action,rename', 'nullable', 'string', 'max:40'],
        ]);

        $library = app(BrollLibrary::class);

        try {
            $result = match ($validated['action']) {
                'move' => $library->move($workspace->id, $validated['clip_ids'], $validated['folder'] ?? ''),
                'rename' => $library->rename($workspace->id, $validated['from'] ?? '', $validated['to'] ?? ''),
                'resort' => $library->resort($workspace->id),
                'delete' => $library->delete($workspace->id, $validated['clip_ids']),
            };
        } catch (BrollException $e) {
            return Response::error($e->getMessage());
        }

        return Response::json([
            'summary' => $result['summary'],
            'next_step' => 'Tell the user how the folders look now. Call list_broll to see the clips.',
        ]);
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'action' => $schema->string()
                ->description('Organize action: move, rename, resort or delete.')
                ->enum(['move', 'rename', 'resort', 'delete'])
                ->required(),
            'clip_ids' => $schema->array()
                ->description('Clip IDs for move or delete actions.')
                ->max(500)
                ->items($schema->integer()),
            'folder' => $schema->string()
                ->description('Destination folder for move. Case-insensitive built-in folder names are normalised.')
                ->max(40),
            'from' => $schema->string()
                ->description('Current folder name to rename.')
                ->max(40),
            'to' => $schema->string()
                ->description('New folder name.')
                ->max(40),
        ];
    }
}
