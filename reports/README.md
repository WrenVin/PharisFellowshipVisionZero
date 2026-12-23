# Processing reports

These reports describe individual processing runs. Their dates, geographic scope and counting units can differ from the dashboard. For public totals use the [API](../DASHBOARD_API.md). For the published location results use the [spatial audit](../tests/SPATIAL.md).

| Processing stage | Reports |
| --- | --- |
| OpenStreetMap network | [Feature coverage](feature_coverage.md), [divided roads](dual_merge_report.md), [short segments](sliver_cleanup_report.md) |
| Street attributes | [Speed limits](speed_conflation_report.md), [lanes, width and median](lanes_width_median_report.md), [traffic counts](adt_conflation_report.md), [sidewalks](sidewalk_conflation_report.md) |
| Neighborhood context | [Census block groups](demographics_conflation_report.md) |
| Source crashes | [Record preparation](crash_build_report.md), [nearest street assignment](crash_assignment_report.md), [intersection distances](intersection_distance_check.png) |

The crash reports cover the raw extract, including the partial month. The analysis step credits a crash to a street before the dashboard assigns intersection polygons. A fatal crash can include several deaths.

## Separate analyses

The July 2026 [imagery audit](mapillary_coverage_audit.md) and [spatial baseline](spatial_baseline_report.md) describe the network and inputs available at that time. They are independent of the current dashboard totals.
