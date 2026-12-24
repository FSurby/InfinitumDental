# Leiligheter nær hverandre

Viser par av én stor og én liten leilighet som ligger nær hverandre.

    npm install
    npm run dev      # start lokalt
    npm test         # tester
    npm run build    # lager dist/

## Legge ut på Vercel

Mappen er et eget nettsted og må være et eget Vercel-prosjekt, atskilt fra resten av repoet.

1. Velg **Add New → Project** i Vercel og importer dette repoet.
2. Sett **Root Directory** til `leiligheter`. Resten leses fra `vercel.json`.
3. Trykk **Deploy**.

Vercel bygger fra grenen som er valgt som produksjonsgren (vanligvis `main`).

## Oppdatere annonsene for alle

Endringer på siden lagres bare i nettleseren de er gjort i. Trykk «Last ned leiligheter.json»
og legg filen inn som `public/leiligheter.json` i repoet. Da får alle de nye annonsene.

## Kilder

Kart: OpenFreeMap og OpenStreetMap. Adresser: Kartverket. Annonser legges inn for hånd; siden henter ikke noe fra FINN.
