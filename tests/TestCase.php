<?php

namespace Tests;

use Illuminate\Foundation\Testing\TestCase as BaseTestCase;
use Laravel\Fortify\Features;
use phpseclib4\Crypt\RSA;

abstract class TestCase extends BaseTestCase
{
    /** @var array{private: string, public: string}|null RSA pair shared by every test in the process. */
    private static ?array $passportKeys = null;

    protected function setUp(): void
    {
        parent::setUp();

        // Passport (OAuth for the MCP connectors) needs signing keys; in
        // production they live in storage/oauth-*.key, created by deploy.sh.
        self::$passportKeys ??= (function (): array {
            $private = RSA::createKey(2048);

            return ['private' => (string) $private, 'public' => (string) $private->getPublicKey()];
        })();

        config([
            'passport.private_key' => self::$passportKeys['private'],
            'passport.public_key' => self::$passportKeys['public'],
        ]);
    }

    protected function skipUnlessFortifyHas(string $feature, ?string $message = null): void
    {
        if (! Features::enabled($feature)) {
            $this->markTestSkipped($message ?? "Fortify feature [{$feature}] is not enabled.");
        }
    }
}
