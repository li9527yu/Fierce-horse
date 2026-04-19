import argparse
import json
import os
import sys
import urllib.request
from datetime import datetime
from pathlib import Path

from openai import OpenAI


DEFAULT_MODEL = "doubao-seedream-5-0-260128"
DEFAULT_BASE_URL = "https://ark.cn-beijing.volces.com/api/v3"


def load_prompt(prompt_text: str | None, prompt_file: str | None) -> str:
    if prompt_text:
        return prompt_text.strip()
    if prompt_file:
        return Path(prompt_file).read_text(encoding="utf-8").strip()
    raise ValueError("You must provide either --prompt or --prompt-file.")


def apply_env_file() -> None:
    env_path = Path(__file__).with_name(".env")
    if not env_path.exists():
        return

    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        key = key.strip()
        value = value.strip()
        if value:
            os.environ[key] = value


def build_client(api_key: str, base_url: str) -> OpenAI:
    return OpenAI(
        base_url=base_url,
        api_key=api_key,
    )


def download_image(image_url: str, output_path: Path) -> None:
    request = urllib.request.Request(
        image_url,
        headers={
            "User-Agent": "horse-asset-generator/1.0",
        },
    )
    with urllib.request.urlopen(request, timeout=180) as response:
        output_path.write_bytes(response.read())


def guess_extension(image_url: str) -> str:
    lowered = image_url.lower()
    for ext in (".png", ".jpg", ".jpeg", ".webp"):
        if ext in lowered:
            return ".jpg" if ext == ".jpeg" else ext
    return ".png"


def generate_image(
    prompt: str,
    output_name: str,
    output_dir: str | Path,
    model: str | None = None,
    size: str | None = None,
    watermark: bool = False,
) -> dict[str, str]:
    apply_env_file()

    api_key = os.getenv("ARK_API_KEY", "").strip()
    base_url = os.getenv("ARK_BASE_URL", DEFAULT_BASE_URL).strip()
    resolved_model = (model or os.getenv("ARK_MODEL", DEFAULT_MODEL)).strip()
    resolved_size = (size or os.getenv("ARK_IMAGE_SIZE", "2K")).strip()

    if not api_key:
        raise ValueError("Missing ARK_API_KEY environment variable.")

    client = build_client(api_key, base_url)
    response = client.images.generate(
        model=resolved_model,
        prompt=prompt,
        size=resolved_size,
        response_format="url",
        extra_body={
            "watermark": watermark,
        },
    )

    data = response.data or []
    if not data or not data[0].url:
        raise ValueError("Ark response did not include an image URL.")

    image_url = data[0].url
    target_dir = Path(output_dir)
    target_dir.mkdir(parents=True, exist_ok=True)
    timestamp = datetime.now().strftime("%Y%m%d-%H%M%S")
    stem = output_name.strip() or f"horse-{timestamp}"
    output_path = target_dir / f"{stem}{guess_extension(image_url)}"
    download_image(image_url, output_path)

    revised_prompt = getattr(data[0], "revised_prompt", None)
    result = {
        "model": resolved_model,
        "size": resolved_size,
        "output_path": str(output_path),
        "source_url": image_url,
    }
    if revised_prompt:
        result["revised_prompt"] = revised_prompt
    return result


def main() -> int:
    apply_env_file()

    parser = argparse.ArgumentParser(description="Generate a horse image with ByteDance Ark.")
    parser.add_argument("--prompt", help="Prompt text to send directly.")
    parser.add_argument("--prompt-file", help="Path to a UTF-8 prompt file.")
    parser.add_argument("--model", default=os.getenv("ARK_MODEL", DEFAULT_MODEL))
    parser.add_argument("--size", default=os.getenv("ARK_IMAGE_SIZE", "2K"))
    parser.add_argument("--output-dir", default=str(Path(__file__).parent / "outputs"))
    parser.add_argument("--output-name", default="")
    parser.add_argument("--watermark", action="store_true", help="Enable provider watermark output.")
    args = parser.parse_args()

    api_key = os.getenv("ARK_API_KEY", "").strip()
    base_url = os.getenv("ARK_BASE_URL", DEFAULT_BASE_URL).strip()

    if not api_key:
        print("Missing ARK_API_KEY environment variable.", file=sys.stderr)
        return 1

    prompt = load_prompt(args.prompt, args.prompt_file)

    try:
        result = generate_image(
            prompt=prompt,
            output_name=args.output_name,
            output_dir=args.output_dir,
            model=args.model,
            size=args.size,
            watermark=args.watermark,
        )
        print(f"Model: {result['model']}")
        print(f"Saved: {result['output_path']}")
        print(f"Source URL: {result['source_url']}")
        if result.get("revised_prompt"):
            print(f"Revised Prompt: {result['revised_prompt']}")
        print(json.dumps(result, ensure_ascii=False))
        return 0
    except Exception as exc:
        print(f"Generation failed: {exc}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
