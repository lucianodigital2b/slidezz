<?php

namespace Tests\Feature;

use App\Models\BetaCode;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia;
use Tests\Concerns\GrantsInternalTools;
use Tests\TestCase;

class BetaCodeTest extends TestCase
{
    use GrantsInternalTools, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        config(['services.paywall.hard' => true]);
    }

    private function code(array $attributes = []): BetaCode
    {
        return BetaCode::issue([...['days' => 30, 'credits' => 50, 'max_uses' => 1], ...$attributes])->first();
    }

    public function test_redeeming_a_code_unlocks_the_app_and_adds_credits(): void
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);
        $code = $this->code();

        $this->actingAs($user)
            ->post('/beta/redeem', ['code' => ' '.strtolower($code->code).' '])
            ->assertRedirect('/dashboard');

        $user->refresh();
        $this->assertTrue($user->hasPremiumAccess());
        $this->assertTrue($user->beta_expires_at->between(now()->addDays(29), now()->addDays(31)));
        $this->assertSame(50, $user->credits);
        $this->assertSame(1, $code->fresh()->uses);

        $this->actingAs($user)
            ->get('/dashboard')
            ->assertInertia(fn (AssertableInertia $page) => $page->component('dashboard'));
    }

    public function test_single_use_code_cannot_be_redeemed_twice(): void
    {
        $code = $this->code();
        [$first, $second] = User::factory()->count(2)->create(['onboarding_completed_at' => now()]);

        $this->actingAs($first)->post('/beta/redeem', ['code' => $code->code])->assertSessionHasNoErrors();
        $this->actingAs($second)->post('/beta/redeem', ['code' => $code->code])->assertSessionHasErrors('code');

        $this->assertFalse($second->fresh()->hasPremiumAccess());
    }

    public function test_same_user_cannot_redeem_a_shared_code_twice(): void
    {
        $code = $this->code(['max_uses' => null, 'code' => 'lancamento']);
        $user = User::factory()->create(['onboarding_completed_at' => now()]);

        $this->assertSame('LANCAMENTO', $code->code);

        $this->actingAs($user)->post('/beta/redeem', ['code' => 'LANCAMENTO'])->assertSessionHasNoErrors();
        $this->actingAs($user)->post('/beta/redeem', ['code' => 'LANCAMENTO'])->assertSessionHasErrors('code');

        $this->assertSame(50, $user->fresh()->credits);
    }

    public function test_disabled_expired_and_unknown_codes_are_rejected(): void
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);
        $disabled = $this->code(['disabled_at' => now()]);
        $expired = $this->code(['expires_at' => now()->subDay()]);

        foreach ([$disabled->code, $expired->code, 'BETA-NOPE99'] as $code) {
            $this->actingAs($user)->post('/beta/redeem', ['code' => $code])->assertSessionHasErrors('code');
        }

        $this->assertFalse($user->fresh()->hasPremiumAccess());
    }

    public function test_beta_access_ends_when_it_expires(): void
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);
        $user->forceFill(['beta_expires_at' => now()->subMinute()])->save();

        $this->assertFalse($user->hasPremiumAccess());
        $this->actingAs($user)
            ->get('/dashboard')
            ->assertInertia(fn (AssertableInertia $page) => $page->component('Paywall'));
    }

    public function test_invite_link_redeems_after_signup(): void
    {
        $code = $this->code();

        $this->get('/beta/'.$code->code)->assertRedirect('/register');

        $this->post('/register', [
            'name' => 'Tester',
            'email' => 'tester@example.com',
            'password' => 'password-Strong-123',
            'password_confirmation' => 'password-Strong-123',
        ]);

        $user = User::where('email', 'tester@example.com')->firstOrFail();
        $this->assertTrue($user->hasBetaAccess());
        $this->assertSame(1, $code->fresh()->uses);
    }

    public function test_invite_link_redeems_for_logged_in_user(): void
    {
        $code = $this->code();
        $user = User::factory()->create(['onboarding_completed_at' => now()]);

        $this->actingAs($user)->get('/beta/'.$code->code)->assertRedirect('/dashboard');

        $this->assertTrue($user->fresh()->hasBetaAccess());
    }

    public function test_only_internal_users_can_manage_codes(): void
    {
        $user = User::factory()->create(['onboarding_completed_at' => now()]);
        $user->forceFill(['lifetime_access_at' => now()])->save();

        $this->actingAs($user)->get('/beta-codes')->assertNotFound();
        $this->actingAs($user)->post('/beta-codes', ['count' => 1, 'days' => 30, 'credits' => 0])->assertNotFound();
    }

    public function test_internal_user_generates_codes(): void
    {
        $this->grantInternalTools();
        $admin = User::factory()->create(['onboarding_completed_at' => now()]);

        $this->actingAs($admin)
            ->post('/beta-codes', ['count' => 3, 'days' => 14, 'credits' => 20, 'max_uses' => 1, 'note' => 'Grupo'])
            ->assertRedirect('/beta-codes');

        $this->assertSame(3, BetaCode::where('note', 'Grupo')->where('days', 14)->count());
        $this->assertTrue(BetaCode::all()->every(fn (BetaCode $c) => preg_match('/^BETA-[A-Z2-9]{6}$/', $c->code) === 1));

        $this->actingAs($admin)
            ->get('/beta-codes')
            ->assertInertia(fn (AssertableInertia $page) => $page->component('BetaCodes')->has('codes', 3));
    }

    public function test_artisan_command_generates_codes(): void
    {
        $this->artisan('beta:codes', ['count' => 2, '--days' => 7, '--credits' => 10])->assertSuccessful();

        $this->assertSame(2, BetaCode::where('days', 7)->where('credits', 10)->count());
    }
}
