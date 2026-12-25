# Dodaje wpis do "Ostatnie Ulepszenia" o zakładach na F1 i Ligę Mistrzów (25.12.2026).
# Uruchomienie: python add_upgrades_sport.py (tym samym Pythonem co aplikacja).
# Wpisy o tytule, który już jest w bazie, są pomijane - skrypt można puścić ponownie.
from app import create_app

UPGRADES = [
    ('Bukmacher: F1 i Liga Mistrzów 🏎️⭐',
     'U Bukmachera można obstawiać prawdziwy sport - zakłady pojawiają się same na kilka dni przed startem:\n'
     '🏎️ F1 - każdy wyścig: kto wygra, który zespół wygra i kto zdobędzie pole position (od sezonu 2027, start w marcu)\n'
     '⭐ Liga Mistrzów - każdy mecz: 1 / X / 2, liczy się wynik po 90 minutach\n'
     '⏱️ stawki przyjmowane do samego startu\n'
     '🏁 rozliczenie samo po oficjalnym wyniku - wygrani dzielą się kasą przegranych'),
]

app = create_app()

with app.app_context():
    db = app.extensions['sqlalchemy']
    Upgrade = next(m.class_ for m in db.Model.registry.mappers if m.class_.__name__ == 'Upgrade')

    print(f"Baza: {app.config['SQLALCHEMY_DATABASE_URI']}")
    added = 0
    for title, description in reversed(UPGRADES):
        if Upgrade.query.filter_by(title=title).first():
            print(f'  pominięto (już jest): {title}')
            continue
        db.session.add(Upgrade(title=title, description=description))
        db.session.commit()
        added += 1
        print(f'  dodano: {title}')
    print(f'Gotowe, dodano {added}.')
