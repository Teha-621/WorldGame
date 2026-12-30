"""Fetch national legislatures and current party seat statements from Wikidata.

Raw snapshots are written to data-raw/. The generated game data module is built
separately by build_party_database.py. Requires network access to query.wikidata.org.
"""
import json
import pathlib
import time
import urllib.parse
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
RAW = ROOT / "data-raw"
RAW.mkdir(exist_ok=True)
UA = {"User-Agent": "WorldOrderGameData/1.0 (research; contact: local)", "Accept": "application/sparql-results+json"}
GAME_ISOS = "AFG,AGO,ALB,AND,ARE,ARG,ARM,ATG,AUS,AUT,AZE,BDI,BEL,BEN,BFA,BGD,BGR,BHR,BHS,BIH,BLR,BLZ,BOL,BRA,BRB,BRN,BTN,BWA,CAF,CAN,CHE,CHL,CHN,CIV,CMR,COD,COG,COL,COM,CPV,CRI,CUB,CYP,CZE,DEU,DJI,DMA,DOM,DZA,ECU,EGY,ERI,ESP,EST,ETH,FIN,FJI,FRA,FSM,GAB,GBR,GEO,GHA,GIN,GMB,GNB,GNQ,GRC,GRD,GTM,GUY,HND,HRV,HTI,HUN,IDN,IND,IRL,IRN,IRQ,ISL,ISR,ITA,JAM,JOR,JPN,KAZ,KEN,KGZ,KHM,KIR,KNA,KOR,KWT,LAO,LBN,LBR,LBY,LCA,LIE,LKA,LSO,LTU,LUX,LVA,MAR,MCO,MDA,MDG,MDV,MEX,MHL,MKD,MLI,MLT,MMR,MNE,MNG,MOZ,MRT,MUS,MWI,MYS,NAM,NER,NGA,NIC,NLD,NOR,NPL,NRU,NZL,OMN,PAK,PAN,PER,PHL,PLW,PNG,POL,PRK,PRT,PRY,PSE,QAT,ROU,RUS,RWA,SAU,SDN,SEN,SGP,SLB,SLE,SLV,SMR,SOM,SRB,SSD,STP,SUR,SVK,SVN,SWE,SWZ,SYC,SYR,TCD,TGO,THA,TJK,TKM,TLS,TON,TTO,TUN,TUR,TUV,TWN,TZA,UGA,UKR,URY,USA,UZB,VAT,VCT,VEN,VNM,VUT,WSM,XKS,YEM,ZAF,ZMB,ZWE".split(",")


def sparql(query, timeout=120, attempts=4):
    body = urllib.parse.urlencode({"format": "json", "query": query}).encode()
    last = None
    for attempt in range(attempts):
        try:
            req = urllib.request.Request("https://query.wikidata.org/sparql", data=body, headers=UA)
            with urllib.request.urlopen(req, timeout=timeout) as response:
                return json.load(response)["results"]["bindings"]
        except Exception as error:  # network / endpoint throttle
            last = error
            time.sleep(4 + attempt * 5)
    raise last


def rows(query):
    return [{key: value["value"] for key, value in binding.items()} for binding in sparql(query)]


def qid(uri):
    return str(uri).rsplit("/", 1)[-1]


def main():
    iso_rows = json.loads((RAW / "wikidata-iso-map.json").read_text(encoding="utf-8"))
    iso_to_country = {}
    for row in iso_rows:
        iso = row["iso3"]
        if iso not in GAME_ISOS:
            continue
        if iso not in iso_to_country or row.get("countryLabel") != "Occupied Palestinian territory":
            iso_to_country[iso] = qid(row["country"])
    missing = [iso for iso in GAME_ISOS if iso not in iso_to_country]
    if missing:
        raise SystemExit(f"Missing ISO mappings: {missing}")

    # National legislature bodies and their direct chambers.
    chamber_rows = []
    for start in range(0, len(GAME_ISOS), 20):
        batch = GAME_ISOS[start:start + 20]
        values = " ".join(f"wd:{iso_to_country[iso]}" for iso in batch)
        query = f"""
        SELECT ?country ?legislature ?legislatureLabel ?seats WHERE {{
          VALUES ?country {{ {values} }}
          ?country wdt:P194 ?legislature .
          OPTIONAL {{ ?legislature wdt:P1342 ?seats . }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
        }}"""
        for row in rows(query):
            chamber_rows.append({
                "country": qid(row["country"]), "legislature": qid(row["legislature"]),
                "label": row.get("legislatureLabel"), "seats": row.get("seats"), "level": "national"
            })
        time.sleep(0.4)
    # Direct sub-chambers of bicameral national legislatures.
    national_qids = sorted({row["legislature"] for row in chamber_rows})
    for start in range(0, len(national_qids), 20):
        batch = national_qids[start:start + 20]
        values = " ".join(f"wd:{qid_value}" for qid_value in batch)
        query = f"""
        SELECT ?parent ?chamber ?chamberLabel ?seats WHERE {{
          VALUES ?parent {{ {values} }}
          ?parent wdt:P527 ?chamber .
          ?chamber wdt:P1342 ?seats .
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
        }}"""
        for row in rows(query):
            chamber_rows.append({
                "country": None, "legislature": qid(row["chamber"]), "parent": qid(row["parent"]),
                "label": row.get("chamberLabel"), "seats": row.get("seats"), "level": "chamber"
            })
        time.sleep(0.4)
    country_qid_to_iso = {v: k for k, v in iso_to_country.items()}
    for row in chamber_rows:
        if row["country"]:
            row["iso3"] = country_qid_to_iso.get(row["country"])
        else:
            parent = next((r for r in chamber_rows if r["legislature"] == row["parent"] and r["country"]), None)
            row["iso3"] = parent["iso3"] if parent else None
    (RAW / "wikidata-legislatures.json").write_text(json.dumps(chamber_rows, ensure_ascii=False, indent=1), encoding="utf-8")
    print("legislature rows", len(chamber_rows), "countries", len({r['iso3'] for r in chamber_rows if r.get('iso3')}))

    # Current party seat statements in national chambers. Preferred statements
    # carry the current figure where editors have ranked them; normal statements
    # are kept with their rank so the builder can decide whether they are safe.
    seat_rows = []
    for start in range(0, len(GAME_ISOS), 8):
        batch = GAME_ISOS[start:start + 8]
        values = " ".join(f"wd:{iso_to_country[iso]}" for iso in batch)
        query = f"""
        SELECT ?country ?party ?partyLabel ?seats ?legislature ?legislatureLabel ?rank ?time WHERE {{
          VALUES ?country {{ {values} }}
          ?party wdt:P31 wd:Q7278; wdt:P17 ?country; p:P1410 ?statement .
          ?statement ps:P1410 ?seats; wikibase:rank ?rank .
          OPTIONAL {{ ?statement pq:P194 ?legislature . }}
          OPTIONAL {{ ?statement pq:P585 ?time . }}
          SERVICE wikibase:label {{ bd:serviceParam wikibase:language "en". }}
        }}"""
        for row in rows(query):
            seat_rows.append({
                "iso3": country_qid_to_iso.get(qid(row["country"])), "party": qid(row["party"]),
                "partyLabel": row.get("partyLabel"), "seats": int(float(row["seats"])),
                "legislature": qid(row["legislature"]) if row.get("legislature") else None,
                "legislatureLabel": row.get("legislatureLabel"),
                "rank": row.get("rank", "").rsplit("#", 1)[-1], "time": row.get("time")
            })
        print("seat batch", start // 8 + 1, "rows", len(seat_rows), flush=True)
        time.sleep(0.5)
    (RAW / "wikidata-party-seats-raw.json").write_text(json.dumps(seat_rows, ensure_ascii=False, indent=1), encoding="utf-8")
    print("seat rows", len(seat_rows), "parties", len({r['party'] for r in seat_rows}))


if __name__ == "__main__":
    main()
