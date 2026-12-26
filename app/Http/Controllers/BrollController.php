<?php

namespace App\Http\Controllers;

use App\Exceptions\BrollException;
use App\Models\BrollClip;
use App\Models\VideoProject;
use App\Models\Workspace;
use App\Services\Broll\BrollLibrary;
use App\Services\Broll\BrollPlanner;
use App\Services\Video\TimelineRules;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Inertia\Inertia;
use Inertia\Response;

class BrollController extends Controller
{
    public function __construct(
        private readonly BrollLibrary $library,
        private readonly BrollPlanner $planner,
    ) {}

    public function index(Request $request): Response
    {
        $workspace = $this->workspace($request);

        return Inertia::render('Broll', [
            'clips' => $this->library->clips($workspace->id),
            'summary' => $this->library->summary($workspace->id),
            'folderKeys' => BrollClip::FOLDERS,
            'uploadLink' => $this->library->uploadLink($workspace),
        ]);
    }

    public function list(Request $request): JsonResponse
    {
        $workspace = $this->workspace($request);

        return response()->json([
            'clips' => $this->library->clips($workspace->id),
            'summary' => $this->library->summary($workspace->id),
        ]);
    }

    public function store(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'file' => [
                'required',
                'file',
                'max:'.(int) config('services.broll.max_upload_kb', 204800),
                'mimetypes:video/mp4,video/quicktime,video/webm',
            ],
        ]);

        $workspace = $this->workspace($request);

        try {
            $clip = $this->library->storeUpload($workspace, $validated['file']);
        } catch (BrollException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json($clip->toItem(), $clip->wasRecentlyCreated ? 201 : 200);
    }

    public function move(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'max:500'],
            'ids.*' => ['integer'],
            'folder' => ['required', 'string', 'max:40'],
        ]);

        $workspace = $this->workspace($request);

        return response()->json($this->library->move($workspace->id, $validated['ids'], $validated['folder']));
    }

    public function rename(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'from' => ['required', 'string', 'max:40'],
            'to' => ['required', 'string', 'max:40'],
        ]);

        $workspace = $this->workspace($request);

        return response()->json($this->library->rename($workspace->id, $validated['from'], $validated['to']));
    }

    public function sort(Request $request): JsonResponse
    {
        $workspace = $this->workspace($request);

        return response()->json($this->library->resort($workspace->id));
    }

    public function destroy(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'ids' => ['required', 'array', 'max:500'],
            'ids.*' => ['integer'],
        ]);

        $workspace = $this->workspace($request);

        try {
            return response()->json($this->library->delete($workspace->id, $validated['ids']));
        } catch (BrollException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }
    }

    public function suggest(Request $request, VideoProject $videoProject): JsonResponse
    {
        $workspace = $this->workspace($request);

        abort_unless($videoProject->workspace_id === $workspace->id, 403);

        $outputDuration = TimelineRules::totalDuration($videoProject->timeline);
        $broll = $this->planner->plan($videoProject->workspace_id, $videoProject->timeline, $outputDuration);

        if ($broll === []) {
            return response()->json(['message' => 'Nenhum clipe da sua biblioteca combina com o que é dito neste vídeo.'], 422);
        }

        return response()->json(['broll' => $broll]);
    }

    public function uploadPage(Workspace $workspace): Response
    {
        abort_unless($workspace->owner?->canSeeInternalTools(), 404);

        return Inertia::render('BrollUpload', [
            'uploadUrl' => $this->library->uploadLink($workspace),
        ]);
    }

    public function uploadStore(Request $request, Workspace $workspace): JsonResponse
    {
        abort_unless($workspace->owner?->canSeeInternalTools(), 404);

        $validated = $request->validate([
            'file' => [
                'required',
                'file',
                'max:'.(int) config('services.broll.max_upload_kb', 204800),
                'mimetypes:video/mp4,video/quicktime,video/webm',
            ],
        ]);

        try {
            $clip = $this->library->storeUpload($workspace, $validated['file']);
        } catch (BrollException $e) {
            return response()->json(['message' => $e->getMessage()], 422);
        }

        return response()->json([
            'id' => $clip->id,
            'name' => $clip->original_name,
            'status' => $clip->status,
        ], $clip->wasRecentlyCreated ? 201 : 200);
    }

    private function workspace(Request $request): Workspace
    {
        return Workspace::where('owner_id', $request->user()->id)->firstOrFail();
    }
}
