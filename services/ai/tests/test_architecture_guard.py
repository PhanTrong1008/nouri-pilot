"""Architecture guards: each scan fails on drift and first proves it found something to scan."""

import ast
import re
import tomllib
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SRC = ROOT / "src"

# The AI service never touches PostgreSQL (docs/architecture.md): no driver, ORM or Supabase SDK.
DATABASE_PACKAGES = frozenset(
    {
        "sqlalchemy",
        "sqlmodel",
        "psycopg",
        "psycopg2",
        "asyncpg",
        "aiopg",
        "pg8000",
        "alembic",
        "supabase",
        "postgrest",
        "databases",
    }
)

# Files allowed to construct ChatOpenAI, each with its reason.
CHAT_OPENAI_SITES = {
    "nouri_pilot_ai/llm/factory.py",  # The one model adapter: pinned endpoint, timeout, store=False.
}


def is_database_package(name: str) -> bool:
    # The first segment, so psycopg2.extras, psycopg_pool, psycopg2-binary and SQLAlchemy all count.
    return re.split(r"[-_.]", name.lower(), maxsplit=1)[0] in DATABASE_PACKAGES


def parsed_sources() -> dict[str, ast.Module]:
    return {
        path.relative_to(SRC).as_posix(): ast.parse(path.read_text(encoding="utf-8"), str(path))
        for path in sorted(SRC.rglob("*.py"))
    }


def imported_modules(tree: ast.Module) -> set[str]:
    modules: set[str] = set()
    for node in ast.walk(tree):
        if isinstance(node, ast.Import):
            modules.update(alias.name for alias in node.names)
        elif isinstance(node, ast.ImportFrom) and node.level == 0 and node.module:
            modules.add(node.module)
    return modules


def test_src_imports_no_database_driver_orm_or_supabase_sdk() -> None:
    imports = {path: imported_modules(tree) for path, tree in parsed_sources().items()}
    # Anti-vacuity: files were found and their imports parsed.
    assert any("fastapi" in modules for modules in imports.values())

    offenders = {
        path: sorted(filter(is_database_package, modules)) for path, modules in imports.items()
    }
    assert {path: found for path, found in offenders.items() if found} == {}


def test_pyproject_dependencies_include_no_database_package() -> None:
    pyproject = tomllib.loads((ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    dependencies: list[str] = pyproject["project"]["dependencies"]
    names = [re.split(r"[^A-Za-z0-9._-]", dependency, maxsplit=1)[0] for dependency in dependencies]
    assert "fastapi" in names  # Anti-vacuity: the real dependency list was read.

    assert [name for name in names if is_database_package(name)] == []


def test_only_the_model_factory_constructs_chat_openai() -> None:
    # shortcut: matches calls by name, so an aliased import or init_chat_model() would slip past.
    # Resolve imported names here if that ever happens.
    sites = {
        path
        for path, tree in parsed_sources().items()
        for node in ast.walk(tree)
        if isinstance(node, ast.Call)
        and (
            (isinstance(node.func, ast.Name) and node.func.id == "ChatOpenAI")
            or (isinstance(node.func, ast.Attribute) and node.func.attr == "ChatOpenAI")
        )
    }
    # Equality, not a subset check: a scan that finds nothing fails too (anti-vacuity).
    assert sites == CHAT_OPENAI_SITES
