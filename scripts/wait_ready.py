"""Wait for a real Moqui session response, rather than just the nginx port."""
import json
import time
import urllib.request
import os

url = os.getenv("IDEA_TEST_URL", "http://127.0.0.1:4180") + "/session"
for _ in range(90):
    try:
        with urllib.request.urlopen(url, timeout=10) as response:
            if json.load(response).get("ok"):
                print("idea HMS application ready.")
                break
    except Exception:
        pass
    time.sleep(1)
else:
    raise SystemExit("idea HMS did not become ready. Check docker compose logs app.")
