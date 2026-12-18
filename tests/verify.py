"""Verify text, embedded chart and the untouched second page independently."""
import sys
import pymupdf as pdf

with pdf.open(sys.argv[1]) as before, pdf.open(stream=sys.stdin.buffer.read(), filetype="pdf") as after:
    assert len(before) == len(after) == 2
    text = after[0].get_text()
    assert "pulita" in text and "solare" not in text
    assert "Risultati principali" in text
    assert before[0].get_image_info(hashes=True)[0]["digest"] == after[0].get_image_info(hashes=True)[0]["digest"]
    assert before[1].get_pixmap().digest == after[1].get_pixmap().digest
