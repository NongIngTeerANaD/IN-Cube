# IN-Cube

Project website for **IN-Cube**, a prototype insulin dosing decision support system for diabetes in pregnancy.

Live site (after GitHub Pages is turned on): https://nongingteeranad.github.io/IN-Cube/

## How the site is organised

| Path | What it is |
| --- | --- |
| `templates/index.html` | The page (Jinja template). **Edit this one.** |
| `static/` | CSS, JavaScript and images. **Edit these.** |
| `app.py` | Small Flask app to preview the site locally. |
| `build_static.py` | Turns the Flask site into plain files in `docs/`. |
| `docs/` | The static copy that GitHub Pages serves. **Don't edit by hand**; it is rebuilt by `build_static.py`. |

## Preview locally

```bash
pip install -r requirements.txt
python app.py          # open http://localhost:5004
```

## Publish a change

```bash
python build_static.py # rebuilds docs/ from templates/ and static/
git add -A
git commit -m "Update site"
git push
```

GitHub Pages picks up the new `docs/` within a minute or two. A GitHub Actions check fails if `docs/` was not rebuilt.

## Turn on GitHub Pages (one time)

1. Open the repository's **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Choose branch **`main`** and folder **`/docs`**, then **Save**.
4. After about a minute the site is at https://nongingteeranad.github.io/IN-Cube/

## Still to fill in

- Web App link (`href="#"` on the laptop screen in the hero)
- Report and Source Code links in the Main Content section
- YouTube video ID (`VIDEO_ID` in the Presentation section)
- Award certificates (`img/award-cert.svg` is a placeholder)
