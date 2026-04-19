import json
import os
import sys
import urllib.error
import urllib.request
from pathlib import Path


DEFAULT_TEXT_MODEL = "deepseek/deepseek-v3.2"


def load_env(env_path: Path) -> dict[str, str]:
    values: dict[str, str] = {}
    for raw_line in env_path.read_text(encoding="utf-8").splitlines():
        line = raw_line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        values[key.strip()] = value.strip()
    return values


def apply_env_proxies(env: dict[str, str]) -> None:
    for key in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"):
        value = env.get(key)
        if value:
            os.environ[key] = value


def mask_key(value: str) -> str:
    if len(value) <= 10:
        return "*" * len(value)
    return f"{value[:6]}...{value[-4:]}"


def post_json(url: str, payload: dict, api_key: str) -> dict:
    request = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Authorization": f"Bearer {api_key}",
            "Content-Type": "application/json",
            "User-Agent": "openrouter-env-test/1.0",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            return json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        detail = exc.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {exc.code}: {detail}") from exc


def detect_proxy_settings() -> dict[str, str]:
    proxies = urllib.request.getproxies()
    normalized: dict[str, str] = {}
    for key, value in proxies.items():
        normalized[str(key)] = str(value)
    return normalized


def probe_public_network() -> str:
    services = [
        "https://api.ipify.org?format=json",
        "https://ifconfig.me/all.json",
    ]
    last_error = ""
    for url in services:
        try:
            with urllib.request.urlopen(url, timeout=30) as response:
                body = response.read().decode("utf-8", errors="replace")
                return f"{url} -> {body[:300]}"
        except Exception as exc:
            last_error = f"{url} -> {exc}"
    return f"unavailable ({last_error})"


def test_text_model(base_url: str, api_key: str) -> str:
    payload = {
        "model": DEFAULT_TEXT_MODEL,
        "messages": [{"role": "user", "content": "reply with ok only"}],
    }
    response = post_json(f"{base_url.rstrip('/')}/chat/completions", payload, api_key)
    return response["choices"][0]["message"]["content"]


def test_configured_image_model(base_url: str, api_key: str, model: str) -> str:
    payload = {
        "model": model,
        "messages": [{"role": "user", "content": "a pixel art horse on a plain background"}],
        "modalities": ["image", "text"],
        "stream": False,
        "image_config": {"aspect_ratio": "1:1"},
    }
    response = post_json(f"{base_url.rstrip('/')}/chat/completions", payload, api_key)
    choice = response.get("choices", [{}])[0]
    message = choice.get("message", {})
    images = message.get("images") or []
    if images:
        return "image generation succeeded"
    return f"request succeeded but no image found: {json.dumps(choice, ensure_ascii=False)[:200]}"


def main() -> int:
    env_path = Path(__file__).with_name(".env")
    if not env_path.exists():
        print(f"Missing env file: {env_path}", file=sys.stderr)
        return 1

    env = load_env(env_path)
    apply_env_proxies(env)
    api_key = env.get("OPENROUTER_API_KEY", "")
    base_url = env.get("OPENROUTER_BASE_URL", "")
    image_model = env.get("OPENROUTER_MODEL", "")

    print(f"Env file: {env_path}")
    print(f"API key: {mask_key(api_key) if api_key else 'missing'}")
    print(f"Base URL: {base_url or 'missing'}")
    print(f"Configured image model: {image_model or 'missing'}")
    print(f"HTTP_PROXY: {os.getenv('HTTP_PROXY') or os.getenv('http_proxy') or 'not set'}")
    print(f"HTTPS_PROXY: {os.getenv('HTTPS_PROXY') or os.getenv('https_proxy') or 'not set'}")
    print(f"ALL_PROXY: {os.getenv('ALL_PROXY') or os.getenv('all_proxy') or 'not set'}")

    proxies = detect_proxy_settings()
    if proxies:
        print(f"Detected proxies: {json.dumps(proxies, ensure_ascii=False)}")
    else:
        print("Detected proxies: none")

    print(f"Public network probe: {probe_public_network()}")

    missing = [key for key in ("OPENROUTER_API_KEY", "OPENROUTER_BASE_URL", "OPENROUTER_MODEL") if not env.get(key)]
    if missing:
        print(f"Missing required keys: {', '.join(missing)}", file=sys.stderr)
        return 1

    try:
        text_result = test_text_model(base_url, api_key)
        print(f"Text model test: ok -> {text_result}")
    except Exception as exc:
        print(f"Text model test failed: {exc}", file=sys.stderr)
        return 2

    try:
        image_result = test_configured_image_model(base_url, api_key, image_model)
        print(f"Configured image model test: ok -> {image_result}")
        return 0
    except Exception as exc:
        print(f"Configured image model test failed: {exc}", file=sys.stderr)
        return 3


if __name__ == "__main__":
    raise SystemExit(main())
