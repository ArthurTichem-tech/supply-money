# MVP Scope

## Doel

Een simpel programmatje dat een inkoopsignaal geeft op basis van huidige marktverhoudingen versus historische inkoopdata.

## In scope

- Excel upload
- historische data opschonen
- vergelijking met actuele valutadata
- vergelijking met actuele containerprijs
- eenvoudige score / stoplicht
- overzicht per leverancier, houtsoort of kopmaat als data dat toelaat

## Nog niet in scope

- voorraadadvies
- besteladviezen op basis van minimumvoorraad
- automatische ordervoorstellen
- gebruikersaccounts
- complexe forecasting

## Eerste score-idee

Een eerste score kan gebaseerd zijn op:

- `40%` actuele valuta-impact
- `30%` container-impact
- `30%` verschil met historisch gemiddelde

Dit is voorlopig alleen een werkhypothese.
