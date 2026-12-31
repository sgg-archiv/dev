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
- `gold` se v SG-1 objevuje až od 15. věku; v mladších věcích tabulky rozlišují jen `platinum` (premium účet) a hráče bez premium statusu.
- `topop` – počet nasbíraných OP v tabulce „TOP lovec OP“ daného věku (hra ji zveřejňuje od 76. věku); klíč je jen u takových hráčů.

Data pocházejí ze závěrečných tabulek hry:
-  [stargate-game.cz/tabulky](https://www.stargate-game.cz/tabulky/)
-  [Web archív – kronika-sg.wz.cz](https://web.archive.org/*/kronika-sg.wz.cz/*)
-  [Web archív – kronika-sg.wz.cz/tabulky*](https://web.archive.org/web/*/kronika-sg.wz.cz/tabulky*)
-  [stargate-game.cz/atlantis/tabulky/](https://www.stargate-game.cz/atlantis/tabulky/)

V 1. věku hra adminy nevede v tabulce hráčů, ale jen na stránce věku jako „Správci hry“ ([tabulky/age001](https://www.stargate-game.cz/tabulky/age001/)). V archivu proto chyběl 1. věk adminů (Seikos měl 111 věků místo 112); doplňuje je `dopln_adminy_vek1.py` – deset adminů 1. věku s `funkce: "admin"` a příznakem `admin` ve `status` (ostatní statusy jako veterán či moderátor zůstávají).

## Síň slávy

Záložka „Síň slávy“ (`?tab=sin-slavy`) se počítá v prohlížeči z `data/archiv.json`, zvlášť pro každou hru. Aliance (`&sekce=aliance`) navíc čte `data/aliance.json` a jsou jen za SG-1.

Má tři sekce: **Hráči**, **Rasy** (`&sekce=rasy`) a **Aliance** (`&sekce=aliance`).

- Rekordy a první místa hráčů nepočítají adminy a NPC (Tartarus, Ashrak).
- V Rekordech se hráč může objevit víckrát, pokaždé s jiným věkem. V Unikátních rekordech je každý jen jednou, se svým nejlepším výsledkem.
- Stejná hodnota znamená stejné pořadí; při shodě na prvním místě ve věku se první místo počítá všem.
- Sekce Rasy sčítá všechny hráče rasy v jednom věku. V rekordech je každý věk rasy samostatný výsledek, takže se rasa může objevit víckrát; vyvrhelové se nepočítají a průměr na hráče se bere až od 5 hráčů.
- Topky mají deset míst; při shodě na posledním z nich se vypíšou všichni.
- Sekce Aliance je obdoba Ras: rekordy za alianci v jednom věku (planety, populace, hráči, průměr planet na hráče) a počet prvních míst. Alianci nejde pojmenovat – v řádku je rovnou výčet ras, ze kterých byla složená.
- Aliance se ukazují i v záložce Věky: u věku, za který je tabulka zveřejněná, přibude tabulka aliancí (rasy, hráči, planety, populace, obsazení, rozloha) a dlaždice s jejich počtem.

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

## Aliance

`data/aliance.json` jsou tabulky **Seřazení aliancí – Planety** ze závěrečných tabulek hry za věky 21–112 (staženo 26. 12. 2026). Starší věky tabulku aliancí nemají; v některých věkách hra uvádí „Žádná aliance.“.

Aliance není jméno, ale skupina dvou až pěti celých ras, které spolu v daném věku hrály – hráči se v tabulkách podle aliancí nevedou, takže „kdo s kým“ lze určit jen na úrovni ras. Jeden řádek je jedna aliance v jednom věku:

```json
{
  "vek": 112,
  "poradi": 1,
  "rasy": ["Ascheni", "Goauldi"],
  "hraci": 32,
  "cp": 25,
  "pp": 6,
  "planety": 14999,
  "populace": 25480869,
  "obsazeni": 27.14,
  "rozloha": 1549876423
}
```

- 422 řádků, 78 věků s aliancí (14 věků hlásí „Žádná aliance.“).
- `rasy` jsou tak, jak je uvádí tabulka (v množném čísle); pořadí ras se mezi věky nemění, ale není abecední.
- `obsazeni` je procento obsazené rozlohy (v datech `27.14`, na webu „27,14 %“).
- `pp` chybí u věků 21–26 (tabulka ten sloupec nemá), proto je `null`; `cp` a `pp` jsou počty planet v centrech (CP) a populárních planetách (PP).
- Věky 22–112 mají stránku `/tabulky/<vek>-vek/serazeni-alianci-podle-planet`, věk 21 starý tvar `/tabulky/age021/alliances.htm`. Chybějící věky (31, 38, 43, 45, 47, 48, 70, 72, 77, 80, 83, 84 a 86–112) se stáhly živě, ostatní ze web.archive.org.
