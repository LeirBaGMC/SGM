"""Valida cada ejemplo de contracts/examples contra su esquema en contracts/events."""
import glob
import json
import os
import sys

from jsonschema import Draft202012Validator
from referencing import Registry, Resource

BASE = "contracts/events"
registry = Registry().with_resources(
    (os.path.basename(p), Resource.from_contents(json.load(open(p, encoding="utf-8"))))
    for p in glob.glob(f"{BASE}/*.json")
)
errores = 0
for ejemplo in sorted(glob.glob("contracts/examples/*.json")):
    tipo = os.path.basename(ejemplo)[:-5]
    esquema = json.load(open(f"{BASE}/{tipo}.schema.json", encoding="utf-8"))
    validador = Draft202012Validator(esquema, registry=registry, format_checker=Draft202012Validator.FORMAT_CHECKER)
    for error in validador.iter_errors(json.load(open(ejemplo, encoding="utf-8"))):
        errores += 1
        print(f"{tipo}: {error.message}")
print("Todos los ejemplos son válidos" if errores == 0 else f"{errores} errores")
sys.exit(1 if errores else 0)
