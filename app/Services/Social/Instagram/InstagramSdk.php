<?php

namespace App\Services\Social\Instagram;

use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class InstagramSdk
{
    private string $apiVersion;

    private string $baseUrl;

    public function __construct(string $apiVersion = 'v21.0', string $baseUrl = 'https://graph.instagram.com')
    {
        $this->apiVersion = $apiVersion;
        $this->baseUrl = rtrim($baseUrl, '/');
    }

    public function createImageContainer(string $accessToken, string $igUserId, string $imageUrl, string $caption = '', ?string $altText = null): string
    {
        $payload = [
            'image_url' => $imageUrl,
        ];

        if ($caption !== '') {
            $payload['caption'] = $caption;
        }

        if ($altText !== null && $altText !== '') {
            $payload['alt_text'] = $altText;
        }

        $response = $this->post($accessToken, "/{$igUserId}/media", $payload);

        return $this->extractId($response, 'image container');
    }

    public function createVideoContainer(string $accessToken, string $igUserId, string $videoUrl, string $caption = '', string $mediaType = 'REELS'): string
    {
        $payload = [
            'video_url' => $videoUrl,
            'media_type' => $mediaType,
        ];

        if ($caption !== '') {
            $payload['caption'] = $caption;
        }

        $response = $this->post($accessToken, "/{$igUserId}/media", $payload);

        return $this->extractId($response, 'video container');
    }

    public function createCarouselItemImageContainer(string $accessToken, string $igUserId, string $imageUrl): string
    {
        $response = $this->post($accessToken, "/{$igUserId}/media", [
            'image_url' => $imageUrl,
            'is_carousel_item' => true,
        ]);

        return $this->extractId($response, 'carousel child container');
    }

    public function createCarouselContainer(string $accessToken, string $igUserId, array $childContainerIds, string $caption = ''): string
    {
        $payload = [
            'media_type' => 'CAROUSEL',
            'children' => implode(',', $childContainerIds),
        ];

        if ($caption !== '') {
            $payload['caption'] = $caption;
        }

        $response = $this->post($accessToken, "/{$igUserId}/media", $payload);

        return $this->extractId($response, 'carousel container');
    }

    public function getContainerStatus(string $accessToken, string $containerId): string
    {
        $response = $this->get($accessToken, "/{$containerId}", [
            'fields' => 'status_code',
        ]);

        return (string) ($response['status_code'] ?? '');
    }

    public function publishContainer(string $accessToken, string $igUserId, string $containerId): string
    {
        $response = $this->post($accessToken, "/{$igUserId}/media_publish", [
            'creation_id' => $containerId,
        ]);

        return $this->extractId($response, 'published post');
    }

    public function getMediaInsights(string $accessToken, string $mediaId, string $metricsCsv): array
    {
        return $this->get($accessToken, "/{$mediaId}/insights", [
            'metric' => $metricsCsv,
        ]);
    }

    public function getMedia(string $accessToken, string $mediaId, string $fieldsCsv): array
    {
        return $this->get($accessToken, "/{$mediaId}", [
            'fields' => $fieldsCsv,
        ]);
    }

    /**
     * Fetch the most recent media for an IG User. The API returns
     * id, caption, media_type, permalink, timestamp, like_count, comments_count.
     *
     * @return list<array<string, mixed>>
     */
    public function listMedia(string $accessToken, string $igUserId, int $limit = 25): array
    {
        $response = $this->get($accessToken, "/{$igUserId}/media", [
            'fields' => 'id,caption,media_type,permalink,timestamp,like_count,comments_count',
            'limit' => $limit,
        ]);

        return array_values(array_filter(
            (array) ($response['data'] ?? []),
            fn ($media): bool => is_array($media),
        ));
    }

    /**
     * Private reply: a DM to the person who left the comment. Meta allows one
     * per comment, up to 7 days after it was made
     * (instagram_business_manage_messages).
     */
    public function sendPrivateReply(string $accessToken, string $igUserId, string $commentId, string $text): string
    {
        $response = $this->post($accessToken, "/{$igUserId}/messages", [
            'recipient' => ['comment_id' => $commentId],
            'message' => ['text' => $text],
        ]);

        return (string) ($response['message_id'] ?? '');
    }

    /**
     * Public reply under the comment (instagram_business_manage_comments).
     */
    public function replyToComment(string $accessToken, string $commentId, string $text): string
    {
        $response = $this->post($accessToken, "/{$commentId}/replies", ['message' => $text]);

        return $this->extractId($response, 'comment reply');
    }

    /**
     * Turn on webhook delivery for this account. The app-level subscription in
     * the Meta dashboard is not enough: each account must subscribe too.
     *
     * @param  list<string>  $fields
     */
    public function subscribeToWebhooks(string $accessToken, string $igUserId, array $fields): bool
    {
        $response = $this->post($accessToken, "/{$igUserId}/subscribed_apps", [
            'subscribed_fields' => implode(',', $fields),
        ]);

        return (bool) ($response['success'] ?? false);
    }

    private function get(string $accessToken, string $path, array $query = []): array
    {
        $url = $this->url($path);
        Log::debug('[Instagram SDK] GET request', ['url' => $url, 'query_keys' => array_keys($query)]);

        $response = Http::withToken($accessToken)
            ->acceptJson()
            ->get($url, $query);

        Log::debug('[Instagram SDK] GET response', ['url' => $url, 'status' => $response->status(), 'body' => $response->body()]);

        if ($response->failed()) {
            Log::error('[Instagram SDK] GET failed', ['url' => $url, 'status' => $response->status(), 'body' => $response->body()]);
        }

        return $response->throw()->json();
    }

    private function post(string $accessToken, string $path, array $payload = []): array
    {
        $url = $this->url($path);
        Log::debug('[Instagram SDK] POST request', ['url' => $url, 'payload' => $payload]);

        $response = Http::withToken($accessToken)
            ->acceptJson()
            ->asJson()
            ->post($url, $payload);

        Log::debug('[Instagram SDK] POST response', ['url' => $url, 'status' => $response->status(), 'body' => $response->body()]);

        if ($response->failed()) {
            Log::error('[Instagram SDK] POST failed', ['url' => $url, 'status' => $response->status(), 'body' => $response->body()]);
        }

        return $response->throw()->json();
    }

    private function url(string $path): string
    {
        $path = '/'.ltrim($path, '/');

        return "{$this->baseUrl}/{$this->apiVersion}{$path}";
    }

    private function extractId(array $response, string $context): string
    {
        if (isset($response['error'])) {
            throw new \RuntimeException(
                "Instagram API error creating {$context}: ".($response['error']['message'] ?? json_encode($response['error']))
            );
        }

        $id = $response['id'] ?? null;

        if (! $id) {
            throw new \RuntimeException("Instagram API did not return an ID for {$context}. Response: ".json_encode($response));
        }

        return (string) $id;
    }
}
