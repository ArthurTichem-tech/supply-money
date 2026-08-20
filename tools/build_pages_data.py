from __future__ import annotations

import json
import sys
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError


PROJECT_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(PROJECT_ROOT))

from prototype.server import (  # noqa: E402
    DESTINATION_PORTS,
    ORIGIN_PORTS,
    fetch_container_estimate,
    fetch_exchange_rates,
)


OUTPUT = PROJECT_ROOT / "prototype" / "data" / "pages-market.json"


def main() -> None:
    now = datetime.now(timezone.utc)
    start = (now - timedelta(days=365)).date().isoformat()
    series = {"usd": [], "myr": []}
    errors = {"usd": None, "myr": None}
    containers: dict[str, list[dict[str, object]]] = {}
    container_errors: dict[str, str] = {}

    try:
        series = fetch_exchange_rates(start)
    except (HTTPError, URLError, TimeoutError, ValueError) as error:
        message = f"ECB-koersen tijdelijk niet beschikbaar: {error}"
        errors = {"usd": message, "myr": message}

    usd_per_eur = series["usd"][-1]["value"] if series["usd"] else None
    for origin in ORIGIN_PORTS:
        for destination in DESTINATION_PORTS:
            route_key = f"{origin}-{destination}"
            if usd_per_eur is None:
                container_errors[route_key] = "Geen USD-koers beschikbaar voor omrekening."
                continue
            try:
                containers[route_key] = fetch_container_estimate(
                    float(usd_per_eur),
                    origin,
                    destination,
                )
            except HTTPError as error:
                if error.code == 429:
                    container_errors[route_key] = "De gratis Freightos-limiet is tijdelijk bereikt."
                else:
                    container_errors[route_key] = f"Freightos gaf HTTP {error.code}."
            except (URLError, TimeoutError, ValueError, OSError, json.JSONDecodeError) as error:
                container_errors[route_key] = f"Containerindicatie niet beschikbaar: {error}"
            time.sleep(0.5)

    payload = {
        "updatedAt": now.isoformat(),
        "series": series,
        "containers": containers,
        "errors": errors,
        "containerErrors": container_errors,
    }
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Pages data written to {OUTPUT}")


if __name__ == "__main__":
    main()
