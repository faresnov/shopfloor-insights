import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

from shopfloor_insights.cli import FIELDS, inspect_csv, read_records

ROOT = Path(__file__).resolve().parents[1]
ALTERNATE = ROOT / "examples/alternate-headers.csv"
MAPPING = ROOT / "examples/alternate-mapping.json"


class TestCSVPreflight(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.cwd = Path(self.tmp.name)
        self.csv = self.cwd / "input.csv"
        self.draft = self.cwd / "mapping.json"

    def run_cli(self, *args):
        return subprocess.run([sys.executable, "-m", "shopfloor_insights", *map(str, args)],
                              cwd=ROOT, capture_output=True, text=True, timeout=10)

    def test_alternate_header_draft_is_valid_and_matches_fixture(self):
        expected = json.loads(MAPPING.read_text(encoding="utf-8"))
        run = self.run_cli("inspect", ALTERNATE, "--mapping-output", self.draft)
        self.assertEqual(run.returncode, 0, run.stderr)
        result = json.loads(run.stdout)
        self.assertFalse(result["canonical_input"])
        self.assertEqual(result["suggested_mapping"], expected)
        self.assertEqual(result["missing_fields"], [])
        self.assertEqual(result["ambiguous_fields"], {})
        generated = json.loads(self.draft.read_text(encoding="utf-8"))
        self.assertEqual(generated, expected)
        self.assertEqual(read_records(ALTERNATE, generated), read_records(ALTERNATE, expected))
        verified = self.run_cli("inspect", ALTERNATE, "--mapping", self.draft)
        self.assertEqual(verified.returncode, 0, verified.stderr)
        self.assertEqual(json.loads(verified.stdout)["validated_mapping"], expected)

    def test_canonical_header_bom_whitespace_and_extra_column(self):
        self.csv.write_text(" ,".join(FIELDS) + ",Notes\n", encoding="utf-8-sig")
        result = inspect_csv(self.csv)
        self.assertTrue(result["canonical_input"])
        self.assertEqual(result["suggested_mapping"], dict(zip(FIELDS, FIELDS)))

    def test_ambiguity_and_missing_field_are_never_silently_mapped(self):
        self.csv.write_text("Event,Recorded,Station,Production Line,Sku,Serial,Result,Notes\n", encoding="utf-8")
        result = inspect_csv(self.csv)
        self.assertEqual(result["ambiguous_fields"], {"line": ["Station", "Production Line"]})
        self.assertEqual(result["missing_fields"], ["fault"])
        self.assertIsNone(result["suggested_mapping"]["line"])
        self.assertIsNone(result["suggested_mapping"]["fault"])
        self.draft.write_text(json.dumps(result["suggested_mapping"]), encoding="utf-8")
        run = self.run_cli("inspect", self.csv, "--mapping", self.draft)
        self.assertEqual(run.returncode, 2)
        self.assertIn("Assign a column for:", run.stderr)

    def test_header_only_not_data_validation(self):
        self.csv.write_text(",".join(FIELDS) + '\n"unterminated', encoding="utf-8")
        self.assertTrue(inspect_csv(self.csv)["canonical_input"])
        run = self.run_cli("analyze", self.csv)
        self.assertEqual(run.returncode, 2)

    def test_bad_headers_rejected_without_output(self):
        for text, message in [("", "no header row"), ("line, line\n", "Duplicate column names"),
                              ("line,,outcome\n", "empty column name"), ('"unclosed', "unexpected end of data")]:
            with self.subTest(text=text):
                self.csv.write_text(text, encoding="utf-8")
                run = self.run_cli("inspect", self.csv, "--mapping-output", self.draft)
                self.assertEqual(run.returncode, 2)
                self.assertIn(message.lower(), run.stderr.lower())
                self.assertFalse(self.draft.exists())

    def test_mapping_draft_never_overwrites_and_checks_schema_drift(self):
        self.draft.write_text("keep me", encoding="utf-8")
        run = self.run_cli("inspect", ALTERNATE, "--mapping-output", self.draft)
        self.assertEqual(run.returncode, 2)
        self.assertEqual(self.draft.read_text(encoding="utf-8"), "keep me")
        current = json.loads(MAPPING.read_text(encoding="utf-8"))
        self.draft.write_text(json.dumps(current), encoding="utf-8")
        self.csv.write_text("Result,Station,Serial,Event,Recorded,Sku,Changed Fault\n", encoding="utf-8")
        run = self.run_cli("inspect", self.csv, "--mapping", self.draft)
        self.assertEqual(run.returncode, 2)
        self.assertIn("CSV column not found: Fault, if any", run.stderr)


if __name__ == "__main__":
    unittest.main()
