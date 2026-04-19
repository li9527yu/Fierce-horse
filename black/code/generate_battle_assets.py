import argparse
import json
from datetime import datetime
from pathlib import Path

from generate_horse_image import generate_image


BACKGROUND_PROMPT_TEMPLATE = (
    "星露谷风格像素画，第一人称骑马驯服战斗场景背景，画面用于网页游戏正式战斗界面。"
    "场景主题为 {scene_theme}，时间为 {time_of_day}，天气为 {weather}。"
    "前方有清晰可前进的道路或开阔地形，适合表现骑乘时不断向前推进的动势。"
    "环境包含 {terrain_detail}，但中央区域保持足够干净，方便后续叠加 HUD、提示文字和血条。"
    "不要出现骑手，不要出现完整马匹主体，不要复杂拥挤前景，不要现代物品。"
    "整体温暖自然、层次清晰、像素细节干净，具有正式游戏场景质感。"
)

FIRST_PERSON_HORSE_PROMPT_TEMPLATE = (
    "星露谷风格像素画，第一人称骑马驯服战斗场景，用于网页游戏正式战斗界面。"
    "驯马师已经骑在一匹 {horse_color}{horse_breed}烈马背上，级别为 {rarity_grade}，气质为 {temperament}，玩家以骑手的第一人称视角游玩。"
    "画面中屏幕下方和中下区域可以看到马背前缘、鬃毛、马耳、颈部和缰绳，表现当前骑乘状态为 {view_pose}。"
    "前方还能看到 {scene_hint} 的部分环境，形成正在驯服和向前推进的临场感。"
    "不要出现第三人称完整骑手身体，不要做完整站立马匹立绘，不要复杂拥挤背景，不要多匹马。"
    "整体强调第一人称骑乘代入感、战斗中的张力、清晰可叠加 UI 的构图、温暖自然但正式的像素美术质感。"
)


def load_specs(specs_path: Path) -> dict:
    return json.loads(specs_path.read_text(encoding="utf-8"))


def build_background_prompt(spec: dict) -> str:
    return BACKGROUND_PROMPT_TEMPLATE.format(
        scene_theme=spec["scene_theme"],
        time_of_day=spec["time_of_day"],
        weather=spec["weather"],
        terrain_detail=spec["terrain_detail"],
    )


def build_first_person_horse_prompt(spec: dict) -> str:
    return FIRST_PERSON_HORSE_PROMPT_TEMPLATE.format(
        horse_color=spec["horse_color"],
        horse_breed=spec["horse_breed"],
        rarity_grade=spec["rarity_grade"],
        temperament=spec["temperament"],
        view_pose=spec["view_pose"],
        scene_hint=spec["scene_hint"],
    )


def generate_group(items: list[dict], category: str, output_dir: Path, watermark: bool) -> list[dict]:
    results: list[dict] = []
    image_dir = output_dir / category
    image_dir.mkdir(parents=True, exist_ok=True)

    for index, spec in enumerate(items, start=1):
        if category == "backgrounds":
            prompt = build_background_prompt(spec)
        else:
            prompt = build_first_person_horse_prompt(spec)

        print(f"[{category} {index}/{len(items)}] generating {spec['name']}")
        image_result = generate_image(
            prompt=prompt,
            output_name=spec["id"],
            output_dir=image_dir,
            watermark=watermark,
        )

        results.append(
            {
                "id": spec["id"],
                "name": spec["name"],
                "category": category,
                "prompt": prompt,
                "image_path": image_result["output_path"],
                "image_model": image_result["model"],
                "image_size": image_result["size"],
                "source_url": image_result["source_url"],
                "revised_prompt": image_result.get("revised_prompt", ""),
                **spec,
            }
        )

    return results


def main() -> int:
    parser = argparse.ArgumentParser(description="Generate battle background assets and first-person horse assets.")
    parser.add_argument("--specs", default=str(Path(__file__).with_name("battle_asset_specs.json")))
    parser.add_argument("--output-dir", default=str(Path(__file__).parent / "outputs" / "battle_assets"))
    parser.add_argument("--background-limit", type=int, default=6)
    parser.add_argument("--horse-limit", type=int, default=8)
    parser.add_argument("--watermark", action="store_true")
    args = parser.parse_args()

    specs = load_specs(Path(args.specs))
    output_dir = Path(args.output_dir)
    output_dir.mkdir(parents=True, exist_ok=True)

    background_results = generate_group(
        specs.get("backgrounds", [])[: args.background_limit],
        "backgrounds",
        output_dir,
        args.watermark,
    )
    horse_results = generate_group(
        specs.get("first_person_horses", [])[: args.horse_limit],
        "first_person_horses",
        output_dir,
        args.watermark,
    )

    manifest = {
        "generated_at": datetime.now().isoformat(timespec="seconds"),
        "background_count": len(background_results),
        "first_person_horse_count": len(horse_results),
        "backgrounds": background_results,
        "first_person_horses": horse_results,
    }
    manifest_path = output_dir / "battle_asset_manifest.json"
    manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Saved manifest: {manifest_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
