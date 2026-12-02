#!/usr/bin/env python3
"""Gera src/icons.js com os ícones do Lucide usados pelo Better Sinef.

Uso:
    npm pack lucide-static            # baixa o pacote (.tgz) numa pasta qualquer
    tar -xzf lucide-static-*.tgz       # extrai em ./package
    python3 tools/gen-icons.py caminho/para/package

Para adicionar um ícone: inclua o nome (igual ao arquivo em package/icons/) em ICONS
e rode de novo. Nomes: https://lucide.dev/icons
"""
import json
import re
import sys
from pathlib import Path

ICONS = """
house graduation-cap book-open calendar wallet credit-card refresh-cw scale file-text
chart-column scroll-text clock presentation calendar-days notebook-text briefcase library
megaphone upload ticket user file folder star search menu sun moon sun-moon log-out log-in
chevron-down chevron-right x paperclip key-round external-link link monitor mail
triangle-alert landmark book-marked users clipboard-list badge-check history id-card
eye eye-off circle-help loader-circle lock user-round circle-check
""".split()

# Só elementos de desenho: o arquivo vai parar dentro da página do SINEF.
ALLOWED = {"path", "circle", "rect", "line", "polyline", "polygon", "ellipse"}


def main():
    pkg = Path(sys.argv[1])
    out = Path(__file__).resolve().parent.parent / "src" / "icons.js"
    icons = {}
    for name in ICONS:
        svg = (pkg / "icons" / f"{name}.svg").read_text()
        inner = re.search(r"<svg[^>]*>(.*)</svg>", svg, re.S).group(1)
        inner = re.sub(r"\s+", " ", inner).strip()
        tags = set(re.findall(r"<(\w+)", inner))
        assert tags <= ALLOWED, (name, tags)
        assert not re.search(r"\son\w+=|javascript:|href", inner, re.I), name
        icons[name] = inner

    version = json.loads((pkg / "package.json").read_text())["version"]
    license_text = (pkg / "LICENSE").read_text().strip()
    header = "\n".join(" * " + line if line else " *" for line in license_text.splitlines())
    out.write_text(
        "/*\n"
        f" * Ícones: Lucide (https://lucide.dev), lucide-static v{version}.\n"
        " * Gerado por tools/gen-icons.py: não editar à mão.\n"
        " *\n"
        f"{header}\n"
        " */\n"
        "// eslint-disable-next-line no-unused-vars\n"
        f"const BS_ICONS = {json.dumps(icons, indent=2, ensure_ascii=True)};\n"
    )
    print(f"{len(icons)} ícones → {out}")


if __name__ == "__main__":
    main()
