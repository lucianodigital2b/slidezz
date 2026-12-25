<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Str;
use Illuminate\Testing\TestResponse;
use Inertia\Testing\AssertableInertia as Assert;
use Tests\TestCase;

/**
 * The OAuth flow claude.ai and ChatGPT use to add https://slidezz.app/mcp as a
 * connector: discovery, dynamic client registration, consent, PKCE code
 * exchange and the Bearer call to /mcp.
 */
class McpOAuthTest extends TestCase
{
    use RefreshDatabase;

    private const CLAUDE_CALLBACK = 'https://claude.ai/api/mcp/auth_callback';

    public function test_unauthenticated_mcp_request_points_to_the_oauth_metadata(): void
    {
        $response = $this->postJson('/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => 'tools/list'])
            ->assertUnauthorized();

        $this->assertStringContainsString(
            'resource_metadata="'.url('/.well-known/oauth-protected-resource/mcp').'"',
            $response->headers->get('WWW-Authenticate'),
        );
    }

    public function test_discovery_metadata_lists_the_oauth_endpoints(): void
    {
        $this->getJson('/.well-known/oauth-protected-resource/mcp')
            ->assertOk()
            ->assertJsonPath('resource', url('/mcp'))
            ->assertJsonPath('authorization_servers.0', url('/'));

        $this->getJson('/.well-known/oauth-authorization-server')
            ->assertOk()
            ->assertJsonPath('authorization_endpoint', url('/oauth/authorize'))
            ->assertJsonPath('token_endpoint', url('/oauth/token'))
            ->assertJsonPath('registration_endpoint', url('/oauth/register'))
            ->assertJsonPath('code_challenge_methods_supported', ['S256']);
    }

    public function test_claude_and_chatgpt_can_register_but_other_domains_cannot(): void
    {
        $this->postJson('/oauth/register', ['client_name' => 'Claude', 'redirect_uris' => [self::CLAUDE_CALLBACK]])
            ->assertCreated();

        $this->postJson('/oauth/register', [
            'client_name' => 'ChatGPT',
            'redirect_uris' => ['https://chatgpt.com/connector_platform_oauth_redirect'],
        ])->assertCreated();

        $this->postJson('/oauth/register', ['client_name' => 'Evil', 'redirect_uris' => ['https://evil.example/callback']])
            ->assertStatus(400)
            ->assertJsonPath('error', 'invalid_redirect_uri');
    }

    public function test_full_connector_flow_gives_a_token_that_works_on_mcp_and_can_be_disconnected(): void
    {
        $user = User::factory()->create();

        ['client_id' => $clientId, 'access_token' => $accessToken] = $this->connect($user);

        $this->callMcp($accessToken)->assertOk()->assertJsonFragment(['name' => 'create_post']);

        // The connected app shows up in Settings > API & MCP...
        $this->actingAs($user)->get(route('api-tokens.edit'))
            ->assertInertia(fn (Assert $page) => $page
                ->has('connectedApps', 1)
                ->where('connectedApps.0.id', $clientId)
                ->where('connectedApps.0.name', 'Claude'));

        // ...and disconnecting it kills the token.
        $this->actingAs($user)->delete(route('api-tokens.disconnect', $clientId))
            ->assertRedirect(route('api-tokens.edit'));

        $this->resetAuth();
        $this->callMcp($accessToken)->assertUnauthorized();

        $this->actingAs($user)->get(route('api-tokens.edit'))
            ->assertInertia(fn (Assert $page) => $page->has('connectedApps', 0));
    }

    public function test_users_cannot_disconnect_someone_elses_app(): void
    {
        $owner = User::factory()->create();
        ['client_id' => $clientId, 'access_token' => $accessToken] = $this->connect($owner);

        $this->actingAs(User::factory()->create())->delete(route('api-tokens.disconnect', $clientId));

        $this->resetAuth();
        $this->callMcp($accessToken)->assertOk();
    }

    public function test_consent_screen_requires_login(): void
    {
        $clientId = $this->postJson('/oauth/register', ['client_name' => 'Claude', 'redirect_uris' => [self::CLAUDE_CALLBACK]])
            ->json('client_id');

        $this->get('/oauth/authorize?'.http_build_query([
            'client_id' => $clientId,
            'redirect_uri' => self::CLAUDE_CALLBACK,
            'response_type' => 'code',
            'scope' => 'mcp:use',
            'code_challenge' => $this->challenge(Str::random(64)),
            'code_challenge_method' => 'S256',
        ]))->assertRedirect(route('login'));
    }

    /**
     * Run the connector flow the way claude.ai does and return the client id
     * and access token.
     *
     * @return array{client_id: string, access_token: string}
     */
    private function connect(User $user): array
    {
        $clientId = $this->postJson('/oauth/register', ['client_name' => 'Claude', 'redirect_uris' => [self::CLAUDE_CALLBACK]])
            ->assertCreated()
            ->json('client_id');

        $verifier = Str::random(64);

        $consent = $this->actingAs($user)->get('/oauth/authorize?'.http_build_query([
            'client_id' => $clientId,
            'redirect_uri' => self::CLAUDE_CALLBACK,
            'response_type' => 'code',
            'scope' => 'mcp:use',
            'state' => 'state-123',
            'code_challenge' => $this->challenge($verifier),
            'code_challenge_method' => 'S256',
            'resource' => url('/mcp'),
        ]))->assertOk()->assertSee('Claude')->assertSee($user->email);

        $redirect = $this->post('/oauth/authorize', [
            'state' => '',
            'client_id' => $clientId,
            'auth_token' => $consent->viewData('authToken'),
        ])->assertRedirect()->headers->get('Location');

        $this->assertStringStartsWith(self::CLAUDE_CALLBACK.'?', $redirect);
        parse_str((string) parse_url($redirect, PHP_URL_QUERY), $query);
        $this->assertSame('state-123', $query['state']);

        $this->resetAuth();

        $accessToken = $this->post('/oauth/token', [
            'grant_type' => 'authorization_code',
            'client_id' => $clientId,
            'redirect_uri' => self::CLAUDE_CALLBACK,
            'code_verifier' => $verifier,
            'code' => $query['code'],
        ])->assertOk()->assertJsonStructure(['access_token', 'refresh_token', 'expires_in'])->json('access_token');

        return ['client_id' => $clientId, 'access_token' => $accessToken];
    }

    private function callMcp(string $token): TestResponse
    {
        return $this->withToken($token)->postJson('/mcp', ['jsonrpc' => '2.0', 'id' => 1, 'method' => 'tools/list']);
    }

    /** Forget the logged-in web user so /mcp has to authenticate the Bearer token. */
    private function resetAuth(): void
    {
        $this->app['auth']->forgetGuards();
        $this->flushSession();
    }

    private function challenge(string $verifier): string
    {
        return rtrim(strtr(base64_encode(hash('sha256', $verifier, true)), '+/', '-_'), '=');
    }
}
