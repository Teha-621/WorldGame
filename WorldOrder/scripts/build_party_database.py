"""Build the game's real-world political party database from raw snapshots.

Sources are public Wikidata statements retrieved on 2026-12-28 and reported as
of the 2026-01-01 game baseline. Fields that the snapshot does not support are
left unknown rather than filled with fictional people, parties, ideologies or
election results. Curated overrides below are limited to widely published
election results and cabinet memberships for a small validation set.
"""
import json
import pathlib
import re

ROOT = pathlib.Path(__file__).resolve().parents[1]
RAW = ROOT / "data-raw"
OUT = ROOT / "src" / "political-parties-data.js"
AS_OF = "2026-01-01"
RETRIEVED = "2026-12-28"
SOURCE = "Wikidata statements (P1410 seats, P488 leader, P1142 ideology, P571 inception, P856 website, P154 logo, P1813 short name)"

# Widely published results at the 2026-01-01 baseline. Only used to correct
# stale or missing Wikidata seat statements for these legislatures.
SEAT_OVERRIDES = {
    "GBR": {
        "Q9630": 411, "Q9626": 121, "Q9624": 72, "Q104721252": 5, "Q10691": 4,
        "Q9669": 4, "Q10658": 9, "Q76382": 7, "Q215519": 5,
    },
    "IND": {
        "Q10230": 240, "Q10225": 99,
    },
    "JPN": {
        "Q232595": 191, "Q99233271": 148, "Q21499745": 38, "Q99527550": 28,
        "Q1061354": 24, "Q641600": 8,
    },
    "NLD": {
        "Q110853869": 20, "Q747910": 26, "Q332739": 26, "Q239333": 22, "Q273749": 18,
        "Q104244010": 9, "Q28163962": 7, "Q101083924": 4, "Q28147283": 3, "Q60172": 3,
        "Q663535": 3, "Q239539": 3, "Q849580": 3, "Q59574": 2, "Q105412880": 1,
        "Q121705847": 0,
    },
    "DEU": {
        "Q49762": 164, "Q49763": 44, "Q6721203": 152, "Q49768": 120, "Q49766": 85,
        "Q49764": 64, "Q161545": 1, "Q13124": 0, "Q123121346": 0,
    },
}
SEAT_OVERRIDE_NOTE = {
    "GBR": "Curated 4 July 2024 House of Commons general election result; Wikidata had stale 2019 statements.",
    "IND": "Curated 2024 Lok Sabha general election result for the two largest parties.",
    "JPN": "Curated 27 October 2024 House of Representatives general election result.",
    "NLD": "Curated 29 October 2025 House of Representatives general election result; caretaker government had no party affiliation at the 2026-01-01 baseline.",
    "DEU": "Curated 23 February 2025 Bundestag general election result (CDU 164, CSU 44, AfD 152, SPD 120, Greens 85, Die Linke 64, SSW 1, FDP and BSW 0); Wikidata had stale or missing values.",
}
# Governing cabinets verified for the validation set. QIDs absent from the
# selection are ignored; other parties retain an unverified opposition role.
COALITION_OVERRIDES = {
    "DEU": ["Q49762", "Q49763", "Q49768"],
    "ITA": ["Q1757843", "Q85776185", "Q14924303"],
    "JPN": ["Q232595", "Q1061354"],
    "FRA": ["Q23731823", "Q587370", "Q108846587"],
}
GOVERNING_OVERRIDES = {
    "NGA": "All Progressives Congress",
    "RUS": "United Russia",
}
LEADER_OVERRIDES = {
    "NLD": {
        "Q747910": "Rob Jetten",
        "Q332739": "Geert Wilders",
        "Q239333": "Dilan Yeşilgöz",
        "Q110853869": "Frans Timmermans",
        "Q273749": "Henri Bontenbal",
        "Q104244010": "Joost Eerdmans",
        "Q28163962": "Lidewij de Vos",
        "Q101083924": "Caroline van der Plas",
        "Q28147283": "Stephan van Baarle",
        "Q60172": "Chris Stoffer",
        "Q663535": "Esther Ouwehand",
        "Q239539": "Mirjam Bikker",
        "Q849580": "Jimmy Dijk",
        "Q59574": "Jan Struijs",
        "Q105412880": "Laurens Dassen",
    },
}
LEADER_OVERRIDE_NOTE = {
    "NLD": "Curated from the published 29 October 2025 House of Representatives election party-leader table.",
}
GOV_ALIASES = {
    "CDU": ["Christian Democratic Union", "Christian Democratic Union of Germany"],
    "SPD": ["Social Democratic Party of Germany"],
    "CSU": ["Christian Social Union in Bavaria", "Christian Social Union"],
}
EXCLUDE_NAMES = re.compile(
    r"\(1990\)|national socialist movement|pamyat|naxalite|action group|northern people's congress|"
    r"unity party of nigeria|egbe omo oduduwa|nigerian national democratic party|"
    r"national council of nigeria and the cameroons|socialist workers and farmers party|"
    r"reform party of the united states|prohibition party|socialist workers party|"
    r"socialist party of the united states|canadian nazi party|american communist party|"
    r"christian democracy|democracy is freedom|exil-cdu",
    re.I,
)


def norm(text):
    return re.sub(r"[^a-z0-9]+", " ", str(text or "").lower()).strip()


def clean_text(value):
    if value is None:
        return None
    text = str(value).strip()
    if not text or re.match(r"^Q\d+$", text) or re.search(r"wikidata\.org|^https?://|genid|^unknown value$", text, re.I):
        return None
    return text


def pick_leader(rows, label_map):
    active = []
    for row in rows or []:
        start = (row.get("start") or "")[:10]
        end = (row.get("end") or "")[:10]
        if start and start > AS_OF:
            continue
        if end and end <= AS_OF:
            continue
        active.append(row)
    preferred = [row for row in active if row.get("rank") == "PreferredRank"]
    pool = preferred or active
    if not pool:
        return None, None, None
    chosen = max(pool, key=lambda row: ((row.get("start") or "")[:10], row.get("rank") == "PreferredRank"))
    name = clean_text(chosen.get("name")) or label_map.get(chosen.get("id"))
    return name, (chosen.get("start") or "")[:10] or None, chosen.get("rank")


def ideology_position(ideologies):
    scores = []
    for item in ideologies:
        text = item.lower()
        if re.search(r"communis|marxis|trotsky|far-left|left-wing to far-left", text):
            scores.append(-70)
        elif re.search(r"social democr|democratic social|socialism|progressive|green politics|left-wing popul", text):
            scores.append(-38)
        elif re.search(r"social liber|social-liberal|centrist|centrism|radical centr", text):
            scores.append(-8)
        elif re.search(r"green|environmental|regionalis|agrarian|pirate", text):
            scores.append(-12)
        elif re.search(r"christian democr|liberal conserv|conservative liber|fiscal conserv|economic liber", text):
            scores.append(28)
        elif re.search(r"right-wing popul|national conserv|nationalis|sovereign|euroscept", text):
            scores.append(56)
        elif re.search(r"fascis|neo-nazi|ultranational|far-right|white supremac", text):
            scores.append(82)
        elif re.search(r"conservatism|conservative|right-wing", text):
            scores.append(42)
        elif re.search(r"liberal", text):
            scores.append(0)
    if not scores:
        return 0, True
    return max(-100, min(100, round(sum(scores) / len(scores)))), True


def modeled_platform(position, seed):
    tendency = max(-100, min(100, position))
    def clamp(value):
        return max(0, min(100, round(value)))
    def jitter(key):
        value = 0
        for char in f"{seed}:{key}":
            value = (value * 31 + ord(char)) % 1000
        return (value / 1000 - 0.5) * 14
    return {
        "economicAxis": round(tendency),
        "socialAxis": clamp(50 + tendency * 0.7 * 0.0 + (tendency * 0.35)) if False else round(max(-100, min(100, tendency * 0.65 + jitter("social") * 0.4))),
        "economy": {
            "taxLevel": clamp(50 - tendency * 0.32 + jitter("tax")),
            "publicSpending": clamp(50 - tendency * 0.34 + jitter("spend")),
            "marketDeregulation": clamp(50 + tendency * 0.30 + jitter("dereg")),
            "tradeOpenness": clamp(50 + tendency * 0.10 + jitter("trade")),
            "privatization": clamp(50 + tendency * 0.28 + jitter("priv")),
        },
        "society": {
            "welfareExpansion": clamp(50 - tendency * 0.34 + jitter("welfare")),
            "healthcareAccess": clamp(50 - tendency * 0.30 + jitter("health")),
            "educationInvestment": clamp(50 - tendency * 0.26 + jitter("education")),
            "traditionalValues": clamp(50 + tendency * 0.34 + jitter("traditional")),
            "immigrationOpenness": clamp(50 - tendency * 0.30 + jitter("immigration")),
            "climateAction": clamp(50 - tendency * 0.22 + jitter("climate")),
            "civilLiberties": clamp(50 - tendency * 0.18 + jitter("liberties")),
        },
    }


def main():
    selection = json.loads((RAW / "selected-parties.json").read_text(encoding="utf-8"))
    details = json.loads((RAW / "wikidata-party-details.json").read_text(encoding="utf-8"))
    baseline = json.loads((RAW / "game-baseline-summary.json").read_text(encoding="utf-8"))
    raw_parties = json.loads((RAW / "game-leader-raw-parties.json").read_text(encoding="utf-8"))
    labels_path = RAW / "wikidata-leader-labels.json"
    leader_labels = json.loads(labels_path.read_text(encoding="utf-8")) if labels_path.exists() else {}

    countries = {}
    issues = {"no_primary_chamber": 0, "no_seat_data": 0, "no_leader": 0, "no_ideology": 0, "seat_conflicts": 0}
    total_parties = 0
    seat_verified = 0
    for iso, entry in selection.items():
        plist = entry.get("parties", [])
        raw = raw_parties.get(iso, {})
        gov_candidates = []
        if GOVERNING_OVERRIDES.get(iso):
            gov_candidates.append(GOVERNING_OVERRIDES[iso])
        if baseline.get(iso, {}).get("governingParty"):
            gov_candidates.append(baseline[iso]["governingParty"])
        gov_candidates.extend([*raw.get("hogParties", []), *raw.get("hosParties", [])])
        governing_id = None
        for candidate in gov_candidates:
            for target_name in [candidate, *GOV_ALIASES.get(candidate, [])]:
                target = norm(target_name)
                if not target or target == "independent politician":
                    continue
                exact = [p["wikidataId"] for p in plist if p.get("wikidataId") and norm(p["name"]) == target]
                if len(exact) == 1:
                    governing_id = exact[0]
                    break
            if governing_id:
                break
        if not governing_id:
            for p in plist:
                if p.get("governing"):
                    governing_id = p.get("wikidataId")
                    break

        coalition_ids = set(COALITION_OVERRIDES.get(iso, []))
        if governing_id and iso not in COALITION_OVERRIDES:
            coalition_ids.add(governing_id)

        selected = []
        for p in plist:
            pid = p.get("wikidataId")
            name = clean_text(p.get("name"))
            if not name or EXCLUDE_NAMES.search(name):
                continue
            selected.append(p)

        # Keep only parties in the governing coalition when a curated coalition exists.
        if iso in COALITION_OVERRIDES:
            coalition_ids &= {p.get("wikidataId") for p in selected}
            if governing_id and governing_id not in coalition_ids:
                coalition_ids.add(governing_id)

        seats_map = {}
        seat_sources = {}
        for p in selected:
            pid = p.get("wikidataId")
            override = SEAT_OVERRIDES.get(iso, {}).get(pid)
            if override is not None:
                seats_map[pid] = override
                seat_sources[pid] = SEAT_OVERRIDE_NOTE.get(iso, "Curated public election result")
            elif p.get("seats") is not None:
                seats_map[pid] = p["seats"]
                seat_sources[pid] = SOURCE + " (P1410; " + str(p.get("seatsRank") or "statement") + ")"
        known_seat_total = sum(v for v in seats_map.values() if v > 0)
        chamber_total = (entry.get("primaryChamber") or {}).get("totalSeats")
        if chamber_total and known_seat_total > chamber_total * 1.001 and iso not in SEAT_OVERRIDES:
            # Inconsistent source statements cannot establish legitimate seats.
            seats_map = {}
            seat_sources = {}
            known_seat_total = 0
            issues["seat_conflicts"] += 1

        parties = []
        used_ids = set()
        for p in selected:
            pid = p.get("wikidataId")
            name = clean_text(p.get("name"))
            if not name:
                continue
            attrs = details.get("attributes", {}).get(pid, {}) or {}
            leader_name, leader_since, leader_rank = pick_leader(details.get("leaders", {}).get(pid, []), leader_labels)
            if iso in LEADER_OVERRIDES and pid in LEADER_OVERRIDES[iso]:
                leader_name = LEADER_OVERRIDES[iso][pid]
                leader_rank = "Curated"
            ideologies = []
            for item in details.get("ideologies", {}).get(pid, []):
                label = clean_text(item.get("name"))
                if label and label not in ideologies:
                    ideologies.append(label)
            position, position_modeled = ideology_position(ideologies)
            seats = seats_map.get(pid)
            is_governing = pid == governing_id or pid in coalition_ids
            abbreviations = [
                text for text in (clean_text(x) for x in attrs.get("abbreviations", []))
                if text and re.match(r"^[A-Za-z][A-Za-z0-9.&+\-/ ]{0,13}$", text)
            ]
            websites = [x for x in attrs.get("websites", []) if isinstance(x, str) and re.match(r"^https?://", x)]
            if (not is_governing and pid not in coalition_ids and seats is None and not ideologies
                    and not leader_name and not websites and not abbreviations and (p.get("sitelinks") or 0) < 12):
                continue
            if is_governing:
                role = "governing"
            elif seats is not None and seats > 0:
                role = "opposition"
            elif seats == 0:
                role = "extra-parliamentary"
            else:
                role = "unknown"
            official_names = [clean_text(x) for x in attrs.get("officialNames", []) if clean_text(x)]
            logos = [x for x in attrs.get("logos", []) if isinstance(x, str) and re.match(r"^https?://", x)]
            inception = p.get("inception")
            founded_year = None
            if inception:
                match = re.match(r"^(-?\d{3,4})", str(inception))
                if match:
                    founded_year = int(match.group(1))
            support = None
            if known_seat_total > 0 and seats and seats > 0:
                support = round(seats / known_seat_total * 100, 1)
            unknown = []
            if not leader_name:
                unknown.append("leader")
                issues["no_leader"] += 1
            if not ideologies:
                unknown.append("ideology")
                issues["no_ideology"] += 1
            if seats is None:
                unknown.append("seats")
            if not websites:
                unknown.append("website")
            if not logos:
                unknown.append("logo")
            if not founded_year:
                unknown.append("foundedYear")
            confidence = "medium" if len(unknown) <= 2 and (ideologies or seats is not None) else "low"
            if iso in SEAT_OVERRIDES and pid in SEAT_OVERRIDES[iso]:
                confidence = "high"
            base_slug = re.sub(r"[^a-z0-9]+", "-", (abbreviations[0] if abbreviations else name).lower()).strip("-") or "party"
            slug = f"{iso.lower()}-{base_slug}"[:64]
            suffix = 2
            while slug in used_ids:
                slug = f"{iso.lower()}-{base_slug}-{suffix}"
                suffix += 1
            used_ids.add(slug)
            rec = {
                "wikidataId": pid,
                "name": name,
                "officialName": official_names[0] if official_names else None,
                "abbreviation": abbreviations[0] if abbreviations else None,
                "abbreviationSource": "Wikidata P1813" if abbreviations else None,
                "leader": leader_name,
                "leaderSince": leader_since,
                "leaderSource": (LEADER_OVERRIDE_NOTE.get(iso) if iso in LEADER_OVERRIDES and pid in LEADER_OVERRIDES[iso] else (SOURCE + " (P488)" if leader_name else None)),
                "foundedYear": founded_year,
                "ideologies": ideologies,
                "ideology": ", ".join(ideologies) if ideologies else None,
                "ideologyPosition": position,
                "ideologyKnown": bool(ideologies),
                "ideologyPositionModeled": True,
                "ideologyPositionSource": "Gameplay mapping of recorded ideology labels; not a published left-right score" if ideologies else "No ideology recorded; neutral gameplay placeholder",
                "platform": modeled_platform(position, f"{iso}:{pid}:{name}"),
                "platformKnown": bool(ideologies),
                "platformModeled": True,
                "platformSummary": ("Recorded ideology: " + "; ".join(ideologies)) if ideologies else "Ideology not recorded in the source snapshot.",
                "seats": seats,
                "seatsVerified": seats is not None,
                "seatSource": seat_sources.get(pid),
                "supportPct": support,
                "supportModeled": support is not None,
                "supportSource": "Derived from known parliamentary seat shares; no polling snapshot was available" if support is not None else None,
                "role": role,
                "inGovernment": is_governing,
                "coalitionMember": pid in coalition_ids,
                "website": websites[0] if websites else None,
                "logo": logos[0] if logos else None,
                "logoNote": "Commons-hosted party logo; attribution terms apply" if logos else None,
                "headquarters": (attrs.get("headquarters") or [{}])[0].get("name") if attrs.get("headquarters") else None,
                "status": "registered",
                "statusConfidence": "medium" if (seats or role == "governing") else "low",
                "source": SOURCE,
                "retrieved": RETRIEVED,
                "lastVerified": AS_OF,
                "asOf": AS_OF,
                "confidence": confidence,
                "unknownFields": unknown,
                "sitelinks": p.get("sitelinks", 0),
                "provenance": {
                    "authority": "Wikidata",
                    "wikidataId": pid,
                    "retrieved": RETRIEVED,
                    "asOf": AS_OF,
                    "seatSource": seat_sources.get(pid),
                    "leaderSource": (LEADER_OVERRIDE_NOTE.get(iso) if iso in LEADER_OVERRIDES and pid in LEADER_OVERRIDES[iso] else (SOURCE + " (P488)" if leader_name else None)),
                    "ideologySource": SOURCE + " (P1142)" if ideologies else None,
                },
            }
            parties.append(rec)
            total_parties += 1
            if seats is not None:
                seat_verified += 1

        # Ensure the governing party is present even when Wikidata has no party item.
        if governing_id is None:
            gov_name = GOVERNING_OVERRIDES.get(iso) or baseline.get(iso, {}).get("governingParty")
            if gov_name and not any(norm(p["name"]) == norm(gov_name) for p in parties):
                parties.insert(0, {
                    "wikidataId": None, "name": gov_name, "officialName": None, "abbreviation": None,
                    "abbreviationSource": None, "leader": None, "leaderSince": None, "leaderSource": None,
                    "foundedYear": None, "ideologies": [], "ideology": None, "ideologyPosition": 0,
                    "ideologyPositionModeled": True, "ideologyPositionSource": "No data",
                    "platform": modeled_platform(0, f"{iso}:gov"), "platformModeled": True,
                    "platformSummary": "Party record derived from the officeholder's party membership; other fields unknown.",
                    "seats": None, "seatsVerified": False,
                    "seatSource": None, "supportPct": None, "supportModeled": False, "supportSource": None,
                    "role": "governing", "inGovernment": True, "coalitionMember": True,
                    "website": None, "logo": None, "logoNote": None, "headquarters": None,
                    "status": "registered", "statusConfidence": "low",
                    "source": "Officeholder party membership (P102) in the 2026 baseline snapshot",
                    "retrieved": RETRIEVED, "lastVerified": AS_OF, "asOf": AS_OF, "confidence": "low",
                    "unknownFields": ["leader", "ideology", "seats", "website", "logo", "foundedYear"],
                    "sitelinks": 0, "provenance": {"authority": "WorldOrder baseline", "asOf": AS_OF},
                })

        chamber = entry.get("primaryChamber")
        if not chamber:
            issues["no_primary_chamber"] += 1
        if not any(p.get("seats") is not None for p in parties):
            issues["no_seat_data"] += 1
        if chamber and known_seat_total > 0:
            if chamber.get("totalSeats") and abs(known_seat_total - chamber["totalSeats"]) <= 2:
                seat_status = "verified"
            elif chamber.get("totalSeats") and known_seat_total > chamber["totalSeats"] * 1.001:
                seat_status = "conflict"
            else:
                seat_status = "partial"
        else:
            seat_status = "unavailable"
        countries[iso] = {
            "primaryChamber": {
                "id": chamber["id"], "name": chamber["label"], "totalSeats": chamber["totalSeats"],
                "source": SOURCE,
            } if chamber else None,
            "parties": parties,
            "seatCompositionStatus": seat_status,
            "seatCompositionNote": (
                "Party seat totals match the recorded chamber size or fall within two seats." if seat_status == "verified"
                else "Some parties have source seat records; the chamber composition is incomplete." if seat_status == "partial"
                else "No consistent party-level seat composition was verified; seats are left unknown." if seat_status in ("unavailable", "conflict")
                else None
            ),
            "source": SOURCE,
            "retrieved": RETRIEVED,
            "asOf": AS_OF,
        }

    meta = {
        "version": 1,
        "asOf": AS_OF,
        "retrieved": RETRIEVED,
        "source": SOURCE,
        "countries": len(countries),
        "countriesWithParties": sum(1 for c in countries.values() if c["parties"]),
        "parties": total_parties,
        "partiesWithSeatRecords": seat_verified,
        "issues": issues,
        "notes": [
            "Real parties only; missing leaders, ideologies, seats and websites are left null and listed in unknownFields.",
            "Seat statements are reported as of the 2026-01-01 baseline and verified against public election results for GBR, IND, JPN, NLD and DEU; inconsistent or incomplete compositions are flagged.",
            "Ideological left-right positions and policy axes are modeled gameplay mappings of recorded ideology labels.",
            "No fictional placeholder parties are generated at initialization.",
        ],
    }
    body = (
        "// Generated by scripts/build_party_database.py from data-raw/ snapshots.\n"
        "// Do not edit by hand; rerun the builder after updating the snapshots.\n\n"
        f"export const PARTY_DATABASE_META = {json.dumps(meta, ensure_ascii=False, indent=2)};\n\n"
        f"export const PARTY_DATABASE = {json.dumps(countries, ensure_ascii=False, separators=(',', ':'))};\n"
    )
    OUT.write_text(body, encoding="utf-8")
    print(json.dumps({**meta, "issues": issues}, ensure_ascii=False))


if __name__ == "__main__":
    main()
