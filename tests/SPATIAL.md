# Houston crash location audit

[Dashboard](https://wrenvin.github.io/PharisFellowshipVisionZero/vision-zero.html#methods)
[Audit code](spatial_audit.py)
[First audit run](https://github.com/WrenVin/PharisFellowshipVisionZero/actions/runs/51258077562)

The October 31, 2026 edition covers January 1, 2016 through September 30, 2026. The check uses the same packed public geometry and crash records available to dashboard users. It independently measures location distances, intersections and line lengths in Texas South Central State Plane survey feet (EPSG 2278). It does not change the source records.

## Coverage

| Road type | Crashes | Unassigned crashes | People killed or seriously injured | Unassigned people |
|---|---:|---:|---:|---:|
| Surface streets | 432,860 | 8,207 | 11,688 | 241 |
| Frontage roads | 73,647 | 4,861 | 1,891 | 129 |
| Freeways | 165,424 | 2,828 | 4,007 | 57 |
| Toll roads | 22,862 | 2,443 | 464 | 50 |
| All | 694,793 | 18,339 | 18,050 | 477 |

**December 23, 2026 correction.** One matched freeway crash has one more serious injury in the crash summary than in its individual records. The table now counts the same person records used by the dashboard. This changes the freeway row from 4,008 to 4,007 and its matched count from 3,951 to 3,950. The all-roads total remains 18,050. The published files do not resolve the source discrepancy. Cost estimates continue to use the crash-level injury fields.

All nonempty location identifiers resolve to a unique feature among 106,990 published locations. A missing identifier means that the collision still contributes to overall totals, point maps and unassigned export records. It cannot be credited to a named road. Ownership filters exclude these records because a missing road match cannot establish city ownership.

## Boundary checks

- Of 325,824 crashes assigned to an intersection, 734 points lie outside their published polygon. One was more than five feet outside, with no recorded death or serious injury. No unassigned or block-assigned street or frontage crash was more than five feet inside a published intersection.
- Coordinate rounding is approximately three feet per grid step. Five feet is a diagnostic tolerance for rounding both geometries. Twelve of 34,141 published intersection polygons were geometrically invalid. The audit repaired them in memory for measurements only. The exported shapes retain the source coordinates. GIS users should validate shapes before spatial joins.
- There were 49,792 crash records with differing point and location council district labels (1,196 people killed or seriously injured), 74,636 with different super neighborhood labels (1,838 people), and 11,336 with differing state-road flags (250 people). This includes missing labels. Area totals follow the point. A location must also qualify for a ranking. This matters particularly on boundary streets.

## Distances and mileage

| Assigned line type | Median distance in feet | 95th percentile | Beyond nominal radius plus 5 feet |
|---|---:|---:|---:|
| Surface blocks | 10.5 | 107.2 | 572 |
| Frontage blocks | 107.9 | 170.0 | 63 |
| Freeways | 31.6 | 110.0 | 581 |
| Toll roads | 18.3 | 136.5 | 36 |

Screening radii are 200 feet for streets and 250 feet for freeway and toll lines. The public line can represent a divided road. Freeway matching can use highway, direction and milepost information. A distance flag alone does not establish an error. Of the unmatched crashes, 132 surface and 11 frontage points were within 195 feet of a published line of their type. Review these cases against original geometry and police records before making any reassignment.

Published block lengths sum to 6,785.15 miles, including 364.18 frontage miles. Measuring the displayed lines gives 6,771.06 miles. The published lengths outside and inside crossings reconcile to within 71 feet across all blocks. Published freeways and ramps total 786.22 miles versus 785.41 measured. Distances use the displayed geometry, which can be simplified or rounded. The check cannot verify the original police coordinates, completeness of reporting or which approach caused a collision.

## Repeat the check

Use the Python dependencies pinned in the geography job in [validate.yml](../.github/workflows/validate.yml), then run `python tests/spatial_audit.py`. The workflow checks ID integrity, road types, length reconciliation and published coverage. The distance diagnostics are for review. Reconcile new editions before changing the reference totals.
