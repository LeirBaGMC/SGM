"""Búsqueda de la FAQ por palabras clave (sin IA). Más adelante se puede cambiar por RAG con embeddings."""

import re
import unicodedata
from dataclasses import dataclass

UMBRAL = 0.6  # fracción mínima de palabras de la pregunta que deben coincidir con una FAQ

STOPWORDS = set(
    """a al algo como con cual cuales cuando de del donde el ella ellas ellos en entre era es esta este esto
    estos fue ha hay la las le les lo los me mi mis muy no o os para pero por porque que quien se ser si sin
    sobre su sus te tengo tiene tu tus un una uno unos unas y ya yo puedo debo hacer hago quiero saber""".split()
)


def normalizar(texto: str) -> str:
    descompuesto = unicodedata.normalize("NFKD", texto.casefold())
    sin_tildes = "".join(letra for letra in descompuesto if not unicodedata.combining(letra))
    return re.sub(r"[^a-z0-9]+", " ", sin_tildes).strip()


def raiz(palabra: str) -> str:
    """Raíz muy simple: quita plurales y terminaciones verbales comunes."""
    for fin in ("ciones", "cion", "mente", "ando", "iendo", "ar", "er", "ir", "es", "s"):
        if len(palabra) > len(fin) + 3 and palabra.endswith(fin):
            return palabra[: -len(fin)]
    return palabra


def palabras(texto: str) -> set[str]:
    return {raiz(p) for p in normalizar(texto).split() if p not in STOPWORDS and len(p) > 2}


@dataclass
class Coincidencia:
    faq: dict
    puntaje: float


def mejor_faq(pregunta: str, faqs: list[dict], programa_id: str | None = None) -> Coincidencia | None:
    consulta = palabras(pregunta)
    if not consulta:
        return None
    mejor: Coincidencia | None = None
    for faq in faqs:
        en_pregunta = consulta & palabras(faq["pregunta"])
        en_respuesta = consulta & palabras(faq["respuesta"])
        # La coincidencia con la pregunta de la FAQ pesa más que con la respuesta.
        puntaje = (len(en_pregunta) + 0.5 * len(en_respuesta - en_pregunta)) / len(consulta)
        if programa_id and faq.get("programa_id") == programa_id:
            puntaje += 0.1
        if mejor is None or puntaje > mejor.puntaje:
            mejor = Coincidencia(faq, puntaje)
    return mejor if mejor and mejor.puntaje >= UMBRAL else None
