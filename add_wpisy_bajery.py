# Dodaje wpisy do "Ostatnie Ulepszenia" i news w Breaking News: bajery, skoki, koszt wydruku 3D (28.12.2026).
# Uruchomienie: python add_wpisy_bajery.py (tym samym Pythonem co aplikacja).
# Wpisy o tytule, który już jest w bazie, są pomijane - skrypt można puścić ponownie. Autor newsa: pierwszy admin.
from app import create_app

UPGRADES = [
    ('Bajery do profilu ✨',
     'Kasę $ można teraz wydać na wygląd profilu (zakładka ✨ Bajery):\n'
     '🎨 kolor nicku - od krwistego po migający i płynącą tęczę\n'
     '🔤 czcionka - komiks, pisana, piksele albo GTA\n'
     '😎 ikonka przy nicku - 🔥 🍺 🐷 💀 🚀 💎\n'
     '🖼️ ramka zdjęcia i 🌆 tło profilu, np. deszcz dolarów\n'
     '🏷️ własny tytuł pod nickiem\n'
     '♾️ kupujesz raz i masz na stałe, bajery możesz przełączać, ile chcesz'),
    ('Bukmacher: skoki narciarskie 🎿',
     'Do F1 i Ligi Mistrzów dochodzą skoki - konkursy indywidualne mężczyzn:\n'
     '🏆 kto wygra konkurs i 🇵🇱 kto będzie najlepszym Polakiem\n'
     '🏁 rozliczenie samo po oficjalnych wynikach FIS\n'
     '↩️ konkurs odwołany albo ex aequo - stawki wracają'),
    ('Druk 3D: ile to będzie kosztować? 💰',
     'Przy propozycji wydruku widać orientacyjny koszt filamentu i prądu:\n'
     '🧮 kwota liczy się na żywo w formularzu - zależy od modelu, filamentu i liczby sztuk\n'
     '📋 jest też na stronie propozycji i na liście, również przy starszych wpisach\n'
     '⚠️ to szacunek - prawdziwy wydruk może wyjść trochę inaczej'),
    ('Zakłady na głównej i opis gwiazdek ⭐',
     'Kilka mniejszych rzeczy:\n'
     '🎲 karta „Obstawiaj” na stronie głównej - postawisz bez szukania zakładu\n'
     '⚡ w „Co się dzieje” widać, kto ile i na co postawił\n'
     '⭐ w Hall of Fame jest opis, jak liczą się gwiazdki poszukiwania i ile brakuje Ci do następnej'),
]

NEWS_TITLE = '✨ PODRASUJ PROFIL ZA KASĘ – BAJERY, SKOKI U BUKMACHERA I CENNIK DRUKU 3D! 🎿'
NEWS_IMAGE = 'static/images/bajery.svg'
NEWS_TEXT = (
    'Kasa $ leży i się kurzy? No to mamy na co ją przewalić. 💸\n\n'
    '✨ BAJERY DO PROFILU (zakładka Bajery)\n'
    'Niech wszyscy widzą, kto tu ma hajs:\n'
    '🎨 Kolor nicku – krwisty, neon, złoty, migający albo tęcza\n'
    '🔤 Czcionka – komiks, pisana, piksele albo prosto z GTA\n'
    '😎 Ikonka przy nicku – 🔥 🍺 🐷 💀 🚀 💎\n'
    '🖼️ Ramka zdjęcia – ze zdjęciem w ogniu włącznie\n'
    '🌆 Tło profilu – Vice City, gwiazdy albo deszcz dolarów\n'
    '🏷️ Własny tytuł pod nickiem – wpisujesz, co chcesz\n'
    'Ceny od 1 000 $ do 10 000 $. Kupujesz raz, masz na stałe. Tylko pamiętaj: hajs wydany na tęczę to hajs niewydany na Tyskie. 🍺\n\n'
    '🎿 SKOKI U BUKMACHERA\n'
    'Kto wygra konkurs i kto będzie najlepszym Polakiem? Zakłady pojawiają się same i same się rozliczają. '
    'Na start Oberstdorf – stawki do wtorku 29.12, do 16:30!\n'
    'Najbliższe zakłady są teraz od razu na stronie głównej, a w „Co się dzieje” widać, kto ile i na co postawił. Żadnego ukrywania się.\n\n'
    '🖨️ DRUK 3D – ILE TO KOSZTUJE?\n'
    'Koniec pytania „ile Ci wiszę?”. Przy propozycji wydruku od razu widać orientacyjny koszt filamentu i prądu.\n\n'
    '⭐ A jak zastanawiasz się, skąd się biorą gwiazdki przy nickach – w Hall of Fame jest już opis.\n\n'
    'Dostępne wymówki po zakupach:\n'
    '🌈 „Tęcza była w promocji”\n'
    '🐷 „Świnia to inwestycja”\n'
    '💸 „I tak bym przegrał w kasynie”\n\n'
    'Kto pierwszy będzie migał? 👀'
)
assert len(NEWS_TITLE) <= 200 and len(NEWS_TEXT) <= 2000, len(NEWS_TEXT)

app = create_app()

with app.app_context():
    db = app.extensions['sqlalchemy']
    models = {m.class_.__name__: m.class_ for m in db.Model.registry.mappers}
    Upgrade, News, User = models['Upgrade'], models['News'], models['User']

    print(f"Baza: {app.config['SQLALCHEMY_DATABASE_URI']}")
    added = 0
    for title, description in reversed(UPGRADES):
        if Upgrade.query.filter_by(title=title).first():
            print(f'  pominięto (już jest): {title}')
            continue
        db.session.add(Upgrade(title=title, description=description))
        db.session.commit()
        added += 1
        print(f'  dodano ulepszenie: {title}')
    if News.query.filter_by(title=NEWS_TITLE).first():
        print('  pominięto news (już jest)')
    else:
        admin = User.query.filter(User.is_admin != '0').order_by(User.id).first()
        db.session.add(News(title=NEWS_TITLE, description=NEWS_TEXT, file_path=NEWS_IMAGE, created_by=str(admin.id)))
        db.session.commit()
        added += 1
        print('  dodano news')
    print(f'Gotowe, dodano {added}.')
