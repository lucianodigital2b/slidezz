<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\TestCase;

class HardPaywallTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.paywall.hard' => true]);
    }

    public function test_non_premium_user_sees_paywall_on_dashboard(): void
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);

        $this->actingAs($user)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Paywall'));
    }

    public function test_non_premium_user_is_redirected_to_dashboard_from_generate(): void
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);

        $this->actingAs($user)
            ->get('/generate')
            ->assertRedirect('/dashboard');
    }

    public function test_non_premium_user_cannot_generate_image_via_json(): void
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);

        $this->actingAs($user)
            ->postJson('/carousel/generate-image', ['prompt' => 'Um gato astronauta'])
            ->assertStatus(402)
            ->assertJson(['error' => 'premium_required']);
    }

    public function test_premium_user_gets_dashboard_component(): void
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);
        $user->forceFill(['lifetime_access_at' => now()])->save();

        $this->actingAs($user)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('dashboard'));
    }

    public function test_premium_user_can_access_generate(): void
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);
        $user->forceFill(['lifetime_access_at' => now()])->save();

        $this->actingAs($user)
            ->get('/generate')
            ->assertOk();
    }

    public function test_soft_paywall_allows_non_premium_dashboard(): void
    {
        config(['services.paywall.hard' => false]);

        $user = User::factory()->create(['onboarding_completed_at' => now()]);

        $this->actingAs($user)
            ->get('/dashboard')
            ->assertOk()
            ->assertInertia(fn (AssertableInertia $page) => $page->component('dashboard'));
    }

    public function test_internal_user_bypasses_paywall(): void
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);
        config(['services.internal.user_ids' => (string) $user->id]);

        $this->actingAs($user)
            ->get('/generate')
            ->assertOk();
    }

    public function test_billing_page_stays_reachable_for_non_premium(): void
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);

        $this->actingAs($user)
            ->get('/settings/billing')
            ->assertOk();
    }
}
