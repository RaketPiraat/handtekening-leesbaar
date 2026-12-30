# Handtekening leesbaar maken

Webpagina die een vage handtekening op een schilderij beter leesbaar maakt. Kies foto's, zet het kader om de handtekening en bewaar het resultaat.

## Wat het doet

- **Kleuren scheiden**: probeert tientallen kleurmengingen en leert zelf welke de verf het best van de ondergrond scheidt.
- **Beste versie vooraan**: elke versie krijgt een score voor hoe letterachtig de donkere vormen zijn.
- **Foto's samenvoegen**: legt foto's met licht van verschillende kanten op elkaar en haalt het reliëf van de verf eruit.
- **Overtrekken**: letters natrekken en de lijnen los bewaren.

Er wordt niets bijgetekend of door AI ingevuld. Alles draait in de browser; foto's worden niet geüpload.

## Bestanden

`index.html`, `stijl.css` en `app.js` zijn de pagina. `kern.js` is de rekenkern, `werker.js` draait die op de achtergrond. `opencv.js` (OpenCV 4.10, Apache 2.0, via @techstark/opencv-js) wordt alleen geladen bij het samenvoegen. Geen build-stap; gehost met GitHub Pages.
