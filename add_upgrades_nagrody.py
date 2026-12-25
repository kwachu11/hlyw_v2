# Dodaje wpis do "Ostatnie Ulepszenia" o nagrodach za kasę $ (25.12.2026).
# Uruchomienie: python add_upgrades_nagrody.py (tym samym Pythonem co aplikacja).
# Wpisy o tytule, który już jest w bazie, są pomijane - skrypt można puścić ponownie.
from app import create_app

UPGRADES = [
    ('Nagrody za kasę 🍺',
     'Kasa $ z gier i kasyna wymienia się teraz na prawdziwe nagrody (zakładka 🍺 Nagrody):\n'
     '🥇 4-pak Tyskie - 13 000 $\n'
     '🥈 Tyskie 0,5 - 3 500 $\n'
     '🥉 Szlug Malboro - 1 000 $\n'
     '💱 ceny proporcjonalne do sklepowych (1 zł = 1 000 $), 4-pak taniej niż cztery pojedyncze - opłaca się odkładać\n'
     '🎰 wygrane w kasynie się liczą, ale co najmniej połowa wartości nagród musi być zarobiona w grach\n'
     '📦 zamówienie od razu zdejmuje kasę, odbiór u admina na żywo; dopóki czeka, można je anulować\n'
     '🔞 tylko dla pełnoletnich'),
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
