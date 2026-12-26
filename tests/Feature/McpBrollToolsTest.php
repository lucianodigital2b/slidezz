<?php

namespace Tests\Feature;

use App\Mcp\Servers\SlidezzServer;
use App\Mcp\Tools\ListBrollTool;
use App\Mcp\Tools\OrganizeBrollTool;
use App\Models\BrollClip;
use App\Models\User;
use App\Models\VideoProject;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class McpBrollToolsTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Workspace $workspace;

    protected function setUp(): void
    {
        parent::setUp();

        Storage::fake('public');
        config(['filesystems.media_disk' => 'public']);

        $this->user = User::factory()->create([
            'lifetime_access_at' => now(),
            'onboarding_completed_at' => now(),
        ]);

        $this->workspace = Workspace::factory()->create(['owner_id' => $this->user->id]);

        config(['services.internal.user_ids' => (string) $this->user->id]);
    }

    public function test_list_broll_is_workspace_scoped(): void
    {
        $mine = BrollClip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'folder' => 'travel',
            'description' => 'Lisbon street',
            'tags' => ['travel', 'city'],
            'quality' => 9,
            'duration' => 6.0,
        ]);

        $otherUser = User::factory()->create([
            'lifetime_access_at' => now(),
            'onboarding_completed_at' => now(),
        ]);

        $otherWorkspace = Workspace::factory()->create(['owner_id' => $otherUser->id]);

        $other = BrollClip::factory()->create([
            'workspace_id' => $otherWorkspace->id,
            'folder' => 'travel',
            'description' => 'Other workspace clip',
        ]);

        SlidezzServer::actingAs($this->user)
            ->tool(ListBrollTool::class, ['limit' => 10])
            ->assertOk()
            ->assertSee(['"id":'.$mine->id, 'upload_url', '"folder":"travel"'])
            ->assertDontSee('Other workspace clip');
    }

    public function test_list_broll_accepts_folder_and_query_filters(): void
    {
        $match = BrollClip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'folder' => 'travel',
            'description' => 'Lisbon street',
            'tags' => ['travel', 'city'],
        ]);

        $miss = BrollClip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'folder' => 'city',
            'description' => 'Office desk',
            'tags' => ['work'],
        ]);

        SlidezzServer::actingAs($this->user)
            ->tool(ListBrollTool::class, ['folder' => 'travel', 'query' => 'lisbon'])
            ->assertOk()
            ->assertSee((string) $match->id)
            ->assertDontSee('"id":'.$miss->id.',');
    }

    public function test_organize_move_locks_and_normalizes_folder(): void
    {
        $clip = BrollClip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'folder' => 'city',
            'folder_locked' => false,
        ]);

        SlidezzServer::actingAs($this->user)
            ->tool(OrganizeBrollTool::class, [
                'action' => 'move',
                'clip_ids' => [$clip->id],
                'folder' => 'Travel',
            ])
            ->assertOk();

        $clip->refresh();

        $this->assertSame('travel', $clip->folder);
        $this->assertTrue($clip->folder_locked);
    }

    public function test_organize_delete_removes_clip_and_timeline_insert(): void
    {
        $clip = BrollClip::factory()->create([
            'workspace_id' => $this->workspace->id,
            'path' => 'broll/'.$this->workspace->id.'/delete.mp4',
        ]);

        Storage::disk('public')->put('broll/'.$this->workspace->id.'/delete.mp4', 'fake');

        $video = VideoProject::factory()->create([
            'workspace_id' => $this->workspace->id,
            'timeline' => [
                'clips' => [],
                'audio' => null,
                'captions' => ['items' => []],
                'broll' => [
                    ['id' => 'b1', 'clipId' => $clip->id, 'src' => $clip->publicUrl(), 'start' => 2.0, 'end' => 4.0, 'trimStart' => 0.0],
                ],
            ],
        ]);

        SlidezzServer::actingAs($this->user)
            ->tool(OrganizeBrollTool::class, [
                'action' => 'delete',
                'clip_ids' => [$clip->id],
            ])
            ->assertOk();

        $this->assertDatabaseMissing('broll_clips', ['id' => $clip->id]);
        $this->assertEmpty($video->fresh()->timeline['broll']);
        Storage::disk('public')->assertMissing('broll/'.$this->workspace->id.'/delete.mp4');
    }
}
