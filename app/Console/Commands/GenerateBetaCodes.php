<?php

namespace App\Console\Commands;

use App\Models\BetaCode;
use Illuminate\Console\Command;

class GenerateBetaCodes extends Command
{
    protected $signature = 'beta:codes
        {count=1 : How many single-use codes to create}
        {--days=30 : Days of full access per redemption}
        {--credits=50 : Image credits added per redemption}
        {--uses=1 : Redemptions allowed per code (0 = unlimited)}
        {--code= : Custom shared code, e.g. LANCAMENTO (creates one code)}
        {--note= : Who the codes are for}
        {--list : List the existing codes instead}';

    protected $description = 'Create (or list) beta tester access codes';

    public function handle(): int
    {
        if ($this->option('list')) {
            $this->table(
                ['Code', 'Note', 'Days', 'Credits', 'Uses', 'Status'],
                BetaCode::latest('id')->get()->map(fn (BetaCode $c) => [
                    $c->code, $c->note, $c->days, $c->credits,
                    $c->uses.'/'.($c->max_uses ?? '∞'),
                    $c->isUsable() ? 'ok' : 'off',
                ]),
            );

            return self::SUCCESS;
        }

        $uses = (int) $this->option('uses');

        $codes = BetaCode::issue([
            'code' => $this->option('code'),
            'note' => $this->option('note'),
            'days' => max(1, (int) $this->option('days')),
            'credits' => max(0, (int) $this->option('credits')),
            'max_uses' => $uses > 0 ? $uses : null,
        ], (int) $this->argument('count'));

        $this->table(['Code', 'Link'], $codes->map(fn (BetaCode $c) => [$c->code, $c->link()]));

        return self::SUCCESS;
    }
}
