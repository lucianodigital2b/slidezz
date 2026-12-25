<?php

namespace App\Http\Controllers;

use App\Jobs\AutoEditRecording;
use App\Models\VideoProject;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

class VideoUploadController extends Controller
{
    public function show(VideoProject $videoProject): Response
    {
        return Inertia::render('VideoUpload', [
            'title' => $videoProject->title,
            'uploadUrl' => URL::temporarySignedRoute('video-upload.store', now()->addHours(24), $videoProject),
            'alreadyUploaded' => $videoProject->source_recording_path !== null,
        ]);
    }

    public function store(Request $request, VideoProject $videoProject): JsonResponse
    {
        $validated = $request->validate([
            'file' => ['required', 'file', 'max:512000', 'mimetypes:video/mp4,video/quicktime,video/webm'],
        ]);

        $won = VideoProject::whereKey($videoProject->id)
            ->where('auto_edit_status', 'awaiting_upload')
            ->whereNull('source_recording_path')
            ->update(['auto_edit_status' => 'pending']);

        if ($won === 0) {
            return response()->json(['message' => 'Gravação já enviada.'], 409);
        }

        try {
            $recording = $this->storeRecording($videoProject, $validated['file']);

            $videoProject->update([
                'source_recording_path' => $recording['path'],
                'auto_edit_status' => 'pending',
            ]);
        } catch (\Throwable $e) {
            $videoProject->update(['auto_edit_status' => 'awaiting_upload']);

            throw $e;
        }

        AutoEditRecording::dispatch($videoProject->fresh());

        return response()->json(['status' => 'pending'], 201);
    }

    /**
     * @return array{path: string, url: string}
     */
    private function storeRecording(VideoProject $video, UploadedFile $file): array
    {
        $extension = $file->guessExtension() ?: $file->getClientOriginalExtension();
        $name = (string) Str::uuid();
        $path = $file->storePubliclyAs(
            $video->storageDirectory(),
            "recording-{$name}.{$extension}",
            ['disk' => config('filesystems.media_disk')],
        );

        if ($path === false) {
            throw new \RuntimeException('Could not store the recording on the media disk.');
        }

        $disk = Storage::disk(config('filesystems.media_disk'));

        return [
            'path' => $path,
            'url' => url($disk->url($path)),
        ];
    }
}
