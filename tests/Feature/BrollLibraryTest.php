<?php

namespace Tests\Feature;

use App\Jobs\ProcessBrollClip;
use App\Models\BrollClip;
use App\Models\User;
use App\Models\VideoProject;
use App\Models\Workspace;
use App\Services\Broll\BrollLibrary;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Facades\URL;
use Tests\TestCase;

class BrollLibraryTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Workspace $workspace;

    protected function setUp(): void
    {
        parent::setUp();

        $this->withoutVite();

        Storage::fake('public');
        config(['filesystems.media_disk' => 'public']);

        $this->user = User::factory()->create([
            'lifetime_access_at' => now(),
            'onboarding_completed_at' => now(),
        ]);

        $this->workspace = Workspace::factory()->create(['owner_id' => $this->user->id]);

        config([
            'services.internal.user_ids' => (string) $this->user->id,
            'services.broll.queue' => 'default',
            'services.broll.max_clips' => 500,
            'services.broll.max_bytes' => 5 * 1024 * 1024 * 1024,
            'services.broll.max_upload_kb' => 204800,
            'services.broll.max_seconds' => 180,
        ]);
    }

    public function test_non_internal_user_cannot_open_library(): void
    {
        $nonInternal = User::factory()->create([
            'lifetime_access_at' => now(),
            'onboarding_completed_at' => now(),
        ]);

        Workspace::factory()->create(['owner_id' => $nonInternal->id]);

        $this->actingAs($nonInternal)
            ->getJson('/broll')
            ->assertNotFound();
    }

    public function test_upload_creates_pending_clip_and_dispatches_job(): void
    {
        Queue::fake();

        $file = UploadedFile::fake()->createWithContent('clip.mp4', 'video-content-1')->mimeType('video/mp4');

        $this->actingAs($this->user)
            ->postJson('/broll', ['file' => $file])
            ->assertCreated()
            ->assertJsonPath('status', 'pending');

        $this->assertSame(1, BrollClip::count());

        Queue::assertPushed(ProcessBrollClip::class, 1);
    }

    public function test_same_file_twice_returns_the_same_clip(): void
    {
        Queue::fake();

        $first = UploadedFile::fake()->createWithContent('clip.mp4', 'same-video-bytes')->mimeType('video/mp4');
        $second = UploadedFile::fake()->createWithContent('clip-2.mp4', 'same-video-bytes')->mimeType('video/mp4');

        $firstResponse = $this->actingAs($this->user)
            ->postJson('/broll', ['file' => $first])
            ->assertCreated();

        $secondResponse = $this->actingAs($this->user)
            ->postJson('/broll', ['file' => $second])
            ->assertOk();

        $this->assertSame(1, BrollClip::count());
        $this->assertSame($firstResponse->json('id'), $secondResponse->json('id'));

        Queue::assertPushed(ProcessBrollClip::class, 1);
    }

    public function test_clip_limit_returns_422_without_storing(): void
    {
        Queue::fake();

        config(['services.broll.max_clips' => 1]);

        $first = UploadedFile::fake()->createWithContent('clip-a.mp4', 'video-a')->mimeType('video/mp4');
        $second = UploadedFile::fake()->createWithContent('clip-b.mp4', 'video-b')->mimeType('video/mp4');

        $this->actingAs($this->user)->postJson('/broll', ['file' => $first])->assertCreated();

        $this->actingAs($this->user)
            ->postJson('/broll', ['file' => $second])
            ->assertStatus(422)
            ->assertJsonPath('message', 'O workspace atingiu o limite de clipes de b-roll.');

        $this->assertSame(1, BrollClip::count());
    }

    public function test_move_normalizes_folder_and_locks_clip(): void
    {
        $clip = BrollClip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'folder' => 'city',
            'folder_locked' => false,
        ]);

        $this->actingAs($this->user)
            ->patchJson('/broll', ['ids' => [$clip->id], 'folder' => 'Travel'])
            ->assertOk();

        $clip->refresh();

        $this->assertSame('travel', $clip->folder);
        $this->assertTrue($clip->folder_locked);
    }

    public function test_rename_renames_folder_and_locks_clips(): void
    {
        $clip = BrollClip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'folder' => 'travel',
            'folder_locked' => false,
        ]);

        $this->actingAs($this->user)
            ->patchJson('/broll/rename', ['from' => 'travel', 'to' => 'City'])
            ->assertOk();

        $clip->refresh();

        $this->assertSame('city', $clip->folder);
        $this->assertTrue($clip->folder_locked);
    }

    public function test_resort_skips_locked_clips(): void
    {
        Queue::fake();

        $locked = BrollClip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'status' => 'ready',
            'folder_locked' => true,
        ]);

        $unlocked = BrollClip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'status' => 'ready',
            'folder_locked' => false,
        ]);

        $this->actingAs($this->user)
            ->postJson('/broll/sort')
            ->assertOk();

        $this->assertSame('ready', $locked->fresh()->status);
        $this->assertSame('pending', $unlocked->fresh()->status);

        Queue::assertPushed(ProcessBrollClip::class, 1);
    }

    public function test_delete_removes_files_rows_and_timeline_inserts(): void
    {
        Storage::disk('public')->put('broll/'.$this->workspace->id.'/deleted.mp4', 'fake-video');
        Storage::disk('public')->put('broll/'.$this->workspace->id.'/deleted.jpg', 'fake-thumb');

        $clip = BrollClip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'path' => 'broll/'.$this->workspace->id.'/deleted.mp4',
            'thumb_path' => 'broll/'.$this->workspace->id.'/deleted.jpg',
        ]);

        $video = VideoProject::factory()->create([
            'workspace_id' => $this->workspace->id,
            'timeline' => [
                'clips' => [],
                'audio' => null,
                'captions' => ['items' => []],
                'broll' => [
                    [
                        'id' => 'b1',
                        'clipId' => $clip->id,
                        'src' => $clip->publicUrl(),
                        'start' => 2.0,
                        'end' => 4.0,
                        'trimStart' => 0.0,
                    ],
                ],
            ],
        ]);

        $this->actingAs($this->user)
            ->deleteJson('/broll', ['ids' => [$clip->id]])
            ->assertOk();

        $this->assertDatabaseMissing('broll_clips', ['id' => $clip->id]);
        $this->assertEmpty($video->fresh()->timeline['broll']);
        Storage::disk('public')->assertMissing('broll/'.$this->workspace->id.'/deleted.mp4');
        Storage::disk('public')->assertMissing('broll/'.$this->workspace->id.'/deleted.jpg');
    }

    public function test_delete_does_not_touch_other_workspace_clips(): void
    {
        $otherUser = User::factory()->create([
            'lifetime_access_at' => now(),
            'onboarding_completed_at' => now(),
        ]);

        $otherWorkspace = Workspace::factory()->create(['owner_id' => $otherUser->id]);

        $otherClip = BrollClip::factory()->create([
            'workspace_id' => $otherWorkspace->id,
            'folder' => 'travel',
        ]);

        $ownClip = BrollClip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'folder' => 'city',
        ]);

        $this->actingAs($this->user)
            ->deleteJson('/broll', ['ids' => [$ownClip->id]])
            ->assertOk();

        $this->assertDatabaseHas('broll_clips', ['id' => $otherClip->id]);
        $this->assertDatabaseMissing('broll_clips', ['id' => $ownClip->id]);
    }

    public function test_signed_upload_works_and_unsigned_is_forbidden(): void
    {
        Queue::fake();

        $library = app(BrollLibrary::class);

        $this->actingAs($this->user)
            ->getJson($library->uploadLink($this->workspace))
            ->assertOk();

        $this->actingAs($this->user)
            ->getJson(URL::route('broll-upload.show', $this->workspace))
            ->assertForbidden();

        $storeUrl = URL::temporarySignedRoute('broll-upload.store', now()->addHours(24), $this->workspace);
        $file = UploadedFile::fake()->createWithContent('phone.mp4', 'phone-upload-content')->mimeType('video/mp4');

        $this->postJson($storeUrl, ['file' => $file])
            ->assertCreated()
            ->assertJsonPath('status', 'pending')
            ->assertJsonMissing(['url']);

        $this->assertSame(1, BrollClip::count());
        Queue::assertPushed(ProcessBrollClip::class, 1);
    }
}
