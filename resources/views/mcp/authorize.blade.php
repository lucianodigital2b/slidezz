@php
    // Account language first (Settings > Appearance & language), else the browser's.
    $pt = in_array($user->locale, \App\Models\User::LOCALES, true)
        ? $user->locale === 'pt'
        : request()->getPreferredLanguage(['pt', 'en']) === 'pt';
    $t = fn (string $pt_text, string $en_text) => $pt ? $pt_text : $en_text;
@endphp
<!DOCTYPE html>
<html lang="{{ $pt ? 'pt-BR' : 'en' }}">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex">

    <script>
        if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
            document.documentElement.classList.add('dark');
        }
    </script>

    <style>
        html { background-color: oklch(1 0 0); }
        html.dark { background-color: oklch(0.145 0 0); }
    </style>

    <title>{{ $t('Conectar', 'Connect') }} {{ $client->name }} - Slidezz</title>

    <link rel="icon" href="/favicon.ico" sizes="any">
    <link rel="icon" href="/favicon.svg" type="image/svg+xml">
    <link rel="apple-touch-icon" href="/apple-touch-icon.png">

    <link rel="preconnect" href="https://fonts.bunny.net">
    <link href="https://fonts.bunny.net/css?family=instrument-sans:400,500,600" rel="stylesheet" />

    @vite(['resources/css/app.css'])
</head>
<body class="font-sans antialiased bg-background text-foreground">
<main class="min-h-screen flex items-center justify-center p-4">
    <div class="w-full max-w-md rounded-xl border bg-card text-card-foreground shadow-sm">
        <div class="flex flex-col items-center gap-3 p-6 text-center">
            <img src="/favicon.svg" alt="Slidezz" class="h-12 w-12">

            <h1 class="text-xl font-semibold tracking-tight">
                {{ $t('Conectar', 'Connect') }} {{ $client->name }} {{ $t('ao Slidezz?', 'to Slidezz?') }}
            </h1>

            <p class="text-sm text-muted-foreground">
                {{ $t(
                    'Com isso, ele vai poder ver suas contas conectadas, projetos e posts, gerar slideshows e criar, editar, agendar e apagar posts em seu nome.',
                    'It will be able to see your connected accounts, projects and posts, generate slideshows, and create, edit, schedule and delete posts on your behalf.'
                ) }}
            </p>
        </div>

        <div class="px-6">
            <div class="rounded-lg border bg-muted/50 p-4">
                <p class="text-sm text-muted-foreground">{{ $t('Conta', 'Account') }}</p>
                <p class="font-medium break-all">{{ $user->email }}</p>
            </div>

            <p class="mt-3 text-xs text-muted-foreground">
                {{ $t(
                    'Você pode desconectar quando quiser em Configurações > API & MCP.',
                    'You can disconnect at any time in Settings > API & MCP.'
                ) }}
            </p>
        </div>

        <div class="flex items-center gap-3 p-6">
            <form method="POST" action="{{ route('passport.authorizations.deny') }}" class="flex-1">
                @csrf
                @method('DELETE')
                <input type="hidden" name="state" value="">
                <input type="hidden" name="client_id" value="{{ $client->id }}">
                <input type="hidden" name="auth_token" value="{{ $authToken }}">
                <button type="submit" class="inline-flex h-10 w-full items-center justify-center rounded-md border border-input bg-background px-4 text-sm font-medium transition-colors hover:bg-accent hover:text-accent-foreground">
                    {{ $t('Cancelar', 'Cancel') }}
                </button>
            </form>

            <form method="POST" action="{{ route('passport.authorizations.approve') }}" class="flex-1" id="authorizeForm">
                @csrf
                <input type="hidden" name="state" value="">
                <input type="hidden" name="client_id" value="{{ $client->id }}">
                <input type="hidden" name="auth_token" value="{{ $authToken }}">
                <button type="submit" id="authorizeButton" class="inline-flex h-10 w-full items-center justify-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90 disabled:opacity-60">
                    {{ $t('Autorizar', 'Authorize') }}
                </button>
            </form>
        </div>
    </div>
</main>

<script>
    document.getElementById('authorizeForm').addEventListener('submit', function () {
        var button = document.getElementById('authorizeButton');
        button.disabled = true;
        button.textContent = @json($t('Conectando...', 'Connecting...'));
    });
</script>
</body>
</html>
