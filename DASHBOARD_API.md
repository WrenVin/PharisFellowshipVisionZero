# Houston Traffic Crash Dashboard public API

[Version 1 catalog](https://wrenvin.github.io/PharisFellowshipVisionZero/api/v1/index.json)

The API serves public aggregate counts as static JSON over HTTPS. Read the catalog with a GET request and follow its dataset links. No key, sign-in or pagination is needed. These files describe the published edition. Dashboard filters do not change an API response.

## Datasets

| Resource | Each row represents |
| --- | --- |
| [Annual](https://wrenvin.github.io/PharisFellowshipVisionZero/api/v1/annual.json) | One calendar year, limited to published months |
| [Council districts](https://wrenvin.github.io/PharisFellowshipVisionZero/api/v1/districts.json) | One council district across the edition |
| [Super Neighborhoods](https://wrenvin.github.io/PharisFellowshipVisionZero/api/v1/neighborhoods.json) | One Super Neighborhood across the edition |

All three group the same set of police-reported crashes within Houston on surface streets. Frontage roads, freeways and toll roads are excluded. Each dataset includes all travel modes. Geography follows the crash point. A null geographic ID means the crash lacks an assignment in that boundary layer. Totals include these records even when the road match is missing. A zero counts as an observed value. An absent year is outside coverage.

## Example

```js
const catalog = 'https://wrenvin.github.io/PharisFellowshipVisionZero/api/v1/index.json';
async function read(url) {
  const response = await fetch(url);
  if (!response.ok) throw new Error(String(response.status));
  return response.json();
}
const { datasets, edition } = await read(catalog);
const districts = await read(new URL(datasets.districts, catalog));
if (districts.edition !== edition) throw new Error('Edition changed during download');
const district = districts.rows.find(row => row.id === 'C');
console.log(district.killed, district.seriously_injured, district.ksi);
```

## Contract

| Field | Meaning |
| --- | --- |
| version | Integer major version. Clients should tolerate additional fields within a version. |
| edition | Date the source files were compiled, in YYYY-MM-DD format |
| from, through | Inclusive coverage dates. The final year may cover fewer than 12 months. |
| id | String year, district letter, or numeric neighborhood identifier encoded as a string. Unassigned geography has a null ID. |
| crashes | Distinct reported crashes, including crashes without a fatal or serious injury |
| killed, seriously_injured | Numbers of people in each outcome group |
| ksi | Sum of killed and seriously_injured |
| view | Link to the dashboard for this row, or null when the geography is unassigned |

Sum rows within one dataset to recover the city total. Adding geographic datasets together counts the same records twice. Counts do not adjust for exposure. Compare equal months across years in [Trends](https://wrenvin.github.io/PharisFellowshipVisionZero/vision-zero.html#trends).

The data source is the Texas Department of Transportation Crash Records Information System. Editions are updated manually. Archive the response with its edition for reproducibility. The validation suite compares every row with the published crash file and checks that all three sets reconcile.

[Counting methods](https://wrenvin.github.io/PharisFellowshipVisionZero/vision-zero.html#methods) and [spatial audit](tests/SPATIAL.md)
