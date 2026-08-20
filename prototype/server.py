from __future__ import annotations

import csv
import io
import json
import os
import threading
import webbrowser
from datetime import datetime, timedelta, timezone
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import parse_qs, urlencode, urlparse
from urllib.request import Request, urlopen


ROOT = Path(__file__).resolve().parent
DATA_DIR = ROOT / "data"
CONTAINER_HISTORY = DATA_DIR / "container-history.json"
ECB_URL = "https://data-api.ecb.europa.eu/service/data/EXR/D.USD+MYR.EUR.SP00.A"
FREIGHTOS_URL = "https://ship.freightos.com/api/shippingCalculator"
PERIOD_DAYS = {"day": 1, "week": 7, "month": 31, "year": 365}
ORIGIN_PORTS = {
    "MYPKG": "Port Klang",
    "MYTPP": "Tanjung Pelepas",
    "MYPEN": "Penang",
    "SGSIN": "Singapore",
    "CNSHA": "Shanghai",
}
DESTINATION_PORTS = {
    "NLRTM": "Rotterdam",
    "BEANR": "Antwerpen",
    "DEHAM": "Hamburg",
}

os.chdir(ROOT)


def fetch_text(url: str, headers: dict[str, str] | None = None) -> str:
    request = Request(url, headers={"User-Agent": "InkoopKompas/0.1", **(headers or {})})
    with urlopen(request, timeout=20) as response:
        return response.read().decode("utf-8")


def fetch_exchange_rates(start_date: str) -> dict[str, list[dict[str, object]]]:
    query = urlencode({"startPeriod": start_date, "format": "csvdata", "detail": "dataonly"})
    content = fetch_text(f"{ECB_URL}?{query}", {"Accept": "text/csv"})
    rows = csv.DictReader(io.StringIO(content))
    result = {"usd": [], "myr": []}

    for row in rows:
        currency = (row.get("CURRENCY") or "").lower()
        date = row.get("TIME_PERIOD")
        value = row.get("OBS_VALUE")
        if currency not in result or not date or not value:
            continue
        result[currency].append({"date": f"{date}T16:00:00Z", "value": float(value)})

    for values in result.values():
        values.sort(key=lambda point: point["date"])
    return result


def find_freightos_range(payload: object) -> tuple[float, float] | None:
    amounts: list[float] = []

    def walk(value: object) -> None:
        if isinstance(value, dict):
            money = value.get("moneyAmount")
            if isinstance(money, dict) and money.get("currency") == "USD":
                try:
                    amounts.append(float(money["amount"]))
                except (KeyError, TypeError, ValueError):
                    pass
            for child in value.values():
                walk(child)
        elif isinstance(value, list):
            for child in value:
                walk(child)

    walk(payload)
    return (min(amounts), max(amounts)) if amounts else None


def container_history_path(origin: str, destination: str) -> Path:
    if origin == "MYPKG" and destination == "NLRTM":
        return CONTAINER_HISTORY
    return DATA_DIR / f"container-history-{origin.lower()}-{destination.lower()}.json"


def load_container_history(origin: str, destination: str) -> list[dict[str, object]]:
    history_path = container_history_path(origin, destination)
    if not history_path.exists():
        return []
    try:
        data = json.loads(history_path.read_text(encoding="utf-8"))
        return data if isinstance(data, list) else []
    except (json.JSONDecodeError, OSError):
        return []


def save_container_point(
    value_eur: float,
    origin: str,
    destination: str,
) -> list[dict[str, object]]:
    history = load_container_history(origin, destination)
    now = datetime.now(timezone.utc)
    today = now.date().isoformat()
    point = {"date": now.isoformat(), "value": round(value_eur, 2)}

    existing_index = next(
        (index for index, item in enumerate(history) if str(item.get("date", "")).startswith(today)),
        None,
    )
    if existing_index is None:
        history.append(point)
    else:
        history[existing_index] = point

    history = sorted(history, key=lambda item: str(item.get("date", "")))[-730:]
    DATA_DIR.mkdir(exist_ok=True)
    container_history_path(origin, destination).write_text(
        json.dumps(history, indent=2),
        encoding="utf-8",
    )
    return history


def fetch_container_estimate(
    usd_per_eur: float,
    origin: str,
    destination: str,
) -> list[dict[str, object]]:
    history = load_container_history(origin, destination)
    today = datetime.now(timezone.utc).date().isoformat()
    if any(str(point.get("date", "")).startswith(today) for point in history):
        return history

    query = urlencode(
        {
            "format": "JSON",
            "loadtype": "container40",
            "weight": "15000",
            "origin": origin,
            "quantity": "1",
            "destination": destination,
            "currency": "USD",
        }
    )
    payload = json.loads(fetch_text(f"{FREIGHTOS_URL}?{query}"))
    price_range = find_freightos_range(payload)
    if not price_range:
        raise ValueError("Freightos gaf geen bruikbare containerprijs terug.")

    midpoint_usd = sum(price_range) / 2
    return save_container_point(midpoint_usd / usd_per_eur, origin, destination)


def filter_history(points: list[dict[str, object]], start: datetime) -> list[dict[str, object]]:
    filtered = []
    for point in points:
        try:
            point_date = datetime.fromisoformat(str(point["date"]).replace("Z", "+00:00"))
        except (KeyError, TypeError, ValueError):
            continue
        if point_date >= start:
            filtered.append(point)
    return filtered


class MarketHandler(SimpleHTTPRequestHandler):
    def do_GET(self) -> None:
        parsed = urlparse(self.path)
        if parsed.path != "/api/market":
            return super().do_GET()

        params = parse_qs(parsed.query)
        period = params.get("period", ["month"])[0]
        origin = params.get("origin", ["MYPKG"])[0].upper()
        destination = params.get("destination", ["NLRTM"])[0].upper()
        if origin not in ORIGIN_PORTS or destination not in DESTINATION_PORTS:
            self.send_error(400, "Onbekende vertrek- of aankomsthaven")
            return
        days = PERIOD_DAYS.get(period, PERIOD_DAYS["month"])
        now = datetime.now(timezone.utc)
        start = now - timedelta(days=days)
        rate_start = now - timedelta(days=max(days, 7))
        errors: dict[str, str | None] = {"usd": None, "myr": None, "container": None}
        series: dict[str, list[dict[str, object]]] = {"usd": [], "myr": [], "container": []}

        try:
            rates = fetch_exchange_rates(rate_start.date().isoformat())
            if period == "day":
                rates = {name: values[-1:] for name, values in rates.items()}
            series.update(rates)
        except (HTTPError, URLError, TimeoutError, ValueError, csv.Error) as error:
            message = f"ECB-koersen tijdelijk niet beschikbaar: {error}"
            errors["usd"] = message
            errors["myr"] = message

        try:
            usd_per_eur = series["usd"][-1]["value"]
            history = fetch_container_estimate(float(usd_per_eur), origin, destination)
            series["container"] = filter_history(history, start)
        except HTTPError as error:
            if error.code == 429:
                errors["container"] = (
                    "De gratis Freightos-limiet is tijdelijk bereikt. "
                    "Voor deze route wordt later automatisch opnieuw gemeten."
                )
            else:
                errors["container"] = f"Containerindicatie tijdelijk niet beschikbaar: {error}"
            series["container"] = filter_history(
                load_container_history(origin, destination),
                start,
            )
        except (URLError, TimeoutError, ValueError, json.JSONDecodeError, IndexError, OSError) as error:
            errors["container"] = f"Containerindicatie tijdelijk niet beschikbaar: {error}"
            series["container"] = filter_history(
                load_container_history(origin, destination),
                start,
            )

        body = json.dumps(
            {
                "period": period,
                "route": {
                    "origin": {"code": origin, "name": ORIGIN_PORTS[origin]},
                    "destination": {
                        "code": destination,
                        "name": DESTINATION_PORTS[destination],
                    },
                },
                "updatedAt": now.isoformat(),
                "series": series,
                "errors": errors,
            }
        ).encode("utf-8")
        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)


if __name__ == "__main__":
    port = int(os.environ.get("PORT", "8000"))
    server = ThreadingHTTPServer(("127.0.0.1", port), MarketHandler)
    url = f"http://127.0.0.1:{port}"
    print(f"InkoopKompas running on {url}")
    if os.environ.get("OPEN_BROWSER") == "1":
        threading.Timer(0.5, webbrowser.open, args=(url,)).start()
    server.serve_forever()
