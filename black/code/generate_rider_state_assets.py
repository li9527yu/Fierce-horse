import argparse
import json
from datetime import datetime
from pathlib import Path

from generate_horse_image import generate_image


RIDER_STATE_PROMPT_TEMPLATE = (
    "星露谷风格像素画，第一人称骑马驯服战斗角色状态素材，用于网页游戏正式战斗界面的可抠图资源。"
    "驯马师已经骑在一匹 {horse_color}{horse_breed}烈马背上，级别为 {rarity_grade}，气质为 {temperament}。"
    "玩家以骑手的第一人称视角游玩，画面中屏幕下方和中下区域可以看到马背前缘、鬃毛、马耳、颈部、缰绳，以及驯马师伸向前方控制缰绳的双臂和双手。"
    "当前状态为：{rider_action}。"
    "不要出现第三人称完整人物，不要出现完整站立马匹立绘，不要复杂拥挤背景，不要多匹马，不要地面，不要远景环境，不要天空。"
    "只保留马匹和驯马师前伸控缰的双臂双手作为主体，主体居中清晰。"
    "背景必须是单一、纯净、无渐变、无纹理的纯绿色抠图底色，便于后续转透明背景。"
    "不要出现任何文字、汉字、字母、数字、logo、水印、字幕、UI 图标或按钮。"
    "整体强调正式游戏中的第一人称骑乘代入感、可读性强的控缰动作轮廓、清晰可叠加 UI 的构图、温暖自然但正式的像素美术质感。"
)


def load_specs(specs_path: Path) -> dict:
    return json.loads(specs_path.read_text(encoding="utf-8"))


def build_prompt(spec: dict) -> str:
    return RIDER_STATE_PROMPT_TEMPLATE.format(
        horse_color=spec["horse_color"],
        horse_breed=spec["horse_breed"],
        rarity_grade=spec["rarity_grade"],
        temperament=spec["temperament"],
        rider_action=spec["rider_action"],
    )


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate first-person rider state assets for battle animation.")
    parser.add_argument("--specs", default=str(Path(__file__).with_name("rider_state_asset_specs.json")))
    parser.add_argument("--output-dir", default=str(Path(__file__).parent / "outputs" / "rider_state_assets"))
    parser.add_argument("--limit", type=int, default=7)
    parser.add_argument("--watermark", action="store_true")
    args = parser.parse_args()

    specs = load_specs(Path(args.specs)).get("rider_states", [])[: args.limit]
    output_dir = Path(args.output_dir)
    image_dir = output_dir / "images"
    manifest_path = output_dir / "rider_state_manifest.json"
    output_dir.mkdir(parents=True, exist_ok=True)
    image_dir.mkdir(parents=True, exist_ok=True)

    results: list[dict] = []
    for index, spec in enumerate(specs, start=1):
        prompt = build_prompt(spec)
        print(f"[{index}/{len(specs)}] generating {spec['state_key']}")
        image_result = generate_image(
            prompt=prompt,
            output_name=spec["state_key"],
            output_dir=image_dir,
            watermark=args.watermark,
        )
        results.append(
            {
                "id": spec["id"],
                "name": spec["name"],
                "state_key": spec["state_key"],
                "usage": spec["usage"],
                "horse_color": spec["horse_color"],
                "horse_breed": spec["horse_breed"],
                "rarity_grade": spec["rarity_grade"],
                "temperament": spec["temperament"],
                "scene_hint": spec["scene_hint"],
                "rider_action": spec["rider_action"],
                "prompt": prompt,
                "image_path": image_result["output_path"],
                "image_model": image_result["model"],
                "image_size": image_result["size"],
                "source_url": image_result["source_url"],
                "revised_prompt": image_result.get("revised_prompt", ""),
            }
        )

        manifest_path.write_text(
            json.dumps(
                {
                    "generated_at": datetime.now().isoformat(timespec="seconds"),
                    "total": len(results),
                    "items": results,
                },
                ensure_ascii=False,
                indent=2,
            ),
            encoding="utf-8",
        )

    print(f"Saved manifest: {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
