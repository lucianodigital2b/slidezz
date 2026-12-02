<?php

namespace App\Mcp\Tools;

use App\Http\Middleware\EnsureCanPost;
use App\Services\Posts\PostService;
use Illuminate\Auth\Access\AuthorizationException;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Validation\ValidationException;
use Laravel\Mcp\Request;
use Laravel\Mcp\Response;
use Laravel\Mcp\Server\Attributes\Description;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Tool;

#[Description('Schedule a post on a connected social account (TikTok, Instagram or Facebook Page). Requires social_account_id and publish_at. Provide exactly one of image_urls (array of HTTPS URLs), video_url (HTTPS URL of an mp4 or mov) or content_project_id (an existing ready slideshow). Instagram carousels need 2+ images; one image on Instagram becomes a single image post. A video becomes a Reel on Instagram and a video on a Facebook Page; on TikTok it lands as a draft in the creator\'s TikTok inbox without the caption, and they post it from the app. Videos: up to 300 MB, 3 seconds to 15 minutes, downloaded within 45 seconds. To send a local video file instead of a URL, use the REST API: POST https://slidezz.app/api/posts as multipart with a "video" file field and the same token. Always confirm account, time, and caption with the user first.')]
#[Name('create_post')]
class CreatePostTool extends Tool
{
    public function handle(Request $request): Response
    {
        $user = $request->user();

        if (! $user) {
            return Response::error('Unauthenticated. Provide a valid Slidezz personal access token as a Bearer token.');
        }

        if (! $user->canPost()) {
            return Response::error(EnsureCanPost::MESSAGE);
        }

        $validated = $request->validate([
            'social_account_id' => ['required', 'integer'],
            'publish_at' => ['required', 'date', 'after:now'],
            'caption' => ['nullable', 'string', 'max:5000'],
            'title' => ['nullable', 'string', 'max:255'],
            'image_urls' => ['required_without_all:content_project_id,video_url', 'array', 'min:1', 'max:35'],
            'image_urls.*' => ['string', 'url'],
            'video_url' => ['required_without_all:content_project_id,image_urls', 'string', 'url'],
            'content_project_id' => ['required_without_all:image_urls,video_url', 'integer'],
        ]);

        $given = array_values(array_filter(['image_urls', 'video_url', 'content_project_id'], fn (string $key) => isset($validated[$key])));

        if (count($given) > 1) {
            throw ValidationException::withMessages([$given[1] => 'Provide only one of image_urls, video_url or content_project_id.']);
        }

        if ($given === []) {
            throw ValidationException::withMessages(['image_urls' => 'Provide one of image_urls, video_url or content_project_id.']);
        }

        try {
            if (isset($validated['video_url'])) {
                $schedule = app(PostService::class)->createFromVideoUrl(
                    $user,
                    $validated['social_account_id'],
                    $validated['publish_at'],
                    $validated['caption'] ?? null,
                    $validated['title'] ?? null,
                    $validated['video_url'],
                );
            } elseif (isset($validated['image_urls'])) {
                $schedule = app(PostService::class)->createFromImageUrls(
                    $user,
                    $validated['social_account_id'],
                    $validated['publish_at'],
                    $validated['caption'] ?? null,
                    $validated['title'] ?? null,
                    $validated['image_urls'],
                );
            } else {
                $schedule = app(PostService::class)->createFromProject(
                    $user,
                    $validated['social_account_id'],
                    $validated['publish_at'],
                    $validated['caption'] ?? null,
                    $validated['content_project_id'],
                );
            }

            return Response::json(['data' => app(PostService::class)->present($schedule)]);
        } catch (ModelNotFoundException $e) {
            return Response::error('Not found.');
        } catch (AuthorizationException $e) {
            return Response::error('Not allowed.');
        }
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'social_account_id' => $schema->integer()->description('ID of the social account to post to (from list_social_accounts).')->min(1)->required(),
            'publish_at' => $schema->string()->description('ISO 8601 datetime (UTC or with offset). Include an offset like -03:00 or Z, otherwise it is read as UTC.')->required(),
            'caption' => $schema->string()->max(5000)->description('Optional caption text.')->nullable(),
            'title' => $schema->string()->max(255)->description('Optional title.')->nullable(),
            'image_urls' => $schema->array()->items($schema->string())->min(1)->max(35)->description('Array of HTTPS image URLs. Provide only one of image_urls, video_url or content_project_id. Instagram carousels need 2+; one image on Instagram becomes single image post.')->nullable(),
            'video_url' => $schema->string()->description('HTTPS URL of an mp4 or mov video (up to 300 MB, 3 s to 15 min). Instagram: Reel. Facebook Page: video. TikTok: draft in the creator\'s inbox, without caption. Provide only one of image_urls, video_url or content_project_id.')->nullable(),
            'content_project_id' => $schema->integer()->min(1)->description('ID of an existing ready project (e.g., from generate_slideshow/get_slideshow). Provide only one of image_urls, video_url or content_project_id.')->nullable(),
        ];
    }
}
