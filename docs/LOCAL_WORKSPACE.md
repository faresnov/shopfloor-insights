# Local engineering workspace (development source)

These enhancements are available from the repository source after building the browser application; they are not features of the existing published v1.3.1 downloads until a future release.

## Guided import and connector profiles

1. Run `node scripts/build-browser.mjs` in the repository root, then open `dist/shopfloor-insights.html` in a current browser.
2. Expand **Map columns**, choose `examples/alternate-headers.csv`, and review the seven suggested assignments. If a header is ambiguous or missing, select the correct source column yourself.
3. Optionally load `examples/connectors/synthetic-test-station.json` as a reusable connector. The browser also accepts `examples/alternate-mapping.json`, the plain field-to-header mapping understood by the Python CLI.
4. Choose **Validate mapping**. Review valid, invalid and duplicate counts before selecting **Import validated rows**. Changing an assignment, worksheet or Excel serial-date assumption invalidates the preflight. The existing view stays unchanged until import.
5. Save a mapping JSON for subsequent exports. Header names must match exactly after parsing; if a supplier renames a field, remap and validate rather than silently guessing. No header or value is uploaded. Excel cached values and timestamp requirements are unchanged.

## Build and share a connector

A connector is a declarative, versioned JSON profile, not an executable plugin. The supported contract is:

```json
{
  "schema": 1,
  "kind": "shopfloor-connector",
  "name": "My fictional export",
  "mapping": {
    "attempt_id": "Event", "timestamp": "Recorded",
    "line": "Station", "variant": "Sku",
    "unit_id": "Serial", "outcome": "Result", "fault": "Fault, if any"
  }
}
```

Use all seven distinct source fields. The only supported keys are schema, kind, name and mapping; no scripts, transformations, network endpoints or credentials are accepted. The mapping only identifies columns; it does not normalize outcome codes, fabricate timestamps, convert units, discover live machine sources or imply data correctness. Export the plain mapping from the browser for use with `python shopfloor.py inspect ... --mapping mapping.json` and `python shopfloor.py analyze ... --mapping mapping.json`. The named wrapper is browser-only.

To contribute a new connector, submit a profile, independently created synthetic CSV fixture, expected row counts and a mapping test in a pull request. Never send real employer export schemas or test records without permission. Do not include personal or business-sensitive identifiers in public profile names.

## Configure the overview

Expand **Customize overview KPIs**. Choose a production, quality or all-KPI view, or select individual KPIs in Custom selection. Changes are limited to this tab and only control presentation. Exports and engineering calculations are unchanged.

## Investigate a signal

Load **Assembly quality drift** from the fictional case studies. In Historical analytics, use daily first-pass failure and five baseline periods. Two high signals are expected (January 7 and 8 in the fictional data). In **Investigate an observed period**, choose one signal; its observed rate, denominator, fixed baseline and variable limits are shown alongside line, variant and fault breakdowns. These attempt-based breakdowns are contextual evidence, not a causal finding or new statistical calculation. Archived aggregate captures show only the original counts and limits, never a breakdown from an unrelated current import.

## Generate repeatable reports

Select **Shift handover**, **Quality investigation**, or **Equipment review** in the report builder. Presets choose sections but never invent data; readiness validation still applies. Adjust any checkbox to switch back to a custom report. **Generate & download HTML** creates a fresh aggregate snapshot locally in one action. Review labels and notes before distributing it. Automatic background email, scheduling, and upload are intentionally out of scope.

All metrics are still scoped to their original observation windows. SPC and OEE remain independently supplied inputs, and the app is not a product acceptance or safety validation system.
