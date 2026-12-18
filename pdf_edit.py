"""Edit selected text runs only. Never rasterize a page for output."""
import json
import sys
from pathlib import Path
import pymupdf as pdf

pdf.TOOLS.set_small_glyph_heights(True)


def runs(page):
    flags = pdf.TEXTFLAGS_RAWDICT & ~pdf.TEXT_PRESERVE_IMAGES
    for block in page.get_text("rawdict", flags=flags)["blocks"]:
        for line in block.get("lines", []):
            for span in line["spans"]:
                span["text"] = "".join(c["c"] for c in span["chars"])
                span["horizontal"] = line["dir"] == (1, 0)
                if span["text"].strip():
                    yield span


def font_for(page, span, text):
    for xref, _, _, base, *_ in page.get_fonts():
        if base.split("+")[-1] != span["font"]:
            continue
        buf = page.parent.extract_font(xref)[3]
        if buf:
            try:
                font = pdf.Font(fontbuffer=buf)
                if all(font.has_glyph(ord(c)) for c in text):
                    return font
            except RuntimeError:
                continue
    bold, italic = bool(span["flags"] & 16), bool(span["flags"] & 2)
    family = "co" if span["flags"] & 8 else "ti" if span["flags"] & 4 else "he"
    name = {"ti": "tiro", "co": "cour", "he": "helv"}[family]
    if bold or italic:
        name = family + ("bi" if bold and italic else "bo" if bold else "it")
    font = pdf.Font(name)
    if not all(font.has_glyph(ord(c)) for c in text):
        raise ValueError("Caratteri non supportati dal font disponibile.")
    return font


def edit(page, spans, changes):
    if page.rotation or page.first_annot or page.first_widget or page.get_links():
        raise ValueError("Pagina ruotata o con elementi interattivi. Usa la copia LaTeX.")
    boxes, writers = [], []
    for span, change in changes:
        old, new = change["old"], change["new"]
        if (not span["horizontal"] or not old.strip() or span["text"].count(old) != 1
                or "\n" in new or "\r" in new or old == new):
            raise ValueError("Selezione ambigua. Specifica una riga di testo orizzontale.")
        start = span["text"].index(old)
        chars = span["chars"][start:start + len(old)]
        box = pdf.Rect(chars[0]["bbox"])
        for c in chars:
            box |= pdf.Rect(c["bbox"])
        if box.is_empty or any(box.intersects(b) for b in boxes):
            raise ValueError("Selezioni sovrapposte. Applica una modifica alla volta.")
        if new.strip():
            font = font_for(page, span, new)
            size = span["size"]
            width = font.text_length(new, fontsize=size)
            size *= min(1, box.width / max(width, 0.01))
            if size < span["size"] * .78:
                raise ValueError("Il testo non entra nello spazio originale. Prova una frase più breve.")
            color = pdf.sRGB_to_pdf(span["color"])
            writer = pdf.TextWriter(page.rect, color=color)
            writer.append(chars[0]["origin"], new, font=font, fontsize=size)
            writers.append(writer)
        boxes.append(box)
        # Intersect the glyphs inside the selected line, avoiding adjacent rows.
        inner = pdf.Rect(box)
        inner.x0 += min(.25, box.width / 4)
        inner.x1 -= min(.25, box.width / 4)
        inner.y0 += box.height * .35
        inner.y1 -= box.height * .35
        for other in spans:
            for c in other["chars"]:
                if other is span and any(c is target for target in chars):
                    continue
                if inner.intersects(pdf.Rect(c["bbox"])):
                    raise ValueError("Testo sovrapposto. Non posso isolarlo con precisione.")
        page.add_redact_annot(inner, fill=False, cross_out=False)
    page.apply_redactions(images=0, graphics=0, text=0)
    for writer in writers:
        writer.write_text(page)
    return boxes


def main():
    doc = pdf.open("input.pdf")
    if doc.needs_pass or not doc.is_pdf or not 1 <= len(doc) <= 80:
        raise ValueError("Scegli un PDF senza password, fino a 80 pagine.")
    changes = json.load(sys.stdin)
    index, groups = {}, {}
    for page in doc:
        if page.rect.get_area() > 5_000_000:
            raise ValueError("Pagina troppo grande.")
        spans = list(runs(page))
        for i, span in enumerate(spans):
            index[f"{page.number + 1}.{i + 1}"] = span["text"]
        selected = [(s, c) for i, s in enumerate(spans) for c in changes
                    if c["id"] == f"{page.number + 1}.{i + 1}"]
        if selected:
            groups[page.number] = edit(page, spans, selected)
    if not changes:
        Path("index.json").write_text(json.dumps(index, ensure_ascii=False))
        return
    if any(c["id"] not in index for c in changes):
        raise ValueError("Proposta scaduta. Riprova.")
    doc.save("output.pdf", garbage=1, deflate=True)
    # Compare visible pixels after reopening the exact file that will be served.
    with pdf.open("input.pdf") as before, pdf.open("output.pdf") as after:
        for i in range(len(doc)):
            a, b = before[i].get_pixmap(), after[i].get_pixmap()
            for rect in groups.get(i, []):
                mask = (rect + (-2, -2, 2, 2)).irect
                for pix in (a, b):
                    pix.set_rect(mask, (255, 255, 255))
            if a.digest != b.digest:
                raise ValueError("La modifica altererebbe altre aree della pagina. PDF invariato.")


if __name__ == "__main__":
    try:
        main()
    except Exception as error:
        print(str(error) if isinstance(error, ValueError) else "PDF non modificabile in sicurezza.")
        sys.exit(1)
