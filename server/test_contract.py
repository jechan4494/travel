"""Source contract checks only. These do not execute PostgreSQL or FastAPI."""
import ast
from pathlib import Path
import re
from unittest import TestCase

ROOT = Path(__file__).resolve().parents[1]


class Contract(TestCase):
    def test_command_names(self):
        module = ast.parse((ROOT / "server/main.py").read_text(encoding="utf8"))
        command = next(n for n in module.body if isinstance(n, ast.ClassDef) and n.name == "Command")
        field = next(n for n in command.body if isinstance(n, ast.AnnAssign) and n.target.id == "operation")
        server = {node.value for node in ast.walk(field.annotation) if isinstance(node, ast.Constant)}
        types = (ROOT / "src/types/adventure.ts").read_text(encoding="utf8")
        mobile = set(re.findall("'([a-z_]+)'", types.split("type Operation =")[1].split(";")[0]))
        # The newest migration that (re)defines trip_action is the one the database runs.
        sql = next(path.read_text(encoding="utf8") for path in
                   sorted((ROOT / "supabase/migrations").glob("*.sql"), reverse=True)
                   if "function public.trip_action(" in path.read_text(encoding="utf8"))
        branches = re.findall(r"^ when (.+?) then", sql.split("case operation")[1], re.M)
        self.assertEqual(server, mobile)
        self.assertEqual(server, set(re.findall("'([a-z_]+)'", ",".join(branches))))

    def test_every_feature_table_is_in_rls_loop(self):
        for name in ("202612150003_adventure.sql", "202612170001_world.sql", "202612180002_rpg.sql"):
            with self.subTest(migration=name):
                sql = (ROOT / "supabase/migrations" / name).read_text(encoding="utf8")
                tables = set(re.findall(r"create table public\.([a-z_]+)", sql))
                protected = set(re.findall("'([a-z_]+)'",
                                           sql.split("foreach tab in array array[")[1].split("] loop")[0]))
                self.assertEqual(tables, protected)
                self.assertIn("enable row level security", sql)
                self.assertIn("revoke all on public.%I from public, anon, authenticated", sql)
