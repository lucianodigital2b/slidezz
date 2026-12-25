<?php

namespace App\Http\Controllers;

use App\Models\VideoProject;
use App\Models\VideoTemplate;
use App\Models\Workspace;
use App\Services\Video\VideoStyles;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class VideoTemplateController extends Controller
{
    public function index(Request $request): JsonResponse
    {
        $workspace = $this->workspace($request);

        return response()->json([
            'templates' => app(VideoStyles::class)->all($workspace->id),
        ]);
    }

    public function storeFromVideo(Request $request, VideoProject $videoProject): JsonResponse
    {
        $this->authorizeWorkspace($request, $videoProject->workspace_id);

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
        ]);

        $template = app(VideoStyles::class)->saveFrom($videoProject, $validated['name']);

        if ($template === null) {
            return response()->json(['message' => 'Escolha um estilo antes de salvar o template.'], 422);
        }

        return response()->json($template, 201);
    }

    public function destroy(Request $request, VideoTemplate $videoTemplate): JsonResponse
    {
        $this->authorizeWorkspace($request, $videoTemplate->workspace_id);

        $videoTemplate->delete();

        return response()->json(['success' => true]);
    }

    private function workspace(Request $request): Workspace
    {
        return Workspace::where('owner_id', $request->user()->id)->firstOrFail();
    }

    private function authorizeWorkspace(Request $request, int $workspaceId): void
    {
        $workspaceIds = Workspace::where('owner_id', $request->user()->id)->pluck('id');

        abort_unless($workspaceIds->contains($workspaceId), 403);
    }
}
