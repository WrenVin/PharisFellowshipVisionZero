# Houston dashboard verification

## October 2026 edition

The source includes October 1. The public dashboard covers complete calendar months through September 30. The raw files are unchanged. A record from a partial month used to contribute to totals even though it was outside the displayed dates. This affected two serious injuries on surface streets.

| Selection | Killed | Seriously injured | Combined |
| --- | ---: | ---: | ---: |
| Surface streets | 1,822 | 9,866 | 11,688 |
| Including frontage roads and freeways | 2,947 | 15,103 | 18,050 |
| Westheimer Road, surface streets | 106 | 367 | 473 |
| Walking, daylight, 2025, surface streets | 14 | 74 | 88 |

The Westheimer profile includes 346 people at intersections and 127 between intersections. Each crossing counts once for each named street that meets there. Adding street rankings double-counts shared crossings. Use the dashboard total or sum the downloaded **total** column. Rankings use the filtered street mileage and require mapped locations. For geographic filters the crash point must be inside the area. A ranked segment must also have an eligible midpoint. The point map and overall totals include unassigned crashes.

## Interpretation

* The people measure counts matching deaths and serious injuries individually. The crashes measure counts each matching crash once. Walking and cycling involvement can overlap in the crash breakdown. Trends leaves each filter's own distribution visible for comparison. The report and downloads use the full selection.
* Age and sex are available for killed and seriously injured people. One person must meet the combined demographic and travel criteria. Estimated costs use the KABCO person counts for everyone in qualifying crashes. Select **All crashes** for the broader economic estimate. Years lost are stored per crash. Only crashes with a matching death contribute, and other deaths in the same record can add years.
* CSV rows and GeoJSON features cover each matched location once. A null geometry represents unmatched records. **crashes** counts distinct matching records. **serious_or_fatal_crashes** counts matching crashes with any fatality or serious injury. **killed** and **seriously_injured** count people matching the person filters. **total** follows **measure**. GeoJSON uses the published longitude and latitude geometries. The view link reproduces the selection against the currently published data. Keep the downloaded file to preserve its values.
* Source completeness, crash assignment, geocoding, KABCO inputs, population estimates and the attribution of responsibility are outside these software checks.

## Repeatable checks

Run from the repository root with Python 3.12 and Node 22.

```sh
python tests/validate_exports.py
python tests/verify_dashboard_math.py
node tests/dashboard.test.cjs
node tests/publish.test.cjs
```

The Python checks validate the published files, local documentation links, README dates and totals for surface streets and all roads. The Node suite exercises production functions, fixtures with known answers, the published packed data and edition-specific reference totals. For fixture-only work without the large data files, pass `--fixtures-only`. When manually updating the data, verify coverage and add independently reconciled totals for the next edition.

The **browser** job in GitHub Actions uses Google Chrome. The **firefox** and **webkit** jobs repeat the critical path in the corresponding Playwright engines on Linux. These checks cover map profiles, filtered totals, keyboards, download reconciliation, rankings, old links, language switching, mobile menus, missing files, layout and accessibility. To run them after installing the common dependencies, use `npx --no-install playwright-core install --with-deps firefox webkit`, then `node tests/browser.cjs firefox` and `node tests/browser.cjs webkit`. To repeat it locally with Chrome installed, run the dependency installation command from `.github/workflows/validate.yml` followed by `node tests/browser.cjs`. The test serves repository files through request interception and excludes public tiles, analytics and network variability. It checks mobile, tablet and desktop widths, keyboard behavior, filters, exported files, shared rankings, recovery from a missing required file and automated WCAG rules. It logs time to an enabled download control with a 30-second regression limit. This is a smoke test. It cannot establish field performance, WCAG conformance or behavior on physical touch devices.

## Release checks

GitHub Pages builds from the docs directory on main. Push a reviewed release candidate to `dashboard-verified`, retain its full commit SHA and wait for the validation workflow. Use the trusted copy of the release command on main with Node 22 and an authenticated GitHub CLI.

```sh
node scripts/publish-dashboard.cjs "$SHA"
node scripts/publish-dashboard.cjs "$SHA" --publish
```

The first command only checks readiness. The second repeats those checks and fast-forwards main to the same SHA. A different branch head, missing checks, skipped or failed jobs, and divergent history block release. Inspect the Pages deployment for that SHA before announcing the update. Run `node tests/publish.test.cjs` for offline rejection and dry-run tests.

The active GitHub ruleset **Require dashboard checks on main** applies to `refs/heads/main`. It requires successful `validate`, `geography`, `browser`, `firefox`, `webkit` and `visual` checks from GitHub Actions on the proposed commit, including direct updates. The bypass list is empty. The workflow runs on every push and pull request, including documentation changes. Keep the job names in the workflow, publication script and repository rule in sync.

## Physical device verification

These tests require actual devices. Emulated sizes and Linux browser results do not count as device passes. Record the date, release SHA, model, OS, browser version, tester and result for each run.

| Device | Browser | Most recent hands-on result |
| --- | --- | --- |
| iPhone | Safari | Pending |
| Android phone | Chrome | Pending |
| iPad | Safari | Pending |
| Android tablet | Chrome | Pending |

1. Load the default view on cellular and Wi-Fi. Check quick pans, pinch zoom, tap targets, landscape rotation, bottom safe areas and scroll recovery.
2. Search Westheimer with the software keyboard. Verify the suggestions stay reachable, then dismiss the keyboard and select an intersection.
3. Reset all filters. Select walking, daylight and 2025. Check the same 88 people in map, rankings and trends for citywide surface streets. Verify the first filter causes no sudden jump.
4. Share the result, open the link in a fresh tab and change languages. Inspect CSV, GeoJSON and PDF in the device's native file viewer.
5. Check focus order, spoken names and status messages using VoiceOver or TalkBack. Repeat with large system text, reduced motion and split view on tablets.

## Visual regression testing

The visual job renders the reviewed reference and candidate with the same installed Chrome version, local Leaflet assets and current data. It blocks remote fonts, analytics and tiles, disables motion and captures the top viewport at widths 320, 390, 768, 820, 1024 and 1366. The map, filtered trends, rankings, Spanish methods and overview each get six comparisons. It checks rendered pixels independently of the layout overflow and accessibility tests.

For local use, check out the reference SHA from the validation workflow under `visual-reference` at the repository root. Install the visual job dependencies and run `node tests/visual.cjs`. The per-pixel color tolerance is 0.12. A difference above 0.2% of viewport pixels fails the job. Inspect reference, candidate and difference PNGs in the visual-differences artifact within seven days. Small isolated differences may fall under the threshold. Scroll and check interactive states separately.

For an intentional design update, inspect the differences first. After review, pin the visual job's reference to the full SHA of the reviewed candidate and rerun checks. Never automatically regenerate the reference after a failure. For an edition change, review the annual findings and other static content alongside the updated files.

## Performance and privacy

The diagnostic in Data and methods records two numbers in the current page. Readiness spans navigation through restoring the selection and rendering results. The longest observed Event Timing interaction includes processing and presentation delay, subject to browser thresholds and rounding. The fallback approximates click and key response using two animation frames. These are single-load diagnostics. Do not interpret them as sitewide metrics or an INP percentile.

The diagnostic adds no requests, storage, cookies, external libraries, identifiers, coordinates, input text, event target records or URL logs. Existing page visits, feedback and third-party map resources are separate. Do not transmit diagnostics without a separate privacy review of collection, purpose, consent, retention and access. Check a fresh load, then repeat panning, street selection, a filter and a view switch before opening the performance disclosure. Compare runs on the same device and connection.

## Source organization

The HTML defines markup and ordered script references. The dashboard uses browser scripts without a bundler to keep static Pages hosting and the original share links. The scripts share state and function bindings. Load order matters. The fixture suite reads the same source files in the document's order.

* `dashboard-state.js` holds the active view. `dashboard-calculations.js` contains the spatial, person and date predicates and aggregations.
* `dashboard-data.js` loads the edition and builds indexes. `dashboard-map.js` and `traffic-map.js` provide the basemap and canvas renderer.
* `dashboard-location.js` resolves selected places. `dashboard-navigation.js` reads and writes links.
* `dashboard-presentation.js` coordinates the visible state. The panels, trends, rankings and UI files own the individual displays.
* `dashboard-print.js` prepares report input for the PDF renderer. `dashboard-start.js` attaches event handlers and starts data loading last.
