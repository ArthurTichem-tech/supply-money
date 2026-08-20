# InkoopKompas

Klein hulpmiddel voor houtinkoop dat marktverhoudingen overzichtelijk maakt. De GitHub-repository heet voorlopig nog `supply-money`.

## Richting

De eerste versie focust op vergelijking, nog niet op voorraadadvies:

- actuele `USD/EUR`
- actuele `MYR/EUR`
- actuele `containerprijs`
- vergelijking met historische inkoopdata uit Excel
- signalen zoals `gunstig`, `normaal`, `ongunstig`

## Hoofdvraag

Niet: "moeten we bestellen omdat de voorraad laag is?"

Wel: "hoe gunstig is de huidige verhouding ten opzichte van eerdere inkoopmomenten?"

## MVP

De eerste bruikbare versie moet:

1. een Excel-bestand kunnen inlezen
2. historische prijzen normaliseren naar een vaste vergelijkingsmaat
3. actuele marktinputs tonen
4. een score of stoplicht tonen
5. verschil laten zien met:
   - historisch gemiddelde
   - beste historische verhouding
   - laatste inkoopmoment

## Open vragen

- in welke valuta wordt echt ingekocht: `USD`, `MYR`, `EUR` of gemengd?
- wat is de primaire vergelijkingsmaat: `EUR per meter`, `EUR per m3`, `per bundel`, of totaal?
- moet containerprijs altijd mee in de vergelijking?
- moet het signaal algemeen zijn of per houtsoort / leverancier / kopmaat?
- vanaf wanneer noemen we iets `gunstig`?

## Projectstructuur

- `prototype/` eerste lokale webtool
- `docs/` vragen, scope en functionele notities
- `tools/` analysescripts voor Excel-bestanden

## Prototype starten

```powershell
.\prototype\start.ps1
```

De browser opent daarna automatisch op `http://127.0.0.1:8000`. Houd het PowerShell-venster open zolang je InkoopKompas gebruikt; de server is nodig omdat de externe databronnen niet rechtstreeks vanuit `index.html` worden aangeroepen.

## GitHub Pages

De workflow in `.github/workflows/pages.yml` bouwt op werkdagen een statische dagstand en publiceert de inhoud van `prototype/`. Na het mergen moet eenmalig in `Settings > Pages` de bron `GitHub Actions` worden geselecteerd.

## Status

Projectbasis opgezet op `2026-08-20`.
