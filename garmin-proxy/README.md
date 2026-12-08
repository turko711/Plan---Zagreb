# Posrednik za Garmin (Cloudflare Worker)

Ako preglednik blokira izravne pozive prema Garminu (CORS), ovaj mali Worker ih prosljeđuje.

1. Besplatni račun na dash.cloudflare.com.
2. Workers & Pages → Create → Create Worker → daj ime (npr. `moj-garmin`) → Deploy.
3. Edit code → obriši postojeći kod, zalijepi sadržaj `worker.js` → Deploy.
4. Kopiraj adresu (`https://moj-garmin.<tvoje-ime>.workers.dev`).
5. U aplikaciji: Oporavak → Garmin → "Ne radi? Posrednik" → zalijepi adresu → Spremi adresu.

Worker ne sprema ništa, prosljeđuje samo prema personal.connectapi.garmin.com i prima pozive samo sa turko711.github.io.
