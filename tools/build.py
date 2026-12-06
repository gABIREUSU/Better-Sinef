#!/usr/bin/env python3
"""Gera os pacotes de publicação em dist/.

Uso:
    python3 tools/build.py
    python3 tools/build.py --safari-app
    python3 tools/build.py --build-safari

Saída:
    dist/better-sinef-<versão>-chrome.zip    Chrome Web Store / Edge Add-ons
    dist/better-sinef-<versão>-firefox.zip   addons.mozilla.org
    dist/better-sinef-<versão>-safari.zip    Safari Web Extension (macOS)
    dist/better-sinef-<versão>.user.js       Userscript (Safari macOS gratuito)

O pacote não leva nada de desenvolvimento: saem a pasta dev/ (auto-reload),
o service worker, as permissões (só o auto-reload usa) e o acesso público ao
manifest.json. Só as fontes ficam expostas à página (o CSS precisa delas).
"""
import argparse
import base64
import copy
import html
import json
import re
import shutil
import subprocess
import sys
import tempfile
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

FONT_BLOCK_RE = re.compile(r"/\* bs-fonts:start \*/.*?/\* bs-fonts:end \*/\s*", re.S)
FONT_SRC_RE = re.compile(
    r'src:\s*url\("chrome-extension://__MSG_@@extension_id__/(src/fonts/[^"]+\.woff2)"\)\s*format\("woff2"\),\s*'
    r'url\("moz-extension://__MSG_@@extension_id__/\1"\)\s*format\("woff2"\);'
)


def release_manifest(dev: dict, browser: str) -> dict:
    m = copy.deepcopy(dev)
    m.pop("background", None)
    # storage e host_permissions só servem ao auto-reload (dev/). O content script
    # usa localStorage e roda pelos "matches": a versão publicada não pede permissão nenhuma.
    m.pop("permissions", None)
    m.pop("host_permissions", None)
    for cs in m["content_scripts"]:
        cs["js"] = [f for f in cs.get("js", []) if not f.startswith("dev/")]
        if browser == "safari":
            cs["js"] = [f for f in cs["js"] if f != "src/icons.js"]
            cs["all_frames"] = False
            # Safari reporta "world" como chave não suportada; login-alert.js faz ponte segura para MAIN.
            cs.pop("world", None)
    resources = ["src/fonts/*"]
    if browser == "safari":
        resources.append("src/login-alert.js")
    m["web_accessible_resources"] = [
        {"resources": resources, "matches": ["https://sinef.fumec.br/*"]}
    ]
    if browser in ("chrome", "safari"):
        m.pop("browser_specific_settings", None)
    return m


def safari_main_bundle() -> str:
    # No Safari, empacota icons.js + main.js numa única IIFE para manter const BS_ICONS
    # no escopo local (evita SyntaxError se o Safari re-injetar o content script).
    icons = (ROOT / "src/icons.js").read_text(encoding="utf-8").strip()
    main_js = (ROOT / "src/main.js").read_text(encoding="utf-8").strip()
    return f"(() => {{\n  'use strict';\n{icons}\n\n{main_js}\n}})();\n"


def package_entries(browser: str):
    for f in INCLUDE:
        if browser == "safari":
            if f == "src/icons.js":
                continue
            if f == "src/style.css":
                yield f, style_for("safari")
                continue
            if f == "src/main.js":
                yield f, safari_main_bundle()
                continue
        yield f, None


def style_for(browser: str) -> str:
    css = (ROOT / "src/style.css").read_text(encoding="utf-8")
    if browser == "safari":
        # No Safari, o early.js injeta @font-face com browser.runtime.getURL(...),
        # evitando avisos no console por esquemas chrome-extension:// / moz-extension://.
        out, n = FONT_BLOCK_RE.subn("", css, count=1)
        assert n == 1, "marcadores /* bs-fonts:start/end */ não encontrados em src/style.css"
        return out
    return css


def inline_font_css() -> str:
    css = (ROOT / "src/style.css").read_text(encoding="utf-8")

    def repl(m: re.Match) -> str:
        b64 = base64.b64encode((ROOT / m.group(1)).read_bytes()).decode("ascii")
        return f'src: url("data:font/woff2;base64,{b64}") format("woff2");'

    out, n = FONT_SRC_RE.subn(repl, css)
    assert n == 2, f"esperava 2 fontes em src/style.css, encontrei {n}"
    return re.sub(r"/\* bs-fonts:(?:start|end) \*/\n?", "", out)


def build_userscript(dev: dict) -> str:
    matches = dev["content_scripts"][0]["matches"]
    early = (ROOT / "src/early.js").read_text(encoding="utf-8").strip()
    login_alert = (ROOT / "src/login-alert.js").read_text(encoding="utf-8").strip()
    icons = (ROOT / "src/icons.js").read_text(encoding="utf-8").strip()
    main_js = (ROOT / "src/main.js").read_text(encoding="utf-8").strip()
    css_json = json.dumps(inline_font_css(), ensure_ascii=False)
    icon_b64 = base64.b64encode((ROOT / "icons/icon.svg").read_bytes()).decode("ascii")
    match_lines = "\n".join(f"// @match        {m}" for m in matches)
    homepage = dev.get("homepage_url", "")
    header = (
        "// ==UserScript==\n"
        f"// @name         {dev['name']}\n"
        f"// @namespace    {homepage}\n"
        f"// @version      {dev['version']}\n"
        f"// @description  {dev['description']}\n"
        f"// @homepageURL  {homepage}\n"
        f"// @icon         data:image/svg+xml;base64,{icon_b64}\n"
        f"{match_lines}\n"
        "// @run-at       document-start\n"
        "// @grant        none\n"
        "// @noframes\n"
        "// ==/UserScript==\n"
    )
    return (
        f"{header}\n"
        "(() => {\n"
        "  'use strict';\n"
        "  if (window.top !== window) return;\n"
        "  const GUARD = Symbol.for('better-sinef');\n"
        "  if (window[GUARD]) return;\n"
        "  window[GUARD] = true;\n\n"
        f"  const BS_CSS = {css_json};\n\n"
        "  // early.js\n"
        f"{early}\n\n"
        "  // Injeta CSS + fonte Figtree embutida se a UI nova não estiver desligada.\n"
        "  let bsOff = false;\n"
        "  try { bsOff = localStorage.getItem('bs-off') === '1'; } catch {}\n"
        "  if (!bsOff) {\n"
        "    const st = document.createElement('style');\n"
        "    st.dataset.bsMeta = 'style';\n"
        "    st.textContent = BS_CSS;\n"
        "    (document.head || document.documentElement).append(st);\n"
        "  }\n\n"
        "  // login-alert.js (roda no mundo da página, antes do alert do login).\n"
        "  if (/^\\/(sinef\\/pub\\/|loginServlet)/i.test(location.pathname)) {\n"
        f"{login_alert}\n"
        "  }\n\n"
        "  const runMain = () => {\n"
        f"{icons}\n\n"
        f"{main_js}\n"
        "  };\n"
        "  if (document.readyState === 'loading') {\n"
        "    document.addEventListener('DOMContentLoaded', runMain, { once: true });\n"
        "  } else {\n"
        "    runMain();\n"
        "  }\n"
        "})();\n"
    )


def check(m: dict):
    assert len(m["description"]) <= 132, f"descrição com {len(m['description'])} caracteres (máx. 132)"
    used = {f for cs in m["content_scripts"] for f in cs.get("js", []) + cs.get("css", [])}
    used |= set(m["icons"].values())
    missing = used - set(INCLUDE)
    assert not missing, f"arquivos usados pelo manifest fora do pacote: {missing}"
    for f in INCLUDE:
        assert (ROOT / f).is_file(), f"não encontrei {f}"


def rasterize_svg(svg_path: Path, png_path: Path, size: int):
    rsvg = shutil.which("rsvg-convert")
    if rsvg:
        subprocess.run([rsvg, "-w", str(size), "-h", str(size), str(svg_path), "-o", str(png_path)], check=True)
        return
    ql = shutil.which("qlmanage")
    sips = shutil.which("sips")
    if not (ql and sips):
        return
    with tempfile.TemporaryDirectory() as tmp:
        subprocess.run([ql, "-t", "-s", str(size), "-o", tmp, str(svg_path)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        rendered = Path(tmp) / f"{svg_path.name}.png"
        if rendered.is_file():
            shutil.copy2(rendered, png_path)
            subprocess.run([sips, "-z", str(size), str(size), str(png_path)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)


def polish_safari_app(app_dir: Path, app_name: str, version: str, bundle_id: str):
    proj_root = app_dir / app_name
    mac_app = proj_root / app_name
    # Contorna bug do safari-web-extension-converter --macos-only que capitaliza o
    # PRODUCT_BUNDLE_IDENTIFIER do app pai, quebrando ValidateEmbeddedBinary.
    for proj_file in (
        proj_root / f"{app_name}.xcodeproj" / "project.xcproj",
        proj_root / f"{app_name}.xcodeproj" / "project.pbxproj",
    ):
        if proj_file.is_file():
            raw = proj_file.read_text(encoding="utf-8")
            fixed = re.sub(rf'(?i)"{re.escape(bundle_id)}"', f'"{bundle_id}"', raw)
            if fixed != raw:
                proj_file.write_text(fixed, encoding="utf-8")
    icon_svg = ROOT / "icons/icon.svg"
    sips = shutil.which("sips")

    # Gera ícones nítidos a partir do SVG vetorial (em vez de ampliar 128px para 1024px).
    if icon_svg.is_file() and (shutil.which("rsvg-convert") or (shutil.which("qlmanage") and sips)):
        with tempfile.TemporaryDirectory() as tmp:
            mac_master = Path(tmp) / "mac-1024.png"
            rasterize_svg(icon_svg, mac_master, 1024)

            appicon = mac_app / "Assets.xcassets" / "AppIcon.appiconset"
            mac_sizes = {
                "mac-icon-16@1x.png": 16,
                "mac-icon-16@2x.png": 32,
                "mac-icon-32@1x.png": 32,
                "mac-icon-32@2x.png": 64,
                "mac-icon-128@1x.png": 128,
                "mac-icon-128@2x.png": 256,
                "mac-icon-256@1x.png": 256,
                "mac-icon-256@2x.png": 512,
                "mac-icon-512@1x.png": 512,
                "mac-icon-512@2x.png": 1024,
            }
            if mac_master.is_file() and sips:
                for fname, px in mac_sizes.items():
                    dst = appicon / fname
                    if dst.is_file():
                        shutil.copy2(mac_master, dst)
                        if px != 1024:
                            subprocess.run([sips, "-z", str(px), str(px), str(dst)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
                res_icon = mac_app / "Resources" / "Icon.png"
                if res_icon.is_file():
                    shutil.copy2(mac_master, res_icon)
                    subprocess.run([sips, "-z", "256", "256", str(res_icon)], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)

    # Personaliza o app container macOS em português no padrão Apple HIG + identidade visual do Better Sinef.
    res = mac_app / "Resources"
    (res / "Base.lproj" / "Main.html").write_text(
        "<!DOCTYPE html>\n"
        '<html lang="pt-BR">\n'
        "<head>\n"
        '  <meta http-equiv="Content-Type" content="text/html; charset=utf-8">\n'
        '  <meta http-equiv="Content-Security-Policy" content="default-src \'self\'">\n'
        '  <meta name="viewport" content="width=device-width, initial-scale=1">\n'
        '  <link rel="stylesheet" href="../Style.css">\n'
        '  <script src="../Script.js" defer></script>\n'
        "</head>\n"
        "<body>\n"
        '  <main class="card">\n'
        '    <img class="logo" src="../Icon.png" width="88" height="88" alt="Ícone do Better Sinef">\n'
        f'    <h1>Better Sinef <small>v{html.escape(version)}</small></h1>\n'
        '    <p class="sub">Interface nova, responsiva e com tema escuro para o SINEF da FUMEC.</p>\n'
        '    <div class="badge state-on">Ativa no Safari</div>\n'
        '    <div class="badge badge-off state-off">Desativada no Safari</div>\n'
        '    <div class="badge badge-neutral state-unknown">Pronta para ativar</div>\n'
        '    <ol class="steps">\n'
        '      <li>Abra <b>Ajustes do Safari → Extensões</b> e marque <b>Better Sinef</b>.</li>\n'
        '      <li>Em <b>sinef.fumec.br</b>, escolha <b>Permitir sempre</b>.</li>\n'
        "    </ol>\n"
        '    <button class="open-preferences" type="button">Abrir Extensões do Safari…</button>\n'
        '    <p class="note">Projeto não oficial, 100% local: nenhum dado sai do navegador.</p>\n'
        "  </main>\n"
        "</body>\n"
        "</html>\n",
        encoding="utf-8",
    )
    (res / "Script.js").write_text(
        "'use strict';\n"
        "function show(enabled) {\n"
        "  if (typeof enabled === 'boolean') {\n"
        "    document.body.classList.toggle('state-on', enabled);\n"
        "    document.body.classList.toggle('state-off', !enabled);\n"
        "  } else {\n"
        "    document.body.classList.remove('state-on', 'state-off');\n"
        "  }\n"
        "}\n"
        "document.querySelector('button.open-preferences')?.addEventListener('click', () => {\n"
        "  webkit.messageHandlers.controller.postMessage('open-preferences');\n"
        "});\n",
        encoding="utf-8",
    )
    (res / "Style.css").write_text(
        ":root {\n"
        "  color-scheme: light dark;\n"
        "  --bg: #F5F8FA; --card: #FFFFFF; --border: #DCE4EA; --text: #0E1C29; --muted: #5E6870;\n"
        "  --accent: #00629E; --accent-hover: #004472; --on-accent: #FFFFFF;\n"
        "  --ok-bg: #dcfce7; --ok-fg: #15803d; --warn-bg: #fef3c7; --warn-fg: #b45309;\n"
        "}\n"
        "@media (prefers-color-scheme: dark) {\n"
        "  :root {\n"
        "    --bg: #0B141C; --card: #111D28; --border: #233547; --text: #E6EDF3; --muted: #93A3B1;\n"
        "    --accent: #4DB6EE; --accent-hover: #7FCBF3; --on-accent: #04192A;\n"
        "    --ok-bg: #10301f; --ok-fg: #4ade80; --warn-bg: #3a2c0c; --warn-fg: #fbbf24;\n"
        "  }\n"
        "}\n"
        "* { box-sizing: border-box; -webkit-user-select: none; -webkit-user-drag: none; cursor: default; }\n"
        "html, body { height: 100%; margin: 0; background: var(--bg); color: var(--text); font: -apple-system-body; }\n"
        "body { display: grid; place-items: center; padding: 20px; }\n"
        ".card { width: min(360px, 100%); padding: 26px 24px; border-radius: 16px; background: var(--card); border: 1px solid var(--border); text-align: center; }\n"
        ".logo { border-radius: 20px; display: block; margin: 0 auto 12px; }\n"
        "h1 { margin: 0 0 6px; font-size: 20px; font-weight: 700; letter-spacing: -.01em; }\n"
        "h1 small { font-size: 12px; font-weight: 600; color: var(--muted); }\n"
        ".sub { margin: 0 0 14px; font-size: 13.5px; line-height: 1.45; color: var(--muted); }\n"
        ".badge { display: inline-block; padding: 4px 12px; border-radius: 999px; font-size: 12px; font-weight: 600; margin-bottom: 14px; background: var(--ok-bg); color: var(--ok-fg); }\n"
        ".badge-off { background: var(--warn-bg); color: var(--warn-fg); }\n"
        ".badge-neutral { background: var(--bg); color: var(--muted); border: 1px solid var(--border); }\n"
        ".steps { margin: 0 0 18px; padding-left: 18px; text-align: left; font-size: 13px; line-height: 1.5; color: var(--text); }\n"
        ".steps li + li { margin-top: 6px; }\n"
        "button { appearance: none; width: 100%; min-height: 38px; padding: 8px 14px; border: 0; border-radius: 10px; background: var(--accent); color: var(--on-accent); font: 600 13.5px -apple-system, sans-serif; cursor: pointer; }\n"
        "button:hover { background: var(--accent-hover); }\n"
        ".note { margin: 14px 0 0; font-size: 11.5px; color: var(--muted); }\n"
        "body:not(.state-on, .state-off) :is(.state-on, .state-off) { display: none; }\n"
        "body.state-on :is(.state-off, .state-unknown), body.state-off :is(.state-on, .state-unknown) { display: none; }\n",
        encoding="utf-8",
    )


def build_macos_safari_app(app_dir: Path, app_name: str) -> Path:
    xcodebuild = shutil.which("xcodebuild")
    if not xcodebuild:
        raise SystemExit("xcodebuild não encontrado. Instale o Xcode para compilar o app Safari.")
    lsreg = "/System/Library/Frameworks/CoreServices.framework/Frameworks/LaunchServices.framework/Support/lsregister"

    # Evita duplicatas antigas no DerivedData antes de registrar o binário final.
    derived = Path.home() / "Library/Developer/Xcode/DerivedData"
    if derived.is_dir():
        for d in derived.glob(f"{app_name.replace(' ', '_')}-*"):
            for old in d.glob(f"Build/Products/*/{app_name}.app"):
                subprocess.run([lsreg, "-u", str(old)], check=False, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
            shutil.rmtree(d, ignore_errors=True)

    out_dir = app_dir / "build"
    if out_dir.exists():
        shutil.rmtree(out_dir)
    subprocess.run(
        [
            xcodebuild,
            "-scheme", app_name,
            "-configuration", "Release",
            "-destination", "platform=macOS",
            f"SYMROOT={out_dir}",
            "CODE_SIGN_IDENTITY=-",
            "CODE_SIGNING_REQUIRED=NO",
            "build",
        ],
        cwd=app_dir / app_name,
        check=True,
    )
    app = out_dir / "Release" / f"{app_name}.app"
    if not app.is_dir():
        raise SystemExit(f"App compilado não encontrado em {app}")
    subprocess.run(["codesign", "--verify", "--deep", "--strict", str(app)], check=True)
    subprocess.run([lsreg, "-f", "-R", "-trusted", str(app)], check=True)
    print(f"App macOS Safari pronto e registrado em: {app.relative_to(ROOT)}")
    return app


def write_safari_app(dev: dict, bundle_id: str, build_macos: bool = False):
    if sys.platform != "darwin":
        raise SystemExit("--safari-app só funciona no macOS com Xcode instalado.")
    packager = shutil.which("xcrun")
    if not packager:
        raise SystemExit("xcrun não encontrado. Instale o Xcode para gerar o projeto Safari.")

    ext_dir = DIST / "safari-ext"
    app_dir = DIST / "safari-app"
    if ext_dir.exists():
        shutil.rmtree(ext_dir)
    ext_dir.mkdir(parents=True)
    m = release_manifest(dev, "safari")
    check(m)
    (ext_dir / "manifest.json").write_text(json.dumps(m, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    for f, text in package_entries("safari"):
        dst = ext_dir / f
        dst.parent.mkdir(parents=True, exist_ok=True)
        if text is not None:
            dst.write_text(text, encoding="utf-8")
        else:
            shutil.copy2(ROOT / f, dst)

    cmd = [
        "xcrun", "safari-web-extension-converter",
        str(ext_dir),
        "--project-location", str(app_dir),
        "--app-name", dev["name"],
        "--bundle-identifier", bundle_id,
        "--swift",
        "--macos-only",
        "--copy-resources",
        "--no-open",
        "--no-prompt",
        "--force",
    ]
    subprocess.run(cmd, check=True)
    polish_safari_app(app_dir, dev["name"], dev["version"], bundle_id)
    proj = app_dir / dev["name"] / f"{dev['name']}.xcodeproj"
    print(f"Projeto Xcode gerado em: {proj.relative_to(ROOT)}")
    if build_macos:
        build_macos_safari_app(app_dir, dev["name"])


def main():
    parser = argparse.ArgumentParser(description="Gera os pacotes de publicação do Better Sinef em dist/.")
    parser.add_argument("--safari-app", action="store_true", help="gera também o projeto Xcode macOS em dist/safari-app/")
    parser.add_argument("--build-safari", action="store_true", help="gera, compila (macOS) e registra o app Safari em dist/safari-app/")
    parser.add_argument("--bundle-id", default="io.github.gabireusu.better-sinef", help="bundle identifier do app Safari")
    args = parser.parse_args()

    dev = json.loads((ROOT / "manifest.json").read_text(encoding="utf-8"))
    DIST.mkdir(exist_ok=True)
    for browser in ("chrome", "firefox", "safari"):
        m = release_manifest(dev, browser)
        check(m)
        out = DIST / f"better-sinef-{m['version']}-{browser}.zip"
        with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
            z.writestr("manifest.json", json.dumps(m, indent=2, ensure_ascii=False) + "\n")
            for f, text in package_entries(browser):
                if text is not None:
                    z.writestr(f, text)
                else:
                    z.write(ROOT / f, f)
        print(f"{out.relative_to(ROOT)}  ({out.stat().st_size // 1024} KB)")

    us_out = DIST / f"better-sinef-{dev['version']}.user.js"
    us_out.write_text(build_userscript(dev), encoding="utf-8")
    print(f"{us_out.relative_to(ROOT)}  ({us_out.stat().st_size // 1024} KB)")

    if args.safari_app or args.build_safari:
        write_safari_app(dev, args.bundle_id, build_macos=args.build_safari)


if __name__ == "__main__":
    main()
