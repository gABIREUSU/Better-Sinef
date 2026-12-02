#!/usr/bin/env python3
"""Gera os pacotes de publicação em dist/.

Uso:
    python3 tools/build.py

Saída:
    dist/better-sinef-<versão>-chrome.zip    Chrome Web Store / Edge Add-ons
    dist/better-sinef-<versão>-firefox.zip   addons.mozilla.org

O pacote não leva nada de desenvolvimento: saem a pasta dev/ (auto-reload),
o service worker, as permissões (só o auto-reload usa) e o acesso público ao
manifest.json. Só as fontes ficam expostas à página (o CSS precisa delas).
"""
import copy
import json
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

# O que vai no pacote (além do manifest gerado).
INCLUDE = [
    "src/early.js",
    "src/login-alert.js",
    "src/icons.js",
    "src/main.js",
    "src/style.css",
    "src/fonts/figtree-latin-wght-normal.woff2",
    "src/fonts/figtree-latin-ext-wght-normal.woff2",
    "src/fonts/OFL.txt",
    "icons/icon-16.png",
    "icons/icon-32.png",
    "icons/icon-48.png",
    "icons/icon-128.png",
    "LICENSE",
]


def release_manifest(dev: dict, browser: str) -> dict:
    m = copy.deepcopy(dev)
    m.pop("background", None)
    # storage e host_permissions só servem ao auto-reload (dev/). O content script
    # usa localStorage e roda pelos "matches": a versão publicada não pede permissão nenhuma.
    m.pop("permissions", None)
    m.pop("host_permissions", None)
    for cs in m["content_scripts"]:
        cs["js"] = [f for f in cs.get("js", []) if not f.startswith("dev/")]
    m["web_accessible_resources"] = [
        {"resources": ["src/fonts/*"], "matches": ["https://sinef.fumec.br/*"]}
    ]
    if browser == "chrome":
        m.pop("browser_specific_settings", None)
    return m


def check(m: dict):
    assert len(m["description"]) <= 132, f"descrição com {len(m['description'])} caracteres (máx. 132)"
    used = {f for cs in m["content_scripts"] for f in cs.get("js", []) + cs.get("css", [])}
    used |= set(m["icons"].values())
    missing = used - set(INCLUDE)
    assert not missing, f"arquivos usados pelo manifest fora do pacote: {missing}"
    for f in INCLUDE:
        assert (ROOT / f).is_file(), f"não encontrei {f}"


def main():
    dev = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    DIST.mkdir(exist_ok=True)
    for browser in ("chrome", "firefox"):
        m = release_manifest(dev, browser)
        check(m)
        out = DIST / f"better-sinef-{m['version']}-{browser}.zip"
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("manifest.json", json.dumps(m, indent=2, ensure_ascii=False) + "\n")
            for f in INCLUDE:
                z.write(ROOT / f, f)
        print(f"{out.relative_to(ROOT)}  ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
