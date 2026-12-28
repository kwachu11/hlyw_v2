# Zmienia treść newsa o bajerach z 28.12.2026 i dodaje wpisy do "Ostatnie Ulepszenia": CS2, droższe bajery, baner.
# Uruchomienie: python add_wpisy_baner.py (tym samym Pythonem co aplikacja).
# Można puścić ponownie: wpisy o tytule, który już jest, są pomijane, a news o starym tytule zmienia się tylko raz.
from app import create_app

UPGRADES = [
    ('Baner na stronie głównej 📣',
     'Nowy sposób na wydanie kasy (na dole zakładki ✨ Bajery):\n'
     '📣 Twój tekst na górze strony głównej - widzi go każdy zalogowany\n'
     '⏱️ wisi 24 godziny, jeden naraz - gdy zajęte, wchodzisz do kolejki'),
    ('Droższe bajery ✨',
     '20 nowych bajerów dla tych, którym kasa już się wysypuje:\n'
     '🎬 wejście na profil - konfetti, banknoty albo nalot śmigłowców, gdy ktoś Cię odwiedzi\n'
     '🏆 wyróżniony wiersz w rankingach - neonowy, płonący albo złoty\n'
     '🎨 nowe kolory i czcionki nicku, np. hologram\n'
     '🐉 nowe ikonki, ramki zdjęcia i tła profilu'),
    ('Bukmacher: Counter-Strike 2 🔫',
     'Można obstawiać mecze CS2 z dużych turniejów:\n'
     '🏆 typujesz, kto wygra mecz\n'
     '🤖 zakłady pojawiają się i rozliczają same\n'
     '↩️ remis albo odwołany mecz - stawki wracają'),
]

OLD_TITLE = '✨ PODRASUJ PROFIL ZA KASĘ – BAJERY, SKOKI U BUKMACHERA I CENNIK DRUKU 3D! 🎿'
NEWS_TITLE = '✨ PODRASUJ PROFIL ZA KASĘ – BAJERY, WŁASNY BANER, SKOKI I CS2 U BUKMACHERA! 🔫'
NEWS_TEXT = (
    'Kasa $ leży i się kurzy? No to mamy na co ją przewalić. 💸\n\n'
    '✨ BAJERY DO PROFILU (zakładka Bajery)\n'
    'Ponad 40 sztuk, od 1 000 $ do 50 000 $. Kupujesz raz, masz na stałe:\n'
    '🎨 Kolor i czcionka nicku – od krwistego po hologram\n'
    '😎 Ikonka przy nicku – 🔥 🍺 🐷 💎 🦈 🚁 🐉\n'
    '🖼️ Ramka zdjęcia i tło profilu – ogień, burza, skarbiec pełen złota\n'
    '🎬 Wejście na profil – ktoś Cię odwiedza, a tu lecą banknoty albo śmigłowce\n'
    '🏆 Wiersz w rankingach – złoty, żeby każdy widział, kto tu rządzi\n'
    '🏷️ Własny tytuł pod nickiem – wpisujesz, co chcesz\n\n'
    '📣 WŁASNY BANER NA STRONIE GŁÓWNEJ\n'
    'Za 20 000 $ Twój tekst wisi na samej górze przez 24 godziny. Pozdrowienia, wyzwanie, reklama sprzedaży roweru – Twoja sprawa. '
    'Wisi jeden naraz, reszta czeka w kolejce.\n\n'
    '🎿 SKOKI I 🔫 CS2 U BUKMACHERA\n'
    'Kto wygra konkurs, kto będzie najlepszym Polakiem i kto wygra mecz CS2 na dużym turnieju? '
    'Zakłady pojawiają się same i same się rozliczają. Na start Oberstdorf – stawki do wtorku 29.12, do 16:30!\n'
    'Najbliższe zakłady są też na stronie głównej, a w „Co się dzieje” widać, kto ile postawił. Żadnego ukrywania się.\n\n'
    '🖨️ DRUK 3D – ILE TO KOSZTUJE?\n'
    'Przy propozycji wydruku od razu widać orientacyjny koszt filamentu i prądu.\n\n'
    '⭐ Skąd się biorą gwiazdki przy nickach? Opis jest w Hall of Fame.\n\n'
    'Dostępne wymówki po zakupach:\n'
    '🐉 „Smok to inwestycja”\n'
    '📣 „Baner sam się zwróci”\n'
    '💸 „I tak bym przegrał w kasynie”\n\n'
    'Kto pierwszy powiesi baner? 👀'
)
assert len(NEWS_TITLE) <= 200 and len(NEWS_TEXT) <= 2000, len(NEWS_TEXT)

app = create_app()

with app.app_context():
    db = app.extensions['sqlalchemy']
    models = {m.class_.__name__: m.class_ for m in db.Model.registry.mappers}
    Upgrade, News = models['Upgrade'], models['News']

    print(f"Baza: {app.config['SQLALCHEMY_DATABASE_URI']}")
    for title, description in reversed(UPGRADES):
        if Upgrade.query.filter_by(title=title).first():
            print(f'  pominięto (już jest): {title}')
            continue
        db.session.add(Upgrade(title=title, description=description))
        db.session.commit()
        print(f'  dodano ulepszenie: {title}')
    news = News.query.filter_by(title=OLD_TITLE).first()
    if news:
        news.title, news.description = NEWS_TITLE, NEWS_TEXT
        db.session.commit()
        print(f'  zmieniono news nr {news.id}')
    else:
        print('  news bez zmian (nie ma newsa o starym tytule)')
