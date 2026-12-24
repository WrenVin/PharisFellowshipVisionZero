# Dashboard release checklist

[Annual findings](https://wrenvin.github.io/PharisFellowshipVisionZero/overview.html)
[Live dashboard](https://wrenvin.github.io/PharisFellowshipVisionZero/vision-zero.html)
[Data and methods](https://wrenvin.github.io/PharisFellowshipVisionZero/vision-zero.html#methods)
[Verification](tests/DASHBOARD.md)

[Repository guide](README.md) | [Release process](tests/DASHBOARD.md#release-checks)

## Interface refinements

- [x] Remove decorative slash and centered dot separators from the dashboard and generated reports.
- [x] Use neutral language throughout the dashboard and generated reports.

## 1.1  |  Data quality and documentation

- [x] 01. Check spatial assignments, intersection boundaries and street mileage against published geometry. Publish results, coverage and limitations.
- [x] 02. Publish a dashboard-specific field guide and a downloadable dictionary for CSV and GeoJSON.
- [x] 03. Add edition citations in APA style and BibTeX.
- [x] 04. Publish a release and correction history with a way to report data issues.
- [x] 05. Make methodology topics directly linkable and explain coverage, reporting lag and incomplete periods.
- [ ] 06. Researcher byline deferred. The fellowship and university credits remain in place.
- [x] 07. Add readable links for streets and council districts while preserving legacy URLs.
- [x] 08. Preserve the GitHub Pages address.

## 1.2  |  Comparisons

- [x] 09. Compare year-to-date results through the same complete month in previous years.
- [x] 10. Compare two selected periods with annualized counts and absolute changes.
- [x] 11. Compare locations side by side with shared filters, consistent metrics and shareable links.
- [x] 12. Expand intersection profiles with crash timing, travel modes, contributing factors and history.

## 1.3  |  Study areas

- [x] 13. Draw, edit and clear a custom study area with a keyboard alternative.
- [x] 14. Select a street corridor between two intersections.
- [x] 15. Carry study areas into shared links, reports and filtered exports.
- [x] 16. Compare conditions before and after a project, disclose exposure and causal limitations.

## 1.4  |  Publishing and access

- [x] 17. Download publication-ready SVG and PNG charts with sources and filters.
- [x] 18. Export high-resolution maps with a legend, attribution and scale.
- [x] 19. Offer responsive, embeddable maps with stable links.
- [x] 20. Generate council district fact sheets.
- [x] 21. Generate neighborhood safety profiles.
- [x] 22. Publish a documented, versioned public data API.
- [x] 23. Add Spanish navigation, labels, explanations and accessible controls.
- [x] 24. Organize a public landing page for the dashboard, annual findings and data resources.

## Engineering and verification

- [x] 25. Require six passing GitHub Actions checks before updating main. The active [repository rule](https://github.com/WrenVin/PharisFellowshipVisionZero/rules/30366149) has no bypass entries.
  - [x] Validate each candidate on dashboard-verified and promote only the tested commit. See [release checks](tests/DASHBOARD.md#release-checks).
- [x] 26. Extend browser tests to Firefox and WebKit and document physical phone and tablet testing separately.
- [x] 27. Add repeatable visual regression checks across supported sizes.
- [x] 28. Add in-browser load and responsiveness measurements without sending telemetry.
- [x] 29. Separate calculation, data, navigation and presentation code into maintainable modules.
- [x] 30. Move crash data decoding to a Web Worker and retain a fallback.
- [x] 31. Reduce the initial download and load geographic layers progressively.

## Maintenance

- [x] 32. Remove left selection stripes in Trends, breakdown charts and Rankings.
- [x] 33. Organize the citywide repository and verify documentation links and edition totals in CI.
- [x] 34. Reconcile the location audit with individual records and test both coverage tables.
- [x] 36. Redesign the individual street profile that opens when a street is selected. Show where crashes concentrate along that street, distinguish intersections from blocks and connect each ranked location to the map. Preserve the selected section and shared filters. Check that the profile, rankings, reports and exports agree.

## Planned improvements

- [ ] 35. Redesign the Whole streets map so high-count corridors stand out. The current 15+ category groups much of downtown in one color. Compare thresholds based on the distribution of whole-street totals with a separate per-mile view. Keep the legend clear, show the exact counts on selection and check the result across zoom levels and filter combinations.
- [ ] 37. Add a distance filter around schools or parks. Update counts, maps, rankings and trends together. Count a crash once when multiple areas overlap.
- [ ] 38. Let visitors search for or select one school or park, choose a distance and inspect nearby streets, intersections and High Injury Network segments. Explain how distance is measured.
- [ ] 39. Generate a school or park PDF for Safe Routes planning with the place name, distance, map, years, walking and cycling outcomes, and nearby High Injury Network streets.
- [ ] 40. Verify the official names and boundaries of six districts currently excluded from the management district filter. Check HCID #8, #10-A, #12, #16, #24 and Harris County PID #2 before adding them.

## Conditional scope

School district coverage depends on a decision about districts that cross Houston’s city limits. A statewide dashboard by Texas House district is a separate project idea. Neither is scheduled for the Houston dashboard.
