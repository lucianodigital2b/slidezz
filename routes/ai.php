<?php

use App\Mcp\Servers\SlidezzServer;
use Laravel\Mcp\Facades\Mcp;

/*
|--------------------------------------------------------------------------
| MCP Servers
|--------------------------------------------------------------------------
|
| The Slidezz MCP server lets users drive their account from an MCP client.
| Two ways in, both accepted on the same URL:
|
| - OAuth (Passport): claude.ai, Claude desktop/mobile and ChatGPT add
|   https://slidezz.app/mcp as a connector, register at /oauth/register,
|   and the user approves them on the consent screen (mcp.authorize view).
| - A Sanctum personal access token created in Settings > API & MCP, sent
|   as a Bearer header by clients that allow headers (Claude Code, Cursor):
|
|   claude mcp add --transport http slidezz https://slidezz.app/mcp |       --header "Authorization: Bearer <token>"
|
| Sanctum is tried first: Passport's guard blanks the Authorization header
| when it fails to parse a token, which would hide a Sanctum token.
|
*/

Mcp::oauthRoutes();

Mcp::web('/mcp', SlidezzServer::class)
    ->middleware(['auth:sanctum,api', 'throttle:120,1']);
