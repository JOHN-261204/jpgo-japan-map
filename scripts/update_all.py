import json
import re
import subprocess
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
SCRIPTS_DIR = BASE_DIR / "scripts"
MASTER_JSON = BASE_DIR / "data" / "places_master.json"
PILGRIMAGE_JS = BASE_DIR / "web" / "pilgrimage_data.js"
OSM_ENRICH_PATH = BASE_DIR / "data" / "osm_enrichment.json"
SUMMARY_PATH = BASE_DIR / "data" / "summary.json"


def run_step(script_name: str) -> None:
    script_path = SCRIPTS_DIR / script_name
    print(f"\n==> Running {script_name} ...", flush=True)
    subprocess.run([sys.executable, str(script_path)], check=True)


def run_node_step(script_name: str) -> None:
    script_path = SCRIPTS_DIR / script_name
    print(f"\n==> Running node {script_name} ...", flush=True)
    subprocess.run(["node", str(script_path)], cwd=str(BASE_DIR), check=True)


def find_uncached_osm_ids() -> list[int]:
    places = json.loads(MASTER_JSON.read_text(encoding="utf-8"))

    cached = {}
    if OSM_ENRICH_PATH.exists():
        try:
            cached = json.loads(OSM_ENRICH_PATH.read_text(encoding="utf-8"))
        except Exception:
            cached = {}

    return [p["id"] for p in places if str(p["id"]) not in cached]


def main() -> None:
    # 1. Build data/places_master.json + data/japan_places.csv (Takeout + regional lists + extra_lists + custom_places.csv)
    run_step("process_places.py")

    # 2. Incrementally enrich only newly added places with OpenStreetMap + Wikidata
    uncached = find_uncached_osm_ids()
    newly_enriched = 0
    if uncached:
        print(f"\nFound {len(uncached)} new places not yet cached in OSM; fetching incrementally...", flush=True)
        run_step("enrich_osm.py")
        newly_enriched = len(uncached)
        run_step("process_places.py")
    else:
        print("\nAll places are already cached in osm_enrichment.json (0 Overpass calls needed).", flush=True)

    # 3. Emit v57 spatial sharded web/places_data.js + web/data/shard_0..7.js (self-verifies 0 lossless diffs)
    run_node_step("pack_places_shards.mjs")

    # 4. Rebuild SSR SEO catalog from updated master dataset
    run_node_step("build_seo_catalog.mjs")

    # 5. Rebuild open-source anime pilgrimage dataset only when requested or missing
    if "--with-pilgrimage" in sys.argv or not PILGRIMAGE_JS.exists():
        run_step("build_pilgrimage_data.py")

    summary = json.loads(SUMMARY_PATH.read_text(encoding="utf-8"))
    pil_raw = PILGRIMAGE_JS.read_text(encoding="utf-8")
    pil_works = json.loads(re.sub(r"^window\.OPEN_PILGRIMAGE_WORKS\s*=\s*", "", pil_raw).rstrip().rstrip(";"))
    pil_points = sum(len(w.get("points") or []) for w in pil_works)

    print("\n================ UPDATE SUMMARY ================")
    print(f"Total Japan places : {summary['total']} ({summary['prefectures_covered']}/47 prefectures)")
    print(f"Custom places added: {summary.get('custom_places_added', 0)}")
    print(f"Extra lists added  : {summary.get('extra_lists_added', 0)}")
    print(f"Newly OSM-enriched : {newly_enriched}")
    print(f"OSM details total  : {summary.get('osm_any_detail', 0)} places ({summary.get('osm_with_photo', 0)} photos)")
    print(f"Anime pilgrimage   : {len(pil_works)} works, {pil_points} spots")
    print("================================================")


if __name__ == "__main__":
    main()
