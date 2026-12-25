<?php

namespace Tests\Feature;

use App\Jobs\AutoEditRecording;
use App\Models\User;
use App\Models\VideoProject;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class VideoUploadTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['filesystems.media_disk' => 'public']);
        Storage::fake('public');
        Queue::fake();
    }

    private function project(): VideoProject
    {
        $user = User::factory()->create();
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);

        return VideoProject::factory()->create([
            'workspace_id' => $workspace->id,
            'auto_edit_status' => 'awaiting_upload',
            'source_recording_path' => null,
        ]);
    }

    public function test_unsigned_upload_is_blocked(): void
    {
        $video = $this->project();

        $this->get('/video-upload/'.$video->id)->assertForbidden();
        $this->post('/video-upload/'.$video->id, [
            'file' => UploadedFile::fake()->create('rec.mp4', 1000, 'video/mp4'),
        ])->assertForbidden();
    }

    public function test_expired_signed_upload_is_blocked(): void
    {
        $video = $this->project();
        $url = URL::temporarySignedRoute('video-upload.store', now()->subHour(), $video);

        $this->post($url, [
            'file' => UploadedFile::fake()->create('rec.mp4', 1000, 'video/mp4'),
        ])->assertForbidden();
    }

    public function test_signed_upload_can_only_succeed_once(): void
    {
        $video = $this->project();
        $url = URL::temporarySignedRoute('video-upload.store', now()->addHour(), $video);

        $this->post($url, [
            'file' => UploadedFile::fake()->create('rec.mp4', 1000, 'video/mp4'),
        ], ['Accept' => 'application/json'])
            ->assertCreated()
            ->assertJsonPath('status', 'pending');

        $this->assertNotNull($video->fresh()->source_recording_path);
        Queue::assertPushed(AutoEditRecording::class, fn (AutoEditRecording $job): bool => $job->videoProject->is($video));

        $this->post($url, [
            'file' => UploadedFile::fake()->create('rec2.mp4', 1000, 'video/mp4'),
        ], ['Accept' => 'application/json'])
            ->assertStatus(409);
    }
}
