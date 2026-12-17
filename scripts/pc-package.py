"""Reproducible PC distribution. No network, external dependency or personal data."""
import argparse
import base64
import hashlib
import io
from pathlib import Path
import re
import zipfile

ROOT = Path(__file__).resolve().parents[1]
NAME = "ULTRON27-PC-Intelligence-0.3.0-rc1"
PAGE = "Tableau-de-bord.html"
RUNTIME = (
    "pc-collect.ps1", "pc-portable.ps1", "pc-trial.psm1", "pc-model.cjs",
    "pc-runner.cjs", "pc-history.cjs", "pc-storage.cjs", "safe-files.cjs",
)


def read(rel):
    p = ROOT / rel
    if not p.is_file() or p.is_symlink() or p.resolve() != p or p.stat().st_size > 256 * 1024:
        raise ValueError(rel)
    return p.read_text(encoding="utf-8")


def sha(data):
    return hashlib.sha256(data).hexdigest()


def csp_hash(text):
    return "'sha256-" + base64.b64encode(hashlib.sha256(text.encode()).digest()).decode() + "'"


def dashboard():
    template = read("app/index.html")
    start = '<section id="pc" class="view" hidden>'
    assert template.count(start) == 1
    section = '<section id="pc">' + template.split(start, 1)[1].split('</section>', 1)[0] + '</section>'
    css = read("app/style.css") + '\nbody{display:block}main{max-width:1280px;margin:auto;padding:clamp(16px,4vw,48px)}'
    model = read("app/pc-model.js")
    assert model == read("intelligence/pc-model.cjs")
    js = model + '\n' + read("app/pc-view.js")
    assert not re.search(r'</(?:style|script)', css + js, re.I)
    assert not re.search(r'\b(?:fetch|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|innerHTML)\b', js)
    policy = ("default-src 'none'; script-src " + csp_hash(js) +
              "; style-src " + csp_hash(css) +
              "; connect-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'")
    result = ('<!doctype html>\n<html lang="fr"><head><meta charset="utf-8">'
              '<meta http-equiv="Content-Security-Policy" content="' + policy + '">'
              '<meta name="viewport" content="width=device-width, initial-scale=1">'
              '<title>ULTRON27 · PC Intelligence</title><style>' + css +
              '</style></head><body><main>' + section +
              '<footer>ULTRON27 · Pilote portable 0.3.0-rc1 · Lecture seule · Aucun envoi réseau</footer>'
              '</main><script>' + js + '</script></body></html>\n')
    assert result.count('<script>') == 1 and ' src=' not in result and ' href=' not in result
    assert len(set(re.findall(r'\bid="([^"]+)"',section))) == section.count('id="')
    return result.encode()


def win_text(rel):
    return read(rel).replace('\n', '\r\n').encode()


def package():
    entries = {PAGE: dashboard(), "Diagnostic.cmd": win_text("Diagnostic.cmd"),
               "LIRE-MOI.txt": win_text("docs/PC-PORTABLE.md")}
    for name in RUNTIME:
        rel = 'intelligence/' + name
        entries[rel] = win_text(rel)
    entries['scripts/pc-check-windows.cjs'] = win_text('scripts/pc-check-windows.cjs')
    entries["SHA256SUMS.txt"] = ''.join(sha(b)+'  '+name+'\r\n' for name,b in sorted(entries.items())).encode('ascii')
    stream = io.BytesIO()
    with zipfile.ZipFile(stream, 'w') as archive:
        for name,data in sorted(entries.items()):
            info = zipfile.ZipInfo(name, (2026, 12, 17, 0, 0, 0))
            info.create_system = 0
            info.external_attr = 32
            archive.writestr(info, data, compress_type=zipfile.ZIP_DEFLATED, compresslevel=9)
    with zipfile.ZipFile(stream) as archive:
        assert archive.testzip() is None
        assert {k:archive.read(k) for k in archive.namelist()} == entries
    return stream.getvalue(), entries[PAGE]


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--output', type=Path, help='Existing directory. Without it, check in memory.')
    args = parser.parse_args()
    archive, page = package()
    assert package() == (archive,page)
    if args.output is not None:
        if not args.output.is_dir() or args.output.is_symlink():
            parser.error('Existing local output directory required')
        files = {args.output/(NAME+'.zip'): archive, args.output/PAGE: page}
        if any(p.exists() or p.is_symlink() for p in files):
            parser.error('Output exists. Choose a new directory.')
        for path, data in files.items():
            with path.open('xb') as f:
                f.write(data)
            assert path.read_bytes() == data
    print('Archive SHA-256',sha(archive))
    print('Dashboard SHA-256',sha(page))
