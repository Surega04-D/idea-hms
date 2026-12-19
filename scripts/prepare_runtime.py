"""Load the checksum-pinned clean Moqui/Temurin runtime used by Zenith's CI.

This archive contains framework/runtime dependencies, not a production database.
"""
from pathlib import Path
import hashlib
import subprocess
import urllib.request

ROOT = Path(__file__).resolve().parents[1]
TAG = "zetaerp-moqui:clean-staging"
URL = "https://github.com/amalnathkp13-boop/zenith-erp/releases/download/staging-image-clean-v1/zetaerp-moqui-clean.tar.gz"
ARCHIVE_SHA = "0305b2d2f7124781c41de04eb8aa8a7847ee5116ee01f09dc52d7f12dc513b93"
FRAMEWORK_SHA = "47c2b9cd86b005437abb75dbfd2d5027c00687ead4c5f7b0c9577b340f9e2e3d"
found = subprocess.run(["docker", "image", "inspect", TAG], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL).returncode == 0
if not found:
    cache = ROOT / ".local"
    cache.mkdir(exist_ok=True)
    archive = cache / "moqui-clean-runtime.tar.gz"
    if not archive.exists():
        print("Downloading clean Moqui runtime (about 157 MB)…", flush=True)
        urllib.request.urlretrieve(URL, archive)
    with archive.open("rb") as stream:
        digest = hashlib.file_digest(stream, "sha256").hexdigest()
    if digest != ARCHIVE_SHA:
        raise SystemExit("Runtime checksum did not match. Remove the cached archive and try again.")
    subprocess.run(["docker", "load", "-i", str(archive)], check=True)
result = subprocess.run(["docker", "run", "--rm", "--entrypoint", "sha256sum", TAG, "/opt/moqui/WEB-INF/lib/moqui-framework-4.0.0.jar"], check=True, capture_output=True, text=True)
if result.stdout.split()[0] != FRAMEWORK_SHA:
    raise SystemExit("The cached Moqui framework does not match the pinned runtime.")
print("Clean Moqui 4.0.0 runtime verified.")
