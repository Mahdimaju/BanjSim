#!/usr/bin/env python3
"""
Tiled Overpass OSM Extractor & Compiler for BanjSim (Full Banjarmasin -> Bandara Syamsudin Noor).

Covers locked metric slab [-7400, -6000, 21600, 15700] (29.0 km x 21.7 km = 629.3 km^2)
originating at downtown Banjarmasin (LON0=114.5913, LAT0=-3.3186).

Features:
- 5x6 tiled Overpass queries with persistent raw JSON cache, multi-mirror failover, and backoff.
- Dedicated multipolygon riverbank + aeroway query so wide rivers (Sungai Barito, Sungai Martapura,
  Sungai Kuin, Sungai Alalak) and Bandara Syamsudin Noor (Runway 10/28, taxiways, aprons) assemble intact.
- Exact 1:1 compact schema parity with JakSim (`public/data/banjarmasin.json.gz`), zero railways.
- Deterministic ID ordering and clean Liang-Barsky / Sutherland-Hodgman slab boundary clipping.
"""

import gzip
import json
import math
import os
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from datetime import datetime, timezone

# Locked BanjSim origin & slab coordinates (must match src/core/banjsim-datum.js)
LON0 = 114.5913
LAT0 = -3.3186
KX = 111133.4
KZ = 110574.0
QD = 0.5

SX0 = -7400.0
SZ0 = -6000.0
SX1 = 21600.0
SZ1 = 15700.0

DATA_PATH = os.path.abspath("public/data/banjarmasin.json.gz")
TILE_CACHE_DIR = os.path.abspath("osm_cache/banjarmasin_tiles")

OVERPASS_ENDPOINTS = [
    "https://overpass-api.de/api/interpreter",
    "https://lz4.overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
]

LON_MIN = (SX0 - 100.0) / KX + LON0
LON_MAX = (SX1 + 100.0) / KX + LON0
LAT_MAX = -(SZ0 - 100.0) / KZ + LAT0
LAT_MIN = -(SZ1 + 100.0) / KZ + LAT0


def to_xz(lon, lat):
    return ((lon - LON0) * KX, -(lat - LAT0) * KZ)


def q_val(m):
    return int(round(m / QD))


def build_tile_query(s, w, n, e):
    bb = f"({s:.6f},{w:.6f},{n:.6f},{e:.6f})"
    return f"""[out:json][timeout:110];
(
  way["building"]{bb};
  relation["building"]{bb};
  way["building:part"]{bb};
  way["highway"]{bb};
  way["waterway"~"^(river|canal|stream|drain|riverbank)$"]{bb};
  way["natural"~"^(water|wood|scrub|grassland|tree_row)$"]{bb};
  relation["natural"="water"]{bb};
  relation["waterway"="riverbank"]{bb};
  way["aeroway"~"^(runway|taxiway|apron|terminal|hangar|helipad)$"]{bb};
  way["leisure"~"^(park|garden|pitch|playground|recreation_ground|stadium|sports_centre|track)$"]{bb};
  relation["leisure"~"^(park|garden|stadium|sports_centre)$"]{bb};
  way["landuse"~"^(grass|forest|meadow|recreation_ground|residential|commercial|retail|industrial|institutional|education|cemetery|construction|civic|farmland|orchard)$"]{bb};
  way["amenity"~"^(parking|school|university|college|fountain|bus_station|marketplace|place_of_worship|ferry_terminal)$"]{bb};
  way["public_transport"="platform"]{bb};
  way["barrier"~"^(fence|wall|hedge)$"]{bb};
  node["natural"="tree"]{bb};
  node["highway"~"^(traffic_signals|bus_stop)$"]{bb};
  node["public_transport"~"^(stop_position|platform)$"]{bb};
  node["amenity"="fountain"]{bb};
  node["historic"~"^(monument|memorial)$"]{bb};
  node["tourism"="artwork"]{bb};
  node["man_made"="flagpole"]{bb};
);
out body;
>;
out skel qt;"""


def fetch_overpass(cache_name, query):
    os.makedirs(TILE_CACHE_DIR, exist_ok=True)
    cache_file = os.path.join(TILE_CACHE_DIR, f"{cache_name}.json")
    if os.path.exists(cache_file) and os.path.getsize(cache_file) > 120:
        try:
            with open(cache_file, "r", encoding="utf-8") as f:
                data = json.load(f)
            if "elements" in data:
                print(f"  [cache] {cache_name}: {len(data['elements'])} elements", flush=True)
                return data
        except Exception:
            pass

    payload = urllib.parse.urlencode({"data": query}).encode("utf-8")
    last_err = None
    for attempt in range(8):
        url = OVERPASS_ENDPOINTS[attempt % len(OVERPASS_ENDPOINTS)]
        try:
            print(f"  [fetch] {cache_name} attempt {attempt + 1} via {url.split('/')[2]}...", flush=True)
            req = urllib.request.Request(
                url,
                data=payload,
                headers={
                    "User-Agent": "BanjSim-3D-Diorama-Builder/1.0 (OpenStreetMap ODbL)",
                    "Accept": "application/json",
                },
            )
            with urllib.request.urlopen(req, timeout=130) as resp:
                raw_bytes = resp.read()
            data = json.loads(raw_bytes.decode("utf-8"))
            if "elements" not in data:
                raise RuntimeError("Missing elements key in Overpass response")
            tmp_file = cache_file + ".tmp"
            with open(tmp_file, "w", encoding="utf-8") as f:
                json.dump(data, f)
            os.replace(tmp_file, cache_file)
            print(f"  [ok] {cache_name}: {len(data['elements'])} elements ({len(raw_bytes) / 1024:.1f} KB)", flush=True)
            time.sleep(1.6)
            return data
        except Exception as err:
            last_err = err
            wait = min(35, 4 * (attempt + 1))
            print(f"  [retry] {cache_name} failed ({err}); sleeping {wait}s...", flush=True)
            time.sleep(wait)
    raise RuntimeError(f"Failed to fetch {cache_name} after retries: {last_err}")


def fetch_all_tiles(rows=5, cols=6):
    nodes = {}
    ways = {}
    rels = {}
    dlat = (LAT_MAX - LAT_MIN) / rows
    dlon = (LON_MAX - LON_MIN) / cols

    def ingest(data):
        for el in data.get("elements", []):
            et = el["type"]
            eid = el["id"]
            if et == "node":
                if eid not in nodes or ("tags" in el and "tags" not in nodes[eid]):
                    nodes[eid] = el
            elif et == "way":
                if eid not in ways or ("tags" in el and "tags" not in ways[eid]):
                    ways[eid] = el
            elif et == "relation":
                if eid not in rels or ("tags" in el and "tags" not in rels[eid]):
                    rels[eid] = el

    for r in range(rows):
        s = LAT_MIN + r * dlat
        n = LAT_MIN + (r + 1) * dlat
        for c in range(cols):
            w = LON_MIN + c * dlon
            e = LON_MIN + (c + 1) * dlon
            data = fetch_overpass(f"tile_{r}_{c}", build_tile_query(s, w, n, e))
            ingest(data)

    print(f"Merged raw Overpass graph: {len(nodes)} nodes, {len(ways)} ways, {len(rels)} relations", flush=True)
    return nodes, ways, rels


# ---- Geometry Helpers ----

def clip_segment_box(x0, z0, x1, z1, xmin, zmin, xmax, zmax):
    dx = x1 - x0
    dz = z1 - z0
    t0, t1 = 0.0, 1.0
    for p, q in ((-dx, x0 - xmin), (dx, xmax - x0), (-dz, z0 - zmin), (dz, zmax - z0)):
        if abs(p) < 1e-12:
            if q < 0:
                return None
        else:
            r = q / p
            if p < 0:
                if r > t1:
                    return None
                if r > t0:
                    t0 = r
            else:
                if r < t0:
                    return None
                if r < t1:
                    t1 = r
    return (x0 + t0 * dx, z0 + t0 * dz, x0 + t1 * dx, z0 + t1 * dz)


def clip_polyline_box(pts, xmin, zmin, xmax, zmax):
    out = []
    cur = []
    for i in range(len(pts) - 1):
        ax, az = pts[i]
        bx, bz = pts[i + 1]
        seg = clip_segment_box(ax, az, bx, bz, xmin, zmin, xmax, zmax)
        if seg is None:
            if len(cur) >= 2:
                out.append(cur)
            cur = []
            continue
        cx0, cz0, cx1, cz1 = seg
        if not cur:
            cur = [(cx0, cz0), (cx1, cz1)]
        else:
            px, pz = cur[-1]
            if math.hypot(px - cx0, pz - cz0) < 0.05:
                cur.append((cx1, cz1))
            else:
                if len(cur) >= 2:
                    out.append(cur)
                cur = [(cx0, cz0), (cx1, cz1)]
    if len(cur) >= 2:
        out.append(cur)
    return out


def clip_polygon_box(ring, xmin, zmin, xmax, zmax):
    def clip_edge(poly, inside_fn, intersect_fn):
        if not poly:
            return []
        res = []
        s = poly[-1]
        s_in = inside_fn(s)
        for e in poly:
            e_in = inside_fn(e)
            if e_in:
                if not s_in:
                    res.append(intersect_fn(s, e))
                res.append(e)
            elif s_in:
                res.append(intersect_fn(s, e))
            s, s_in = e, e_in
        return res

    def ix_x(a, b, xv):
        dx = b[0] - a[0]
        t = (xv - a[0]) / dx if abs(dx) > 1e-12 else 0.0
        return (xv, a[1] + t * (b[1] - a[1]))

    def ix_z(a, b, zv):
        dz = b[1] - a[1]
        t = (zv - a[1]) / dz if abs(dz) > 1e-12 else 0.0
        return (a[0] + t * (b[0] - a[0]), zv)

    p = list(ring)
    p = clip_edge(p, lambda q: q[0] >= xmin, lambda a, b: ix_x(a, b, xmin))
    p = clip_edge(p, lambda q: q[0] <= xmax, lambda a, b: ix_x(a, b, xmax))
    p = clip_edge(p, lambda q: q[1] >= zmin, lambda a, b: ix_z(a, b, zmin))
    p = clip_edge(p, lambda q: q[1] <= zmax, lambda a, b: ix_z(a, b, zmax))
    return p


def buffer_polyline_to_ring(pts, half_w):
    """Buffer an open centerline polyline (e.g. aeroway=runway/taxiway) into a clean closed polygon ring."""
    if len(pts) < 2:
        return []
    left = []
    right = []
    n = len(pts)
    for i in range(n):
        if i == 0:
            dx = pts[1][0] - pts[0][0]
            dz = pts[1][1] - pts[0][1]
        elif i == n - 1:
            dx = pts[-1][0] - pts[-2][0]
            dz = pts[-1][1] - pts[-2][1]
        else:
            dx = pts[i + 1][0] - pts[i - 1][0]
            dz = pts[i + 1][1] - pts[i - 1][1]
        L = math.hypot(dx, dz) or 1.0
        nx, nz = -dz / L, dx / L
        left.append((pts[i][0] + nx * half_w, pts[i][1] + nz * half_w))
        right.append((pts[i][0] - nx * half_w, pts[i][1] - nz * half_w))
    return left + list(reversed(right))


def ring_area(ring):
    a = 0.0
    n = len(ring)
    for i in range(n):
        x1, z1 = ring[i]
        x2, z2 = ring[(i + 1) % n]
        a += x1 * z2 - x2 * z1
    return 0.5 * a


def ring_centroid(ring):
    n = len(ring)
    if not n:
        return (0.0, 0.0)
    return (sum(p[0] for p in ring) / n, sum(p[1] for p in ring) / n)


def clean_quant_ring(ring):
    if len(ring) < 3:
        return None
    q = []
    for x, z in ring:
        if not (math.isfinite(x) and math.isfinite(z)):
            continue
        qx, qz = q_val(x), q_val(z)
        if not q or q[-1][0] != qx or q[-1][1] != qz:
            q.append((qx, qz))
    if len(q) >= 2 and q[0] == q[-1]:
        q.pop()
    if len(q) < 3:
        return None
    a = 0.0
    for i in range(len(q)):
        x1, z1 = q[i]
        x2, z2 = q[(i + 1) % len(q)]
        a += x1 * z2 - x2 * z1
    if abs(0.5 * a) * (QD * QD) < 3.5:
        return None
    flat = []
    for qx, qz in q:
        flat.append(qx)
        flat.append(qz)
    return flat


def clean_quant_line(pts):
    q = []
    for x, z in pts:
        if not (math.isfinite(x) and math.isfinite(z)):
            continue
        qx, qz = q_val(x), q_val(z)
        if not q or q[-1][0] != qx or q[-1][1] != qz:
            q.append((qx, qz))
    if len(q) < 2:
        return None
    flat = []
    for qx, qz in q:
        flat.append(qx)
        flat.append(qz)
    return flat


def way_coords(way, nodes):
    pts = []
    for nid in way.get("nodes", []):
        nd = nodes.get(nid)
        if nd is not None:
            pts.append(to_xz(nd["lon"], nd["lat"]))
    return pts


def stitch_way_chains(way_list, nodes):
    chains = []
    for w in way_list:
        nds = w.get("nodes", [])
        if len(nds) >= 2:
            chains.append(list(nds))
    rings = []
    while chains:
        cur = chains.pop(0)
        changed = True
        while changed and cur[0] != cur[-1]:
            changed = False
            for idx, ch in enumerate(chains):
                if ch[0] == cur[-1]:
                    cur.extend(ch[1:])
                    chains.pop(idx)
                    changed = True
                    break
                elif ch[-1] == cur[-1]:
                    cur.extend(reversed(ch[:-1]))
                    chains.pop(idx)
                    changed = True
                    break
                elif ch[-1] == cur[0]:
                    cur = ch[:-1] + cur
                    chains.pop(idx)
                    changed = True
                    break
                elif ch[0] == cur[0]:
                    cur = list(reversed(ch[1:])) + cur
                    chains.pop(idx)
                    changed = True
                    break
        if len(cur) >= 4 and cur[0] == cur[-1]:
            pts = [to_xz(nodes[nid]["lon"], nodes[nid]["lat"]) for nid in cur[:-1] if nid in nodes]
            if len(pts) >= 3:
                rings.append(pts)
    return rings


def parse_float(val):
    if val is None:
        return None
    s = str(val).strip().lower().replace(",", ".")
    for suffix in ("meters", "meter", "metres", "metre", "m"):
        if s.endswith(suffix):
            s = s[:-len(suffix)].strip()
    try:
        v = float(s)
        return v if math.isfinite(v) else None
    except ValueError:
        return None


def parse_int(val):
    v = parse_float(val)
    return int(round(v)) if v is not None else None


ROAD_DEFAULTS = {
    "motorway": (11.0, 3, 1),
    "motorway_link": (7.0, 2, 1),
    "trunk": (10.5, 3, 0),
    "trunk_link": (6.5, 2, 1),
    "primary": (9.5, 3, 0),
    "primary_link": (6.0, 2, 1),
    "secondary": (7.5, 2, 0),
    "secondary_link": (5.5, 1, 1),
    "tertiary": (6.0, 2, 0),
    "tertiary_link": (5.0, 1, 0),
    "residential": (4.5, 2, 0),
    "unclassified": (4.5, 2, 0),
    "living_street": (3.2, 1, 0),
    "service": (3.5, 1, 0),
    "busway": (7.0, 2, 1),
    "pedestrian": (4.0, 0, 0),
    "cycleway": (2.2, 0, 0),
    "steps": (2.2, 0, 0),
    "footway": (2.0, 0, 0),
    "path": (1.6, 0, 0),
}

LANDUSE_MAP = {
    "residential": 1,
    "commercial": 2,
    "retail": 3,
    "recreation_ground": 4,
    "cemetery": 4,
    "park": 4,
    "institutional": 5,
    "education": 5,
    "civic": 5,
    "industrial": 6,
    "forest": 7,
    "grass": 7,
    "meadow": 7,
    "farmland": 7,
    "orchard": 7,
    "construction": 8,
}


def classify_banjarmasin_building(tags, area_m2, cx, cz):
    bt = tags.get("building", "yes")
    if bt == "yes":
        bt = tags.get("aeroway") or tags.get("amenity") or tags.get("shop") or tags.get("tourism") or tags.get("office") or "yes"
    name = tags.get("name") or tags.get("name:id") or tags.get("name:en") or ""
    nl = name.lower()

    lv = parse_int(tags.get("building:levels"))
    h_raw = parse_float(tags.get("height"))
    mh = parse_float(tags.get("min_height"))
    if mh is None:
        mlv = parse_int(tags.get("building:min_level"))
        if mlv:
            mh = mlv * 3.5

    fl = 3.5
    if bt in ("office", "commercial", "hotel", "mall", "retail", "hospital"):
        fl = 3.9 if (lv and lv >= 8) else 3.7
    elif bt in ("house", "residential", "detached", "terrace", "semidetached_house"):
        fl = 3.2
    elif bt in ("stadium", "warehouse", "industrial", "hangar", "terminal", "transportation"):
        fl = 4.6

    is_downtown = (-1400 < cx < 2600 and -1200 < cz < 1800)
    is_bdj = (17200 < cx < 20400 and 12200 < cz < 14600)

    if h_raw is not None and h_raw >= 2.0:
        h = min(180.0, h_raw)
        hs = 2
        if lv and lv > 0:
            fl = max(2.6, min(6.5, round(h / lv, 2)))
    elif lv is not None and lv >= 1:
        h = round(lv * fl, 1)
        hs = 1
    else:
        hs = 0
        if bt in ("terminal",):
            h = 16.0 if area_m2 > 2000 else 11.0
        elif bt in ("stadium", "sports_centre", "sports_hall"):
            h = 18.0 if area_m2 > 3000 else 11.0
        elif bt in ("mall", "retail", "commercial") and area_m2 > 2000:
            h = 18.0 if is_downtown else 12.5
        elif bt in ("office", "hotel", "apartments") and area_m2 > 600:
            h = 24.0 if is_downtown else 16.0
        elif bt in ("mosque", "church", "cathedral", "place_of_worship"):
            h = 12.0 if area_m2 > 500 else 7.8
        elif bt in ("school", "university", "college", "hospital", "government", "public"):
            h = 11.0 if area_m2 > 650 else 7.5
        elif bt in ("roof", "canopy", "shelter", "kiosk", "hut", "garage", "shed"):
            h = 3.8
        elif area_m2 > 2500:
            h = 13.0
        elif area_m2 > 750:
            h = 9.5
        elif area_m2 > 260:
            h = 7.2
        else:
            h = 5.2 if area_m2 > 80 else 4.0

    # Style codes matching JakSim buildingMat:
    # 0=modern concrete/office, 1=warm/heritage/institutional, 2=glass curtainwall,
    # 3=commercial/ruko, 5=industrial/warehouse/hangar, 6=house/kampung
    if bt in ("industrial", "warehouse", "hangar", "roof", "power_substation", "transportation") or (cx < -2400 and cz > 400 and area_m2 > 500):
        st = 5
        rf = 2 if bt in ("industrial", "warehouse", "hangar") or area_m2 > 400 else 0
    elif bt == "terminal" or (is_bdj and area_m2 > 1800) or h >= 28.0:
        st = 2
        rf = 0
    elif bt in ("office", "bank", "hotel", "mall") or "tower" in nl or "plaza" in nl or "hotel" in nl or "mall" in nl:
        st = 2 if h >= 22.0 else 0
        rf = 0
    elif bt in ("apartments", "commercial", "retail", "supermarket", "shop", "ruko") or (h >= 10.5 and area_m2 > 160):
        st = 3 if h < 22.0 else 0
        rf = 0
    elif bt in ("government", "public", "school", "university", "college", "hospital", "clinic", "mosque", "church"):
        st = 1
        rf = 1 if (h <= 14.0 and bt not in ("hospital", "mosque")) else 0
    else:
        if h <= 10.0 and area_m2 < 460:
            st = 6
            rf = 1
        else:
            st = 1
            rf = 0 if h > 10.5 else 1

    rec = {
        "k": "b",
        "h": round(h, 1),
        "st": st,
        "rf": rf,
        "fl": round(fl, 2),
        "hs": hs,
    }
    if lv:
        rec["lv"] = lv
    if name:
        rec["n"] = name
    if bt and bt != "yes":
        rec["t"] = bt
    if mh and mh > 0.2:
        rec["mh"] = round(mh, 1)
    if tags.get("building:colour"):
        rec["c"] = tags["building:colour"]
    if tags.get("roof:colour"):
        rec["rc"] = tags["roof:colour"]
    if bt == "mosque" or tags.get("roof:shape") == "dome" or "masjid" in nl or "musholla" in nl or "langgar" in nl:
        if "sabilal muhtadin" in nl:
            rec["dome"] = [q_val(cx), q_val(cz), 24, 1]
        else:
            rec["dome"] = 1
    return rec


def compile_banjarmasin(nodes, ways, rels):
    out_b = {}
    out_p = {}
    out_r = {}
    out_w = {}
    out_a = {}
    out_trees = []
    out_sig = []
    out_xw = []
    out_stop = []
    out_flag = []
    out_fount_n = []
    out_fount_p = []
    out_bar = []
    out_lu = []
    out_art = []

    rel_building_ways = set()

    # 1) Multipolygon relations (buildings, Barito/Martapura riverbanks & water, parks, stadiums)
    for rid in sorted(rels.keys()):
        rel = rels[rid]
        tags = rel.get("tags", {})
        if tags.get("type") not in ("multipolygon", "building"):
            continue
        outer_ways = []
        inner_ways = []
        for m in rel.get("members", []):
            if m["type"] != "way":
                continue
            w = ways.get(m["ref"])
            if not w:
                continue
            if m.get("role") == "inner":
                inner_ways.append(w)
            else:
                outer_ways.append(w)
        outer_rings = stitch_way_chains(outer_ways, nodes)
        inner_rings = stitch_way_chains(inner_ways, nodes)
        if not outer_rings:
            continue

        if "building" in tags and tags.get("building") != "no":
            for m in rel.get("members", []):
                if m["type"] == "way":
                    rel_building_ways.add(m["ref"])
            main_ring = max(outer_rings, key=lambda r: abs(ring_area(r)))
            cx, cz = ring_centroid(main_ring)
            if not (SX0 <= cx <= SX1 and SZ0 <= cz <= SZ1):
                continue
            clipped_outer = clip_polygon_box(main_ring, SX0, SZ0, SX1, SZ1)
            q_out = clean_quant_ring(clipped_outer)
            if not q_out:
                continue
            rings_q = [q_out]
            for ir in inner_rings:
                cir = clip_polygon_box(ir, SX0, SZ0, SX1, SZ1)
                q_in = clean_quant_ring(cir)
                if q_in:
                    rings_q.append(q_in)
            rec = classify_banjarmasin_building(tags, abs(ring_area(clipped_outer)), cx, cz)
            rec["r"] = rings_q
            rec["id"] = f"r{rid}"
            out_b[rec["id"]] = rec
            continue

        at = None
        if tags.get("natural") == "water" or tags.get("water") or tags.get("waterway") == "riverbank":
            at = "wa"
        elif tags.get("leisure") in ("park", "garden"):
            at = "pk" if tags.get("leisure") == "park" else "gd"
        elif tags.get("leisure") in ("stadium", "sports_centre"):
            at = "rg"
        if at:
            for idx, oring in enumerate(outer_rings):
                clipped = clip_polygon_box(oring, SX0, SZ0, SX1, SZ1)
                q_out = clean_quant_ring(clipped)
                if not q_out:
                    continue
                rings_q = [q_out]
                for ir in inner_rings:
                    cir = clip_polygon_box(ir, SX0, SZ0, SX1, SZ1)
                    q_in = clean_quant_ring(cir)
                    if q_in:
                        rings_q.append(q_in)
                aid = f"r{rid}" if idx == 0 else f"r{rid}_{idx}"
                arec = {"k": "a", "t": at, "r": rings_q, "id": aid}
                if tags.get("name"):
                    arec["n"] = tags["name"]
                out_a[aid] = arec

    # 2) Ways (deterministic order by OSM way ID)
    for wid in sorted(ways.keys()):
        w = ways[wid]
        tags = w.get("tags")
        if not tags:
            continue
        pts = way_coords(w, nodes)
        if len(pts) < 2:
            continue
        is_closed = len(w.get("nodes", [])) >= 4 and w["nodes"][0] == w["nodes"][-1]

        # 2a) Buildings (100% of slab — no corner dropped)
        if "building" in tags and tags.get("building") != "no" and is_closed and wid not in rel_building_ways:
            ring = pts[:-1]
            cx, cz = ring_centroid(ring)
            if SX0 <= cx <= SX1 and SZ0 <= cz <= SZ1:
                clipped = clip_polygon_box(ring, SX0, SZ0, SX1, SZ1)
                q_ring = clean_quant_ring(clipped)
                if q_ring:
                    rec = classify_banjarmasin_building(tags, abs(ring_area(clipped)), cx, cz)
                    rec["r"] = [q_ring]
                    rec["id"] = f"w{wid}"
                    out_b[rec["id"]] = rec
            continue

        # 2b) building:part
        if "building:part" in tags and tags.get("building:part") != "no" and is_closed:
            ring = pts[:-1]
            cx, cz = ring_centroid(ring)
            if SX0 <= cx <= SX1 and SZ0 <= cz <= SZ1:
                clipped = clip_polygon_box(ring, SX0, SZ0, SX1, SZ1)
                q_ring = clean_quant_ring(clipped)
                if q_ring:
                    h_raw = parse_float(tags.get("height"))
                    lv = parse_int(tags.get("building:levels"))
                    mh = parse_float(tags.get("min_height")) or ((parse_int(tags.get("building:min_level")) or 0) * 3.5)
                    h = h_raw if (h_raw and h_raw >= 2.0) else ((lv * 3.7) if lv else 12.0)
                    prec = {
                        "k": "p",
                        "r": [q_ring],
                        "h": round(min(180.0, h), 1),
                        "mh": round(mh, 1),
                        "id": f"w{wid}",
                        "hs": 2 if h_raw else (1 if lv else 0),
                        "fl": 3.7,
                    }
                    if tags.get("name"):
                        prec["n"] = tags["name"]
                    if tags.get("building:colour"):
                        prec["c"] = tags["building:colour"]
                    out_p[prec["id"]] = prec
            continue

        # 2c) Airport Aeroways (Bandara Internasional Syamsudin Noor)
        aero = tags.get("aeroway")
        if aero in ("runway", "taxiway", "apron", "helipad"):
            at = "rw" if aero == "runway" else "tw" if aero == "taxiway" else "ap"
            if is_closed:
                ring = pts[:-1]
            else:
                half_w = (parse_float(tags.get("width")) or (45.0 if aero == "runway" else 18.0)) * 0.5
                ring = buffer_polyline_to_ring(pts, half_w)
            clipped = clip_polygon_box(ring, SX0, SZ0, SX1, SZ1)
            q_ring = clean_quant_ring(clipped)
            if q_ring:
                arec = {"k": "a", "t": at, "r": [q_ring], "id": f"w{wid}"}
                if tags.get("ref") or tags.get("name"):
                    arec["n"] = tags.get("name") or tags.get("ref")
                out_a[arec["id"]] = arec
            continue

        # 2d) Roads / Highways / Crosswalks
        hw = tags.get("highway")
        if hw:
            if tags.get("tunnel") in ("yes", "building_passage") and hw not in ("footway", "pedestrian"):
                continue
            if hw == "footway" and tags.get("footway") == "crossing":
                for seg in clip_polyline_box(pts, SX0, SZ0, SX1, SZ1):
                    ql = clean_quant_line(seg)
                    if ql:
                        out_xw.append(ql)
                continue

            cls = hw
            if hw in ("bus_guideway", "busway"):
                cls = "busway"
            elif cls not in ROAD_DEFAULTS:
                if cls in ("track", "bridleway", "corridor"):
                    cls = "path"
                elif cls in ("construction", "proposed", "raceway", "elevator", "platform", "bus_stop"):
                    continue
                else:
                    cls = "service"

            dw, dln, do = ROAD_DEFAULTS[cls]
            ln = max(0, min(8, parse_int(tags.get("lanes")) or dln))
            w_m = parse_float(tags.get("width"))
            if not w_m:
                if cls in ("motorway", "trunk", "primary", "secondary"):
                    w_m = max(dw * 0.72, min(18.0, ln * 3.35)) if ln > 0 else dw
                else:
                    w_m = dw
            ow = 1 if tags.get("oneway") in ("yes", "1", "true", "-1") or do else 0
            if tags.get("oneway") == "no":
                ow = 0

            use_pts = list(reversed(pts)) if tags.get("oneway") == "-1" else pts
            is_bridge = tags.get("bridge") not in (None, "no", "false")
            ly = parse_int(tags.get("layer")) or 0
            is_ramp = 1 if ("_link" in cls or tags.get("junction") == "roundabout") else 0
            name = tags.get("name") or tags.get("ref") or ""
            nl = name.lower()

            segs = clip_polyline_box(use_pts, SX0, SZ0, SX1, SZ1)
            for si, seg in enumerate(segs):
                ql = clean_quant_line(seg)
                if not ql:
                    continue
                rid_str = f"w{wid}" if si == 0 else f"w{wid}_{si}"
                rrec = {
                    "k": "r",
                    "c": cls,
                    "w": round(w_m, 1),
                    "ln": ln,
                    "o": ow,
                    "p": ql,
                    "id": rid_str,
                }
                if name:
                    rrec["n"] = name
                if is_bridge or ly >= 1:
                    if "alalak" in nl:
                        rrec["y"] = 7.2
                    elif "flyover" in nl or "gatot subroto" in nl:
                        rrec["y"] = 6.2
                    elif cls in ("trunk", "primary", "secondary"):
                        rrec["y"] = 3.2
                    else:
                        rrec["y"] = 1.4
                    if ly != 0:
                        rrec["ly"] = ly
                if is_ramp:
                    rrec["rp"] = 1
                out_r[rid_str] = rrec
            continue

        # 2e) Waterways (Barito, Martapura, Kuin, Alalak, Pekapuran, Veteran, Kelayan, canals)
        ww = tags.get("waterway")
        if ww in ("river", "canal", "stream", "drain"):
            nl = (tags.get("name") or "").lower()
            default_w = 18.0 if ww == "river" else 10.0 if ww == "canal" else 5.0 if ww == "stream" else 3.2
            if "barito" in nl:
                default_w = 420.0
            elif "martapura" in nl:
                default_w = 135.0
            elif "alalak" in nl or "kuin" in nl:
                default_w = 75.0
            w_m = parse_float(tags.get("width")) or default_w
            for si, seg in enumerate(clip_polyline_box(pts, SX0, SZ0, SX1, SZ1)):
                ql = clean_quant_line(seg)
                if not ql:
                    continue
                wid_s = f"w{wid}" if si == 0 else f"w{wid}_{si}"
                wrec = {"k": "w", "w": round(w_m, 1), "p": ql, "id": wid_s, "t": ww}
                if tags.get("name"):
                    wrec["n"] = tags["name"]
                out_w[wid_s] = wrec
            continue

        # 2f) Tree rows
        if tags.get("natural") == "tree_row":
            for seg in clip_polyline_box(pts, SX0, SZ0, SX1, SZ1):
                for i in range(len(seg) - 1):
                    ax, az = seg[i]
                    bx, bz = seg[i + 1]
                    L = math.hypot(bx - ax, bz - az)
                    steps = max(1, int(L / 10.0))
                    for k in range(steps):
                        u = k / max(1, steps)
                        tx, tz = ax + (bx - ax) * u, az + (bz - az) * u
                        out_trees.extend([q_val(tx), q_val(tz), (wid + k) % 4, 1])
            continue

        # 2g) Barriers
        bar = tags.get("barrier")
        if bar in ("fence", "wall", "hedge"):
            for seg in clip_polyline_box(pts, SX0, SZ0, SX1, SZ1):
                ql = clean_quant_line(seg)
                if ql:
                    out_bar.append({"k": bar, "h": parse_float(tags.get("height")), "p": ql})
            continue

        # 2h) Fountains (polygon)
        if tags.get("amenity") == "fountain" and is_closed:
            ring = pts[:-1]
            q_ring = clean_quant_ring(clip_polygon_box(ring, SX0, SZ0, SX1, SZ1))
            if q_ring:
                out_fount_p.append({"r": q_ring, "n": tags.get("name")})
            continue

        # 2i) Closed Areas (water polygons, parks, forests, parking, plazas, schools)
        if is_closed:
            ring = pts[:-1]
            clipped = clip_polygon_box(ring, SX0, SZ0, SX1, SZ1)
            q_ring = clean_quant_ring(clipped)
            if not q_ring:
                continue
            area_m2 = abs(ring_area(clipped))
            nat = tags.get("natural")
            lei = tags.get("leisure")
            lu = tags.get("landuse")
            am = tags.get("amenity")
            pt_tag = tags.get("public_transport")

            at = None
            if nat == "water" or tags.get("water") or tags.get("waterway") == "riverbank":
                at = "wa"
            elif lei == "park":
                at = "pk"
            elif lei == "garden":
                at = "gd"
            elif lei in ("pitch", "track"):
                at = "pi"
            elif lei == "playground":
                at = "pl"
            elif lei in ("recreation_ground", "sports_centre", "stadium"):
                at = "rg"
            elif nat in ("wood", "scrub") or lu == "forest":
                at = "fo"
            elif lu in ("grass", "meadow", "farmland", "orchard") or nat == "grassland":
                at = "gr"
            elif am == "parking":
                at = "pa"
            elif am in ("school", "university", "college"):
                at = "sc"
            elif pt_tag == "platform":
                at = "pf"
            elif tags.get("area") == "yes" and tags.get("highway") == "pedestrian":
                at = "pv"

            if at:
                arec = {"k": "a", "t": at, "r": [q_ring], "id": f"w{wid}"}
                if tags.get("name"):
                    arec["n"] = tags["name"]
                out_a[arec["id"]] = arec
                # Seed sparse ecological trees in forest / wetland woods (step=28m on 29km slab to keep TREEDATA crisp)
                if at == "fo" and 800 < area_m2 < 2_500_000 and len(out_trees) < 120000:
                    xs = [p[0] for p in clipped]
                    zs = [p[1] for p in clipped]
                    x0, x1, z0, z1 = min(xs), max(xs), min(zs), max(zs)
                    step = 28.0 if area_m2 > 40000 else 18.0
                    yy = z0 + step * 0.4
                    while yy < z1 - 4.0 and len(out_trees) < 120000:
                        xx = x0 + step * 0.4
                        while xx < x1 - 4.0:
                            inside = False
                            n_p = len(clipped)
                            j_p = n_p - 1
                            for i_p in range(n_p):
                                xi, zi = clipped[i_p]
                                xj, zj = clipped[j_p]
                                if ((zi > yy) != (zj > yy)) and (xx < (xj - xi) * (yy - zi) / ((zj - zi) or 1e-9) + xi):
                                    inside = not inside
                                j_p = i_p
                            if inside:
                                out_trees.extend([q_val(xx), q_val(yy), int(abs(xx * 3 + yy * 5)) % 4, 2])
                            xx += step
                        yy += step

            if lu in LANDUSE_MAP and area_m2 >= 600:
                out_lu.append({"t": LANDUSE_MAP[lu], "r": q_ring, "n": tags.get("name")})

    # 3) Nodes
    for nid in sorted(nodes.keys()):
        nd = nodes[nid]
        tags = nd.get("tags")
        if not tags:
            continue
        x, z = to_xz(nd["lon"], nd["lat"])
        if not (SX0 <= x <= SX1 and SZ0 <= z <= SZ1):
            continue
        qx, qz = q_val(x), q_val(z)

        if tags.get("natural") == "tree":
            leaf = (tags.get("leaf_type") or "").lower()
            genus = (tags.get("genus") or tags.get("species") or "").lower()
            sp = 3 if ("palm" in leaf or "palm" in genus or "roystonea" in genus or "cocos" in genus) else (nid % 3)
            out_trees.extend([qx, qz, sp, 0])
        elif tags.get("highway") == "traffic_signals":
            out_sig.extend([qx, qz])
        elif tags.get("highway") == "bus_stop" or tags.get("public_transport") in ("stop_position", "platform"):
            nm = tags.get("name") or ""
            if nm or tags.get("highway") == "bus_stop":
                out_stop.append([qx, qz, nm])
        elif tags.get("amenity") == "fountain":
            out_fount_n.append([qx, qz, tags.get("name") or ""])
        elif tags.get("historic") in ("monument", "memorial") or tags.get("tourism") == "artwork":
            nm = tags.get("name") or ""
            if nm:
                out_art.append([qx, qz, nm, tags.get("historic") or "artwork"])
        elif tags.get("man_made") == "flagpole":
            out_flag.extend([qx, qz])

    return {
        "b": out_b,
        "p": out_p,
        "r": out_r,
        "w": out_w,
        "a": out_a,
        "trees": out_trees,
        "sig": out_sig,
        "xw": out_xw,
        "stop": out_stop,
        "flag": out_flag,
        "fount_n": out_fount_n,
        "fount_p": out_fount_p,
        "bar": out_bar,
        "lu": out_lu,
        "art": out_art,
    }


def write_dataset(compiled):
    os.makedirs(os.path.dirname(DATA_PATH), exist_ok=True)
    meta = {
        "k": "meta",
        "o": [LON0, LAT0, KX, KZ],
        "q": QD,
        "slab": [int(SX0), int(SZ0), int(SX1), int(SZ1)],
        "ts": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%S.000Z"),
        "mpl": 3.5,
        "src": "OpenStreetMap contributors, ODbL. Overpass API extract (Banjarmasin - A. Yani - Bandara Syamsudin Noor).",
    }

    records = []
    for k in ("b", "p", "r", "w", "a"):
        for rid in sorted(compiled[k].keys()):
            records.append(compiled[k][rid])

    singletons = [
        {"k": "trees", "d": compiled["trees"]},
        {"k": "roof", "d": []},
        {"k": "sig", "d": compiled["sig"]},
        {"k": "xw", "d": compiled["xw"]},
        {"k": "stop", "d": compiled["stop"]},
        {"k": "flag", "d": compiled["flag"]},
        {"k": "fount", "n": compiled["fount_n"], "p": compiled["fount_p"]},
        {"k": "bar", "d": compiled["bar"]},
        {"k": "lu", "d": compiled["lu"]},
        {"k": "art", "d": compiled["art"]},
    ]

    assert len(compiled["trees"]) % 4 == 0, "TREEDATA stride-4 broken"
    assert len(compiled["sig"]) % 2 == 0, "sig stride-2 broken"
    assert len(compiled["flag"]) % 2 == 0, "flag stride-2 broken"

    out = [meta] + records + singletons
    tmp_path = DATA_PATH + ".tmp"
    with gzip.open(tmp_path, "wt", encoding="utf-8", compresslevel=7) as f:
        json.dump(out, f, separators=(",", ":"))
    os.replace(tmp_path, DATA_PATH)

    sz_mb = os.path.getsize(DATA_PATH) / (1024 * 1024)
    a_types = Counter(r["t"] for r in compiled["a"].values())
    print("\n=== BANJSIM OSM EXTRACTION SUMMARY ===", flush=True)
    print(f"Slab       : {meta['slab']} ({(SX1-SX0)/1000:.1f} km x {(SZ1-SZ0)/1000:.1f} km)", flush=True)
    print(f"Buildings  : {len(compiled['b'])} | Parts: {len(compiled['p'])}", flush=True)
    print(f"Roads      : {len(compiled['r'])} | Waterways: {len(compiled['w'])}", flush=True)
    print(f"Areas      : {len(compiled['a'])} {dict(a_types)}", flush=True)
    print(f"Singletons : trees={len(compiled['trees'])//4}, sig={len(compiled['sig'])//2}, stop={len(compiled['stop'])}, lu={len(compiled['lu'])}", flush=True)
    print(f"Output     : {DATA_PATH} ({sz_mb:.2f} MB gzipped)", flush=True)


def main():
    print(f"Fetching BanjSim full OSM bbox: lat [{LAT_MIN:.5f}..{LAT_MAX:.5f}], lon [{LON_MIN:.5f}..{LON_MAX:.5f}]", flush=True)
    nodes, ways, rels = fetch_all_tiles(rows=5, cols=6)
    compiled = compile_banjarmasin(nodes, ways, rels)
    write_dataset(compiled)


if __name__ == "__main__":
    main()
