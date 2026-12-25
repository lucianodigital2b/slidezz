<?php

namespace App\Services\Video;

use App\Models\VideoProject;
use App\Models\VideoTemplate;
use Illuminate\Support\Arr;

class VideoStyles
{
    public const STYLE_IDS = ['backdrop', 'cards', 'paper'];

    /**
     * @return list<array{ref: string, name: string, name_en: string, description: string, style: string, accent: string, caption_style: string, caption_position: string, format: string, audio: array{src: string, volume: float}|null, needs_matte: bool, custom: false}>
     */
    public function builtins(): array
    {
        return [
            [
                'ref' => 'backdrop',
                'name' => 'Palavra gigante',
                'name_en' => 'Giant word',
                'description' => 'Giant uppercase word behind the speaker, captions word by word.',
                'style' => 'backdrop',
                'accent' => '#C6FF3D',
                'caption_style' => 'bold',
                'caption_position' => 'bottom',
                'format' => 'stories',
                'audio' => null,
                'needs_matte' => true,
                'custom' => false,
            ],
            [
                'ref' => 'cards',
                'name' => 'Cards',
                'name_en' => 'Cards',
                'description' => 'Glassy cards, number counters and checklists enter on the spoken word.',
                'style' => 'cards',
                'accent' => '#5B8CFF',
                'caption_style' => 'clean',
                'caption_position' => 'bottom',
                'format' => 'stories',
                'audio' => null,
                'needs_matte' => false,
                'custom' => false,
            ],
            [
                'ref' => 'paper',
                'name' => 'Papel',
                'name_en' => 'Paper',
                'description' => 'Warm paper background with hand-drawn SVG marks and big type.',
                'style' => 'paper',
                'accent' => '#E4572E',
                'caption_style' => 'clean',
                'caption_position' => 'bottom',
                'format' => 'stories',
                'audio' => null,
                'needs_matte' => false,
                'custom' => false,
            ],
        ];
    }

    /**
     * Resolve a template reference ("backdrop" or "custom:<id>") for a workspace.
     *
     * @return array{ref: string, name: string, name_en: string, style: string, accent: string, caption_style: string, caption_position: string, format: string, audio: array{src: string, volume: float}|null, needs_matte: bool, custom: bool}|null
     */
    public function resolve(string $ref, int $workspaceId): ?array
    {
        foreach ($this->builtins() as $builtin) {
            if ($builtin['ref'] === $ref) {
                return Arr::except($builtin, ['description']);
            }
        }

        if (! str_starts_with($ref, 'custom:')) {
            return null;
        }

        $id = (int) substr($ref, 7);

        if ($id <= 0) {
            return null;
        }

        $template = VideoTemplate::whereKey($id)
            ->where('workspace_id', $workspaceId)
            ->first();

        return $template ? $this->fromTemplate($template) : null;
    }

    /**
     * @return list<array{ref: string, name: string, name_en: string, style: string, accent: string, caption_style: string, custom: bool}>
     */
    public function all(int $workspaceId): array
    {
        $items = array_map(fn (array $builtin): array => $this->toTemplateItem($builtin), $this->builtins());

        $customTemplates = VideoTemplate::where('workspace_id', $workspaceId)
            ->latest()
            ->get();

        foreach ($customTemplates as $template) {
            $items[] = $this->toTemplateItem($this->fromTemplate($template));
        }

        return $items;
    }

    /**
     * @return array{ref: string, name: string, name_en: string, style: string, accent: string, caption_style: string, caption_position: string, format: string, audio: array{src: string, volume: float}|null, needs_matte: bool, custom: true}
     */
    private function fromTemplate(VideoTemplate $template): array
    {
        $settings = $template->settings;
        $base = Arr::first($this->builtins(), fn (array $builtin): bool => $builtin['style'] === $template->style)
            ?? [
                'accent' => '#C6FF3D',
                'caption_style' => 'bold',
                'caption_position' => 'bottom',
                'format' => 'stories',
                'audio' => null,
                'needs_matte' => false,
            ];

        return [
            'ref' => 'custom:'.$template->id,
            'name' => (string) $template->name,
            'name_en' => (string) $template->name,
            'style' => (string) $template->style,
            'accent' => (string) ($settings['accent'] ?? $base['accent']),
            'caption_style' => (string) ($settings['caption_style'] ?? $base['caption_style']),
            'caption_position' => (string) ($settings['caption_position'] ?? $base['caption_position']),
            'format' => (string) ($settings['format'] ?? $base['format']),
            'audio' => $settings['audio'] ?? null,
            'needs_matte' => (bool) ($base['needs_matte'] ?? false),
            'custom' => true,
        ];
    }

    /**
     * @param  array<string, mixed>  $template
     * @return array{ref: string, name: string, name_en: string, style: string, accent: string, caption_style: string, custom: bool}
     */
    private function toTemplateItem(array $template): array
    {
        return [
            'ref' => $template['ref'],
            'name' => $template['name'],
            'name_en' => $template['name_en'],
            'style' => $template['style'],
            'accent' => $template['accent'],
            'caption_style' => $template['caption_style'],
            'custom' => (bool) $template['custom'],
        ];
    }

    /**
     * Saves the look of a video (style, accent, captions, format, music) as a template.
     *
     * @return array{ref: string, name: string, name_en: string, style: string, accent: string, caption_style: string, custom: bool}|null Null when the video has no style.
     */
    public function saveFrom(VideoProject $video, string $name): ?array
    {
        $timeline = $video->timeline;

        if (! isset($timeline['style']['id'])) {
            return null;
        }

        $template = VideoTemplate::create([
            'workspace_id' => $video->workspace_id,
            'name' => $name,
            'style' => $timeline['style']['id'],
            'settings' => [
                'accent' => $timeline['style']['accent'],
                'caption_style' => $timeline['captions']['style'] ?? 'bold',
                'caption_position' => $timeline['captions']['position'] ?? 'bottom',
                'format' => $video->format,
                'audio' => $timeline['audio'] ?? null,
            ],
        ]);

        return $this->toTemplateItem($this->fromTemplate($template));
    }
}
