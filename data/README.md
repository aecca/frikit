# Country data

The legal values behind frikit's country tools: public holidays, VAT rates, income tax tables, payroll and labor rules, credit card minimum payments, SUNAT's due dates and the file limits of online procedures. Every value links to its official source and says when someone last checked it there.

## Where to get it

- **In this repository:** `data/<country>/<topic>.json`. The country is its ISO 3166-1 code in lowercase.
- **On the web:** `https://frikit.app/data/<country>/<topic>.json`. [`/data/index.json`](https://frikit.app/data/index.json) lists every file, relative to itself. Any site can fetch them, and they are cached for an hour.

| File | What it holds | Countries |
| --- | --- | --- |
| `holidays.json` | National holidays, as rules | ar, br, cl, co, ec, mx, pe, uy |
| `vat.json` | Standard VAT rate | ar, bo, cl, co, cr, do, ec, es, gt, hn, mx, ni, pa, pe, pt, py, sv, uy, ve |
| `income-tax.json` | Withholding tables and tax units | ar, br, cl, co, ec, mx, pe, uy |
| `labor.json` | Minimum wage, contributions and benefits | ar, br, cl, co, ec, mx, pe, uy |
| `credit-cards.json` | Minimum payment rules | gb, mx, pe, us |
| `tax-calendar.json` | Monthly due dates by the last digit of the RUC | pe |
| `procedures.json` | File formats and size limits of online procedures | ar, br, cl, co, mx, pe, us |

## Values

Every field holds a list of entries, oldest first:

```json
{ "value": 1130, "from": "2025-01-01", "source": "https://busquedas.elperuano.pe/dispositivo/NL/2357884-10", "checked": "2026-12-08", "note": "DS 006-2024-TR." }
```

| Field | Meaning |
| --- | --- |
| `value` | The value. Percentages are written as percent (`18` is 18%) and amounts in the local currency; the note says when a unit differs. |
| `source` | One link, or a list of links, to the law, decree or official page that sets it. Always `https`. |
| `checked` | The day the value was confirmed in that source. `null` means no official source could be read; frikit uses the value anyway. |
| `from`, `until` | First and last day it applies. Both optional. |
| `year` | The only year it applies to, instead of `from` and `until`. |
| `note` | Articles, units and exceptions. |

frikit uses the last entry that starts on or before the day it needs (`from`, or 1 January of `year`), and the first entry for earlier days.

## Holidays

A holiday file has these parts:

- `calendar`: `firstYear` and `lastYear`, the years whose holidays were checked against official sources. Other years follow the same rules but nobody checked them.
- `holidays`: one rule per holiday, with its `name` in `es`, `pt` and `en`.
- `optional`: the same kind of rules, for days off that are not national holidays, like Brazil's pontos facultativos.
- `moved`: one-off moves decreed by a government, like `{ "date": "2025-10-12", "to": "2025-10-10" }`.

A rule finds its day with exactly one of these:

| Field | Day |
| --- | --- |
| `date` | `"MM-DD"` every year, or `"YYYY-MM-DD"` once |
| `easter` | Days from Easter Sunday: `-2` is Good Friday |
| `nthWeekday` | Like `{ "nth": 3, "weekday": "monday", "month": 11 }` |
| `juneSolstice` | The day of the June solstice at `utcOffset` hours from UTC |

Then, optionally:

| Field | Effect |
| --- | --- |
| `onlyOn` | A holiday only when that day falls on one of these weekdays |
| `every` | Only every so many years, counted from the year of `from` |
| `move` | Days to shift it by the weekday it falls on, like `{ "tuesday": -1, "saturday": 2 }` |
| `keepIfTaken` | With `move`: stay put when the new day is already a holiday listed above it |

`from`, `until` and `year` on a rule's entry are compared with its day before any move.

## Corrections

[CONTRIBUTING.md](../CONTRIBUTING.md#country-data) explains how to fix a value. `app/lib/country-data.ts` reads and checks every file, so a wrong field name, an `http` link or an impossible date fails the tests and the build.

## License

[AGPL-3.0-only](../LICENSE), like the rest of the repository.
