"""Cuts the speaker out of a recording: writes a VP9 WebM with alpha, same shape and timing.

usage: python matte.py <selfie_multiclass.tflite> <in.mp4> <out.webm>

Expects a constant frame rate, already rotated input (App\\Services\\Video\\RecordingNormalizer).
Needs ffmpeg/ffprobe on the PATH and the packages in requirements.txt.
"""
import json
import subprocess
import sys

import cv2
import mediapipe as mp
import numpy as np
from mediapipe.tasks import python as mp_tasks
from mediapipe.tasks.python import vision

# The model works at 256x256; the mask edge is refined against the frame at this width.
WORK_WIDTH = 384

# Widest side the matte is written at; it is scaled up over the original speaker.
MAX_WIDTH = 720

# The model runs on every other frame; the edge refinement still follows all of them.
MODEL_EVERY = 2


def guided_filter(guide, mask, size=9, eps=1e-4):
    """Snaps a soft mask to the edges of the grayscale frame."""
    box = lambda image: cv2.boxFilter(image, -1, (size, size))
    mean_guide, mean_mask = box(guide), box(mask)
    slope = (box(guide * mask) - mean_guide * mean_mask) / (box(guide * guide) - mean_guide ** 2 + eps)

    return box(slope) * guide + box(mean_mask - slope * mean_guide)


def main(model, source, target):
    probe = subprocess.check_output([
        'ffprobe', '-v', 'error', '-select_streams', 'v:0',
        '-show_entries', 'stream=width,height,r_frame_rate', '-of', 'json', source,
    ])
    stream = json.loads(probe)['streams'][0]
    width, height, rate = stream['width'], stream['height'], stream['r_frame_rate']
    num, den = map(int, rate.split('/'))
    if width > MAX_WIDTH:
        width, height = MAX_WIDTH, round(height * MAX_WIDTH / width / 2) * 2

    work = (WORK_WIDTH, round(height * WORK_WIDTH / width))

    decoder = subprocess.Popen(
        ['ffmpeg', '-v', 'error', '-i', source, '-vf', f'scale={width}:{height}', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
        stdout=subprocess.PIPE,
    )
    encoder = subprocess.Popen([
        'ffmpeg', '-v', 'error', '-y',
        '-f', 'rawvideo', '-pix_fmt', 'rgba', '-s', f'{width}x{height}', '-r', rate, '-i', '-',
        '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-deadline', 'realtime', '-cpu-used', '8',
        '-row-mt', '1', '-threads', '3', '-b:v', '0', '-crf', '32', '-auto-alt-ref', '0', target,
    ], stdin=subprocess.PIPE)

    segmenter = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
        base_options=mp_tasks.BaseOptions(model_asset_path=model),
        running_mode=vision.RunningMode.VIDEO,
        output_confidence_masks=True,
        output_category_mask=False,
    ))

    frame_bytes, index, raw, previous = width * height * 3, 0, None, None

    while len(buffer := decoder.stdout.read(frame_bytes)) == frame_bytes:
        frame = np.frombuffer(buffer, np.uint8).reshape(height, width, 3)
        small = cv2.resize(frame, work, interpolation=cv2.INTER_AREA)

        if index % MODEL_EVERY == 0:
            result = segmenter.segment_for_video(
                mp.Image(image_format=mp.ImageFormat.SRGB, data=small), int(index * 1000 * den / num))
            # Class 0 is the background, so its inverse is the whole person: hair, skin, clothes.
            raw = 1 - result.confidence_masks[0].numpy_view().squeeze().astype(np.float32)

        gray = cv2.cvtColor(small, cv2.COLOR_RGB2GRAY).astype(np.float32) / 255
        mask = np.clip(guided_filter(gray, raw), 0, 1)
        previous = mask if previous is None else 0.7 * mask + 0.3 * previous

        full = cv2.resize(previous, (width, height), interpolation=cv2.INTER_LINEAR)
        alpha = (np.clip((full - 0.35) / 0.4, 0, 1) * 255).astype(np.uint8)
        encoder.stdin.write(cv2.merge([*cv2.split(frame), alpha]).tobytes())
        index += 1

    encoder.stdin.close()

    if encoder.wait() != 0 or decoder.wait() != 0 or index == 0:
        sys.exit('ffmpeg failed while cutting out the speaker')

    print(f'frames:{index}')


if __name__ == '__main__':
    main(*sys.argv[1:4])
