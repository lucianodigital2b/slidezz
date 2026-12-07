<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class InternalToolsGateTest extends TestCase
{
    use RefreshDatabase;

    /**
     * @return list<string>
     */
    private function internalPages(): array
    {
        return ['/analytics', '/reports', '/ugc', '/app-screenshots/create', '/media-library'];
    }

    public function test_internal_tools_answer_404_to_the_public(): void
    {
        config(['services.internal.user_ids' => '']);
        $user = User::factory()->canPost()->create();

        foreach ($this->internalPages() as $url) {
            $this->actingAs($user)->get($url)->assertNotFound();
        }

        $this->actingAs($user)->get('/dashboard')
            ->assertInertia(fn ($page) => $page->where('internalTools', false));
    }

    public function test_listed_user_opens_internal_tools(): void
    {
        $user = User::factory()->canPost()->create();
        config(['services.internal.user_ids' => (string) $user->id]);

        foreach ($this->internalPages() as $url) {
            $this->actingAs($user)->get($url)->assertOk();
        }

        $this->actingAs($user)->get('/dashboard')
            ->assertInertia(fn ($page) => $page->where('internalTools', true));
    }
}
