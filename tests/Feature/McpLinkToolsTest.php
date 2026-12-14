<?php

namespace Tests\Feature;

use App\Mcp\Servers\SlidezzServer;
use App\Mcp\Tools\BuildSlideshowTool;
use App\Mcp\Tools\FetchTiktokTool;
use App\Mcp\Tools\SearchImagesTool;
use App\Models\AgentAsset;
use App\Models\AgentConversation;
use App\Models\ContentProject;
use App\Models\User;
use App\Models\Workspace;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Storage;
use Tests\TestCase;

class McpLinkToolsTest extends TestCase
{
    use RefreshDatabase;

    private User $user;

    private Workspace $workspace;

    protected function setUp(): void
    {
        parent::setUp();

        config(['filesystems.media_disk' => 'public']);
        Storage::fake('public');

        $this->user = User::factory()->canPost()->create(['lifetime_access_at' => now()]);
        $this->workspace = Workspace::factory()->create(['owner_id' => $this->user->id]);
    }

    public function test_fetch_tiktok_needs_a_paid_plan(): void
    {
        $free = User::factory()->create();
        Workspace::factory()->create(['owner_id' => $free->id]);

        SlidezzServer::actingAs($free)
            ->tool(FetchTiktokTool::class, ['url' => 'https://www.tiktok.com/@creator/photo/123'])
            ->assertHasErrors();

        $this->assertSame(0, AgentConversation::count());
    }

    public function test_fetch_tiktok_creates_a_draft_with_the_slides(): void
    {
        $this->fakeTikwm();

        SlidezzServer::actingAs($this->user)
            ->tool(FetchTiktokTool::class, ['url' => 'https://www.tiktok.com/@creator/photo/123'])
            ->assertOk()
            ->assertSee(['"caption":"Viagem barata"', '"slide_count":2', '"views":100']);

        $draft = AgentConversation::sole();
        $this->assertSame($this->user->id, $draft->user_id);
        $this->assertSame(2, $draft->assets()->where('kind', 'source')->count());
        $this->assertSame(0, $draft->messages()->count());
    }

    public function test_fetch_tiktok_rejects_other_links_and_leaves_no_draft(): void
    {
        SlidezzServer::actingAs($this->user)
            ->tool(FetchTiktokTool::class, ['url' => 'https://example.com/post'])
            ->assertHasErrors();

        $this->assertSame(0, AgentConversation::count());
    }

    public function test_drafts_stay_out_of_the_agent_list(): void
    {
        $this->fakeTikwm();

        SlidezzServer::actingAs($this->user)
            ->tool(FetchTiktokTool::class, ['url' => 'https://www.tiktok.com/@creator/photo/123'])
            ->assertOk();

        $this->actingAs($this->user)
            ->get(route('agent.index'))
            ->assertInertia(fn ($page) => $page->has('conversations', 0));
    }

    public function test_build_slideshow_renders_and_returns_urls_to_publish(): void
    {
        // The renderer downloads each photo by URL; the fake disk gives relative URLs.
        Http::fake(['*' => Http::response($this->photoBinary(), 200, ['Content-Type' => 'image/jpeg'])]);

        $draft = $this->draftWithSearchPhotos(2);
        $ids = $draft->assets()->pluck('id')->all();

        SlidezzServer::actingAs($this->user)
            ->tool(BuildSlideshowTool::class, [
                'draft_id' => $draft->id,
                'title' => 'Viagem',
                'caption' => 'Legenda #viagem',
                'slides' => [
                    ['text' => '3 destinos baratos', 'asset_id' => $ids[0]],
                    ['text' => 'O primeiro é Paraty', 'asset_id' => $ids[1]],
                ],
            ])
            ->assertOk()
            ->assertSee(['"content_project_id"', '"image_urls"']);

        $project = ContentProject::sole();
        $this->assertSame('ready', $project->status);
        $this->assertSame($this->workspace->id, $project->workspace_id);
        $this->assertCount(2, $project->script_data['image_urls']);
        $this->assertSame($project->id, $draft->refresh()->content_project_id);
    }

    public function test_build_slideshow_refuses_the_original_tiktok_photos(): void
    {
        $this->fakeTikwm();

        SlidezzServer::actingAs($this->user)
            ->tool(FetchTiktokTool::class, ['url' => 'https://www.tiktok.com/@creator/photo/123'])
            ->assertOk();

        $draft = AgentConversation::sole();
        $ids = $draft->assets()->pluck('id')->all();

        SlidezzServer::actingAs($this->user)
            ->tool(BuildSlideshowTool::class, [
                'draft_id' => $draft->id,
                'title' => 'Copia',
                'slides' => [
                    ['text' => 'a', 'asset_id' => $ids[0]],
                    ['text' => 'b', 'asset_id' => $ids[1]],
                ],
            ])
            ->assertHasErrors();

        $this->assertSame(0, ContentProject::count());
    }

    public function test_cannot_use_another_users_draft(): void
    {
        $draft = $this->draftWithSearchPhotos(2);
        $ids = $draft->assets()->pluck('id')->all();

        $other = User::factory()->create(['lifetime_access_at' => now()]);
        Workspace::factory()->create(['owner_id' => $other->id]);

        SlidezzServer::actingAs($other)
            ->tool(BuildSlideshowTool::class, [
                'draft_id' => $draft->id,
                'title' => 'Roubo',
                'slides' => [
                    ['text' => 'a', 'asset_id' => $ids[0]],
                    ['text' => 'b', 'asset_id' => $ids[1]],
                ],
            ])
            ->assertHasErrors(['Draft not found.']);

        SlidezzServer::actingAs($other)
            ->tool(SearchImagesTool::class, ['query' => 'beach', 'draft_id' => $draft->id])
            ->assertHasErrors(['Draft not found.']);

        $this->assertSame(0, ContentProject::count());
    }

    private function fakeTikwm(): void
    {
        Http::fake([
            'www.tikwm.com/api/*' => Http::response([
                'data' => [
                    'images' => ['https://example.com/photo-1.jpg', 'https://example.com/photo-2.jpg'],
                    'title' => 'Viagem barata',
                    'author' => ['nickname' => 'creator'],
                    'music' => ['title' => 'song'],
                    'play_count' => 100,
                    'digg_count' => 10,
                ],
            ]),
            'example.com/photo-*' => Http::response($this->photoBinary(), 200, ['Content-Type' => 'image/jpeg']),
        ]);
    }

    private function draftWithSearchPhotos(int $count): AgentConversation
    {
        $draft = AgentConversation::create([
            'user_id' => $this->user->id,
            'workspace_id' => $this->workspace->id,
            'title' => 'MCP: draft',
            'status' => 'idle',
        ]);

        for ($i = 1; $i <= $count; $i++) {
            $path = "agent/{$draft->id}/search-{$i}.jpg";
            Storage::disk('public')->put($path, $this->photoBinary());

            AgentAsset::create([
                'agent_conversation_id' => $draft->id,
                'kind' => 'search',
                'url' => Storage::disk('public')->url($path),
                'path' => $path,
                'meta' => [],
            ]);
        }

        return $draft;
    }

    private function photoBinary(): string
    {
        $image = imagecreatetruecolor(1080, 1920);
        imagefill($image, 0, 0, imagecolorallocate($image, 90, 90, 90));

        ob_start();
        imagejpeg($image, null, 80);
        imagedestroy($image);

        return (string) ob_get_clean();
    }
}
