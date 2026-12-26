<?php

namespace App\Mcp\Servers;

use App\Mcp\Tools\BuildSlideshowTool;
use App\Mcp\Tools\CreatePostTool;
use App\Mcp\Tools\CreateVideoTool;
use App\Mcp\Tools\DeletePostTool;
use App\Mcp\Tools\DuplicatePostTool;
use App\Mcp\Tools\EditVideoTool;
use App\Mcp\Tools\FetchTiktokTool;
use App\Mcp\Tools\GenerateImageTool;
use App\Mcp\Tools\GenerateSlideshowTool;
use App\Mcp\Tools\GetSlideshowTool;
use App\Mcp\Tools\GetVideoTool;
use App\Mcp\Tools\ListBrollTool;
use App\Mcp\Tools\ListPostsTool;
use App\Mcp\Tools\ListProjectsTool;
use App\Mcp\Tools\ListSocialAccountsTool;
use App\Mcp\Tools\ListVideoTemplatesTool;
use App\Mcp\Tools\OrganizeBrollTool;
use App\Mcp\Tools\RenderVideoTool;
use App\Mcp\Tools\SaveVideoTemplateTool;
use App\Mcp\Tools\SearchImagesTool;
use App\Mcp\Tools\UpdatePostTool;
use Laravel\Mcp\Server;
use Laravel\Mcp\Server\Attributes\Instructions;
use Laravel\Mcp\Server\Attributes\Name;
use Laravel\Mcp\Server\Attributes\Version;

#[Name('Slidezz')]
#[Version('1.0.0')]
#[Instructions('Slidezz is a TikTok and Instagram carousel creator and scheduler. Typical flow: list_social_accounts to get account IDs, then generate_slideshow to create a carousel, poll get_slideshow until status is ready, and finally create_post with the content_project_id. Alternatively, create_post can accept image_urls directly. To recreate a post from a link: fetch_tiktok with the TikTok URL (for any other page, read it yourself), then search_images or generate_image for new photos, build_slideshow with the rewritten text, show the slides to the user, and create_post (TikTok: content_project_id; Instagram or Facebook Page: image_urls). Always confirm account, publish time, and caption with the user before scheduling or deleting. All times are UTC unless an explicit offset like -03:00 or Z is provided. To edit a talking-head video: list_video_templates and let the user pick a style, create_video, give the user upload_url and wait until they say the recording was sent, get_video until status is edited, show the preview frames and the beats, apply changes with edit_video, call render_video once the user approves, get_video until status is ready, then share video_url and offer create_post. Offer save_video_template when the user likes a look they changed.')]
class SlidezzServer extends Server
{
    /** Every tool fits in the first tools/list page: some clients never ask for the second. */
    public int $defaultPaginationLength = 50;

    /**
     * The tools exposed by this server.
     *
     * @var array<int, class-string>
     */
    protected array $tools = [
        ListProjectsTool::class,
        ListSocialAccountsTool::class,
        ListPostsTool::class,
        GenerateSlideshowTool::class,
        GetSlideshowTool::class,
        FetchTiktokTool::class,
        SearchImagesTool::class,
        GenerateImageTool::class,
        BuildSlideshowTool::class,
        CreatePostTool::class,
        UpdatePostTool::class,
        DuplicatePostTool::class,
        DeletePostTool::class,
        ListVideoTemplatesTool::class,
        CreateVideoTool::class,
        GetVideoTool::class,
        EditVideoTool::class,
        SaveVideoTemplateTool::class,
        RenderVideoTool::class,
        ListBrollTool::class,
        OrganizeBrollTool::class,
    ];

    /**
     * The resources exposed by this server.
     *
     * @var array<int, class-string>
     */
    protected array $resources = [
        //
    ];

    /**
     * The prompts exposed by this server.
     *
     * @var array<int, class-string>
     */
    protected array $prompts = [
        //
    ];
}
