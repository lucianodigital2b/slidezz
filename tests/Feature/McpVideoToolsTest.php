<?php

namespace Tests\Feature;

use App\Jobs\RenderVideo;
use App\Jobs\RenderVideoPreviews;
use App\Mcp\Servers\SlidezzServer;
use App\Mcp\Tools\CreateVideoTool;
use App\Mcp\Tools\EditVideoTool;
use App\Mcp\Tools\GetVideoTool;
use App\Mcp\Tools\RenderVideoTool;
use App\Mcp\Tools\SaveVideoTemplateTool;
use App\Models\User;
use App\Models\VideoProject;
use App\Models\VideoTemplate;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class McpVideoToolsTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Workspace $workspace;

    protected function setUp(): void
    {
        parent::setUp();

        config(['filesystems.media_disk' => 'public']);
        Storage::fake('public');

        $this->user = User::factory()->create([
            'lifetime_access_at' => now(),
            'onboarding_completed_at' => now(),
        ]);
        $this->workspace = Workspace::factory()->create(['owner_id' => $this->user->id]);
    }

    public function test_free_user_refused(): void
    {
        $free = User::factory()->create();
        Workspace::factory()->create(['owner_id' => $free->id]);

        SlidezzServer::actingAs($free)
            ->tool(CreateVideoTool::class, ['template' => 'backdrop'])
            ->assertHasErrors();

        $this->assertSame(0, VideoProject::count());
    }

    public function test_create_video_returns_signed_upload_link(): void
    {
        SlidezzServer::actingAs($this->user)
            ->tool(CreateVideoTool::class, [
                'template' => 'backdrop',
                'title' => 'Reel de anúncio',
                'language' => 'pt',
            ])
            ->assertOk()
            ->assertSee(['"video_id"', '"upload_url"']);

        $video = VideoProject::sole();

        $this->assertSame('awaiting_upload', $video->auto_edit_status);
        $this->assertSame('backdrop', $video->template);
        $this->assertSame('Reel de anúncio', $video->title);
        $this->assertSame('pt', $video->auto_edit_language);
    }

    public function test_get_video_is_workspace_scoped(): void
    {
        $video = VideoProject::factory()->create([
            'workspace_id' => $this->workspace->id,
            'auto_edit_status' => 'awaiting_upload',
            'template' => 'backdrop',
        ]);

        SlidezzServer::actingAs($this->user)
            ->tool(GetVideoTool::class, ['video_id' => $video->id])
            ->assertOk()
            ->assertSee(['"status":"awaiting_upload"', '"template":"backdrop"']);

        $other = User::factory()->create(['lifetime_access_at' => now()]);
        Workspace::factory()->create(['owner_id' => $other->id]);

        SlidezzServer::actingAs($other)
            ->tool(GetVideoTool::class, ['video_id' => $video->id])
            ->assertHasErrors(['Not found.']);
    }

    private function styledVideo(): VideoProject
    {
        return VideoProject::factory()->create([
            'workspace_id' => $this->workspace->id,
            'auto_edit_status' => 'done',
            'status' => 'ready',
            'timeline' => [
                'clips' => [[
                    'id' => 'c1', 'type' => 'video', 'src' => 'https://cdn.test/a.mp4', 'duration' => 10.0, 'trimStart' => 0.0,
                    'transition' => 'none', 'text' => '', 'textPosition' => 'center', 'zoom' => false, 'muted' => false,
                    'matteSrc' => 'https://cdn.test/a.webm',
                ]],
                'audio' => null,
                'captions' => ['enabled' => true, 'style' => 'bold', 'position' => 'bottom', 'items' => []],
                'style' => ['id' => 'backdrop', 'accent' => '#C6FF3D'],
                'beats' => [['id' => 'b1', 'type' => 'word', 'start' => 1.0, 'end' => 2.5, 'text' => 'velho']],
            ],
        ]);
    }

    public function test_edit_video_changes_beats_and_asks_for_new_previews(): void
    {
        Queue::fake();
        $video = $this->styledVideo();

        SlidezzServer::actingAs($this->user)
            ->tool(EditVideoTool::class, [
                'video_id' => $video->id,
                'accent' => '#FF0000',
                'beats' => [['type' => 'word', 'start' => 1, 'end' => 2.5, 'text' => 'novo']],
            ])
            ->assertOk();

        $video->refresh();
        $this->assertSame('novo', $video->timeline['beats'][0]['text']);
        $this->assertNotEmpty($video->timeline['beats'][0]['id']);
        $this->assertSame('#FF0000', $video->timeline['style']['accent']);
        $this->assertSame('https://cdn.test/a.webm', $video->timeline['clips'][0]['matteSrc']);
        $this->assertSame('edited', $video->mcpStatus());
        Queue::assertPushed(RenderVideoPreviews::class);
    }

    public function test_edit_video_explains_overlapping_beats(): void
    {
        Queue::fake();
        $video = $this->styledVideo();

        SlidezzServer::actingAs($this->user)
            ->tool(EditVideoTool::class, ['video_id' => $video->id, 'beats' => [
                ['type' => 'word', 'start' => 1, 'end' => 3, 'text' => 'um'],
                ['type' => 'word', 'start' => 2, 'end' => 4, 'text' => 'dois'],
            ]])
            ->assertHasErrors();

        $this->assertSame('velho', $video->fresh()->timeline['beats'][0]['text']);
        Queue::assertNothingPushed();
    }

    public function test_saved_template_can_start_the_next_video(): void
    {
        $video = $this->styledVideo();

        SlidezzServer::actingAs($this->user)
            ->tool(SaveVideoTemplateTool::class, ['video_id' => $video->id, 'name' => 'Meu estilo'])
            ->assertOk()
            ->assertSee('Meu estilo');

        SlidezzServer::actingAs($this->user)
            ->tool(CreateVideoTool::class, ['template' => 'custom:'.VideoTemplate::sole()->id])
            ->assertOk();
    }

    public function test_get_video_shows_the_preview_frames(): void
    {
        $video = $this->styledVideo();
        Storage::disk('public')->put('previews/1.jpg', 'fake-jpg');
        $video->update(['preview_status' => 'done', 'preview_paths' => ['previews/1.jpg']]);

        SlidezzServer::actingAs($this->user)
            ->tool(GetVideoTool::class, ['video_id' => $video->id])
            ->assertOk()
            ->assertSee(base64_encode('fake-jpg'));
    }

    public function test_render_video_queues_the_mp4_once(): void
    {
        Queue::fake();
        $video = $this->styledVideo();
        $video->update(['status' => 'draft']);

        SlidezzServer::actingAs($this->user)->tool(RenderVideoTool::class, ['video_id' => $video->id])->assertOk();
        SlidezzServer::actingAs($this->user)->tool(RenderVideoTool::class, ['video_id' => $video->id])->assertHasErrors();

        Queue::assertPushed(RenderVideo::class, 1);
    }
}
