# Handtekening leesbaar maken

Webpagina die een vage handtekening op een schilderij beter leesbaar maakt. Kies foto's, zet het kader om de handtekening en bewaar het resultaat.

## Wat het doet

- **Kleuren scheiden**: probeert tientallen kleurmengingen en leert zelf welke de verf het best van de ondergrond scheidt.
- **Beste versie vooraan**: elke versie krijgt een score voor hoe letterachtig de donkere vormen zijn.
- **Filmpje of losse foto's uit de hand**: kiest de scherpste beelden en legt ze op elkaar (kenmerken zoeken, daarna fijn uitlijnen en plaatselijk bijbuigen).
- **Hoogte van de verf en draaibare lamp**: rekent uit het wisselende licht het verfoppervlak terug. De richting van de lamp hoeft niet bekend te zijn.
- **Verf aanwijzen**: veeg over een stukje letter en zoek overal naar dezelfde verf.
- **Vergelijken**: leg een bekende handtekening over het resultaat.
- **Overtrekken**: letters natrekken en de lijnen los bewaren.

Er wordt niets door AI ingevuld. Alleen 'Halen verbonden' trekt onderbroken lijnen door. Alles draait in de browser; foto's worden niet geüpload.

## Bestanden

`index.html`, `stijl.css` en `app.js` zijn de pagina. `kern.js` is de rekenkern, `werker.js` draait die op de achtergrond. `opencv.js` (OpenCV 4.10, Apache 2.0, via @techstark/opencv-js) wordt alleen geladen bij het samenvoegen. Geen build-stap; gehost met GitHub Pages.
