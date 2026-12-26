<?php

namespace App\Services\Broll;

use App\Exceptions\BrollException;
use App\Jobs\ProcessBrollClip;
use App\Models\BrollClip;
use App\Models\VideoProject;
use App\Models\Workspace;
use Illuminate\Database\UniqueConstraintViolationException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\Str;

class BrollLibrary
{
    public function storeUpload(Workspace $workspace, UploadedFile $file): BrollClip
    {
        $workspaceId = $workspace->id;
        $realPath = $file->getRealPath();

        $checksum = hash_file('sha256', $realPath);

        if ($checksum === false) {
            throw new BrollException('Não foi possível ler o arquivo enviado.');
        }

        $existing = BrollClip::where('workspace_id', $workspaceId)
            ->where('checksum', $checksum)
            ->first();

        if ($existing) {
            if ($existing->status === 'failed') {
                $existing->update(['status' => 'pending', 'error' => null]);
                ProcessBrollClip::dispatch($existing);
            }

            return $existing;
        }

        $this->assertCanStore($workspace, (int) $file->getSize());

        $disk = config('filesystems.media_disk');
        $extension = strtolower($file->guessExtension() ?: $file->getClientOriginalExtension() ?: 'mp4');
        $path = $file->storePubliclyAs(
            "broll/{$workspaceId}",
            Str::uuid().'.'.$extension,
            ['disk' => $disk],
        );

        if ($path === false) {
            throw new BrollException('Não foi possível salvar o b-roll enviado.');
        }

        try {
            $clip = BrollClip::create([
                'workspace_id' => $workspaceId,
                'disk' => $disk,
                'path' => $path,
                'original_name' => $file->getClientOriginalName(),
                'checksum' => $checksum,
                // Counted against the limit right away; the converted size replaces it.
                'bytes' => (int) $file->getSize(),
                'status' => 'pending',
            ]);
        } catch (UniqueConstraintViolationException $e) {
            Storage::disk($disk)->delete($path);

            return BrollClip::where('workspace_id', $workspaceId)
                ->where('checksum', $checksum)
                ->firstOrFail();
        }

        ProcessBrollClip::dispatch($clip);

        return $clip;
    }

    /**
     * @return list<array<string, mixed>>
     */
    public function clips(int $workspaceId): array
    {
        return BrollClip::forWorkspace($workspaceId)
            ->latest('id')
            ->get()
            ->map(fn (BrollClip $clip): array => $clip->toItem())
            ->all();
    }

    /**
     * @return array<string, mixed>
     */
    public function summary(int $workspaceId): array
    {
        $clips = BrollClip::forWorkspace($workspaceId)->get();

        $summary = [
            'total' => $clips->count(),
            'ready' => 0,
            'pending' => 0,
            'failed' => 0,
            'bytes' => 0,
            'max_bytes' => (int) config('services.broll.max_bytes', 5 * 1024 * 1024 * 1024),
            'max_clips' => (int) config('services.broll.max_clips', 500),
            'folders' => [],
            'top_tags' => [],
        ];

        $folderCounts = [];
        $tagCounts = [];

        foreach ($clips as $clip) {
            $summary[$clip->status] = ($summary[$clip->status] ?? 0) + 1;
            $summary['bytes'] += (int) $clip->bytes;

            if ($clip->folder !== null) {
                $folderCounts[$clip->folder] = ($folderCounts[$clip->folder] ?? 0) + 1;
            }

            foreach ((array) $clip->tags as $tag) {
                $tag = trim((string) $tag);

                if ($tag !== '') {
                    $tagCounts[$tag] = ($tagCounts[$tag] ?? 0) + 1;
                }
            }
        }

        arsort($folderCounts);
        arsort($tagCounts);

        $summary['folders'] = array_values(array_map(
            fn (string $folder, int $count): array => ['key' => $folder, 'count' => $count],
            array_keys($folderCounts),
            $folderCounts,
        ));

        $summary['top_tags'] = array_slice(array_values(array_map(
            fn (string $tag, int $count): array => ['tag' => $tag, 'count' => $count],
            array_keys($tagCounts),
            $tagCounts,
        )), 0, 8);

        return $summary;
    }

    /**
     * @param  list<int>  $ids
     * @return array<string, mixed>
     */
    public function move(int $workspaceId, array $ids, string $folder): array
    {
        $folder = $this->normalizeFolder($folder);

        BrollClip::forWorkspace($workspaceId)
            ->whereIntegerInRaw('id', array_values(array_unique(array_map('intval', $ids))))
            ->update([
                'folder' => $folder,
                'folder_locked' => true,
            ]);

        return $this->libraryResponse($workspaceId);
    }

    /**
     * @return array<string, mixed>
     */
    public function rename(int $workspaceId, string $from, string $to): array
    {
        $from = trim($from);
        $to = $this->normalizeFolder($to);

        if ($from !== '' && $to !== '') {
            BrollClip::forWorkspace($workspaceId)
                ->where('folder', $from)
                ->update([
                    'folder' => $to,
                    'folder_locked' => true,
                ]);
        }

        return $this->libraryResponse($workspaceId);
    }

    /**
     * @return array<string, mixed>
     */
    public function resort(int $workspaceId): array
    {
        $clips = BrollClip::forWorkspace($workspaceId)
            ->where('folder_locked', false)
            ->where('status', '!=', 'pending')
            ->get();

        foreach ($clips as $clip) {
            $clip->update(['status' => 'pending', 'error' => null]);
            ProcessBrollClip::dispatch($clip);
        }

        return $this->libraryResponse($workspaceId);
    }

    /**
     * @param  list<int>  $ids
     * @return array<string, mixed>
     */
    public function delete(int $workspaceId, array $ids): array
    {
        $ids = array_values(array_unique(array_map('intval', $ids)));

        if ($ids === []) {
            return $this->libraryResponse($workspaceId);
        }

        foreach (VideoProject::where('workspace_id', $workspaceId)
            ->where('status', 'rendering')
            ->cursor() as $project) {
            $usesDeletedClip = collect((array) ($project->timeline['broll'] ?? []))
                ->contains(fn (mixed $insert): bool => in_array((int) ($insert['clipId'] ?? 0), $ids, true));

            if ($usesDeletedClip) {
                throw new BrollException('Não é possível excluir clipes usados por um vídeo em renderização.');
            }
        }

        foreach (VideoProject::where('workspace_id', $workspaceId)->cursor() as $project) {
            $timeline = $project->timeline;

            if (! is_array($timeline) || empty($timeline['broll'])) {
                continue;
            }

            $filtered = array_values(array_filter(
                $timeline['broll'],
                fn (mixed $insert): bool => ! in_array((int) ($insert['clipId'] ?? 0), $ids, true),
            ));

            if (count($filtered) !== count($timeline['broll'])) {
                $timeline['broll'] = $filtered;
                $project->timeline = $timeline;
                $project->save();
            }
        }

        $clips = BrollClip::forWorkspace($workspaceId)
            ->whereIntegerInRaw('id', $ids)
            ->get();

        foreach ($clips as $clip) {
            $disk = Storage::disk($clip->disk);

            if ($clip->path !== null) {
                $disk->delete($clip->path);
            }

            if ($clip->thumb_path !== null) {
                $disk->delete($clip->thumb_path);
            }

            $clip->delete();
        }

        return $this->libraryResponse($workspaceId);
    }

    public function uploadLink(Workspace $workspace): string
    {
        return URL::temporarySignedRoute('broll-upload.show', now()->addHours(24), $workspace);
    }

    private function assertCanStore(Workspace $workspace, int $incomingBytes): void
    {
        $maxClips = (int) config('services.broll.max_clips', 500);
        $maxBytes = (int) config('services.broll.max_bytes', 5 * 1024 * 1024 * 1024);

        $count = BrollClip::forWorkspace($workspace->id)->count();

        if ($count >= $maxClips) {
            throw new BrollException('O workspace atingiu o limite de clipes de b-roll.');
        }

        $usedBytes = (int) BrollClip::forWorkspace($workspace->id)->sum('bytes');

        if ($usedBytes + $incomingBytes > $maxBytes) {
            throw new BrollException('O workspace atingiu o limite de armazenamento de b-roll.');
        }
    }

    private function normalizeFolder(string $value): string
    {
        $value = trim($value);

        foreach (BrollClip::FOLDERS as $key) {
            if (mb_strtolower($key) === mb_strtolower($value)) {
                return $key;
            }
        }

        return Str::limit($value, 40, '');
    }

    /**
     * @return array{clips: list<array<string, mixed>>, summary: array<string, mixed>}
     */
    private function libraryResponse(int $workspaceId): array
    {
        return [
            'clips' => $this->clips($workspaceId),
            'summary' => $this->summary($workspaceId),
        ];
    }
}
