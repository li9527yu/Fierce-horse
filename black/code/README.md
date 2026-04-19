# Ark 马匹文生图工具

这个目录现在改为使用字节 Ark 文生图接口，目标是根据马匹 prompt 生成可直接用于前端展示和图鉴收集的素材图。

## 当前文件

- `generate_horse_image.py`
  - 主脚本，读取 prompt，调用 Ark 图片生成接口，并把结果下载到本地
- `batch_generate_horses.py`
  - 批量生成图鉴展示马匹，并输出总表 JSON
- `generate_battle_assets.py`
  - 批量生成战斗背景图和第一人称骑乘场景图，并输出清单 JSON
- `generate_rider_state_assets.py`
  - 批量生成第一人称骑乘中的骑手纠正控缰状态图，并输出状态清单 JSON
- `horse_batch_specs.json`
  - 20 匹收藏马的配置表
- `battle_asset_specs.json`
  - 战斗背景图与第一人称骑乘图的配置表
- `rider_state_asset_specs.json`
  - 骑手控缰状态图的配置表
- `battle_asset_prompt_guide.md`
  - 战斗素材的 prompt 设计说明
- `.env`
  - 本地环境变量配置，包含 Ark key、模型、尺寸和代理
- `prompts/horse_sample_prompt.txt`
  - 首次跑通流程用的马匹示例 prompt
- `outputs/`
  - 图片输出目录

## 环境变量

当前脚本会读取以下配置：

- `ARK_API_KEY`
- `ARK_BASE_URL`
- `ARK_MODEL`
- `ARK_IMAGE_SIZE`
- `HTTP_PROXY`
- `HTTPS_PROXY`

## 运行方式

先确保安装了 `openai` Python 包，然后执行：

```powershell
python .\generate_horse_image.py --prompt-file .\prompts\horse_sample_prompt.txt
```

如果你想指定文件名：

```powershell
python .\generate_horse_image.py --prompt-file .\prompts\horse_sample_prompt.txt --output-name horse-black-s
```

如果你想打开水印参数：

```powershell
python .\generate_horse_image.py --prompt-file .\prompts\horse_sample_prompt.txt --watermark
```

批量生成 20 匹收藏马：

```powershell
D:\lzy\miniconda\envs\agent\python.exe .\batch_generate_horses.py --limit 20
```

批量生成战斗背景图和第一人称骑乘图：

```powershell
D:\lzy\miniconda\envs\agent\python.exe .\generate_battle_assets.py --background-limit 6 --horse-limit 8
```

批量生成骑手控缰状态图：

```powershell
D:\lzy\miniconda\envs\agent\python.exe .\generate_rider_state_assets.py --limit 3
```

## 默认配置

- 模型：`doubao-seedream-5-0-260128`
- 尺寸：`2K`
- 基础地址：`https://ark.cn-beijing.volces.com/api/v3`

## 后续扩展建议

- 后面可以把 `prompts` 目录拆成 `horse/common`、`horse/rarity`、`horse/color`、`horse/temperament`
- 再补一个批量脚本，按颜色、等级、性格组合自动生成整套马匹素材
