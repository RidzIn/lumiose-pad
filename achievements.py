"""
Live Achievement Engine for Lumiose-Pad (Pokémon Legends: Z-A).
Computes 61 achievements (Wild Zones 1-20, Mega Stones, Canari Plushies, TMs,
Story/Quests, Mable Research, Z-A Royale, Pokédex, Thematic Sets, Alphas,
Shinies, IVs, Levels, Economy, Platinum) directly from decrypted SAV9ZA save data.
"""
import json
import os
import sys

if getattr(sys, "frozen", False):
    _exe_dir = os.path.dirname(sys.executable)
    BASE_DIR = _exe_dir if os.path.isdir(os.path.join(_exe_dir, "data")) else getattr(sys, "_MEIPASS", _exe_dir)
else:
    BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_DIR = os.path.join(BASE_DIR, "data")


def _load_wild_zone_requirements():
    try:
        with open(os.path.join(DATA_DIR, "pokedex.json"), "r", encoding="utf-8") as f:
            dex = json.load(f)
        slug_to_id = {p["slug"]: p["id"] for p in dex if "slug" in p and "id" in p}
        with open(os.path.join(DATA_DIR, "zones.json"), "r", encoding="utf-8") as f:
            zones = json.load(f)
        wz_reqs = []
        for z in zones:
            if str(z.get("id", "")).startswith("wz-") and z.get("spawns"):
                ids = {slug_to_id[sp["slug"]] for sp in z["spawns"] if sp.get("slug") in slug_to_id}
                if ids:
                    wz_reqs.append((z["id"], ids))
        return wz_reqs
    except Exception:
        return []


def _load_mega_eligible_ids() -> set:
    try:
        with open(os.path.join(DATA_DIR, "megas.json"), "r", encoding="utf-8") as f:
            megas = json.load(f)
        return {int(m["id"]) for m in megas if m.get("id")}
    except Exception:
        return set()


WILD_ZONE_REQS = _load_wild_zone_requirements()
MEGA_ELIGIBLE_IDS = _load_mega_eligible_ids()

KALOS_STARTER_GROUPS = [{650, 651, 652}, {653, 654, 655}, {656, 657, 658}]
KANTO_STARTER_GROUPS = [{1, 2, 3}, {4, 5, 6}, {7, 8, 9}]
ZA_STARTER_GROUPS = [{152, 153, 154}, {498, 499, 500}, {158, 159, 160}]
FOSSIL_GROUPS = [{696, 697}, {698, 699}, {142}]
PSEUDO_GROUPS = [
    {147, 148, 149}, {246, 247, 248}, {371, 372, 373},
    {374, 375, 376}, {443, 444, 445}, {704, 705, 706},
]
EEVEELUTION_IDS = {134, 135, 136, 196, 197, 470, 471, 700}
KALOS_LEGEND_TRIO = {716, 717, 718}
LEGENDARY_IDS = {150, 716, 717, 718, 719}


ACH_EN = {
    "welcome_lumiose": ("Ticket to Lumiose", "Arrive at Lumiose Station and begin your Z-A adventure."),
    "first_partner": ("First Partner", "Receive your first Pokémon into the active party."),
    "into_the_city": ("Big City Lights", "Leave Lumiose Station and step into Lumiose City."),
    "quests_10": ("First Errands", "Progress or complete 10 story and side missions in Lumiose."),
    "quests_30": ("Lumiose Hero", "Progress or complete 30 story and side missions."),
    "quests_60": ("Z-A Chronicles", "Progress or complete 60 missions and city events."),
    "quests_100": ("Street Protector", "Complete 100 story and side missions across Lumiose."),
    "quests_140": ("Mission Master", "Complete 140 story and side missions across the city."),
    "wz_clear_1": ("First Sweep", "Complete any 1 Wild Zone 100% (catch all species in the zone)."),
    "wz_clear_5": ("Lumiose Ranger", "Complete 5 Wild Zones 100%."),
    "wz_clear_10": ("Sector Commander", "Complete 10 Wild Zones 100%."),
    "wz_clear_15": ("Lumiose Sweeper", "Complete 15 Wild Zones 100%."),
    "wz_clear_all": ("Ultimate Ecologist", "Complete all 20 Lumiose Wild Zones 100%."),
    "megastones_5": ("First Mega Set", "Collect 5 Mega Stones in your Bag."),
    "megastones_15": ("Mega Hunter", "Collect 15 Mega Stones in your Bag."),
    "megastones_30": ("Quasartico Vault", "Collect 30 Mega Stones in your Bag."),
    "megastones_50": ("Lord of Mega Evolution", "Collect 50 Mega Stones in your Bag."),
    "plush_3": ("Plush Enthusiast", "Trade Colorful Screws for 3 Canari Plushies at Racine Construction."),
    "plush_8": ("Canari Fan", "Collect 8 Canari Plushies for passive buffs."),
    "plush_15": ("Complete Canari Set", "Upgrade all 15 Canari Plushies (all 5 colors to Lv. 3)."),
    "tms_30": ("Dojo Apprentice", "Collect 30 different TMs across the city and quests."),
    "tms_60": ("TM Collector", "Collect 60 different TMs."),
    "tms_90": ("Move Archivist", "Collect 90 different TMs across Lumiose."),
    "mable_5": ("Mable's Assistant", "Reach Level 5 in Mable's Research."),
    "mable_15": ("Senior Researcher", "Reach Level 15 in Mable's Research."),
    "mable_30": ("Lumiose Professor", "Reach Level 30 in Mable's Research."),
    "royale_1": ("Night Challenger", "Win your first battle in Infinite Z-A Royale."),
    "royale_10": ("King of the Night", "Win 10 battles in Infinite Z-A Royale."),
    "royale_medals": ("Medal Collector", "Earn 10 Prize Medals in Z-A Royale."),
    "full_squad": ("Full Squad", "Assemble a full active party of 6 Pokémon."),
    "mega_ready": ("Mega Potential", "Have a Mega-eligible Pokémon in your active party."),
    "mega_squad": ("Mega Squad", "Have 3+ Mega-eligible Pokémon in your party at once."),
    "mega_collector": ("Mega Arsenal", "Catch 15 different Mega-eligible Pokémon species."),
    "seen_50": ("Keen Tourist", "See 50 different Pokémon species in Lumiose."),
    "dex_10": ("Junior Researcher", "Catch 10 different Pokémon species."),
    "dex_30": ("Wild Zone Hunter", "Catch 30 different Pokémon species."),
    "dex_75": ("Lumiose Expert", "Catch 75 different Pokémon species."),
    "dex_150": ("Z-A Pokédex Master", "Catch 150 different Pokémon species."),
    "eevee_4": ("Eevee Family", "Collect 4 different Eevee evolutions (out of 8)."),
    "eevee_8": ("Eeveelution Master", "Collect all 8 Eevee evolutions from Vaporeon to Sylveon."),
    "kalos_starter": ("Kalos Legacy", "Catch a Kalos starter (Froakie, Fennekin, or Chespin)."),
    "kalos_trio": ("Kalos Trio", "Collect all 3 Kalos starters (Chespin, Fennekin, and Froakie)."),
    "kanto_starter": ("Kanto Classic", "Catch a Kanto starter (Charmander, Squirtle, or Bulbasaur)."),
    "kanto_trio": ("Kanto Trio", "Collect all 3 Kanto starters (Bulbasaur, Charmander, and Squirtle)."),
    "za_trio": ("Z-A Trio", "Collect all 3 Z-A starters (Chikorita, Tepig, and Totodile)."),
    "fossils_all": ("Paleontologist", "Restore all 3 fossils from Stone Emporium (Tyrunt, Amaura, Aerodactyl)."),
    "pseudo_legend": ("Titan Tamer", "Catch a pseudo-legendary (Gible, Larvitar, Bagon, Dratini, Beldum, Goomy)."),
    "pseudo_army": ("Army of Titans", "Collect 4 different pseudo-legendary lines (Garchomp, Tyranitar, Salamence, Metagross, Dragonite, Goodra)."),
    "legendary_catch": ("Lumiose Myth", "Catch a Legendary Pokémon (Zygarde, Xerneas, Yveltal, etc.)."),
    "kalos_guardians": ("Guardians of Kalos", "Catch the entire Legendary trio: Xerneas, Yveltal, and Zygarde."),
    "first_alpha": ("Alpha Tamer", "Catch your first Alpha Pokémon."),
    "alpha_pack": ("Predator Pack", "Collect 5 Alpha Pokémon across your Party and Poké Box."),
    "first_shiny": ("Starlight Luck", "Catch a Shiny Pokémon in Lumiose City."),
    "golden_genes": ("Golden Genes", "Own a Pokémon with at least 5 perfect IV stats (31)."),
    "level_25": ("Baptism of Fire", "Train any Pokémon to Level 25."),
    "level_50": ("Z-A Royale Veteran", "Train any Pokémon to Level 50."),
    "level_100": ("Absolute Limit", "Train any Pokémon to Level 100."),
    "money_50k": ("Lumiose Trendsetter", "Save up 50,000 ₽ for Mega Stones and boutiques."),
    "money_250k": ("Quasartico Tycoon", "Save up 250,000 ₽ in your trainer wallet."),
    "box_20": ("Well-Stocked Trainer", "Store 20 Pokémon in your Poké Box."),
    "platinum_za": ("Legend of Lumiose (Platinum)", "Unlock all 60 other Lumiose-Pad achievements."),
}

SPOILER_ACH_IDS = {
    "wz_clear_all",
    "plush_3",
    "plush_8",
    "plush_15",
    "royale_1",
    "royale_10",
    "royale_medals",
    "kalos_starter",
    "kalos_trio",
    "kanto_starter",
    "kanto_trio",
    "za_trio",
    "fossils_all",
    "pseudo_legend",
    "pseudo_army",
    "legendary_catch",
    "kalos_guardians",
    "eevee_8",
}


def evaluate_achievements(sv: dict) -> dict:
    if not sv or not sv.get("ok"):
        return {"unlocked_count": 0, "total_count": 0, "points": 0, "max_points": 0, "list": []}

    caught = set(sv.get("caught", []))
    seen = set(sv.get("seen", []))
    party = sv.get("party", [])
    box = sv.get("box", [])
    bag = sv.get("bag", [])
    all_mons = party + box
    money = int(sv.get("money", 0))
    coords = sv.get("coords") or {}
    map_name = coords.get("map", "")

    mable_lv = int(sv.get("mable_level", 0))
    royale_wins = int(sv.get("royale_wins", 0))
    royale_medals = int(sv.get("royale_medals", 0))
    quests = int(sv.get("quests_progressed", 0))

    n_caught = len(caught)
    n_seen = len(seen)
    n_party = len(party)
    n_box = len(box)
    n_alphas = sum(1 for m in all_mons if m.get("alpha"))
    n_shinies = sum(1 for m in all_mons if m.get("shiny"))
    max_lv = max((m.get("level", 0) for m in all_mons), default=0)
    max_best_ivs = max((sum(1 for v in m.get("ivs", {}).values() if v == 31) for m in all_mons), default=0)
    mega_in_party = sum(1 for m in party if m.get("id") in MEGA_ELIGIBLE_IDS)
    mega_in_dex = len(caught & MEGA_ELIGIBLE_IDS)

    # New map & bag clearing metrics
    wz_cleared = sum(1 for _, req_ids in WILD_ZONE_REQS if req_ids.issubset(caught))
    wz_total = len(WILD_ZONE_REQS) or 20
    n_mega_stones = sum(1 for it in bag if it.get("pocket") == 7)
    n_tms = sum(1 for it in bag if it.get("pocket") == 6)
    n_plushies = sum(1 for it in bag if 2620 <= int(it.get("id", 0)) <= 2634)

    kalos_cnt = sum(1 for g in KALOS_STARTER_GROUPS if caught & g)
    kanto_cnt = sum(1 for g in KANTO_STARTER_GROUPS if caught & g)
    za_cnt = sum(1 for g in ZA_STARTER_GROUPS if caught & g)
    fossil_cnt = sum(1 for g in FOSSIL_GROUPS if caught & g)
    pseudo_cnt = sum(1 for g in PSEUDO_GROUPS if caught & g)
    eevee_cnt = len(caught & EEVEELUTION_IDS)
    kalos_trio_cnt = len(caught & KALOS_LEGEND_TRIO)
    has_legend = bool(caught & LEGENDARY_IDS)
    left_station = bool(map_name) and not map_name.startswith("t1_ev")

    defs = [
        # --- СЮЖЕТ И МИССИИ ---
        {
            "id": "welcome_lumiose", "title": "Билет в Люмиос", "tier": "bronze", "pts": 10, "icon": "🚆",
            "desc": "Прибыть на вокзал Люмиос-Сити и начать приключение Z-A.",
            "cur": 1, "target": 1, "unlocked": True,
        },
        {
            "id": "first_partner", "title": "Первый напарник", "tier": "bronze", "pts": 15, "icon": "⚡",
            "desc": "Получить первого покемона в активную команду.",
            "cur": min(1, n_party), "target": 1, "unlocked": n_party >= 1,
        },
        {
            "id": "into_the_city", "title": "Огни большого города", "tier": "bronze", "pts": 15, "icon": "🗼",
            "desc": "Выйти с вокзала в открытый Люмиос-Сити.",
            "cur": 1 if left_station else 0, "target": 1, "unlocked": left_station,
        },
        {
            "id": "quests_10", "title": "Первые поручения", "tier": "bronze", "pts": 20, "icon": "📜",
            "desc": "Продвинуться или завершить 10 сюжетных и побочных миссий Люмиоса.",
            "cur": min(10, quests), "target": 10, "unlocked": quests >= 10,
        },
        {
            "id": "quests_30", "title": "Герой Люмиоса", "tier": "silver", "pts": 40, "icon": "🗺️",
            "desc": "Продвинуться или завершить 30 сюжетных и побочных миссий.",
            "cur": min(30, quests), "target": 30, "unlocked": quests >= 30,
        },
        {
            "id": "quests_60", "title": "Хроники Z-A", "tier": "gold", "pts": 65, "icon": "🏛️",
            "desc": "Продвинуться или завершить 60 миссий и событий в городе.",
            "cur": min(60, quests), "target": 60, "unlocked": quests >= 60,
        },
        {
            "id": "quests_100", "title": "Защитник улиц", "tier": "gold", "pts": 80, "icon": "🛡️",
            "desc": "Закрыть 100 сюжетных и побочных миссий Люмиоса.",
            "cur": min(100, quests), "target": 100, "unlocked": quests >= 100,
        },
        {
            "id": "quests_140", "title": "Мастер поручений", "tier": "gold", "pts": 100, "icon": "🎖️",
            "desc": "Закрыть 140 сюжетных и побочных миссий по всему городу.",
            "cur": min(140, quests), "target": 140, "unlocked": quests >= 140,
        },

        # --- ЗАЧИСТКА ДИКИХ ЗОН (WILD ZONES 1-20) ---
        {
            "id": "wz_clear_1", "title": "Первая зачистка", "tier": "bronze", "pts": 20, "icon": "🌱",
            "desc": "Полностью закрыть любую 1 Дикую Зону на 100% (поймать всех покемонов зоны).",
            "cur": min(1, wz_cleared), "target": 1, "unlocked": wz_cleared >= 1,
        },
        {
            "id": "wz_clear_5", "title": "Рейнджер Люмиоса", "tier": "silver", "pts": 35, "icon": "🌿",
            "desc": "Полностью закрыть 5 Диких Зон на 100%.",
            "cur": min(5, wz_cleared), "target": 5, "unlocked": wz_cleared >= 5,
        },
        {
            "id": "wz_clear_10", "title": "Хозяин секторов", "tier": "silver", "pts": 50, "icon": "🧭",
            "desc": "Полностью закрыть 10 Диких Зон на 100%.",
            "cur": min(10, wz_cleared), "target": 10, "unlocked": wz_cleared >= 10,
        },
        {
            "id": "wz_clear_15", "title": "Чистильщик Люмиоса", "tier": "gold", "pts": 75, "icon": "🗺️",
            "desc": "Полностью закрыть 15 Диких Зон на 100%.",
            "cur": min(15, wz_cleared), "target": 15, "unlocked": wz_cleared >= 15,
        },
        {
            "id": "wz_clear_all", "title": "Абсолютный эколог", "tier": "gold", "pts": 110, "icon": "🌳",
            "desc": f"Полностью закрыть все {wz_total} Диких Зон Люмиоса на 100%.",
            "cur": min(wz_total, wz_cleared), "target": wz_total, "unlocked": wz_cleared >= wz_total,
        },

        # --- МЕГА-КАМНИ, КУКЛЫ КАНАРИ, ТМ (ЗАЧИСТКА КАРТЫ) ---
        {
            "id": "megastones_5", "title": "Первый набор Мег", "tier": "bronze", "pts": 20, "icon": "💎",
            "desc": "Собрать 5 Мега-камней в сумке.",
            "cur": min(5, n_mega_stones), "target": 5, "unlocked": n_mega_stones >= 5,
        },
        {
            "id": "megastones_15", "title": "Охотник за Мегами", "tier": "silver", "pts": 40, "icon": "🔮",
            "desc": "Собрать 15 Мега-камней в сумке.",
            "cur": min(15, n_mega_stones), "target": 15, "unlocked": n_mega_stones >= 15,
        },
        {
            "id": "megastones_30", "title": "Сокровищница Quasartico", "tier": "gold", "pts": 70, "icon": "✨",
            "desc": "Собрать 30 Мега-камней в сумке.",
            "cur": min(30, n_mega_stones), "target": 30, "unlocked": n_mega_stones >= 30,
        },
        {
            "id": "megastones_50", "title": "Повелитель Мега-эволюций", "tier": "gold", "pts": 100, "icon": "🌌",
            "desc": "Собрать 50 Мега-камней в сумке.",
            "cur": min(50, n_mega_stones), "target": 50, "unlocked": n_mega_stones >= 50,
        },
        {
            "id": "plush_3", "title": "Любитель кукол", "tier": "bronze", "pts": 20, "icon": "🧸",
            "desc": "Обменять Цветные Винты на 3 куклы Canari Plush в Racine Construction.",
            "cur": min(3, n_plushies), "target": 3, "unlocked": n_plushies >= 3,
        },
        {
            "id": "plush_8", "title": "Фанат Канари", "tier": "silver", "pts": 45, "icon": "🎀",
            "desc": "Собрать 8 кукол Canari Plush для пассивных баффов.",
            "cur": min(8, n_plushies), "target": 8, "unlocked": n_plushies >= 8,
        },
        {
            "id": "plush_15", "title": "Полный комплект Канари", "tier": "gold", "pts": 85, "icon": "👑",
            "desc": "Прокачать все 15 кукол Canari Plush (все 5 цветов до Ур. 3).",
            "cur": min(15, n_plushies), "target": 15, "unlocked": n_plushies >= 15,
        },
        {
            "id": "tms_30", "title": "Ученик Додзё", "tier": "bronze", "pts": 20, "icon": "💿",
            "desc": "Собрать 30 разных ТМ по городу и квестам.",
            "cur": min(30, n_tms), "target": 30, "unlocked": n_tms >= 30,
        },
        {
            "id": "tms_60", "title": "Коллекционер ТМ", "tier": "silver", "pts": 40, "icon": "📀",
            "desc": "Собрать 60 разных ТМ.",
            "cur": min(60, n_tms), "target": 60, "unlocked": n_tms >= 60,
        },
        {
            "id": "tms_90", "title": "Архивариус приёмов", "tier": "gold", "pts": 75, "icon": "📼",
            "desc": "Собрать 90 разных ТМ по всему Люмиосу.",
            "cur": min(90, n_tms), "target": 90, "unlocked": n_tms >= 90,
        },

        # --- ИССЛЕДОВАНИЯ МАБЛ ---
        {
            "id": "mable_5", "title": "Ассистент Мабл", "tier": "bronze", "pts": 20, "icon": "🔬",
            "desc": "Достичь 5-го уровня исследований Мабл (Mable's Research).",
            "cur": min(5, mable_lv), "target": 5, "unlocked": mable_lv >= 5,
        },
        {
            "id": "mable_15", "title": "Старший исследователь", "tier": "silver", "pts": 40, "icon": "🧪",
            "desc": "Достичь 15-го уровня исследований Мабл.",
            "cur": min(15, mable_lv), "target": 15, "unlocked": mable_lv >= 15,
        },
        {
            "id": "mable_30", "title": "Профессор Люмиоса", "tier": "gold", "pts": 75, "icon": "🎓",
            "desc": "Достичь 30-го уровня исследований Мабл.",
            "cur": min(30, mable_lv), "target": 30, "unlocked": mable_lv >= 30,
        },

        # --- Z-A ROYALE ---
        {
            "id": "royale_1", "title": "Ночной претендент", "tier": "silver", "pts": 35, "icon": "🌙",
            "desc": "Одержать первую победу в Infinite Z-A Royale.",
            "cur": min(1, royale_wins), "target": 1, "unlocked": royale_wins >= 1,
        },
        {
            "id": "royale_10", "title": "Король ночи", "tier": "gold", "pts": 75, "icon": "👑",
            "desc": "Одержать 10 побед в Infinite Z-A Royale.",
            "cur": min(10, royale_wins), "target": 10, "unlocked": royale_wins >= 10,
        },
        {
            "id": "royale_medals", "title": "Коллекционер медалей", "tier": "silver", "pts": 40, "icon": "🏅",
            "desc": "Заработать 10 призовых медалей Z-A Royale.",
            "cur": min(10, royale_medals), "target": 10, "unlocked": royale_medals >= 10,
        },

        # --- КОМАНДА И МЕГА-ЭВОЛЮЦИИ ---
        {
            "id": "full_squad", "title": "Полный отряд", "tier": "bronze", "pts": 20, "icon": "🎒",
            "desc": "Собрать полную команду из 6 покемонов.",
            "cur": min(6, n_party), "target": 6, "unlocked": n_party >= 6,
        },
        {
            "id": "mega_ready", "title": "Мега-потенциал", "tier": "bronze", "pts": 20, "icon": "✨",
            "desc": "Иметь в команде покемона, способного к Мега-эволюции.",
            "cur": min(1, mega_in_party), "target": 1, "unlocked": mega_in_party >= 1,
        },
        {
            "id": "mega_squad", "title": "Мега-отряд", "tier": "silver", "pts": 45, "icon": "💠",
            "desc": "Собрать в команде сразу 3+ покемонов с Мега-эволюцией.",
            "cur": min(3, mega_in_party), "target": 3, "unlocked": mega_in_party >= 3,
        },
        {
            "id": "mega_collector", "title": "Арсенал Мега-покемонов", "tier": "gold", "pts": 65, "icon": "🧬",
            "desc": "Поймать 15 разных видов покемонов, способных к Мега-эволюции.",
            "cur": min(15, mega_in_dex), "target": 15, "unlocked": mega_in_dex >= 15,
        },

        # --- ПОКЕДЕКС И ФАНОВЫЕ СЕТЫ ---
        {
            "id": "seen_50", "title": "Глазастый турист", "tier": "bronze", "pts": 15, "icon": "👀",
            "desc": "Увидеть 50 разных видов покемонов в Люмиосе.",
            "cur": min(50, n_seen), "target": 50, "unlocked": n_seen >= 50,
        },
        {
            "id": "dex_10", "title": "Юный исследователь", "tier": "bronze", "pts": 20, "icon": "📱",
            "desc": "Поймать 10 разных видов покемонов.",
            "cur": min(10, n_caught), "target": 10, "unlocked": n_caught >= 10,
        },
        {
            "id": "dex_30", "title": "Охотник Wild Zones", "tier": "silver", "pts": 35, "icon": "🍃",
            "desc": "Поймать 30 разных видов покемонов.",
            "cur": min(30, n_caught), "target": 30, "unlocked": n_caught >= 30,
        },
        {
            "id": "dex_75", "title": "Знаток Люмиоса", "tier": "gold", "pts": 60, "icon": "📖",
            "desc": "Поймать 75 разных видов покемонов.",
            "cur": min(75, n_caught), "target": 75, "unlocked": n_caught >= 75,
        },
        {
            "id": "dex_150", "title": "Мастер Покедекса Z-A", "tier": "gold", "pts": 90, "icon": "📚",
            "desc": "Поймать 150 разных видов покемонов.",
            "cur": min(150, n_caught), "target": 150, "unlocked": n_caught >= 150,
        },
        {
            "id": "eevee_4", "title": "Семья Иви", "tier": "silver", "pts": 40, "icon": "🦊",
            "desc": "Собрать 4 разные эволюции Eevee (из 8).",
            "cur": min(4, eevee_cnt), "target": 4, "unlocked": eevee_cnt >= 4,
        },
        {
            "id": "eevee_8", "title": "Мастер Ивилюций", "tier": "gold", "pts": 85, "icon": "🌈",
            "desc": "Собрать все 8 эволюций Eevee от Vaporeon до Sylveon.",
            "cur": min(8, eevee_cnt), "target": 8, "unlocked": eevee_cnt >= 8,
        },
        {
            "id": "kalos_starter", "title": "Наследие Калоса", "tier": "silver", "pts": 25, "icon": "🐸",
            "desc": "Поймать стартовика Калоса (Froakie, Fennekin или Chespin).",
            "cur": min(1, kalos_cnt), "target": 1, "unlocked": kalos_cnt >= 1,
        },
        {
            "id": "kalos_trio", "title": "Трио Калоса", "tier": "silver", "pts": 45, "icon": "⚜️",
            "desc": "Собрать всех 3 стартовиков Калоса (Chespin, Fennekin и Froakie).",
            "cur": min(3, kalos_cnt), "target": 3, "unlocked": kalos_cnt >= 3,
        },
        {
            "id": "kanto_starter", "title": "Классика Канто", "tier": "silver", "pts": 25, "icon": "🔥",
            "desc": "Поймать стартовика Канто (Charmander, Squirtle или Bulbasaur).",
            "cur": min(1, kanto_cnt), "target": 1, "unlocked": kanto_cnt >= 1,
        },
        {
            "id": "kanto_trio", "title": "Трио Канто", "tier": "silver", "pts": 45, "icon": "🐢",
            "desc": "Собрать всех 3 стартовиков Канто (Bulbasaur, Charmander и Squirtle).",
            "cur": min(3, kanto_cnt), "target": 3, "unlocked": kanto_cnt >= 3,
        },
        {
            "id": "za_trio", "title": "Трио Z-A", "tier": "silver", "pts": 45, "icon": "🐊",
            "desc": "Собрать всех 3 стартовиков Z-A (Chikorita, Tepig и Totodile).",
            "cur": min(3, za_cnt), "target": 3, "unlocked": za_cnt >= 3,
        },
        {
            "id": "fossils_all", "title": "Палеонтолог", "tier": "silver", "pts": 50, "icon": "🦴",
            "desc": "Воскресить все 3 окаменелости из Stone Emporium (Tyrunt, Amaura, Aerodactyl).",
            "cur": min(3, fossil_cnt), "target": 3, "unlocked": fossil_cnt >= 3,
        },
        {
            "id": "pseudo_legend", "title": "Повелитель титанов", "tier": "silver", "pts": 35, "icon": "🐉",
            "desc": "Поймать псевдо-легендарного (Gible, Larvitar, Bagon, Dratini, Beldum, Goomy).",
            "cur": min(1, pseudo_cnt), "target": 1, "unlocked": pseudo_cnt >= 1,
        },
        {
            "id": "pseudo_army", "title": "Армия титанов", "tier": "gold", "pts": 75, "icon": "🦖",
            "desc": "Собрать 4 разные псевдо-легендарные ветки (Garchomp, Tyranitar, Salamence, Metagross, Dragonite, Goodra).",
            "cur": min(4, pseudo_cnt), "target": 4, "unlocked": pseudo_cnt >= 4,
        },
        {
            "id": "legendary_catch", "title": "Миф Люмиоса", "tier": "gold", "pts": 80, "icon": "🌠",
            "desc": "Поймать легендарного покемона (Zygarde, Xerneas, Yveltal и др.).",
            "cur": 1 if has_legend else 0, "target": 1, "unlocked": has_legend,
        },
        {
            "id": "kalos_guardians", "title": "Хранители Калоса", "tier": "gold", "pts": 100, "icon": "🦌",
            "desc": "Поймать всю легендарную троицу: Xerneas, Yveltal и Zygarde.",
            "cur": min(3, kalos_trio_cnt), "target": 3, "unlocked": kalos_trio_cnt >= 3,
        },

        # --- БОЙЦЫ, АЛЬФЫ, ШАЙНИ, IV ---
        {
            "id": "first_alpha", "title": "Укротитель Альфы", "tier": "silver", "pts": 35, "icon": "💢",
            "desc": "Поймать своего первого Альфа-покемона.",
            "cur": min(1, n_alphas), "target": 1, "unlocked": n_alphas >= 1,
        },
        {
            "id": "alpha_pack", "title": "Стая хищников", "tier": "gold", "pts": 60, "icon": "🐺",
            "desc": "Собрать 5 Альфа-покемонов в команде и Покебоксе.",
            "cur": min(5, n_alphas), "target": 5, "unlocked": n_alphas >= 5,
        },
        {
            "id": "first_shiny", "title": "Звёздная удача", "tier": "gold", "pts": 80, "icon": "🌟",
            "desc": "Поймать Shiny-покемона в Люмиос-Сити.",
            "cur": min(1, n_shinies), "target": 1, "unlocked": n_shinies >= 1,
        },
        {
            "id": "golden_genes", "title": "Золотые гены", "tier": "gold", "pts": 60, "icon": "💠",
            "desc": "Иметь покемона минимум с 5 идеальными статами IV (31).",
            "cur": min(5, max_best_ivs), "target": 5, "unlocked": max_best_ivs >= 5,
        },
        {
            "id": "level_25", "title": "Боевое крещение", "tier": "bronze", "pts": 20, "icon": "🥊",
            "desc": "Прокачать любого покемона до 25-го уровня.",
            "cur": min(25, max_lv), "target": 25, "unlocked": max_lv >= 25,
        },
        {
            "id": "level_50", "title": "Ветеран Z-A Royale", "tier": "silver", "pts": 35, "icon": "⚔️",
            "desc": "Прокачать любого покемона до 50-го уровня.",
            "cur": min(50, max_lv), "target": 50, "unlocked": max_lv >= 50,
        },
        {
            "id": "level_100", "title": "Абсолютный предел", "tier": "gold", "pts": 80, "icon": "💯",
            "desc": "Прокачать любого покемона до 100-го уровня.",
            "cur": min(100, max_lv), "target": 100, "unlocked": max_lv >= 100,
        },

        # --- ЭКОНОМИКА И ХРАНИЛИЩЕ ---
        {
            "id": "money_50k", "title": "Люмиосский модник", "tier": "bronze", "pts": 20, "icon": "💰",
            "desc": "Накопить 50 000 ₽ на Мега-камни и бутики.",
            "cur": min(50000, money), "target": 50000, "unlocked": money >= 50000,
        },
        {
            "id": "money_250k", "title": "Магнат Quasartico", "tier": "silver", "pts": 45, "icon": "🏦",
            "desc": "Накопить 250 000 ₽ на счету тренера.",
            "cur": min(250000, money), "target": 250000, "unlocked": money >= 250000,
        },
        {
            "id": "box_20", "title": "Запасливый тренер", "tier": "bronze", "pts": 20, "icon": "📦",
            "desc": "Собрать 20 покемонов в Покебоксе.",
            "cur": min(20, n_box), "target": 20, "unlocked": n_box >= 20,
        },
    ]

    unlocked_non_plat = sum(1 for a in defs if a["unlocked"])
    defs.append({
        "id": "platinum_za", "title": "Легенда Люмиоса (Платина)", "tier": "platinum", "pts": 250, "icon": "🏆",
        "desc": f"Открыть все остальные {len(defs)} достижений Lumiose-Pad.",
        "cur": unlocked_non_plat, "target": len(defs), "unlocked": unlocked_non_plat == len(defs),
    })

    for a in defs:
        a["spoiler"] = a["id"] in SPOILER_ACH_IDS
        en_pair = ACH_EN.get(a["id"])
        if en_pair:
            a["title_en"], a["desc_en"] = en_pair

    pts = sum(a["pts"] for a in defs if a["unlocked"])
    max_pts = sum(a["pts"] for a in defs)
    return {
        "unlocked_count": sum(1 for a in defs if a["unlocked"]),
        "total_count": len(defs),
        "points": pts,
        "max_points": max_pts,
        "list": defs,
    }
