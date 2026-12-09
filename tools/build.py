#!/usr/bin/env python3
"""Gera os pacotes de publicação em dist/.

Uso:
    python3 tools/build.py

Saída:
    dist/better-sinef-<versão>-chrome.zip    Chrome Web Store / Edge Add-ons
    dist/better-sinef-<versão>-firefox.zip   addons.mozilla.org
    dist/better-sinef.user.js                userscript para celular (iPhone: app
                                             Userscripts; Android: Firefox + Violentmonkey)

O pacote não leva nada de desenvolvimento: saem a pasta dev/ (auto-reload),
o service worker, as permissões (só o auto-reload usa) e o acesso público ao
manifest.json. Só as fontes ficam expostas à página (o CSS precisa delas).
"""
import base64
import copy
import json
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DIST = ROOT / "dist"

# O que vai no pacote (além do manifest gerado).
INCLUDE = [
    "src/early.js",
    "src/alerts.js",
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


REPO = "https://github.com/gABIREUSU/Better-Sinef"
USERSCRIPT_URL = f"{REPO}/releases/latest/download/better-sinef.user.js"


def userscript(dev: dict) -> str:
    """Junta tudo num .user.js só, na mesma ordem do manifest:
    CSS + alerts.js + early.js já no começo (document-start), icons.js + main.js
    quando o HTML terminar de carregar (document_end). As fontes vão embutidas no
    CSS, porque não existe chrome-extension:// fora da extensão."""
    read = lambda f: (ROOT / f).read_text(encoding="utf-8")

    css = read("src/style.css")
    def font(m):
        data = base64.b64encode((ROOT / "src/fonts" / m.group(1)).read_bytes()).decode()
        return f'url("data:font/woff2;base64,{data}") format("woff2")'
    css, n = re.subn(
        r'url\("chrome-extension://__MSG_@@extension_id__/src/fonts/([\w.-]+)"\) format\("woff2"\),\s*'
        r'url\("moz-extension://__MSG_@@extension_id__/src/fonts/\1"\) format\("woff2"\)', font, css)
    assert n == 2, f"esperava 2 fontes no CSS, achei {n}"
    assert "-extension://" not in css, "sobrou URL de extensão no CSS"

    header = "\n".join([
        "// ==UserScript==",
        "// @name         Better Sinef",
        f"// @namespace    {REPO}",
        f"// @version      {dev['version']}",
        f"// @description  {dev['description']}",
        "// @author       gABIREUSU",
        f"// @homepageURL  {REPO}",
        f"// @supportURL   {REPO}/issues",
        "// @match        https://sinef.fumec.br/*",
        "// @run-at       document-start",
        "// @inject-into  page",
        "// @noframes",
        "// @grant        none",
        f"// @downloadURL  {USERSCRIPT_URL}",
        f"// @updateURL    {USERSCRIPT_URL}",
        "// @license      MIT",
        "// ==/UserScript==",
        "// Gerado por tools/build.py a partir de src/: não editar à mão.",
        "// Ícones: Lucide (ISC). Fonte: Figtree (SIL OFL 1.1).",
    ])
    return f"""{header}

(function () {{
  'use strict';
  if (window.__betterSinef) return; // instalado duas vezes (ex.: extensão + userscript)
  window.__betterSinef = true;

  // ---- style.css ----
  const style = document.createElement('style');
  style.id = 'bs-style';
  style.textContent = {json.dumps(css, ensure_ascii=False)};
  (document.head || document.documentElement).appendChild(style);

  // ---- alerts.js ----
{read("src/alerts.js")}
  // ---- early.js ----
{read("src/early.js")}
  // ---- icons.js + main.js (depois do HTML) ----
  function bsMain() {{
{read("src/icons.js")}
{read("src/main.js")}
  }}
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bsMain, {{ once: true }});
  else bsMain();
}})();
"""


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
    out = DIST / "better-sinef.user.js"
    out.write_text(userscript(dev), encoding="utf-8")
    print(f"{out.relative_to(ROOT)}  ({out.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
