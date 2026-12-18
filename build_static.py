"""Build the static copy of the site in docs/ for GitHub Pages.

GitHub Pages can't run Flask, so this script renders templates/index.html
once and writes plain files into docs/:

    docs/index.html   <- the rendered page, with /static/... turned into relative paths
    docs/css, js, img <- copied from static/

Run it after every change to templates/ or static/:

    python build_static.py
"""
import re
import shutil
from pathlib import Path

from app import app

ROOT = Path(__file__).resolve().parent
STATIC = ROOT / "static"
DOCS = ROOT / "docs"


def render_index() -> str:
    with app.test_client() as client:
        response = client.get("/")
        if response.status_code != 200:
            raise SystemExit(f"Rendering / failed with status {response.status_code}")
        html = response.get_data(as_text=True)
    # Flask writes "/static/img/x.jpg"; GitHub Pages serves the site from
    # https://<user>.github.io/<repo>/, so links must be relative: "img/x.jpg".
    html = html.replace('"/static/', '"').replace("'/static/", "'").replace("(/static/", "(")
    # Drop the blank lines Jinja leaves behind
    html = re.sub(r"\n\s*\n+", "\n", html)
    return html


def main() -> None:
    html = render_index()
    if "/static/" in html:
        raise SystemExit("A /static/ path is still in the page; check templates/index.html")

    DOCS.mkdir(exist_ok=True)
    for item in STATIC.iterdir():
        target = DOCS / item.name
        if target.is_dir():
            shutil.rmtree(target)
        if item.is_dir():
            shutil.copytree(item, target, ignore=shutil.ignore_patterns("*:Zone.Identifier"))
        else:
            shutil.copy2(item, target)

    (DOCS / "index.html").write_text(html, encoding="utf-8")
    # Tell GitHub Pages to serve the files as they are (no Jekyll processing)
    (DOCS / ".nojekyll").write_text("", encoding="utf-8")
    print(f"Built {DOCS / 'index.html'}")


if __name__ == "__main__":
    main()
