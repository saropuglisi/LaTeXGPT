"""Generate a synthetic two-page PDF with an embedded raster illustration."""
import pymupdf as pdf
import sys
doc = pdf.open()
art = pdf.open()
plot = art.new_page(width=470,height=204)
plot.draw_rect(plot.rect,fill=(.94,.96,1),color=None)
for i,n in enumerate([36,51,48,62,70,78,89,85,96,116,132,147]):
    x = 28 + i * 35
    plot.draw_rect((x,170-n,x+22,170),fill=(.17,.35,.85) if i>=9 else (.53,.67,.95),color=None)
    plot.insert_text((x+4,187),str(i+1).zfill(2),fontsize=9,color=(.2,.3,.5))
page=doc.new_page()
ink=(.1,.15,.25)
blue=(.15,.32,.82)
page.insert_text((62,78),"OSSERVATORIO   /   ENERGIA                                        RAPPORTO   2025",fontname="hebo",fontsize=11,color=blue)
page.draw_line((62,94),(532,94),color=blue)
page.insert_text((62,156),"Energia solare",fontname="tibo",fontsize=38,color=ink)
page.insert_text((62,190),"Produzione mensile e andamento dei consumi",fontsize=16,color=ink)
page.insert_image((62,226,532,430),stream=plot.get_pixmap(matrix=pdf.Matrix(2,2)).tobytes())
page.insert_text((62,453),"Fig. 1    Produzione mensile di energia (MWh)",fontsize=11,color=blue)
page.insert_text((62,514),"Risultati principali",fontname="tibo",fontsize=23,color=ink)
page.insert_text((62,546),"La produzione ha raggiunto il suo massimo nel mese di dicembre.",fontsize=14,fontname="tiro",color=ink)
page.insert_text((62,568),"Il grafico riporta i valori registrati nel corso dei dodici mesi.",fontsize=14,fontname="tiro",color=ink)
doc.new_page().insert_text((62,80),"Appendice")
doc.save(sys.argv[1])
