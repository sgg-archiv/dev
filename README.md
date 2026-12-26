# SGG Archiv

Statický web, který prohledává hráče hry [Stargate–Game](https://www.stargate-game.cz/) napříč všemi věky – nick, rasa, vláda, planety, populace a statusy. Čisté HTML, CSS a JavaScript bez frameworku, bez buildu a bez závislostí.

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

## Síň slávy

Záložka „Síň slávy“ (`?tab=sin-slavy`) se počítá v prohlížeči z `data/archiv.json`, zvlášť pro každou hru. Žádný další datový soubor nepotřebuje.

Má dvě sekce: **Hráči** a **Rasy** (`&sekce=rasy`).

- Rekordy a první místa hráčů nepočítají adminy a NPC (Tartarus, Ashrak).
- V Rekordech se hráč může objevit víckrát, pokaždé s jiným věkem. V Unikátních rekordech je každý jen jednou, se svým nejlepším výsledkem.
- Stejná hodnota znamená stejné pořadí; při shodě na prvním místě ve věku se první místo počítá všem.
- Sekce Rasy sčítá všechny hráče rasy v jednom věku. V rekordech je každý věk rasy samostatný výsledek, takže se rasa může objevit víckrát; vyvrhelové se nepočítají a průměr na hráče se bere až od 5 hráčů.
- Topky mají deset míst; při shodě na posledním z nich se vypíšou všichni.

## Profily hráčů

Druhý datový soubor je `data/profily.json` — profily stažené z herních stránek hráčů (29. 11. 2026). Klíč `profily` je mapa nick → profil; chybějící údaj znamená, že ho hráč nemá.

```json
"4ntik": {
  "a": "img/avatary/4ntik.jpg",
  "d": "29. 11. 2026 19:51:19",
  "m": [["Za účast na srazech", "img/medaile/medal_cer_u.gif"]],
  "t": "Motto: …\n\nViva la Atanika"
}
```

| klíč | význam |
|---|---|
| `a` | avatar v `img/avatary/` |
| `t` | text ze sekce „Stránka o mně“ (prostý text, řádky oddělené `\n`) |
| `m` | medaile jako dvojice `[název, obrázek]`; obrázek může být `null` |
| `d` | kdy byl profil stažen |

- 956 profilů, z toho 499 s vlastním avatarem, 369 s textem, 70 s medailemi.
- Hráči bez vlastního avatara (a všichni hráči mimo tento archiv) dostanou výchozí obrázek hry `img/avatary/0.jpg`, tedy `https://www.stargate-game.cz/obrazky/0.jpg`.
- Obrázky jsou v repu zkopírované, web proto funguje i bez připojení k hernímu serveru.
