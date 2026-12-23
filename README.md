# Houston Traffic Crash Dashboard

Explore police-reported crashes in Houston by street, intersection, neighborhood or council district. The map, rankings and trends share the same filters. A link preserves the selection, and the dashboard can export the results as CSV, GeoJSON or a PDF report.

**[Open the dashboard](https://wrenvin.github.io/PharisFellowshipVisionZero/vision-zero.html)**  
[Español](https://wrenvin.github.io/PharisFellowshipVisionZero/vision-zero.html?lang=es) | [Annual findings](https://wrenvin.github.io/PharisFellowshipVisionZero/overview.html) | [Data and methods](https://wrenvin.github.io/PharisFellowshipVisionZero/vision-zero.html#methods)

Independent research through the Pharis Fellowship at the University of Houston. The dashboard uses Texas Department of Transportation Crash Records Information System (CRIS) records within Houston’s full-purpose city limits.

## Reading the results

The October 31, 2026 edition covers January 2016 through September 2026. The default view covers surface streets. Road coverage controls add frontage roads, freeways or toll roads. The final year includes nine months, so use the same months when comparing years.

| Coverage | Reported crashes | People killed | People seriously injured |
| --- | ---: | ---: | ---: |
| Surface streets | 432,860 | 1,822 | 9,866 |
| All road types | 694,793 | 2,947 | 15,103 |

A crash can injure several people. Street rankings include intersections shared with other streets, so adding the rows can count someone twice. Use the filtered total for the area. Counts alone cannot establish risk per trip or responsibility for a crash.

## Find a resource

| Goal | Resource |
| --- | --- |
| Reproduce a result or interpret a download | [Field guide](DASHBOARD_GUIDE.md) and [column definitions](docs/dashboard-fields.csv) |
| Retrieve annual, council district or neighborhood totals | [Public API](DASHBOARD_API.md) and [version 1 catalog](https://wrenvin.github.io/PharisFellowshipVisionZero/api/v1/index.json) |
| Check how records match streets and intersections | [Location audit](tests/SPATIAL.md) |
| Work with the street network | [Segment codebook](data/CODEBOOK.md) and [data inventory](data/README.md) |
| Trace the manual build | [Processing steps](src/README.md) and [processing reports](reports/README.md) |
| Verify or publish a change | [Test and release guide](tests/DASHBOARD.md) and [workflow runs](https://github.com/WrenVin/PharisFellowshipVisionZero/actions/workflows/validate.yml) |

## Run locally

From the repository root, serve the published files with Python 3. No data processing, package installation or build step is needed to preview the site.

```sh
python3 -m http.server 8000 --bind 127.0.0.1 --directory docs
```

Open [the local dashboard](http://127.0.0.1:8000/vision-zero.html). An internet connection is needed for Leaflet and the basemap. The [site directory](docs/) contains the pages, JavaScript modules, styles, geographic layers and published data. GitHub Pages serves this directory from `main`.

Run the core checks with Python 3.12 and Node.js 22.

```sh
python3 tests/validate_exports.py
python3 tests/verify_dashboard_math.py
node tests/dashboard.test.cjs
node tests/publish.test.cjs
```

## Report a discrepancy

[Open an issue](https://github.com/WrenVin/PharisFellowshipVisionZero/issues/new) with the shared dashboard link, edition, expected result and observed result. Shared links can include drawn coordinates. Omit private locations and personal information.
