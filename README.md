# Skoki narciarskie 3D · Zakopane

[Zagraj na Wielkiej Krokwi](https://bkotrys.github.io/advent-of-slop-17-sport-simulation/) · [Advent of AI Slop](https://advent-of-slop.quesma.com) · dzień 17, „Sport simulation”.

Wybierz pogodę, wiatr i belkę. Najazd rozpocznie się automatycznie. Spacja w zielonym polu uruchamia wybicie, a tuż nad śniegiem telemark. W locie krótkimi naciśnięciami ← i → lub A i D koryguj pochylenie. Na telefonie służą do tego przyciski na ekranie. W panelu warunków możesz wyłączyć spowolnienie.

Klawisz C zmienia kamerę, R powtarza próbę, Esc wstrzymuje grę, M wycisza dźwięk. Po lądowaniu zobaczysz noty i powtórkę. Rekord odległości zapisuje się w przeglądarce.

## Model i źródła

- Parametry [Wielkiej Krokwi](https://www.skisprungschanzen.com/PL/Skocznie/POL-Polska/K-Ma%C5%82opolskie/Zakopane/0584-Wielka%2BKrokiew/) obejmują K125, HS140, najazd 98,7 m i próg o nachyleniu 11°. Krzywizny pomiędzy znanymi punktami są interpolowane. Sceneria jest autorską interpretacją obiektu.
- Model liczy ruch 120 razy na sekundę. Uwzględnia tarcie, grawitację, prędkość względem powietrza, opór, siłę nośną i boczne podmuchy. Inspiracją do modelowania sylwetki były [Flow over a ski jumper in flight](https://pubmed.ncbi.nlm.nih.gov/31043228/) oraz [Aerodynamic Analysis on Postures of Ski Jumpers](https://doi.org/10.2322/tjsass.58.204). Parametry lotu, pogoda, noty i przeliczniki za wiatr i belkę są uproszczone na potrzeby gry.
- [Okładka](./src/cover.webp) i [panorama](./src/tatry.webp) powstały w OpenAI ImageGen. [Prompty i nazwy plików](./artwork.txt). Model zawodnika, skocznię, trybuny i roślinność tworzy kod [Three.js](https://threejs.org/). Wiatr, szum nart, uderzenia i trybuny generuje [Web Audio](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API).
- Ikony pochodzą z [Lucide](https://lucide.dev/). Kroje [Anton](https://fontsource.org/fonts/anton), [Barlow](https://fontsource.org/fonts/barlow) i [Barlow Condensed](https://fontsource.org/fonts/barlow-condensed) są dostarczane lokalnie przez Fontsource.

## Jak powstała gra

Agent Codex, model GPT-6.3 Astra. Licznik sesji dla dnia 17 do zakończenia lokalnych testów wskazał 12 584 181 tokenów, w tym 12 192 572 z pamięci podręcznej, 339 745 pozostałych tokenów wejściowych i 51 864 wyjściowe. Pomiar poprzedza publikację i nie obejmuje ImageGen.

Gra działa w przeglądarce z WebGL 2. Przy lokalnym uruchomieniu użyj Node 26 i pnpm. Polecenia `pnpm install`, `pnpm dev`, `pnpm test` i `pnpm build` instalują zależności, uruchamiają stronę, sprawdzają fizykę i budują wersję do publikacji. [GitHub Actions](./.github/workflows/pages.yml) publikuje zawartość `dist` po wysłaniu zmian na `main`.
