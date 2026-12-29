"""Tylko testy urządzeń. Tymczasowy dokument korzysta z zasobów aplikacji."""
from pathlib import Path
from tempfile import NamedTemporaryFile
import atexit

def trainer_page():
    root=Path(__file__).resolve().parents[1]
    source=(root/'index.html').read_text(encoding='utf-8')
    source=source.replace('<html lang="pl">','<html lang="pl" data-demo>')
    source=source.replace('</body>','<script src="tests/trainer.js"></script></body>')
    with NamedTemporaryFile(mode='w',encoding='utf-8',dir=root,suffix='.html',delete=False) as f:
        f.write(source)
    path=Path(f.name)
    atexit.register(path.unlink,missing_ok=True)
    return path.as_uri()
