import argparse
from collections import deque
from pathlib import Path

from PIL import Image


def color_distance(a: tuple[int, int, int], b: tuple[int, int, int]) -> int:
    return sum(abs(x - y) for x, y in zip(a, b))


def is_chroma_green(pixel: tuple[int, int, int]) -> bool:
    r, g, b = pixel
    return g > 120 and g > r + 35 and g > b + 35


def is_near_border_color(pixel: tuple[int, int, int], border_colors: list[tuple[int, int, int]]) -> bool:
    return any(color_distance(pixel, border) <= 85 for border in border_colors)


def remove_background(input_path: Path, output_path: Path) -> None:
    image = Image.open(input_path).convert("RGBA")
    width, height = image.size
    pixels = image.load()

    border_colors: list[tuple[int, int, int]] = []
    sample_points = [
        (0, 0),
        (width - 1, 0),
        (0, height - 1),
        (width - 1, height - 1),
        (width // 2, 0),
        (width // 2, height - 1),
        (0, height // 2),
        (width - 1, height // 2),
    ]
    for x, y in sample_points:
        border_colors.append(pixels[x, y][:3])

    visited = set()
    queue: deque[tuple[int, int]] = deque()

    for x in range(width):
        queue.append((x, 0))
        queue.append((x, height - 1))
    for y in range(height):
        queue.append((0, y))
        queue.append((width - 1, y))

    while queue:
        x, y = queue.popleft()
        if (x, y) in visited:
            continue
        visited.add((x, y))

        r, g, b, a = pixels[x, y]
        rgb = (r, g, b)
        if not (is_chroma_green(rgb) or is_near_border_color(rgb, border_colors)):
            continue

        pixels[x, y] = (r, g, b, 0)

        for nx, ny in ((x - 1, y), (x + 1, y), (x, y - 1), (x, y + 1)):
            if 0 <= nx < width and 0 <= ny < height and (nx, ny) not in visited:
                queue.append((nx, ny))

    output_path.parent.mkdir(parents=True, exist_ok=True)
    image.save(output_path)


def main() -> int:
    parser = argparse.ArgumentParser(description="Remove chroma-green background and export transparent PNG.")
    parser.add_argument("input_path")
    parser.add_argument("output_path")
    args = parser.parse_args()

    remove_background(Path(args.input_path), Path(args.output_path))
    print(f"Saved transparent image: {args.output_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
