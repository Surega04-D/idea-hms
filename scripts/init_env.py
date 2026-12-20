"""Generate private local settings. Existing settings are never overwritten."""
from pathlib import Path
import os
import secrets

root = Path(__file__).resolve().parents[1]
target = root / ".env"
if not target.exists():
    password = secrets.token_urlsafe(24) + "!9a"
    content = "\n".join([
        "IDEA_PORT=4180",
        "IDEA_DB_PASSWORD=" + secrets.token_urlsafe(32),
        "IDEA_ENCRYPTION_KEY=" + secrets.token_urlsafe(32),
        "IDEA_ADMIN_PASSWORD=" + password,
        "",
    ])
    fd = os.open(target, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as stream:
        stream.write(content)
    local = root / ".local"
    local.mkdir(exist_ok=True)
    credentials = local / "credentials.txt"
    fd = os.open(credentials, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600)
    with os.fdopen(fd, "w", encoding="utf-8") as stream:
        stream.write("idea HMS local SaaS administrator login\nURL: http://localhost:4180\nUsername: owner\nPassword: " + password + "\nKeep private. Excluded from Git.\n")
    print("Local settings created. Owner login: .local/credentials.txt")
else:
    print("Existing local settings retained.")
