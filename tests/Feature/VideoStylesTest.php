<?php

namespace Tests\Feature;

use App\Models\User;
use App\Models\VideoProject;
use App\Models\VideoTemplate;
use App\Models\Workspace;
use App\Services\Video\VideoStyles;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class VideoStylesTest extends TestCase
{
    use RefreshDatabase;

    public function test_builtin_templates_expose_template_items(): void
    {
        $service = app(VideoStyles::class);
        $items = $service->all(123);

        $this->assertCount(3, $items);
        $this->assertSame('backdrop', $items[0]['ref']);
        $this->assertSame('Palavra gigante', $items[0]['name']);
        $this->assertSame('Giant word', $items[0]['name_en']);
        $this->assertSame('backdrop', $items[0]['style']);
        $this->assertSame('#C6FF3D', $items[0]['accent']);
        $this->assertSame('bold', $items[0]['caption_style']);
        $this->assertFalse($items[0]['custom']);
    }

    public function test_resolve_builtin_works(): void
    {
        $service = app(VideoStyles::class);
        $resolve = $service->resolve('paper', 1);

        $this->assertNotNull($resolve);
        $this->assertSame('paper', $resolve['style']);
        $this->assertSame('#E4572E', $resolve['accent']);
        $this->assertFalse($resolve['custom']);
    }

    public function test_custom_templates_are_workspace_scoped(): void
    {
        $owner = User::factory()->create();
        $otherOwner = User::factory()->create();
        $workspace = Workspace::factory()->create(['owner_id' => $owner->id]);
        $other = Workspace::factory()->create(['owner_id' => $otherOwner->id]);

        $template = VideoTemplate::factory()->create([
            'workspace_id' => $workspace->id,
            'style' => 'backdrop',
            'settings' => [
                'accent' => '#FF0000',
                'caption_style' => 'bold',
                'caption_position' => 'bottom',
                'format' => 'stories',
                'audio' => null,
            ],
        ]);

        $service = app(VideoStyles::class);

        $resolved = $service->resolve('custom:'.$template->id, $workspace->id);

        $this->assertNotNull($resolved);
        $this->assertSame('custom:'.$template->id, $resolved['ref']);
        $this->assertSame('#FF0000', $resolved['accent']);
        $this->assertTrue($resolved['custom']);

        $this->assertNull($service->resolve('custom:'.$template->id, $other->id));

        $all = $service->all($workspace->id);
        $this->assertCount(4, $all);
        $this->assertSame('custom:'.$template->id, $all[3]['ref']);
    }

    public function test_the_editor_saves_beats_while_they_are_half_written(): void
    {
        config(['filesystems.media_disk' => 'public']);
        $user = User::factory()->create(['lifetime_access_at' => now(), 'onboarding_completed_at' => now()]);
        $workspace = Workspace::factory()->create(['owner_id' => $user->id]);
        $video = VideoProject::factory()->create(['workspace_id' => $workspace->id]);

        $this->actingAs($user)->putJson("/videos/{$video->id}", [
            'format' => 'stories',
            'timeline' => [
                'clips' => [],
                'style' => ['id' => 'cards', 'accent' => '#5B8CFF'],
                'beats' => [['id' => 'b1', 'type' => 'checklist', 'start' => 1, 'end' => 1, 'text' => '', 'items' => ['']]],
            ],
        ])->assertOk();

        $beat = $video->fresh()->timeline['beats'][0];
        $this->assertSame('', $beat['text']);
        $this->assertGreaterThan($beat['start'], $beat['end']);

        $this->postJson("/videos/{$video->id}/save-template", ['name' => 'Meu'])
            ->assertCreated()
            ->assertJsonPath('name', 'Meu')
            ->assertJsonPath('accent', '#5B8CFF');

        $this->actingAs(User::factory()->create(['onboarding_completed_at' => now()]))
            ->deleteJson('/video-templates/'.VideoTemplate::sole()->id)
            ->assertForbidden();
    }
}
