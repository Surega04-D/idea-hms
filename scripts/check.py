"""Fast source guards, mirroring Zenith's checks before runtime verification."""
from pathlib import Path
import xml.etree.ElementTree as ET
import subprocess

ROOT = Path(__file__).resolve().parents[1]
xml_files = list((ROOT / "component").rglob("*.xml"))
for path in xml_files:
    document = ET.parse(path)
    for service in document.findall(".//service"):
        assert service.get("allow-remote") == "false", f"Remote service exposure: {path}"
    for transition in document.findall(".//transition"):
        if transition.get("name") in {"login", "logout", "action", "signup", "workspace", "attachment-upload", "speech"}:
            assert transition.get("method") == "post", f"Mutation must use POST: {path}"
            assert transition.get("require-session-token") != "false", f"CSRF disabled: {path}"
    for script in document.findall(".//script"):
        assert "authz-enabled=\"false\"" not in (script.text or ""), f"Global authz bypass: {path}"
conf = (ROOT / "docs/infra/nginx.conf").read_text(encoding="utf-8")
assert "frame-ancestors 'none'" in conf and "httponly samesite=strict" in conf
ignore = (ROOT / ".gitignore").read_text(encoding="utf-8")
assert ".env" in ignore and ".local/" in ignore
print(f"PASS: {len(xml_files)} XML files; internal-only services; POST/CSRF; browser headers; secret exclusions.")

for script in (ROOT / "component/idea-hms-app/screen/assets").glob("*.js"):
    subprocess.run(["node", "--check", str(script)], check=True)
print("PASS: browser JavaScript modules.")
