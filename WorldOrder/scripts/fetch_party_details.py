"""Select relevant real-world parties and fetch provenance fields from Wikidata.

Selection: every party holding seats in the national primary chamber (where
Wikidata reports a seat statement), plus the most notable active parties by
sitelink count, plus the governing party named in the game baseline. No party
is invented. Raw responses are written to data-raw/.
"""
import collections
import json
import pathlib
import re
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
RAW = ROOT / "data-raw"
UA = {"User-Agent": "WorldOrderGameData/1.0 (research; contact: local)", "Accept": "application/sparql-results+json"}
GAME_ISOS = "AFG,AGO,ALB,AND,ARE,ARG,ARM,ATG,AUS,AUT,AZE,BDI,BEL,BEN,BFA,BGD,BGR,BHR,BHS,BIH,BLR,BLZ,BOL,BRA,BRB,BRN,BTN,BWA,CAF,CAN,CHE,CHL,CHN,CIV,CMR,COD,COG,COL,COM,CPV,CRI,CUB,CYP,CZE,DEU,DJI,DMA,DOM,DZA,ECU,EGY,ERI,ESP,EST,ETH,FIN,FJI,FRA,FSM,GAB,GBR,GEO,GHA,GIN,GMB,GNB,GNQ,GRC,GRD,GTM,GUY,HND,HRV,HTI,HUN,IDN,IND,IRL,IRN,IRQ,ISL,ISR,ITA,JAM,JOR,JPN,KAZ,KEN,KGZ,KHM,KIR,KNA,KOR,KWT,LAO,LBN,LBR,LBY,LCA,LIE,LKA,LSO,LTU,LUX,LVA,MAR,MCO,MDA,MDG,MDV,MEX,MHL,MKD,MLI,MLT,MMR,MNE,MNG,MOZ,MRT,MUS,MWI,MYS,NAM,NER,NGA,NIC,NLD,NOR,NPL,NRU,NZL,OMN,PAK,PAN,PER,PHL,PLW,PNG,POL,PRK,PRT,PRY,PSE,QAT,ROU,RUS,RWA,SAU,SDN,SEN,SGP,SLB,SLE,SLV,SMR,SOM,SRB,SSD,STP,SUR,SVK,SVN,SWE,SWZ,SYC,SYR,TCD,TGO,THA,TJK,TKM,TLS,TON,TTO,TUN,TUR,TUV,TWN,TZA,UGA,UKR,URY,USA,UZB,VAT,VCT,VEN,VNM,VUT,WSM,XKS,YEM,ZAF,ZMB,ZWE".split(",")
# These states have no legally registered party system at the 2026 baseline.
NO_PARTY_STATES = {"SAU", "QAT", "VAT", "FSM", "PLW", "TUV", "ARE", "OMN"}
BASELINE_DATE = "2026-01-01T00:00:00Z"
GOVERNING_OVERRIDES = {
    "NGA": "All Progressives Congress",
    "RUS": "United Russia",
}
UPPER_RE = re.compile(
    r"house of lords|bundesrat|senate|federation council|house of councillors|council of states|"
    r"rajya sabha|national council|house of elders|shura|european parliament|"
    r"central committee|standing committee|council of representatives", re.I,
)


def sparql(query, timeout=120, attempts=4):
    body = urllib.parse.urlencode({"format": "json", "query": query}).encode()
    last = None
    for attempt in range(attempts):
        try:
            req = urllib.request.Request("https://query.wikidata.org/sparql", data=body, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as response:
                return json.load(response)["results"]["bindings"]
        except Exception as error:
            last = error
            time.sleep(4 + attempt * 5)
    raise last


def rows(query):
    return [{key: value["value"] for key, value in binding.items()} for binding in sparql(query)]


def qid(uri):
    return str(uri).rsplit("/", 1)[-1]


def norm(text):
    return re.sub(r"[^a-z0-9]+", " ", str(text or "").lower()).strip()


def build_selection():
    seats = json.loads((RAW / "wikidata-party-seats-raw.json").read_text(encoding="utf-8"))
    legislatures = json.loads((RAW / "wikidata-legislatures.json").read_text(encoding="utf-8"))
    party_lists = json.loads((RAW / "wikidata-party-list.json").read_text(encoding="utf-8"))
    sitelinks = json.loads((RAW / "wikidata-party-sitelinks.json").read_text(encoding="utf-8"))
    dissolution = json.loads((RAW / "wikidata-party-dissolution.json").read_text(encoding="utf-8"))
    baseline = json.loads((RAW / "game-baseline-summary.json").read_text(encoding="utf-8"))
    raw_parties = json.loads((RAW / "game-leader-raw-parties.json").read_text(encoding="utf-8"))

    legs_by = collections.defaultdict(list)
    for item in legislatures:
        if item.get("iso3"):
            legs_by[item["iso3"]].append(item)
    seats_by = collections.defaultdict(lambda: collections.defaultdict(list))
    for item in seats:
        seats_by[item["iso3"]][item["legislature"]].append(item)

    selection = {}
    chambers = {}
    for iso in GAME_ISOS:
        if iso in NO_PARTY_STATES:
            selection[iso] = {"primaryChamber": None, "parties": []}
            continue
        candidate = {}
        for item in legs_by[iso]:
            try:
                total = int(item["seats"]) if item.get("seats") else None
            except ValueError:
                total = None
            candidate[item["legislature"]] = {"label": item.get("label"), "total": total, "level": item["level"]}
        options = []
        for legislature, group in seats_by[iso].items():
            info = candidate.get(legislature)
            if not info or UPPER_RE.search(info["label"] or ""):
                continue
            pref = [row for row in group if row["rank"] == "PreferredRank" and row["seats"] > 0]
            total = info["total"] or sum(row["seats"] for row in pref)
            options.append((total, len(pref), legislature, info))
        options.sort(key=lambda item: (-item[0], -item[1]))
        chamber = None
        seat_parties = {}
        if options:
            total, _, legislature, info = options[0]
            chamber = {"id": legislature, "label": info["label"], "totalSeats": total}
            grouped = collections.defaultdict(list)
            for row in seats_by[iso][legislature]:
                grouped[row["party"]].append(row)
            for party_id, group in grouped.items():
                use = [row for row in group if row["rank"] != "DeprecatedRank" and row["seats"] > 0]
                # Statements dated after the 2026-01-01 baseline cannot be used as
                # the starting composition. An undated preferred statement is kept
                # with a lower confidence note because it is the editor-ranked value.
                dated = [row for row in use if row.get("time") and row["time"] <= BASELINE_DATE]
                use = [row for row in use if not row.get("time") or row["time"] <= BASELINE_DATE]
                preferred = [row for row in use if row["rank"] == "PreferredRank"]
                pool = preferred or dated or use
                if not pool:
                    continue
                chosen = max(pool, key=lambda row: (row["rank"] == "PreferredRank", row.get("time") or "", row["seats"]))
                seat_parties[party_id] = {
                    "seats": chosen["seats"], "rank": chosen["rank"],
                    "time": chosen.get("time"),
                    "confidence": "medium" if chosen["rank"] == "PreferredRank" and chosen.get("time") else "low",
                }
        chamber_rows = set()
        if chamber:
            chamber_rows = {
                pid for pid, rec in seat_parties.items()
                if not dissolved(pid) and not re.match(r"^Q\d+$", plist.get(pid, ""))
            }
        def dissolved(pid):
            rec = dissolution.get(pid, {}) or {}
            if rec.get("inception") and rec["inception"][:10] > "2026-01-01":
                return True
            end = rec.get("dissolved")
            return bool(end and end[:10] <= "2026-01-01")
        plist = party_lists.get(iso, {})
        ranked = sorted(
            [pid for pid in plist if not dissolved(pid) and not re.match(r"^Q\d+$", plist.get(pid, ""))],
            key=lambda pid: (-sitelinks.get(pid, 0), pid),
        )
        chosen_ids = sorted(chamber_rows, key=lambda pid: (-(seat_parties.get(pid, {}).get("seats") or 0), -sitelinks.get(pid, 0), pid))
        # Keep every seat-holder in the primary chamber, then add notable active parties.
        for pid in ranked:
            if len(chosen_ids) >= 16:
                break
            if pid not in chosen_ids:
                chosen_ids.append(pid)
        gov_name = GOVERNING_OVERRIDES.get(iso) or baseline.get(iso, {}).get("governingParty")
        raw = raw_parties.get(iso, {})
        gov_candidates = [*raw.get("hogParties", []), *raw.get("hosParties", [])]
        if gov_name:
            gov_candidates.append(gov_name)
        governing_id = None
        for candidate in gov_candidates:
            target = norm(candidate)
            if not target or target == "independent politician":
                continue
            governing_id = next(
                (pid for pid, label in plist.items()
                 if not dissolved(pid) and (norm(label) == target or target in norm(label).split())),
                None,
            )
            if governing_id:
                break
        if not governing_id and gov_name:
            target = norm(gov_name)
            exact = [pid for pid, label in plist.items() if not dissolved(pid) and norm(label) == target]
            if len(exact) == 1:
                governing_id = exact[0]
        if governing_id and governing_id not in chosen_ids:
            chosen_ids.insert(0, governing_id)
        if governing_id:
            gov_name = plist.get(governing_id)
        parties = []
        for pid in chosen_ids:
            rec = seat_parties.get(pid)
            parties.append({
                "wikidataId": pid,
                "name": plist.get(pid, pid),
                "sitelinks": sitelinks.get(pid, 0),
                "seats": rec["seats"] if rec else None,
                "seatsRank": rec["rank"] if rec else None,
                "seatsTime": rec["time"] if rec else None,
                "seatsConfidence": rec["confidence"] if rec else None,
                "inPrimaryChamber": bool(rec),
                "governing": bool(governing_id and pid == governing_id),
                "dissolved": dissolution.get(pid, {}).get("dissolved"),
                "inception": dissolution.get(pid, {}).get("inception"),
            })
        # Fallback record when the officeholder's party has no Wikidata party item.
        if gov_name and not governing_id:
            parties.insert(0, {
                "wikidataId": None, "name": gov_name, "sitelinks": 0,
                "seats": None, "seatsRank": None, "seatsTime": None,
                "inPrimaryChamber": False, "governing": True,
                "dissolved": None, "inception": None,
                "source": "Officeholder party membership (P102) in the 2026 baseline snapshot",
            })
        selection[iso] = {"primaryChamber": chamber, "governingParty": gov_name, "parties": parties}
        if chamber:
            chambers[iso] = chamber
    return selection


def fetch_details(selection):
    ids = sorted({party["wikidataId"] for entry in selection.values() for party in entry["parties"] if party.get("wikidataId")})
    print("selected parties", len(ids), "countries", len(selection), flush=True)
    details = {"leaders": {}, "ideologies": {}, "attributes": {}}

    for start in range(0, len(ids), 40):
        batch = ids[start:start + 40]
        values = " ".join(f"wd:{pid}" for pid in batch)
        query = f"""
        SELECT ?party ?leader ?leaderLabel ?rank ?start ?end WHERE {{
          VALUES ?party {{ {values} }}
          ?party p:P488 ?statement .
          ?statement ps:P488 ?leader ; wikibase:rank ?rank .
          OPTIONAL {{ ?statement pq:P580 ?start . }}
          OPTIONAL {{ ?statement pq:P582 ?end . }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
        }}"""
        for row in rows(query):
            pid = qid(row["party"])
            details["leaders"].setdefault(pid, []).append({
                "id": qid(row["leader"]), "name": row.get("leaderLabel"),
                "rank": row.get("rank", "").rsplit("#", 1)[-1],
                "start": row.get("start"), "end": row.get("end"),
            })
        print("leaders", start + len(batch), "/", len(ids), flush=True)
        time.sleep(0.35)

    for start in range(0, len(ids), 40):
        batch = ids[start:start + 40]
        values = " ".join(f"wd:{pid}" for pid in batch)
        query = f"""
        SELECT ?party ?ideology ?ideologyLabel WHERE {{
          VALUES ?party {{ {values} }}
          ?party wdt:P1142 ?ideology .
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
        }}"""
        for row in rows(query):
            details["ideologies"].setdefault(qid(row["party"]), []).append({
                "id": qid(row["ideology"]), "name": row.get("ideologyLabel"),
            })
        print("ideologies", start + len(batch), "/", len(ids), flush=True)
        time.sleep(0.35)

    for start in range(0, len(ids), 40):
        batch = ids[start:start + 40]
        values = " ".join(f"wd:{pid}" for pid in batch)
        query = f"""
        SELECT ?party ?abbr ?website ?logo ?officialName ?hq ?hqLabel WHERE {{
          VALUES ?party {{ {values} }}
          OPTIONAL {{ ?party wdt:P1813 ?abbr . }}
          OPTIONAL {{ ?party wdt:P856 ?website . }}
          OPTIONAL {{ ?party wdt:P154 ?logo . }}
          OPTIONAL {{ ?party wdt:P1448 ?officialName . }}
          OPTIONAL {{ ?party wdt:P159 ?hq . }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
        }}"""
        for row in rows(query):
            pid = qid(row["party"])
            rec = details["attributes"].setdefault(pid, {})
            if row.get("abbr"): rec.setdefault("abbreviations", []).append(row["abbr"])
            if row.get("website"): rec.setdefault("websites", []).append(row["website"])
            if row.get("logo"): rec.setdefault("logos", []).append(row["logo"])
            if row.get("officialName"): rec.setdefault("officialNames", []).append(row["officialName"])
            if row.get("hq"): rec.setdefault("headquarters", []).append({"id": qid(row["hq"]), "name": row.get("hqLabel")})
        print("attributes", start + len(batch), "/", len(ids), flush=True)
        time.sleep(0.35)
    return details


def main():
    selection = build_selection()
    (RAW / "selected-parties.json").write_text(json.dumps(selection, ensure_ascii=False, indent=1), encoding="utf-8")
    counts = {iso: len(entry["parties"]) for iso, entry in selection.items()}
    print("selection written; total", sum(counts.values()), "countries with >=1", sum(1 for n in counts.values() if n), flush=True)
    details = fetch_details(selection)
    (RAW / "wikidata-party-details.json").write_text(json.dumps(details, ensure_ascii=False, indent=1), encoding="utf-8")
    print("details written", len(details["leaders"]), len(details["ideologies"]), len(details["attributes"]))


if __name__ == "__main__":
    main()
