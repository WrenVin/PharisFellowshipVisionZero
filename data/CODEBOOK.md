# Houston street segment codebook

[Data inventory](README.md) | [Processing steps](../src/README.md) | [Dashboard downloads](../DASHBOARD_GUIDE.md)

One row represents an undirected street segment between junctions or a junction and a dead end. Merged carriageways share a representative segment. The analysis network retains a wider footprint than the dashboard, which clips to Houston’s full-purpose city boundary. Surface streets include state-owned arterials. Frontage roads, limited-access freeways and toll roads have separate dashboard layers.

The network coverage figures below describe the July 2026 build. The October 2026 crash extract includes October 1. Published totals stop at September 30, the last complete month. Use the [spatial audit](../tests/SPATIAL.md) for published coverage.

## Files in the processed directory

| File / layer | What it is | Use for |
|---|---|---|
| `houston_segments_enriched.gpkg`, layer `segments` | **The analysis network**, clean network + all conflated layers (speed, lanes/width/median, ADT + operating speed, sidewalks, ACS demographics, crash counts). Parcel land use is excluded. The canonical dataset. | All analysis and mapping. |
| `houston_segments_clean.gpkg`, layer `segments` | Clean network before any external conflation (divided roads merged, slivers cleaned). | Provenance / rebuild base for conflation. |
| `houston_segments_clean.gpkg`, layer `removed_slivers` | Audit: dropped turn lanes/slip roads (`*_link`) and unnamed sub-50-ft fragments, with `removal_reason`. | Audits; crash-assignment context. |
| `houston_segments_clean.gpkg`, layer `merged_away` | Audit: removed halves of divided roads, `rep_seg_id` points to the representative segment. | Crash assignment (search both geometries, credit the representative). |

The pre-merge and intermediate networks, cleaned crash points and optional modeling layer are generated locally. They are excluded from version control.

Source data: OpenStreetMap (OSM), pulled 2026-06-14, clipped to the City of Houston boundary. Freeways, ramps, **frontage/feeder roads** (TxDOT right-of-way), and service roads (alleys/driveways) are excluded. Pipeline: `src/pull_osm.py` → `src/build_segments.py` → `src/merge_dual_carriageways.py` → `src/clean_slivers.py`.

**Sliver cleanup** (see `reports/sliver_cleanup_report.md`): `*_link` segments (turn lanes/slip roads - intersection plumbing, not streets) dropped; short (<100 ft) named pieces (median crossings, intersection interiors) **absorbed** into their longest same-named neighbor with geometry and length preserved; unnamed fragments <50 ft dropped. An absorbed segment's `length_ft` includes everything it absorbed; its endpoint columns (`u`/`v`, `deg_*`, `signal_*`) reflect the new, post-absorption endpoints.

**Coverage** = % of segments with a non-missing value (from `reports/feature_coverage.md`). Missing means "not tagged in OSM," **not** "feature absent on the ground."

## Identifiers & topology

| Variable | Type | Description |
|---|---|---|
| `seg_id` | text | **Stable segment ID** (`H-00001`...; prefix set by `cfg.SEG_PREFIX`), assigned before the dual-carriageway merge. The permanent key for joins across all layers and pipeline steps. |
| `u`, `v` | int | OSM node IDs of the segment's two endpoints (its intersections). Stable keys for joining back to the street graph. |
| `key` | int | Disambiguator when two distinct segments connect the same pair of intersections (e.g., both halves of a divided road, a loop). Almost always 0. |
| `osmid` | text | OSM way ID(s) the segment was built from. Pipe-separated when several short ways were merged. Use to look any segment up at `openstreetmap.org/way/<id>`. |
| `name` | text | Street name (e.g., "Westheimer Road"). Missing on some unnamed links/alleys. |

## Road classification

| Variable | Type | Description |
|---|---|---|
| `highway` | text | OSM road class - the functional hierarchy. **Translations below.** When merged ways disagreed, the first value; see `highway_all` for all of them. |
| `highway_all` | text | All road-class values across merged ways, pipe-separated. Audit column. |

**OSM road class → plain English** (these are the map colors):

| OSM value | Means | Examples |
|---|---|---|
| `primary` | Major arterial - the biggest city streets | Main St, Kirby Dr (parts) |
| `secondary` | Arterial - major through-streets | Richmond Ave, Shepherd Dr, Westheimer Rd |
| `tertiary` | Collector - connects neighborhoods to arterials | Dunlavy St, W 20th St |
| `residential` | Local / neighborhood street | most streets in the Heights, Montrose, Meyerland |
| `unclassified` | Minor street that doesn't fit the hierarchy (often industrial/edge cases) | scattered |
| `*_link` (e.g., `secondary_link`) | Turn lane, connector, or slip road between two roads | turn ramps at major intersections |

## Geometry & measurement

| Variable | Type | Units | Description |
|---|---|---|---|
| `length_ft` | float | feet | Segment centerline length, measured in EPSG:2278 (Texas State Plane, US ft). Median ≈ 352 ft ≈ one Houston block. |
| `bearing` | float | degrees (0–360, 0 = north) | Compass direction from the segment's start node to its end node. Used internally for dual-carriageway detection; not a design feature. |
| `geometry` | LineString | - | The segment's shape, CRS EPSG:2278. |

## Street design features (tier 2 - from OSM tags, coverage varies)

| Variable | Type | Units / values | Coverage | Description |
|---|---|---|---|---|
| `oneway` | bool | true/false | 100% | One-way traffic? In the merged network this means *genuinely* one-way (Montrose-style couplets etc.) - merged divided roads are `false`. |
| `lanes` | float | count | 56% | **OSM** total cross-section lanes (sum of both halves on merged roads). For analysis use `lanes_final` (tier 3) which prefers the city's authoritative count. |
| `maxspeed_mph` | float | mph | 8% | **Original OSM** posted speed (kept for provenance). For analysis use `posted_speed_mph` below instead. |
| `width_ft` | float | feet | **0%** | OSM roadway width - untagged in Houston. Superseded by `roadway_width_ft` (tier 3), now 95.1% covered. |
| `sidewalk` | text | `both`, `one_side`, `none`, missing | 8% | Sidewalk presence, collapsed from several OSM tagging styles. Missing = untagged, NOT "no sidewalk." |
| `cycleway` | text | `none`, `lane`, `track`, `shared_lane`, … (pipe-joined if mixed) | 5% | Bike infrastructure on the segment. Same caveat: missing = untagged. |
| `parking` | text | `present`, `none`, missing | 0.6% | On-street parking. Too sparse to use; conflate from city data later. |
| `lit` | text | `yes`, `no`, missing | 9% | Street lighting. |
| `surface` | text | `asphalt`, `concrete`, … | 26% | Pavement surface type. |

## Conflated city data (tier 3 - joined from City of Houston / Public Works)

Source for speed: Houston Public Works "Speed Limit" layer (`TDO/Traffic_gx/2`), via the city GeoHub (staging host `geogimstest`; production host was unreachable 2026-06-12). Matched by snapping 5 sample points per segment to the nearest city speed line within 60 ft. See `reports/speed_conflation_report.md`.

| Variable | Type | Units / values | Description |
|---|---|---|---|
| `posted_speed_mph` | float | mph | **Final posted speed for analysis** - 100% populated. Value priority recorded in `speed_source`. |
| `speed_source` | text | see below | Where `posted_speed_mph` came from. |
| `maxspeed_city` | float | mph | Raw city-matched posted speed (NaN if no confident match). |
| `match_frac` | float | 0–1 | Share of the segment's 5 sample points that snapped to a city speed line. |
| `city_name` | text | - | Street name from the matched city line (for audit). |
| `speed_name_match` | bool | - | Does the city street name agree with the OSM `name`? Confidence flag on the spatial match (85.0% true on city matches). |

`speed_source` values:
- **`city`** - matched to the city's posted-speed network. Authoritative. (17.0% of segments, 45.5% of arterials/collectors.)
- **`osm`** - no city match, but OSM carried a posted speed.
- **`default_30_local`** - residential/local class, unposted → Texas prima facie 30 mph (legal default, not a measurement).
- **`default_30_unposted`** - higher OSM class but not on the city's posted network (median ~1,100 ft from any city speed line, i.e. genuinely unposted) → also 30 mph by TX default. **This is the set to sensitivity-test** if posted speed ever drives a published figure.

> `posted_speed_mph` is **posted**, not **operating**, speed. The causal model treats *operating* speed as the design→severity mediator; that needs a different source (speed studies / probe data) and is not this column.

### Lanes, width, median (Houston Public Works Speed Limit layer)

Same source and snap-match as speed. See `reports/lanes_width_median_report.md`.

| Variable | Type | Units / values | Description |
|---|---|---|---|
| `lanes_final` | float | count | **Total cross-section lanes for analysis** - 95.1% covered. Priority: city → OSM → local 2-lane default. |
| `lanes_source` | text | `city` / `osm` / `default_local_2` / `none` | Where `lanes_final` came from. |
| `city_lanes` | float | count | Raw city-matched lane count (NaN if no match). |
| `lanes_osm_city_agree` | bool | - | Where both OSM and city exist (10,990 segments), do they agree within 1 lane? (78.4% true.) QC flag - where they differ the city is usually higher (OSM tags one direction of a divided road). |
| `roadway_width_ft` | float | feet | **Roadway (travel-lane) width for analysis** - 95.1% covered, was 0% in OSM. = `lanes_final` × avg lane width. Excludes the median. |
| `avg_lane_width_ft` | float | feet | City average lane width (~12 ft almost everywhere; 11 occasionally). |
| `width_source` | text | `city_lanes_x_width` / `lanes_x_12ft_assumed` / `none` | How `roadway_width_ft` was derived. |
| `median_type` | text | `Raised` / `Depressed` / `TWLT` / `Undivided` / `Divided (unspecified)` | Median design. `TWLT` = continuous center two-way left-turn lane. `Divided (unspecified)` = a merged divided road with no city median record. |
| `median_source` | text | `city` / `merged_dual` / `default_local_undivided` / `none` | Where `median_type` came from. |
| `median_width_ft` | float | feet | City-measured median width (not defaulted; 16.3% covered). |
| `geom_match_frac` | float | 0–1 | Share of the segment's sample points that snapped to a city line in this conflation. |

Lane semantics note: the city's `NO_OF_LANES` is **total cross-section** on its orientation-coded lines (verified Memorial Dr = 6 = 3+3), matching our merged `lanes`. ~14% of city lines are per-direction coded - a residual ambiguity, mitigated by preferring whole-road matches and the OSM cross-check.

### Traffic volume & operating speed (Houston Public Works count stations)

Source: Traffic_gx count stations (layers 4 major / 5 local) joined to count readings (table 22) by `LocationID`. Most recent valid reading per station; stations snapped to nearest segment (≤150 ft), then ADT propagated along same-named corridors. See `reports/adt_conflation_report.md`.

| Variable | Type | Units | Description |
|---|---|---|---|
| `adt` | float | vehicles/day | **Average daily traffic - the exposure confounder.** Coverage: **84.6% of primary, 81.3% of secondary** arterials; 34.7% tertiary, 4.4% residential; 25.2% overall (ADT is measured at ~2,494 count stations citywide, so it's dense on big roads, sparse on locals). |
| `adt_source` | text | `measured` / `street_median` / *(blank)* | `measured` = a count station on this segment; `street_median` = inherited from same-named corridor; blank = no count (NOT imputed here - ADT imputation is a deliberate, separate modeling step). |
| `adt_year` | int | year | Year of the reading used (range 2012–2026). |
| `n_adt_stations` | int | count | Number of count stations mapped onto the segment. |
| `op_speed_85_mph` | float | mph | **85th-percentile measured (operating) speed** - the design→severity **MEDIATOR** in the DAG. ~3.1% coverage (2,370 segments). **Model as the mechanism; do NOT adjust for it.** Not a risk predictor. Distinct from `posted_speed_mph`. |
| `op_speed_source` | text | `measured` / *(blank)* | Provenance of `op_speed_85_mph`. |

> ADT is treated as total (both directions) at the count location. Most local streets have no station; we intentionally leave their ADT blank rather than class-impute, because imputing a confounder is a modeling choice to be made (and sensitivity-tested) explicitly.

### Neighborhood demographics (Census ACS - confounder + equity analysis)

Source: U.S. Census ACS 2023 5-year, **block group** level; each segment inherits the block group containing its midpoint (geometry from Census TIGERweb). 100% of segments are assigned a block group; the ACS estimates themselves are present on ~96.5% of segments (median income on 89.1%, population density on 96.8%, wherever the block group has a published value). The city spans ~2,445 block groups. See `reports/demographics_conflation_report.md`.

| Variable | Type | Units | Description |
|---|---|---|---|
| `bg_geoid` | text | - | 12-digit Census block-group ID the segment falls in. |
| `pop` | float | people | Block-group population. |
| `pop_density_sqmi` | float | people/sq mi | Population density. |
| `median_hh_income` | float | $ | Median household income (top-coded ~$250k; `-666666666` "not available" sentinels cleaned to blank). |
| `pct_poverty` | float | % | Share below the poverty line (from C17002, the BG-available poverty table). |
| `pct_white_nh`, `pct_black_nh`, `pct_hispanic` | float | % | Race/ethnicity shares (B03002). |
| `pct_zero_car_hh` | float | % | Households with no vehicle (from B25044) - ties demographics to walking/transit exposure and the equity question. |

> **Ecological attribution:** these are *neighborhood* values attached to every street in that neighborhood - appropriate as a DAG confounder and the basis for equity analysis, but NOT a street-level measurement; don't read a block-group figure as a property of one street. Block-group ACS estimates also carry non-trivial margins of error (especially median income). Substitutions made because the detailed poverty (B17001) and vehicle (B08201) tables are not published at block-group level: poverty via **C17002**, vehicles via **B25044**.

### Sidewalks (OSM-derived - no official Houston inventory exists)

Houston publishes no complete sidewalk inventory, so this is built from OSM's ~2,410 mi of separately-mapped `footway=sidewalk` lines citywide, associated to each street by side. Search distance scales with road width (half-width + 25 ft, clamped 30–60 ft). See `reports/sidewalk_conflation_report.md`.

| Variable | Type | Values | Description |
|---|---|---|---|
| `sidewalk_presence` | text | `both` / `one_side` / `partial` / `none` | Sidewalk on both sides, one side, partial (some coverage but neither side ≥50% of the segment), or none mapped. |
| `sw_left_frac`, `sw_right_frac` | float | 0–1 | Continuous per-side coverage (share of the segment's sample points with a sidewalk on that side). Side is relative to digitized direction, not compass - it separates "both vs one side", not which cardinal side. |
| `sidewalk_source` | text | `osm_footway` / `osm_road_tag` | Inferred from separate footway lines, or (fallback where none mapped) the road's OSM `sidewalk=*` tag. |

Coverage: at least one side on 29.2% of segments; both sides 4.9%; `none` on 70.8% (OSM completeness is uneven).

> **Missing ≠ absent**, strongly here: `none` means no sidewalk *mapped* within the search distance. It's good evidence of a gap, but OSM completeness is uneven - not a field survey. Supersedes the raw OSM `sidewalk` column (16% coverage) for analysis.

## Crash points in the local Houston crash layer

TxDOT CRIS records are deduplicated by Crash_ID, geocoded and clipped to the study area. The local street crash layer excludes limited-access roads and frontage roads. Its assigned counts can differ from the dashboard because dates and location assignments differ.

| Variable | Type | Values | Description |
|---|---|---|---|
| `Crash_ID` | int | - | TxDOT CRIS crash identifier (unique). |
| `year`, `month`, `date` | int / int / text | - | Crash year, month (1–12), and date (from `Crash_Date`). Month powers the dashboard's by-month drill-down. |
| `hour` | int | 0–23 | Hour of day (from `Crash_Time`). Powers the by-time-of-day chart. ~99.9% parseable. |
| `kabco` | text | K / A / B / C / O / UNK | Severity on the KABCO scale (K=fatal, A=serious, B=minor, C=possible, O=none). Decoded from `Crash_Sev_ID` (4=K,1=A,2=B,3=C,5=O,0=UNK), verified against the fatal flag + injury counts. |
| `fatal`, `serious`, `severe` | bool | - | `severe` = K or A - the negative-binomial **outcome** (matches the HIN definition). **10,211 severe crashes on surface streets (1,729 K + 8,482 A), data through 2026-10-01.** These are crash-level flags; the dashboard counts people from `ksi_people` (1,822 killed, 9,868 seriously injured). |
| `yll` | float | years | **Years of Life Lost** - YPLL before age 75 (CDC convention): Σ max(0, 75 − age) over the people killed in the crash, from the CRIS person tables. Every fatal crash has a killed person with a recorded age (1,822 people in 1,729 fatal crashes); a fatal crash without one would get the mean. **Total 59,461 YLL** (2026-10-30 data). Before 2026-10-30 a dedupe bug (person rows keyed on `Crash_ID` + `Prsn_Nbr` without `Unit_Nbr`) dropped about half of all people, so ~half of fatal crashes were imputed and the total read ~70,900. 0 for non-fatal crashes. |
| `light` | int | code | Lighting from `Light_Cond_ID` (LIGHT_COND_LKP): 1 daylight (1), 2 dark with street lights (4 "dark, lighted"), 3 dawn or dusk (2, 5), 4 dark without street lights (3 "dark, not lighted"), 5 dark with lighting not recorded (6), 0 unknown/other (0, 8). |
| `factors` | int | bit flags | Contributing factors cited for any unit (`Contrib_Factr_1..3_ID`): 1 speeding (22, 60, 61), 2 driver failed to yield (32–39), 4 alcohol or drugs (45, 67, 68), 8 distracted (19, 20, 72, 75–78), 16 ran a red light or stop sign (15, 16). |
| `ksi_people` | string | codes | People killed or seriously injured, comma-joined codes `64*travel + 32*killed + 4*age_group + sex` (travel from `Prsn_Type_ID`: 0 in or on a vehicle or other, 1 walking (4), 2 biking (3)) (age group 0 unknown, 1 under 15, 2 15–24, 3 25–44, 4 45–64, 5 65+; sex 0 unknown, 1 male, 2 female). Null if none. |
| `any_injury` | bool | - | Any injury (Tot_Injry_Cnt > 0). |
| `mode` | text | pedestrian / bicycle / motor vehicle | Crash mode (pedestrian takes precedence if a crash has both). |
| `involves_ped` | bool | - | Any pedestrian in the crash (CRIS `unit` Unit_Desc_ID=4, union with `person` Prsn_Type_ID=4). **8,772 ped crashes, 2,226 severe, 597 fatal** (surface streets). |
| `involves_bike` | bool | - | Any pedalcyclist (Unit_Desc_ID=3 / Prsn_Type_ID=3). **3,293 bike crashes, 459 severe, 89 fatal** (surface streets). |
| `Crash_Sev_ID` | int | 0–5 | Raw CRIS severity code (see `kabco`). |
| `speed_limit` | float | mph | Crash-record posted speed limit (`Crash_Speed_Limit`). |
| `coord_source` | text | cris / reported | CRIS-geocoded lat/long, or officer-reported fallback. |
| `seg_id` | text | identifier or null | Closest eligible street within 200 feet. Either half of a divided road can match. The retained segment receives the crash. |

## Crash outcome counts (per segment - assigned from CRIS)

Added by `src/assign_crashes.py`: each crash credited to its single nearest segment within 200 ft (divided-road halves searched too, credited to the representative segment). Counts sum back to the assigned-crash total (each crash counted once). Reflects whatever years are in `data/raw/CRIS/` (currently 2016–2025 + partial 2026). See `reports/crash_assignment_report.md`.

| Variable | Type | Description |
|---|---|---|
| `n_crash` | int | All assigned crashes on the segment. |
| `n_injury` | int | Crashes with any injury. |
| `n_severe` | int | **Severe (K+A) crashes - the negative-binomial outcome.** 6,169 segments (8.2%) have ≥1; max 16. Surface streets (state arterials labeled `on_txdot`). |
| `n_fatal` | int | Fatal (K) crashes. |
| `n_ped`, `n_bike` | int | Crashes involving a pedestrian / cyclist. |
| `n_ped_severe`, `n_bike_severe` | int | Severe ped / bike crashes (the policy-relevant vulnerable-user outcome). |

## Web exports

The [web export](../src/export_webmap_data.py) derives location identifiers and the [packer](../src/pack_webmap_data.py) prepares the published files. A mapped intersection takes priority over the initial street assignment. Unmatched crashes have a null location identifier. They still count toward eligible area totals.

| Field | Meaning |
| --- | --- |
| `seg_id` | Published block, intersection or freeway section identifier within the edition |
| `district`, `sn` | Council district and Super Neighborhood. The crash point and street midpoint can fall in different areas. |
| `on_hin` | High Injury Network flag. A street qualifies when at least half its length is within 50 feet of a 2022 HIN line. |
| `on_txdot` | State highway ownership indicator. Street matching uses proximity, bearing and reviewed exceptions. |
| `length_ft`, `mid_ft`, `trim_a`, `trim_b` | Full street length, length outside crossings and endpoint trims in feet |
| `inc_tier` | Median household income band at the crash point. Cutoffs are $50,000, $100,000 and $150,000. Missing values indicate no assignment. |
| `road_type` | 0 surface street, 1 freeway, 2 toll road, 3 frontage road |

Each decoded crash row has 25 fields in this order.

```text
lat, lon, sev, fatal, ped, bike, year, date, hour, yll,
district, inc_tier, on_hin, on_txdot, seg_id, sn,
n_k, n_a, n_b, n_c, n_noinj, light, factors, ksi_people, road_type
```

The five injury counts come from the crash record. The people measure uses individual casualties for the selected modes and demographics. See the [verification guide](../tests/DASHBOARD.md) for the counting rules and checks.

### Crash costs

The dashboard uses per-person costs from FHWA, *Updated Crash Costs for Highway Safety Analysis* (FHWA-SA-25-021, October 2025), in 2024 dollars. A qualifying crash contributes everyone with a known injury category.

| KABCO injury | Economic | Comprehensive |
|---|---|---|
| K (killed) | $1,606,644 | $11,258,495 |
| A (serious) | $172,179 | $1,089,524 |
| B (minor) | $44,490 | $224,597 |
| C (possible) | $25,933 | $111,281 |
| O (no injury) | $6,269 | $10,196 |

Comprehensive costs include the value of lost quality and length of life. These amounts overlap with the years of life lost measure and should not be added to it.

## Intersection context (tier 1 - computed from the street graph)

| Variable | Type | Description |
|---|---|---|
| `deg_u`, `deg_v` | int | Number of street legs meeting at each endpoint. 1 = dead end, 2 = pseudo-node, 3 = T-intersection, 4 = crossroads, 5+ = complex junction. |
| `signal_u`, `signal_v` | bool | Traffic signal at that endpoint (OSM `highway=traffic_signals` node). |
| `n_signals` | int (0–2) | How many of the segment's two ends are signalized. |

## Divided-road merge variables

| Variable | Type | Description |
|---|---|---|
| `dual_carriageway` | bool | Segment was part of a confirmed divided-road pair (either side). |
| `merged_dual` | bool | This segment is the **representative centerline of a divided road** - its opposite half was merged into it. Geometry is the longer half's line (offset from the true median by up to ~75 ft; analysis-irrelevant, crash assignment uses both layers). |
| `n_twins_merged` | int | How many opposite-half segments were merged into this one. |
| `twin_seg_ids` | text | `seg_id`s of the merged-away halves, pipe-separated. |
| `lanes_rep_half`, `lanes_twin_half` | float | Audit columns: lanes of this half and of the merged half(s) before summing into `lanes`. |
| `rep_seg_id` | text | **(`merged_away` layer only.)** The `seg_id` of the representative segment that replaced this half. |

Merge method (see `reports/dual_merge_report.md`): twins = same-named, antiparallel, one-way segments within 150 ft; corridors are connected components of the twin relation, 2-colored into sides; the longer side is kept. 17,043 halves (1,255 mi) merged into 16,138 representatives; zero coloring conflicts.

## Known limitations (read before analyzing)

1. **Missing ≠ absent.** Every tier-2 OSM feature gap means "nobody tagged it," not "it isn't there." Coverage percentages above tell you how much to trust each column.
2. **Merged divided-road geometry is one half's line**, not the true median axis - fine for analysis and mapping, but don't measure median widths from it.
3. **Sliver cleanup applied** (p5 length now 134 ft). 292 named short segments without a same-named neighbor were conservatively kept; `*_link` turn lanes live in `removed_slivers`, not the network.
4. **`maxspeed` is posted speed**, not the operating speed that mediates crash severity in the causal model.
5. **Operating speed is sparse** (`op_speed_85_mph`, ~3.1% coverage) - the design→severity mediator is measured at only a handful of count stations, so any analysis using it leans on those few segments. ADT, demographics, and crash counts are all now conflated in (see sections above); land use is deferred at city scale.
