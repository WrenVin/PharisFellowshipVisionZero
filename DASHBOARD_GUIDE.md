# Houston Traffic Crash Dashboard field guide

[Open dashboard](https://wrenvin.github.io/PharisFellowshipVisionZero/vision-zero.html)
[Download the CSV field dictionary](https://wrenvin.github.io/PharisFellowshipVisionZero/dashboard-fields.csv)
[Read the location audit](tests/SPATIAL.md)

## Link to a place

[Westheimer Road](https://wrenvin.github.io/PharisFellowshipVisionZero/vision-zero.html?street=Westheimer+Road) and [Council District C](https://wrenvin.github.io/PharisFellowshipVisionZero/vision-zero.html?council-district=C) open directly. Select a street within a district to see only the part in that district. Share keeps the filters and active view.

Old links with encoded spaces or the district parameter still work. Street names ignore capitalization. A hyphen can stand for a space if the name is unambiguous. Exact names take priority.

## Reproduce a published figure

1. Choose the date range, geography, road coverage, measure and any additional filters.
2. Select **Download** and choose CSV for a spreadsheet or GeoJSON for a map. On small screens, open the dashboard menu first.
3. Sum **total** across all rows, including any unassigned records. This gives the headline count even when the ranking table has many pages.
4. Save the file with the results. Its **view** link opens your filters against the currently published data. A later edition may revise counts.

## What a row represents

Each matched location with a positive count has one row or feature. A street profile includes its blocks and intersections, including all approaches at a shared crossing. A crossing counts toward each street that meets there, so adding street rankings can count the same people twice. A single download includes each matching crossing once.

For example, in the October 2026 edition, Westheimer Road has 127 people killed or seriously injured between intersections and 346 at intersections. The full-street result is 473. Selecting one block instead gives just that block.

Unmatched crashes share an unassigned row with an empty identifier and no geometry. A GIS tool that silently drops null geometries may show a smaller total. The location audit gives the difference by road type.

## How fields relate

| Field | Interpretation |
| --- | --- |
| segment_id, location, type | Identify the feature by ID within an edition. Labels can repeat. A freeway feature can represent a ramp or a toll section. |
| measure, total | For people, total equals killed plus seriously_injured. For crashes, total equals crashes. |
| crashes | Count each eligible collision once, including collisions with more than one casualty. |
| killed, seriously_injured | Count people matching the selected travel and demographic criteria. |
| serious_or_fatal_crashes | Matching crashes in which anyone was killed or seriously injured. |
| through, edition | The end of complete-month coverage and the date of compilation. Neither is the selected date range. |
| source, view | The underlying record source and a link to the selected view. |

CSV repeats the final four metadata fields on each row. GeoJSON stores them once on the FeatureCollection. Location fields are under each feature’s properties. Shapes use WGS 84 longitude followed by latitude. Blocks and freeway sections have line geometry, intersections have polygons and unassigned records have null geometry. Validate published geometries before performing spatial joins.

## Interpretation limits

The people measure follows individuals. A crash killing two people counts twice. The crash measure follows collisions. A collision involving a cyclist and a pedestrian can contribute to both travel categories but only once to the total.

An area total follows crash points. A street ranking also requires an eligible mapped location. A crash near a boundary can count toward the area even when the road midpoint lies outside. Selecting an owner excludes unmatched records.

Counts per mile divide by eligible road length. To estimate risk per trip, additional information on the number of travelers would be needed. Police reports may omit unreported collisions or include location errors. These figures do not establish fault.
