"""Branded PDF renderer for theTechMentor digital products (reportlab).

A document is a list of blocks:
  ("h1", text) ("h2", text) ("h3", text) ("p", text) ("ul", [items]) ("ol", [items])
  ("qa", q, a)  ("kv", [(k, v), ...])  ("table", [header, row, row...])  ("note", text)  ("pb",)
Inline markup: <b>, <i>, <font> as supported by reportlab Paragraph.
"""
import os
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (KeepTogether, ListFlowable, ListItem, PageBreak, Paragraph, SimpleDocTemplate,
                                Spacer, Table, TableStyle)

INK = colors.HexColor("#0f172a"); INK2 = colors.HexColor("#334155"); MUTED = colors.HexColor("#64748b")
ACCENT = colors.HexColor("#6d28d9"); BLUE = colors.HexColor("#1d4ed8"); LINE = colors.HexColor("#e2e8f0")
SOFT = colors.HexColor("#f5f3ff")

def _font():
    for reg, bold in (("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf", "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"),):
        if os.path.exists(reg):
            pdfmetrics.registerFont(TTFont("Body", reg)); pdfmetrics.registerFont(TTFont("Body-Bold", bold))
            from reportlab.pdfbase.pdfmetrics import registerFontFamily
            registerFontFamily("Body", normal="Body", bold="Body-Bold", italic="Body", boldItalic="Body-Bold")
            return "Body", "Body-Bold"
    return "Helvetica", "Helvetica-Bold"

BODY, BOLD = _font()
S = {
    "title": ParagraphStyle("title", fontName=BOLD, fontSize=24, leading=29, textColor=INK, spaceAfter=6),
    "sub": ParagraphStyle("sub", fontName=BODY, fontSize=11.5, leading=16, textColor=INK2, spaceAfter=14),
    "h1": ParagraphStyle("h1", fontName=BOLD, fontSize=17, leading=22, textColor=ACCENT, spaceBefore=6, spaceAfter=8),
    "h2": ParagraphStyle("h2", fontName=BOLD, fontSize=13, leading=17, textColor=INK, spaceBefore=10, spaceAfter=5),
    "h3": ParagraphStyle("h3", fontName=BOLD, fontSize=11, leading=15, textColor=BLUE, spaceBefore=7, spaceAfter=3),
    "p": ParagraphStyle("p", fontName=BODY, fontSize=9.8, leading=14, textColor=INK2, spaceAfter=5, alignment=TA_LEFT),
    "q": ParagraphStyle("q", fontName=BOLD, fontSize=10, leading=14, textColor=INK, spaceAfter=2),
    "a": ParagraphStyle("a", fontName=BODY, fontSize=9.6, leading=13.6, textColor=INK2, spaceAfter=8, leftIndent=10),
    "li": ParagraphStyle("li", fontName=BODY, fontSize=9.6, leading=13.6, textColor=INK2),
    "cell": ParagraphStyle("cell", fontName=BODY, fontSize=8.6, leading=11.4, textColor=INK2),
    "cellh": ParagraphStyle("cellh", fontName=BOLD, fontSize=8.6, leading=11.4, textColor=colors.white),
    "note": ParagraphStyle("note", fontName=BODY, fontSize=9.4, leading=13.4, textColor=INK, backColor=SOFT, borderPadding=7, spaceBefore=4, spaceAfter=10),
}


def _list(items, ordered):
    return ListFlowable([ListItem(Paragraph(i, S["li"]), leftIndent=12) for i in items],
                        bulletType="1" if ordered else "bullet", start="1" if ordered else None,
                        bulletFontName=BODY, bulletFontSize=8.5, leftIndent=14, bulletColor=ACCENT, spaceAfter=6)


def _table(rows, widths=None):
    data = [[Paragraph(str(c), S["cellh"] if r == 0 else S["cell"]) for c in row] for r, row in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1, hAlign="LEFT")
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), ACCENT), ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#faf9ff")]),
        ("GRID", (0, 0), (-1, -1), 0.4, LINE), ("TOPPADDING", (0, 0), (-1, -1), 4), ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
    ]))
    return t


def build(path, title, subtitle, blocks, meta_line):
    doc = SimpleDocTemplate(path, pagesize=A4, leftMargin=18 * mm, rightMargin=18 * mm, topMargin=22 * mm, bottomMargin=18 * mm,
                            title=title, author="theTechMentor (youronementor.com)", subject=subtitle)
    story = [Spacer(1, 6), Paragraph(title, S["title"]), Paragraph(subtitle, S["sub"]),
             Paragraph(meta_line, S["note"]), Spacer(1, 4)]
    qn = 0
    for b in blocks:
        k = b[0]
        if k in ("h1", "h2", "h3", "p"):
            story.append(Paragraph(b[1], S[k]))
        elif k == "note":
            story.append(Paragraph(b[1], S["note"]))
        elif k in ("ul", "ol"):
            story.append(_list(b[1], k == "ol"))
        elif k == "qa":
            qn += 1
            story.append(KeepTogether([Paragraph(f"Q{qn}. {b[1]}", S["q"]), Paragraph(b[2], S["a"])]))
        elif k == "kv":
            story.append(_table([["Item", "Details"]] + [list(x) for x in b[1]], [45 * mm, 129 * mm]))
            story.append(Spacer(1, 8))
        elif k == "table":
            story.append(_table(b[1], b[2] if len(b) > 2 else None)); story.append(Spacer(1, 8))
        elif k == "pb":
            story.append(PageBreak())
        elif k == "sp":
            story.append(Spacer(1, b[1]))

    def deco(c, d):
        c.saveState()
        c.setFillColor(ACCENT); c.rect(0, A4[1] - 9 * mm, A4[0], 9 * mm, fill=1, stroke=0)
        c.setFillColor(colors.white); c.setFont(BOLD, 9); c.drawString(18 * mm, A4[1] - 6 * mm, "theTechMentor")
        c.setFont(BODY, 8); c.drawRightString(A4[0] - 18 * mm, A4[1] - 6 * mm, "youronementor.com · SAP S/4HANA Academy")
        c.setFillColor(MUTED); c.setFont(BODY, 7.5)
        c.drawString(18 * mm, 10 * mm, (title[:62] + "…") if len(title) > 63 else title)
        c.drawRightString(A4[0] - 18 * mm, 10 * mm, f"Page {d.page}  ·  © 2026 theTechMentor · WhatsApp +91 78489 42021")
        c.restoreState()

    doc.build(story, onFirstPage=deco, onLaterPages=deco)
    from pypdf import PdfReader  # noqa
    return len(PdfReader(path).pages)
