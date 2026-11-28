# SGG Archiv

Statický web, který prohledává hráče hry Stargate Game napříč všemi věky – nick, rasa, vláda, planety, populace a statusy. Čisté HTML, CSS a JavaScript bez frameworku, bez buildu a bez závislostí.

## Co umí

- **Hledání hráče** – našeptávač doplňuje nicky podle podobnosti, víc nicků najednou jde oddělit čárkou.
- **Historie hráče** – rasa, funkce, planety a populace po věkách, souhrnné statistiky a graf vývoje.
- **Věky a vlády** – vedení ras a nejlepší hráči podle planet v konkrétním věku.
- **Legenda** – co znamenají barvy a odznaky statusů.
- **Přepínač čtyř tabulek** – SG-1, SGA, Staré tabulky, SG-web. Každá má vlastní data.
- **Denní / noční režim** – volba se pamatuje v prohlížeči pod klíčem `sgg-theme`.

## Data

Jediný zdroj dat je `data/archiv.json`. Klíče nejvyšší úrovně jsou hry: `sg1`, `sga`, `arch` (staré tabulky) a `web` (SG-web). Každá hra má `ages` (seznam věků s daty od–do) a `records` (záznamy hráčů).

| hra | věků | hráčů | záznamů |
|---|---|---|---|
| SG-1 (`sg1`) | 112 | 24 285 | 83 200 |
| SGA (`sga`) | 43 | 3 717 | 9 265 |
| Staré tabulky (`arch`) | 14 | 4 881 | 8 772 |
| SG-web (`web`) | 5 | 5 220 | 6 018 |

Dohromady 107 255 záznamů. Jeden záznam vypadá takto:

```json
{
  "vek": 100,
  "nick": "Vzor_vzorovací",
  "rasa": null,
  "planety": null,
  "populace": null,
  "sila": null,
  "funkce": "admin",
  "status": ["admin", "gold"]
}
```

- `vek` odpovídá `ages[].vek`; jedna hodnota může být 0 (u starých tabulek).
- Chybějící údaj je `null`, případně klíč vůbec není – aplikace s obojím počítá stejně.
- `status` je seznam příznaků (`gold`, `platinum`, `veteran`, `admin`, `novacek`…), může být prázdný.

Data pocházejí ze závěrečných tabulek hry:
-  [stargate-game.cz/tabulky](https://www.stargate-game.cz/tabulky/)
-  [Web archív – kronika-sg.wz.cz](https://web.archive.org/*/kronika-sg.wz.cz/*)
-  [Web archív – kronika-sg.wz.cz/tabulky*](https://web.archive.org/web/*/kronika-sg.wz.cz/tabulky*)
-  [stargate-game.cz/atlantis/tabulky/](https://www.stargate-game.cz/atlantis/tabulky/)
