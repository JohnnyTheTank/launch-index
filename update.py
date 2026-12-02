#!/usr/bin/env python3
"""Regenerate the LEO Launch Cost & Cadence Index from GCAT.

Usage:
    python3 update.py              # download GCAT, rebuild data/ and js/meta.js
    python3 update.py --offline    # use source/*.tsv already on disk
    python3 update.py --source-dir /path/to/gcat
    python3 update.py --end-date 2026-12-01

One command is enough for a daily job. Prices in data/prices.csv are curated
by hand and are not overwritten unless --reset-prices is passed.
"""
from __future__ import annotations

import argparse
import csv
import json
import re
import sys
import urllib.request
from collections import Counter
from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent
DATA = ROOT / "data"
SOURCE = ROOT / "source"
JS = ROOT / "js"
PACIFIC = ZoneInfo("America/Los_Angeles")

MONTHS = {
    "Jan": "01", "Feb": "02", "Mar": "03", "Apr": "04",
    "May": "05", "Jun": "06", "Jul": "07", "Aug": "08",
    "Sep": "09", "Oct": "10", "Nov": "11", "Dec": "12",
}
MONTH_NAME = {
    1: "January", 2: "February", 3: "March", 4: "April",
    5: "May", 6: "June", 7: "July", 8: "August",
    9: "September", 10: "October", 11: "November", 12: "December",
}
MONTH_ABBR = {v: k for k, v in MONTHS.items()}

GCAT_LAUNCH_URL = "https://planet4589.org/space/gcat/tsv/launch/launch.tsv"
GCAT_SITES_URL = "https://planet4589.org/space/gcat/tsv/tables/sites.tsv"
USER_AGENT = "LEO-Launch-Index/1 (dataset compiler; +https://planet4589.org/space/gcat/)"

# GCAT StateCode -> launch-site country, matching the published methodology:
# Baikonur is attributed to Russia; Kourou to France; Mahia to New Zealand;
# Kwajalein (TTPI) to the United States.
STATE_COUNTRY = {
    "US": "United States",
    "CN": "China",
    "NZ": "New Zealand",
    "RU": "Russia",
    "SU": "Russia",
    "GUF": "France",
    "F": "France",
    "IN": "India",
    "J": "Japan",
    "KR": "South Korea",
    "AU": "Australia",
    "IL": "Israel",
    "IR": "Iran",
    "BR": "Brazil",
    "N": "Norway",
    "TTPI": "United States",
    "UK": "United Kingdom",
    "D": "Germany",
    "I": "Italy",
    "E": "Spain",
    "CA": "Canada",
    "KZ": "Kazakhstan",
    "UA": "Ukraine",
    "KP": "North Korea",
    "PK": "Pakistan",
    "ID": "Indonesia",
    "AR": "Argentina",
    "MX": "Mexico",
    "SA": "Saudi Arabia",
    "AE": "United Arab Emirates",
    "TR": "Turkey",
    "TW": "Taiwan",
    "S": "Sweden",
    "NL": "Netherlands",
    "B": "Belgium",
    "PL": "Poland",
    "RO": "Romania",
    "GR": "Greece",
    "PT": "Portugal",
    "ZA": "South Africa",
    "EG": "Egypt",
    "NG": "Nigeria",
    "KE": "Kenya",
    "DZ": "Algeria",
    "MA": "Morocco",
    "CL": "Chile",
    "PE": "Peru",
    "CO": "Colombia",
    "VE": "Venezuela",
    "PH": "Philippines",
    "MY": "Malaysia",
    "TH": "Thailand",
    "VN": "Vietnam",
    "SG": "Singapore",
    "BD": "Bangladesh",
    "LK": "Sri Lanka",
    "NP": "Nepal",
    "MM": "Myanmar",
    "AF": "Afghanistan",
    "IQ": "Iraq",
    "SY": "Syria",
    "YE": "Yemen",
    "JO": "Jordan",
    "LB": "Lebanon",
    "OM": "Oman",
    "QA": "Qatar",
    "BH": "Bahrain",
    "KW": "Kuwait",
    "UZ": "Uzbekistan",
    "TM": "Turkmenistan",
    "KG": "Kyrgyzstan",
    "TJ": "Tajikistan",
    "AZ": "Azerbaijan",
    "AM": "Armenia",
    "GE": "Georgia",
    "BY": "Belarus",
    "MD": "Moldova",
    "LT": "Lithuania",
    "LV": "Latvia",
    "EE": "Estonia",
    "FI": "Finland",
    "DK": "Denmark",
    "NO": "Norway",
    "IS": "Iceland",
    "IE": "Ireland",
    "CH": "Switzerland",
    "AT": "Austria",
    "CZ": "Czechia",
    "SK": "Slovakia",
    "HU": "Hungary",
    "BG": "Bulgaria",
    "HR": "Croatia",
    "RS": "Serbia",
    "SI": "Slovenia",
    "BA": "Bosnia and Herzegovina",
    "MK": "North Macedonia",
    "AL": "Albania",
    "ME": "Montenegro",
    "XK": "Kosovo",
    "CY": "Cyprus",
    "MT": "Malta",
    "LU": "Luxembourg",
    "MC": "Monaco",
    "SM": "San Marino",
    "VA": "Vatican City",
    "AD": "Andorra",
    "LI": "Liechtenstein",
    "NZL": "New Zealand",
    "AUS": "Australia",
    "PR": "United States",
    "GU": "United States",
    "AS": "United States",
    "MP": "United States",
    "VI": "United States",
    "MH": "Marshall Islands",
    "FM": "Micronesia",
    "PW": "Palau",
    "PG": "Papua New Guinea",
    "FJ": "Fiji",
    "TO": "Tonga",
    "WS": "Samoa",
    "CK": "Cook Islands",
    "PF": "France",
    "NC": "France",
    "GF": "France",
    "RE": "France",
    "YT": "France",
    "GP": "France",
    "MQ": "France",
    "GL": "Denmark",
    "FO": "Denmark",
    "GI": "United Kingdom",
    "BM": "United Kingdom",
    "KY": "United Kingdom",
    "VG": "United Kingdom",
    "TC": "United Kingdom",
    "MS": "United Kingdom",
    "AI": "United Kingdom",
    "SH": "United Kingdom",
    "FK": "United Kingdom",
    "IO": "United Kingdom",
    "PN": "United Kingdom",
    "GS": "United Kingdom",
    "AQ": "Antarctica",
    "EARTH": "Earth",
}

SITE_NAME = {
    "CC": "Cape Canaveral",
    "VSFBS": "Vandenberg",
    "VSFB": "Vandenberg",
    "VS": "Vandenberg",
    "JQ": "Jiuquan",
    "MAHIA": "Mahia",
    "KSC": "Kennedy",
    "TYSC": "Taiyuan",
    "XSC": "Xichang",
    "HCSLS": "Hainan Commercial",
    "GIK-1": "Plesetsk",
    "WEN": "Wenchang",
    "CSG": "Kourou, French Guiana",
    "GIK-5": "Baikonur, Kazakhstan",
    "NIIP-5": "Baikonur, Kazakhstan",
    "HHAI": "Yellow Sea",
    "STB": "Starbase, Texas",
    "SHAR": "Satish Dhawan",
    "SDSC": "Satish Dhawan",
    "TNSC": "Tanegashima",
    "VOST": "Vostochny",
    "AND": "Andoya",
    "NARO": "Naro",
    "MARS": "Wallops",
    "YJ": "Yangjiang, South China Sea",
    "ECS": "East China Sea",
    "BOWEN": "Bowen, Australia",
    "PALB": "Palmachim",
    "SEM": "Semnan",
    "ALCA": "Alcantara",
    "KII": "Spaceport Kii",
    "KMR": "Kwajalein, Marshall Islands",
}

PROVIDER = {
    "SPX": "SpaceX",
    "CALT": "CASC",
    "SAST": "CASC",
    "ZHSH": "CASC",
    "CZHJ": "CASC",
    "CGWIC": "CASC",
    "RLABN": "Rocket Lab",
    "RLABU": "Rocket Lab",
    "FKA": "Roscosmos",
    "GKLS": "GK Launch Services",
    "VVKO": "Russian Aerospace Forces",
    "KHRU": "Khrunichev",
    "UNKS": "Russian Ministry of Defence",
    "AE": "Arianespace",
    "AVIO": "Avio",
    "ULAL": "ULA",
    "ULAD": "ULA",
    "BLOR": "Blue Origin",
    "ISRO": "ISRO",
    "NSIL": "New Space India",
    "JAXA": "JAXA",
    "MHI": "Mitsubishi Heavy Industries",
    "SPONE": "Space One",
    "ZKYT": "CAS Space",
    "XIDO": "Galactic Energy",
    "LANDSP": "LandSpace",
    "EXPACE": "ExPace",
    "DFK": "Orienspace",
    "XJRY": "i-Space",
    "TIANB": "Space Pioneer",
    "ISAR": "Isar Aerospace",
    "NGIS": "Northrop Grumman",
    "NGISD": "Northrop Grumman",
    "FFLY": "Firefly Aerospace",
    "KARI": "KARI",
    "GILM": "Gilmour Space",
    "ISA": "Israel Space Agency",
    "IRGC": "IRGC",
    "INNOSP": "Innospace",
    "MSFC": "NASA",
    "SKYRT": "Skyroot Aerospace",
}

PROVIDER_JOINT = {
    "ZHSH/SAST": "CASC",
    "ZHSH/CALT": "CASC",
    "CGWIC/SAST": "CASC",
    "CGWIC/CALT": "CASC",
    "ISRO/NSIL": "ISRO",
    "GKLS/FKA": "Roscosmos / GK Launch Services",
}

LAUNCH_FIELDS = [
    "date_utc", "time_utc", "date_uncertain", "vehicle", "provider",
    "country", "launch_site", "orbit_class", "outcome", "price_usd",
    "price_source", "launch_tag", "mission", "gcat_vehicle", "gcat_agency",
    "gcat_site", "gcat_launch_code", "gcat_category", "gcat_fail_code",
    "source",
]

DEFAULT_PRICES = [
    {
        "vehicle": "Falcon 9",
        "figure": "74000000",
        "currency": "USD",
        "what": "Official list price, standard payment plan through 2026, for up to 5.5 t to standard GTO (typically a recovered booster). Not a reported contract price for each Falcon 9 flight, and not paired by SpaceX with a reusable LEO payload.",
        "leo_payload_kg": "22000",
        "leo_payload_note": "Maximum LEO capability on a fully expendable vehicle, from the same SpaceX Capabilities & Services brochure. Different configuration from the $74M standard plan.",
        "gto_payload_kg": "5500",
        "gto_payload_note": "The brochure pairs the $74M price with up to 5.5 t to standard GTO.",
        "implied_usd_per_kg_leo": "",
        "implied_usd_per_kg_leo_note": "Not computed as an official figure: dividing $74M by 22,000 kg mixes a reusable list price with an expendable payload (about $3,364/kg if shown illustratively).",
        "implied_usd_per_kg_gto": "13455",
        "source": "SpaceX, Capabilities & Services brochure, https://www.spacex.com/assets/media/Capabilities&Services.pdf (retrieved 2026-12-01). Price: '$74 M' standard payment plan through 2026, up to 5.5 mT to standard GTO. LEO performance 22,000 kg with footnote: performance represents max capability on fully expendable vehicle.",
        "as_of": "2026",
        "chart_usd_per_kg_leo": "3364",
        "chart_label": "$3,364",
        "chart_meta": "List price / expendable LEO max",
    },
    {
        "vehicle": "Falcon Heavy",
        "figure": "97000000",
        "currency": "USD",
        "what": "Last official published list price for a reusable Falcon Heavy, from SpaceX's March 2022 Capabilities & Services update. SpaceX's current brochure no longer lists a Heavy price.",
        "leo_payload_kg": "63800",
        "leo_payload_note": "Fully expendable LEO payload, as given on Wikipedia's Falcon Heavy page citing SpaceX (retrieved 2026-12-01). Not officially paired with the 2022 reusable list price.",
        "gto_payload_kg": "26700",
        "gto_payload_note": "Wikipedia Falcon Heavy, citing SpaceX.",
        "implied_usd_per_kg_leo": "",
        "implied_usd_per_kg_leo_note": "Not computed as an official figure: dividing the 2022 $97M reusable list price by 63,800 kg expendable would be about $1,520/kg, mixing configuration and years.",
        "implied_usd_per_kg_gto": "",
        "source": "Mike Wall, 'SpaceX raises launch and Starlink prices, citing inflation,' Space.com, 23 March 2022, https://www.space.com/spacex-raises-prices-launch-starlink-inflation (reporting SpaceX Capabilities & Services: Falcon Heavy $97 million, up from $90 million). Archived brochure: https://web.archive.org/web/20220322170331/https://www.spacex.com/media/Capabilities&Services.pdf. Payload: https://en.wikipedia.org/wiki/Falcon_Heavy citing SpaceX.",
        "as_of": "2022 (price); payload cited 2026-12-01",
        "chart_usd_per_kg_leo": "1520",
        "chart_label": "$1,520",
        "chart_meta": "2022 list / expendable LEO max",
    },
    {
        "vehicle": "Electron",
        "figure": "8500000",
        "currency": "USD",
        "what": "Average revenue per launch for the year ended 31 December 2025, from Rocket Lab's Form 10-K, not a published list price. The average covers Launch Services (Electron and HASTE) and varies with customer mix.",
        "leo_payload_kg": "300",
        "leo_payload_note": "Official Electron payload to LEO, Rocket Lab Electron page.",
        "gto_payload_kg": "",
        "gto_payload_note": "",
        "implied_usd_per_kg_leo": "28333",
        "implied_usd_per_kg_leo_note": "Implied from FY2025 average revenue ($8.5M) divided by official 300 kg LEO payload. Not a list price, and the revenue average includes HASTE missions.",
        "implied_usd_per_kg_gto": "",
        "source": "Rocket Lab USA, Inc., Form 10-K for the year ended December 31, 2025, filed 26 February 2026, Item 7 MD&A: 'For the years ended December 31, 2025, 2024 and 2023, our revenue per launch was $8.5 million, $7.8 million and $7.1 million, respectively.' Payload: Rocket Lab, Electron, https://rocketlabcorp.com/launch/electron/ (retrieved 2026-12-01): Payload to LEO 300 kg / 661 lb.",
        "as_of": "FY2025 (revenue); 2026-12-01 (payload)",
        "chart_usd_per_kg_leo": "28333",
        "chart_label": "$28,333",
        "chart_meta": "FY2025 avg revenue / 300 kg",
    },
    {
        "vehicle": "Ariane 6",
        "figure": "",
        "currency": "",
        "what": "Arianespace does not publish a standard commercial list price for Ariane 62 or Ariane 64. No per-launch price is entered in this index.",
        "leo_payload_kg": "",
        "leo_payload_note": "",
        "gto_payload_kg": "",
        "gto_payload_note": "",
        "implied_usd_per_kg_leo": "",
        "implied_usd_per_kg_leo_note": "",
        "implied_usd_per_kg_gto": "",
        "source": "No official list price located as of 2026-12-01. Public estimates exist in secondary reporting; they are not used here.",
        "as_of": "2026-12-01",
        "chart_usd_per_kg_leo": "",
        "chart_label": "",
        "chart_meta": "",
    },
    {
        "vehicle": "Vulcan Centaur",
        "figure": "",
        "currency": "",
        "what": "ULA does not publish a standard commercial list price for Vulcan Centaur. No per-launch price is entered in this index.",
        "leo_payload_kg": "",
        "leo_payload_note": "",
        "gto_payload_kg": "",
        "gto_payload_note": "",
        "implied_usd_per_kg_leo": "",
        "implied_usd_per_kg_leo_note": "",
        "implied_usd_per_kg_gto": "",
        "source": "No official list price located as of 2026-12-01. Informal starting-price figures circulating online are unverified and are not used here.",
        "as_of": "2026-12-01",
        "chart_usd_per_kg_leo": "",
        "chart_label": "",
        "chart_meta": "",
    },
]

UPDATED_RE = re.compile(
    r"# Updated\s+(\d{4})\s+([A-Z][a-z]{2})\s+(\d{1,2})\s+(\d{2})(\d{2})(?::(\d{2}))?"
)


class UpdateWarning(list):
    def add(self, msg: str) -> None:
        self.append(msg)
        print(f"WARNING: {msg}", file=sys.stderr)


def load_config() -> dict:
    path = ROOT / "config.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {
        "title": "LEO Launch Cost & Cadence Index",
        "author": "Jackson Pope",
        "version": "1",
        "site_url": "https://YOUR-SITE-URL/",
        "coverage_start": "2025-01-01",
        "gcat_launch_url": GCAT_LAUNCH_URL,
        "gcat_sites_url": GCAT_SITES_URL,
    }


def format_pacific(dt: datetime) -> str:
    local = dt.astimezone(PACIFIC)
    hour = local.hour
    suffix = "a.m." if hour < 12 else "p.m."
    h12 = hour % 12 or 12
    return f"{local.day} {MONTH_NAME[local.month]} {local.year}, {h12}:{local.minute:02d} {suffix} Pacific"


def format_utc_pretty(year: int, month: int, day: int, hour: int, minute: int, second: int | None) -> str:
    if second is None:
        return f"{day} {MONTH_NAME[month]} {year}, {hour:02d}:{minute:02d} UTC"
    return f"{day} {MONTH_NAME[month]} {year}, {hour:02d}:{minute:02d}:{second:02d} UTC"


def format_iso_pretty(iso: str) -> str:
    y, m, d = map(int, iso.split("-"))
    return f"{d} {MONTH_NAME[m]} {y}"


def parse_gcat_updated(text: str) -> tuple[str, str]:
    """Return (iso-like stamp, pretty UTC string) from a GCAT '# Updated' line."""
    for line in text.splitlines()[:8]:
        m = UPDATED_RE.search(line)
        if not m:
            continue
        year, mon, day, hh, mm, ss = m.groups()
        month = int(MONTHS[mon])
        day_i = int(day)
        hour = int(hh)
        minute = int(mm)
        second = int(ss) if ss is not None else None
        iso = f"{year}-{month:02d}-{day_i:02d} {hour:02d}:{minute:02d}"
        if second is not None:
            iso += f":{second:02d}"
        iso += " UTC"
        pretty = format_utc_pretty(int(year), month, day_i, hour, minute, second)
        return iso, pretty
    return "", ""


def download(url: str, dest: Path) -> None:
    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp = dest.with_suffix(dest.suffix + ".tmp")
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    print(f"Downloading {url}")
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = resp.read()
        status = getattr(resp, "status", 200)
        if status != 200:
            raise RuntimeError(f"HTTP {status} for {url}")
    if len(data) < 1000:
        raise RuntimeError(f"Download from {url} looks too small ({len(data)} bytes)")
    tmp.write_bytes(data)
    tmp.replace(dest)
    print(f"  saved {dest.name} ({len(data):,} bytes)")


def load_tsv(path: Path) -> list[dict]:
    rows = []
    header = None
    with path.open(encoding="utf-8", errors="replace") as f:
        for line in f:
            if line.startswith("#") and header is None and "\t" in line and not line.startswith("# "):
                header = line[1:].rstrip("\n").split("\t")
                continue
            if line.startswith("#") or not line.strip():
                continue
            parts = line.rstrip("\n").split("\t")
            if header is None:
                continue
            if len(parts) < len(header):
                parts += [""] * (len(header) - len(parts))
            rows.append(dict(zip(header, [p.strip() for p in parts])))
    return rows


def parse_vague_date(s: str) -> tuple[str, str, str]:
    raw = s.strip()
    uncertain = "yes" if "?" in raw else ""
    t = raw.replace("?", "").strip()
    m = re.match(
        r"^(20\d\d)\s+([A-Z][a-z]{2})\s+(\d{1,2})(?:\s+(\d{3,4})(?::(\d{2}))?)?$",
        t,
    )
    if not m:
        raise ValueError(f"Unparseable date: {s!r}")
    year, mon, day, hhmm, sec = m.groups()
    iso = f"{year}-{MONTHS[mon]}-{int(day):02d}"
    time = ""
    if hhmm:
        hhmm = hhmm.zfill(4)
        time = f"{hhmm[:2]}:{hhmm[2:4]}"
        if sec:
            time += f":{sec}"
    return iso, time, uncertain


def is_orbital_attempt(code: str) -> bool:
    c = code.strip()
    return c[:1] in {"O", "D", "N"}


def outcome_of(code: str) -> str:
    c = code.strip()
    letter1, rest = c[:1], c[1:]
    if rest.startswith("E"):
        return "Failure"
    if re.fullmatch(r"S\d+", rest):
        return "Partial success"
    if re.fullmatch(r"F\d+", rest):
        return "Partial failure"
    if rest.startswith("F"):
        return "Failure"
    if letter1 == "N" and rest.startswith("S"):
        return "Success (near-orbital)"
    if rest.startswith("S"):
        return "Success"
    return f"Unclassified ({c})"


def orbit_class(category: str) -> str:
    parts = category.split()
    token = parts[1] if len(parts) >= 2 and parts[0] == "Sat" else (parts[0] if parts else "")
    if token in {"LEO", "ISS", "LSS"}:
        return "LEO"
    if token == "SSO":
        return "SSO"
    if token in {"MEO", "MTO"}:
        return "MEO"
    if token in {"GTO", "GEO", "STO"}:
        return "GTO"
    if token in {"DSO", "EEO"}:
        return "Beyond"
    if token == "MOL":
        return "HEO"
    return token or "Unknown"


def vehicle_name(lv: str) -> str:
    if lv.startswith("Chang Zheng"):
        return "Long March" + lv[len("Chang Zheng"):]
    return lv


def provider_name(agency: str, warnings: UpdateWarning) -> str:
    if agency in PROVIDER_JOINT:
        return PROVIDER_JOINT[agency]
    if agency in PROVIDER:
        return PROVIDER[agency]
    if "/" in agency:
        first, rest = agency.split("/", 1)
        a = PROVIDER.get(first)
        b = PROVIDER.get(rest)
        if a and b:
            return a if a == b else f"{a} / {b}"
        if a:
            return a
    warnings.add(f"Unknown agency code {agency!r}; using the raw GCAT code.")
    return agency


def load_prices(reset: bool) -> list[dict]:
    path = DATA / "prices.csv"
    if path.exists() and not reset:
        with path.open(encoding="utf-8", newline="") as f:
            rows = list(csv.DictReader(f))
        if rows:
            return rows
    return [dict(row) for row in DEFAULT_PRICES]


def month_keys(start: str, end: str) -> list[str]:
    y, mo = map(int, start.split("-"))
    ey, emo = map(int, end.split("-"))
    keys = []
    while (y, mo) <= (ey, emo):
        keys.append(f"{y:04d}-{mo:02d}")
        mo += 1
        if mo == 13:
            mo = 1
            y += 1
    return keys


def write_csv(path: Path, rows: list[dict], fields: list[str]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore")
        w.writeheader()
        w.writerows(rows)


def write_json(path: Path, obj) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def js_string(s: str) -> str:
    return json.dumps(s, ensure_ascii=False)


def build_records(
    raw: list[dict],
    sites: dict[str, dict],
    start: str,
    end: str,
    source_note: str,
    warnings: UpdateWarning,
) -> list[dict]:
    records = []
    unparsed = []
    for r in raw:
        date = r.get("Launch_Date", "")
        # Fast reject before parsing: years outside a generous window
        if not re.match(r"^20\d\d\b", date):
            continue
        if not is_orbital_attempt(r.get("LaunchCode", "")):
            continue
        try:
            iso, time, uncertain = parse_vague_date(date)
        except ValueError as e:
            # Dates before 2025 can use older formats we do not need.
            if date[:4] >= start[:4]:
                unparsed.append(str(e))
            continue
        if iso < start or iso > end:
            continue

        site_code = r["Launch_Site"]
        site = sites.get(site_code)
        state = site["StateCode"] if site else ""
        country = STATE_COUNTRY.get(state)
        if not country:
            warnings.add(f"Unknown state {state!r} for site {site_code}; using raw state code.")
            country = state or "Unknown"
        if site_code in SITE_NAME:
            site_name = SITE_NAME[site_code]
        elif site:
            site_name = site.get("ShortName") or site.get("Name") or site_code
            warnings.add(f"No curated display name for site {site_code}; using {site_name!r}.")
        else:
            site_name = site_code
            warnings.add(f"Unknown launch site {site_code}; using the raw GCAT code.")

        rec = {
            "date_utc": iso,
            "time_utc": time,
            "date_uncertain": uncertain,
            "vehicle": vehicle_name(r["LV_Type"]),
            "provider": provider_name(r["Agency"], warnings),
            "country": country,
            "launch_site": site_name,
            "orbit_class": orbit_class(r["Category"]),
            "outcome": outcome_of(r["LaunchCode"]),
            "price_usd": "",
            "price_source": "",
            "launch_tag": r["Launch_Tag"].strip(),
            "mission": (r.get("Mission") or r.get("Flight") or "").replace("  ", " ").strip(),
            "gcat_vehicle": r["LV_Type"],
            "gcat_agency": r["Agency"],
            "gcat_site": site_code,
            "gcat_launch_code": r["LaunchCode"].strip(),
            "gcat_category": r["Category"],
            "gcat_fail_code": "" if r.get("FailCode") in {"", "-"} else r["FailCode"],
            "source": source_note,
        }
        records.append(rec)

    if unparsed:
        raise SystemExit("Unparsed dates:\n" + "\n".join(unparsed))

    records.sort(key=lambda x: (x["date_utc"], x["time_utc"] or "99:99", x["launch_tag"]))
    return records


def compute_stats(records: list[dict], gcat_updated_iso: str, gcat_updated_pretty: str) -> dict:
    n = len(records)
    years = Counter(r["date_utc"][:4] for r in records)
    outcomes = Counter(r["outcome"] for r in records)
    full_success = sum(1 for r in records if r["outcome"] in {"Success", "Success (near-orbital)"})
    partial = sum(1 for r in records if r["outcome"] in {"Partial success", "Partial failure"})
    failures = sum(1 for r in records if r["outcome"] == "Failure")
    providers = Counter(r["provider"] for r in records)
    countries = Counter(r["country"] for r in records)
    orbits = Counter(r["orbit_class"] for r in records)
    vehicles = Counter(r["vehicle"] for r in records)

    monthly = []
    if records:
        for k in month_keys(records[0]["date_utc"][:7], records[-1]["date_utc"][:7]):
            sub = [r for r in records if r["date_utc"].startswith(k)]
            monthly.append({
                "month": k,
                "total": len(sub),
                "spacex": sum(1 for r in sub if r["provider"] == "SpaceX"),
                "china": sum(1 for r in sub if r["country"] == "China"),
                "other": sum(1 for r in sub if r["provider"] != "SpaceX" and r["country"] != "China"),
                "success": sum(1 for r in sub if r["outcome"] in {"Success", "Success (near-orbital)"}),
                "failure": sum(1 for r in sub if r["outcome"] == "Failure"),
                "partial": sum(1 for r in sub if "Partial" in r["outcome"]),
            })

    def compact(rec: dict | None) -> dict | None:
        if not rec:
            return None
        return {k: rec[k] for k in (
            "date_utc", "time_utc", "vehicle", "provider", "country",
            "launch_site", "orbit_class", "outcome", "launch_tag", "mission",
        )}

    return {
        "coverage_start": records[0]["date_utc"] if records else "",
        "coverage_end": records[-1]["date_utc"] if records else "",
        "n": n,
        "by_year": dict(sorted(years.items())),
        "n_2025": years.get("2025", 0),
        "n_2026": years.get("2026", 0),
        "outcomes": dict(outcomes),
        "full_success": full_success,
        "partial": partial,
        "failures": failures,
        "full_success_rate": round(100 * full_success / n, 1) if n else 0,
        "providers": providers.most_common(),
        "countries": countries.most_common(),
        "orbits": orbits.most_common(),
        "vehicles": vehicles.most_common(30),
        "spacex": providers.get("SpaceX", 0),
        "casc": providers.get("CASC", 0),
        "rocket_lab": providers.get("Rocket Lab", 0),
        "monthly": monthly,
        "first": compact(records[0] if records else None),
        "last": compact(records[-1] if records else None),
        "gcat_updated": gcat_updated_iso,
        "gcat_updated_pretty": gcat_updated_pretty,
    }


def citation(config: dict, meta: dict) -> str:
    url = (config.get("site_url") or "https://YOUR-SITE-URL/").rstrip("/") + "/"
    author = config.get("author", "Jackson Pope")
    title = config.get("title", "LEO Launch Cost & Cadence Index")
    version = config.get("version", "1")
    updated = meta.get("generated_date_pretty") or meta.get("generated_at_pacific")
    gcat = meta.get("gcat_updated_pretty") or "date of the current GCAT snapshot"
    return (
        f'{author.split()[-1]}, {" ".join(author.split()[:-1])}. “{title},” '
        f"Version {version}, {updated}. {url} Launch log compiled from Jonathan McDowell, "
        f"General Catalog of Artificial Space Objects (GCAT), data update {gcat}."
    )


def chicago_citation(config: dict, meta: dict) -> str:
    """Chicago-style bibliographic citation. Author is given as Family, Given."""
    url = (config.get("site_url") or "https://YOUR-SITE-URL/").rstrip("/") + "/"
    author = config.get("author", "Jackson Pope")
    parts = author.split()
    if len(parts) >= 2:
        authored = f"{parts[-1]}, {' '.join(parts[:-1])}"
    else:
        authored = author
    title = config.get("title", "LEO Launch Cost & Cadence Index")
    version = config.get("version", "1")
    updated = meta.get("generated_date_pretty") or "1 December 2026"
    gcat = meta.get("gcat_updated_pretty") or "1 December 2026, 00:06 UTC"
    return (
        f"{authored}. “{title}.” Version {version}. {updated}. "
        f"Launch log compiled from Jonathan McDowell, General Catalog of Artificial "
        f"Space Objects (GCAT), data update {gcat}. {url}"
    )


def write_meta_js(meta: dict) -> None:
    JS.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(meta, ensure_ascii=False, indent=2)
    (JS / "meta.js").write_text(
        "/* Generated by update.py — do not edit by hand. */\n"
        f"window.LEO_META = {payload};\n",
        encoding="utf-8",
    )


def parse_args() -> argparse.Namespace:
    p = argparse.ArgumentParser(description="Rebuild the LEO Launch Cost & Cadence Index from GCAT.")
    p.add_argument("--offline", action="store_true", help="Do not download; use local TSV files.")
    p.add_argument("--source-dir", type=Path, help="Directory containing launch.tsv and sites.tsv.")
    p.add_argument("--end-date", help="Inclusive UTC end date (YYYY-MM-DD). Default: today, UTC.")
    p.add_argument("--start-date", help="Inclusive UTC start date. Default: config coverage_start or 2025-01-01.")
    p.add_argument("--reset-prices", action="store_true", help="Replace data/prices.csv with the built-in table.")
    return p.parse_args()


def main() -> int:
    args = parse_args()
    config = load_config()
    warnings = UpdateWarning()
    now = datetime.now(timezone.utc)
    start = args.start_date or config.get("coverage_start") or "2025-01-01"
    end = args.end_date or now.date().isoformat()

    source_dir = args.source_dir or SOURCE
    source_dir = source_dir.resolve()
    launch_path = source_dir / "launch.tsv"
    sites_path = source_dir / "sites.tsv"

    if not args.offline:
        try:
            download(config.get("gcat_launch_url") or GCAT_LAUNCH_URL, SOURCE / "launch.tsv")
            download(config.get("gcat_sites_url") or GCAT_SITES_URL, SOURCE / "sites.tsv")
            launch_path = SOURCE / "launch.tsv"
            sites_path = SOURCE / "sites.tsv"
        except Exception as e:
            if launch_path.exists() and sites_path.exists():
                warnings.add(f"Download failed ({e}); falling back to {source_dir}.")
            else:
                raise SystemExit(f"Failed to download GCAT files: {e}") from e
    else:
        if not launch_path.exists() or not sites_path.exists():
            raise SystemExit(f"--offline requires launch.tsv and sites.tsv in {source_dir}")

    launch_text = launch_path.read_text(encoding="utf-8", errors="replace")
    gcat_iso, gcat_pretty = parse_gcat_updated(launch_text)
    if gcat_pretty:
        source_note = (
            f"Jonathan McDowell, GCAT launch list, data update {gcat_iso} "
            f"({config.get('gcat_launch_url') or GCAT_LAUNCH_URL})"
        )
    else:
        source_note = (
            f"Jonathan McDowell, GCAT launch list "
            f"({config.get('gcat_launch_url') or GCAT_LAUNCH_URL})"
        )

    sites_rows = load_tsv(sites_path)
    sites = {s["Site"]: s for s in sites_rows}
    raw = load_tsv(launch_path)
    records = build_records(raw, sites, start, end, source_note, warnings)
    if not records:
        raise SystemExit("No orbital launches found in the requested window.")

    DATA.mkdir(parents=True, exist_ok=True)
    write_csv(DATA / "launches.csv", records, LAUNCH_FIELDS)
    write_json(DATA / "launches.json", records)

    # Compact table file used by the launch log page.
    table_rows = [
        {
            "date": r["date_utc"],
            "time": r["time_utc"],
            "vehicle": r["vehicle"],
            "provider": r["provider"],
            "country": r["country"],
            "site": r["launch_site"],
            "orbit": r["orbit_class"],
            "outcome": r["outcome"],
            "mission": r["mission"],
            "tag": r["launch_tag"],
        }
        for r in records
    ]
    write_json(DATA / "launches-table.json", table_rows)

    prices = load_prices(reset=args.reset_prices)
    price_fields = list(prices[0].keys())
    write_csv(DATA / "prices.csv", prices, price_fields)
    write_json(DATA / "prices.json", prices)

    stats = compute_stats(records, gcat_iso, gcat_pretty)
    generated_date_pretty = format_iso_pretty(now.astimezone(PACIFIC).date().isoformat())
    meta = {
        "title": config.get("title", "LEO Launch Cost & Cadence Index"),
        "author": config.get("author", "Jackson Pope"),
        "version": config.get("version", "1"),
        "site_url": config.get("site_url") or "https://YOUR-SITE-URL/",
        "generated_at_utc": now.strftime("%Y-%m-%dT%H:%M:%SZ"),
        "generated_at_pacific": format_pacific(now),
        "generated_date_pretty": generated_date_pretty,
        "gcat_updated": gcat_iso,
        "gcat_updated_pretty": gcat_pretty,
        "coverage_start": stats["coverage_start"],
        "coverage_end": stats["coverage_end"],
        "coverage_start_pretty": format_iso_pretty(stats["coverage_start"]),
        "coverage_end_pretty": format_iso_pretty(stats["coverage_end"]),
        "window_start": start,
        "window_end": end,
        "n": stats["n"],
        "dataset_license": "CC BY 4.0",
        "code_license": "MIT",
    }
    meta["citation"] = chicago_citation(config, meta)
    stats["as_of"] = now.date().isoformat()
    stats["generated_at_pacific"] = meta["generated_at_pacific"]
    write_json(DATA / "stats.json", stats)
    write_json(DATA / "meta.json", meta)
    write_meta_js(meta)

    n = stats["n"]
    print(f"Wrote {n} launches to {DATA / 'launches.csv'}")
    print(f"Coverage: {records[0]['date_utc']} {records[0]['time_utc']} -> {records[-1]['date_utc']} {records[-1]['time_utc']}")
    print(f"Years: {stats['by_year']}")
    print("Outcomes:", stats["outcomes"])
    print(
        f"Full success {stats['full_success']} ({stats['full_success_rate']}%)  "
        f"partial={stats['partial']}  fail={stats['failures']}"
    )
    print("Top providers:", stats["providers"][:8])
    print("Countries:", stats["countries"])
    print(f"GCAT snapshot: {gcat_pretty or 'unknown'}")
    print(f"Last updated stamp: {meta['generated_at_pacific']}")
    if warnings:
        print(f"{len(warnings)} warning(s). Review mappings in update.py if any are unexpected.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
