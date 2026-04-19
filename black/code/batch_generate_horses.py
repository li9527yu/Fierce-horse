import argparse
import json
from datetime import datetime
from pathlib import Path

from generate_horse_image import generate_image


PROMPT_TEMPLATE = (
    "星露谷风格像素画，2D 游戏马匹展示立绘，主题是一匹用于收藏展示的 {color}{breed}烈马。"
    "整体气质为 {temperament}，级别为 {rarity_label}。"
    "这匹马需要有清晰的全身轮廓、温暖自然的像素风格、适合网页游戏中的图鉴卡和收集展示。"
    "请重点表现这匹马的皮毛颜色、马种体态、鬃毛形态、眼神气质和站姿特征，让玩家一眼看出它和其他马的差异。"
    "稀有度表现通过 {accent_detail} 来增强，但不要过度奇幻，不要盔甲，不要骑手，不要复杂背景。"
    "单马全身，纯净背景，适合后续叠加 UI 卡框，像素细节干净，参考星露谷物语的温暖像素美术气质。"
)

RARITY_LABELS = {
    "C": "C级常见",
    "B": "B级较少见",
    "A": "A级稀有",
    "S": "S级极稀有",
}


def build_output_name(spec: dict) -> str:
    return f"{spec['id']}-r{spec['rarity'].lower()}"


def build_prompt(spec: dict) -> str:
    return PROMPT_TEMPLATE.format(
        color=spec["color"],
        breed=spec["breed"],
        temperament=spec["temperament"],
        rarity_label=RARITY_LABELS[spec["rarity"]],
        accent_detail=spec["accent_detail"],
    )


def load_specs(specs_path: Path) -> list[dict]:
    return json.loads(specs_path.read_text(encoding="utf-8"))


def main() -> int:
    parser = argparse.ArgumentParser(description="Batch generate horse collection images and metadata.")
    parser.add_argument("--specs", default=str(Path(__file__).with_name("horse_batch_specs.json")))
    parser.add_argument("--output-dir", default=str(Path(__file__).parent / "outputs" / "horse_collection"))
    parser.add_argument("--limit", type=int, default=20)
    parser.add_argument("--watermark", action="store_true")
    args = parser.parse_args()

    specs_path = Path(args.specs)
    output_dir = Path(args.output_dir)
    image_dir = output_dir / "images"
    metadata_path = output_dir / "horse_catalog.json"
    output_dir.mkdir(parents=True, exist_ok=True)
    image_dir.mkdir(parents=True, exist_ok=True)

    specs = load_specs(specs_path)[: args.limit]
    results: list[dict] = []

    for index, spec in enumerate(specs, start=1):
        prompt = build_prompt(spec)
        output_name = build_output_name(spec)
        print(f"[{index}/{len(specs)}] generating {spec['name']} ({spec['rarity']} / {spec['color']} / {spec['breed']})")
        image_result = generate_image(
            prompt=prompt,
            output_name=output_name,
            output_dir=image_dir,
            watermark=args.watermark,
        )

        results.append(
            {
                "id": spec["id"],
                "name": spec["name"],
                "rarity": spec["rarity"],
                "color": spec["color"],
                "breed": spec["breed"],
                "temperament": spec["temperament"],
                "accent_detail": spec["accent_detail"],
                "feature_summary": spec["feature_summary"],
                "features": spec["features"],
                "prompt": prompt,
                "image_path": image_result["output_path"],
                "image_model": image_result["model"],
                "image_size": image_result["size"],
                "source_url": image_result["source_url"],
                "revised_prompt": image_result.get("revised_prompt", ""),
            }
        )

        metadata_path.write_text(
            json.dumps(
                {
                    "total": len(results),
                    "generated_at": datetime.now().isoformat(timespec="seconds"),
                    "items": results,
                },
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )

    print(f"Saved metadata: {metadata_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
