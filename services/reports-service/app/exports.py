from collections import Counter
from datetime import timedelta, timezone
from io import BytesIO
from xml.sax.saxutils import escape

from openpyxl import Workbook
from openpyxl.styles import Alignment, Font, PatternFill
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4, landscape
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.platypus import LongTable, Paragraph, SimpleDocTemplate, Spacer, TableStyle

from .domain import Data, Filters, Snapshot, instant

MATRIX = (
    "Postulante",
    "Programa",
    "Fecha de inscripción",
    "Avance %",
    "Días pendientes",
    "Tutor",
    "Seguimientos",
    "Estado",
    "Riesgo",
)
TRACE = (
    "Número de seguimiento",
    "Fecha",
    "Responsable",
    "Tipo de contacto",
    "Acción realizada",
    "Resultado",
    "Respuesta del postulante",
    "Próxima acción",
    "Estado final",
)
LOCAL = timezone(timedelta(hours=-5), "America/Guayaquil")


def local(value: str | None) -> str:
    date = instant(value)
    return date.astimezone(LOCAL).strftime("%d/%m/%Y %H:%M") if date else ""


def state(snapshot: Snapshot, row: Data) -> str:
    return snapshot.progress(row).get("estadoProceso", "Sin cálculo") if row["active"] else "CANCELADA"


def matrix(snapshot: Snapshot, rows: list[Data]) -> list[tuple]:
    counts = Counter(
        row["inscripcionId"] for row in snapshot.followups({row["inscripcionId"] for row in rows}, Filters())
    )
    return [
        (
            snapshot.name(row["postulanteId"]),
            snapshot.program(row),
            local(row["fechaInscripcion"]),
            snapshot.progress(row).get("avance"),
            snapshot.progress(row).get("diasRestantes"),
            snapshot.name(row.get("tutorId")),
            counts[row["inscripcionId"]],
            state(snapshot, row),
            snapshot.risk(row),
        )
        for row in rows
    ]


def trace(snapshot: Snapshot, rows: list[Data], filters: Filters) -> list[tuple]:
    return [
        (
            f.get("numeroSeguimiento") or f["seguimientoId"],
            local(f["fechaHora"]),
            snapshot.name(f["tutorId"]),
            f["tipoContacto"],
            f["accion"],
            f["resultado"],
            f.get("respuesta"),
            f.get("proximaAccion"),
            snapshot.get("case", f.get("casoId")).get("estado"),
        )
        for f in sorted(
            snapshot.followups({row["inscripcionId"] for row in rows}, filters),
            key=lambda row: (row["fechaHora"], row["seguimientoId"]),
        )
    ]


def excel(title: str, headers: tuple[str, ...], rows: list[tuple]) -> bytes:
    book = Workbook()
    ws = book.active
    ws.title = title
    ws.append(headers)
    for row in rows:
        ws.append(row)
        for cell in ws[ws.max_row]:
            # El texto de usuario se guarda como literal, incluidas expresiones iniciadas con =.
            if isinstance(cell.value, str):
                cell.data_type = "s"
            cell.alignment = Alignment(vertical="top", wrap_text=True)
    for index, cell in enumerate(ws[1], 1):
        cell.fill = PatternFill("solid", fgColor="243A51")
        cell.font = Font(color="FFFFFF", bold=True)
        ws.column_dimensions[get_column_letter(index)].width = max(16, min(44, len(cell.value) + 8))
    ws.freeze_panes = "A2"
    ws.auto_filter.ref = ws.dimensions
    output = BytesIO()
    book.save(output)
    return output.getvalue()


def paragraph(value: object, style: ParagraphStyle) -> Paragraph:
    return Paragraph(escape("" if value is None else str(value)).replace("\n", "<br/>"), style)


def pdf_table(title: str, headers: tuple[str, ...], rows: list[tuple]) -> bytes:
    output = BytesIO()
    page = SimpleDocTemplate(output, pagesize=landscape(A4), leftMargin=25, rightMargin=25, title=title)
    styles = getSampleStyleSheet()
    cell = ParagraphStyle("Cell", fontSize=8, leading=10, splitLongWords=True)
    heading = ParagraphStyle("HeadingCell", parent=cell, fontName="Helvetica-Bold", textColor=colors.white)
    grid = [[paragraph(v, heading) for v in headers]]
    grid.extend([paragraph(v, cell) for v in row] for row in rows)
    table = LongTable(grid, colWidths=[(page.width - 12) / len(headers)] * len(headers), repeatRows=1, splitInRow=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#243A51")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#EEF3F7")]),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ]
        )
    )
    page.build([paragraph(title, styles["Title"]), Spacer(1, 12), table])
    return output.getvalue()


def individual(snapshot: Snapshot, subject: str, rows: list[Data], staff_enrollments: set[str]) -> bytes:
    output = BytesIO()
    page = SimpleDocTemplate(output, pagesize=A4, title="Reporte individual")
    styles = getSampleStyleSheet()
    story = [paragraph("Reporte individual", styles["Title"])]

    def add(line: str, style: str = "BodyText") -> None:
        story.append(paragraph(line, styles[style]))

    add(snapshot.name(subject), "Heading2")
    if email := snapshot.contact(subject).get("email"):
        add(email)
    for row in rows:
        key = row["inscripcionId"]
        progress = snapshot.progress(row)
        course = snapshot.get("course", row["cursoId"])
        add(snapshot.program(row) + " / " + course.get("nombre", row["cursoId"]), "Heading2")
        add(f"Inscripción {local(row['fechaInscripcion'])} | Tutor {snapshot.name(row.get('tutorId'))}")
        add(
            f"Estado {state(snapshot, row)} | Avance {progress.get('avance', 'Sin cálculo')} | Riesgo {snapshot.risk(row)}"
        )
        evidence = snapshot.rows("upload") | snapshot.rows("review")
        add("Actividades y evidencias", "Heading3")
        activities = snapshot.activity_ids(row)
        for activity in sorted(activities):
            add(snapshot.get("activity", activity)["nombre"])
        for eid, entry in evidence.items():
            if entry["inscripcionId"] != key:
                continue
            upload = snapshot.get("upload", eid)
            activity_name = snapshot.get("activity", entry["actividadId"]).get("nombre", entry["actividadId"])
            add(
                f"{activity_name} | {upload.get('nombreArchivo', eid)} | versión {entry['version']} | {entry.get('estado', 'EN_REVISION')}"
            )
            if entry.get("observacion"):
                add("Observación de evidencia — " + entry["observacion"])
        add("Seguimientos", "Heading3")
        for followup in snapshot.followups({key}, Filters()):
            add(f"{local(followup['fechaHora'])} | {snapshot.name(followup['tutorId'])} | {followup['tipoContacto']}")
            for label, field in (
                ("Acción", "accion"),
                ("Resultado", "resultado"),
                ("Observaciones", "observaciones"),
                ("Respuesta", "respuesta"),
                ("Próxima acción", "proximaAccion"),
            ):
                if field == "observaciones" and key not in staff_enrollments:
                    continue
                if followup.get(field):
                    add(f"{label} — {followup[field]}")
    page.build(story)
    return output.getvalue()
