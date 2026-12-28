#!/usr/bin/env python3
"""
Build script for the Ghanaian Catholic Community at Blessed Maria Gabriella site.

Produces a minified, deploy-ready copy of the site in dist/.
No third-party dependencies - runs on a stock Python 3 install.

Usage:  python3 build.py
"""

import hashlib
import os
import re
import shutil
import sys

ROOT = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(ROOT, "dist")

PAGES = [
    "index.html",
    "about.html",
    "worship.html",
    "ministries.html",
    "events.html",
    "executives.html",
    "gallery.html",
    "contact.html",
    "admin.html",
]

# ---------------------------------------------------------------------------
# String-safe helpers
#
# The stylesheet embeds an SVG data URI that contains spaces, colons and
# quotes. Naive regex minification corrupts it, so quoted strings are pulled
# out and restored after the whitespace passes have run.
# ---------------------------------------------------------------------------

STRING_RE = re.compile(r"""("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*')""")


def _protect(text):
    """Replace quoted strings with placeholders. Returns (text, strings)."""
    strings = []

    def stash(match):
        strings.append(match.group(0))
        return "\x00%d\x00" % (len(strings) - 1)

    return STRING_RE.sub(stash, text), strings


def _restore(text, strings):
    for index, value in enumerate(strings):
        text = text.replace("\x00%d\x00" % index, value)
    return text


# ---------------------------------------------------------------------------
# Minifiers
# ---------------------------------------------------------------------------


def minify_css(css):
    # Comments must be stripped BEFORE string-protection. An apostrophe
    # inside a comment (e.g. "isn't") would otherwise be misread by
    # _protect() as the start of a quoted string, which then only closes
    # at the next stray quote anywhere later in the file - silently
    # swallowing every rule in between into one opaque, unprocessed blob.
    css = re.sub(r"/\*.*?\*/", "", css, flags=re.S)      # comments
    css, strings = _protect(css)
    css = re.sub(r"\s+", " ", css)                        # collapse whitespace
    css = re.sub(r"\s*([{}:;,>])\s*", r"\1", css)         # tighten separators
    css = re.sub(r";}", "}", css)                         # trailing semicolons
    return _restore(css, strings).strip()


def minify_html(html):
    html = re.sub(r"<!--(?!\[if).*?-->", "", html, flags=re.S)  # drop comments
    # Strip per-line indentation and blank lines only. The newline itself is
    # kept, so whitespace between inline elements still renders as one space.
    lines = [line.strip() for line in html.split("\n")]
    return "\n".join(line for line in lines if line)


def minify_js(js):
    out = []
    for line in js.split("\n"):
        stripped = line.strip()
        if not stripped or stripped.startswith("//"):
            continue
        out.append(stripped)
    return "\n".join(out)


# ---------------------------------------------------------------------------
# Build
# ---------------------------------------------------------------------------


def build():
    if os.path.isdir(DIST):
        shutil.rmtree(DIST)
    os.makedirs(os.path.join(DIST, "css"))
    os.makedirs(os.path.join(DIST, "js"))

    saved = 0
    total = 0

    def emit(rel_path, source_text, minified_text):
        nonlocal saved, total
        target = os.path.join(DIST, rel_path)
        with open(target, "w", encoding="utf-8") as handle:
            handle.write(minified_text)
        before = len(source_text.encode("utf-8"))
        after = len(minified_text.encode("utf-8"))
        saved += before - after
        total += before
        pct = (1 - after / before) * 100 if before else 0
        print("  %-22s %6d -> %6d bytes  (-%.1f%%)" % (rel_path, before, after, pct))

    print("Building dist/ ...")

    # Assets first, so each page can reference them with a content hash.
    # GitHub Pages tells browsers to cache everything for 10 minutes; without
    # a version in the URL a visitor right after a deploy can run new HTML
    # with old JS/CSS (or the reverse). "?v=<hash>" changes whenever the file
    # does, so the HTML always pulls the matching files.
    versions = {}

    css_source = open(os.path.join(ROOT, "css", "style.css"), encoding="utf-8").read()
    css_min = minify_css(css_source)
    emit(os.path.join("css", "style.css"), css_source, css_min)
    versions["css/style.css"] = hashlib.sha1(css_min.encode("utf-8")).hexdigest()[:10]

    for js_file in sorted(os.listdir(os.path.join(ROOT, "js"))):
        if not js_file.endswith(".js"):
            continue
        js_source = open(os.path.join(ROOT, "js", js_file), encoding="utf-8").read()
        js_min = minify_js(js_source)
        emit(os.path.join("js", js_file), js_source, js_min)
        versions["js/" + js_file] = hashlib.sha1(js_min.encode("utf-8")).hexdigest()[:10]

    def add_versions(html):
        for path, digest in versions.items():
            html = re.sub(
                r'((?:src|href)=")' + re.escape(path) + '"',
                lambda m, p=path, d=digest: m.group(1) + p + "?v=" + d + '"',
                html,
            )
        return html

    for page in PAGES:
        source = open(os.path.join(ROOT, page), encoding="utf-8").read()
        emit(page, source, add_versions(minify_html(source)))

    images_dir = os.path.join(ROOT, "images")
    if os.path.isdir(images_dir):
        shutil.copytree(images_dir, os.path.join(DIST, "images"))
        print("  %-22s (copied)" % "images/")

    favicon_path = os.path.join(ROOT, "favicon.ico")
    if os.path.isfile(favicon_path):
        shutil.copy(favicon_path, os.path.join(DIST, "favicon.ico"))
        print("  %-22s (copied)" % "favicon.ico")

    cname_path = os.path.join(ROOT, "CNAME")
    if os.path.isfile(cname_path):
        shutil.copy(cname_path, os.path.join(DIST, "CNAME"))
        print("  %-22s (copied for custom domain)" % "CNAME")

    pct = (saved / total * 100) if total else 0
    print("\nDone. dist/ is deploy-ready - %d bytes saved (-%.1f%%)." % (saved, pct))


if __name__ == "__main__":
    try:
        build()
    except OSError as error:
        sys.exit("Build failed: %s" % error)
