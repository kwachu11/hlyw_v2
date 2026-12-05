# Dodaje wpis do "Ostatnie Ulepszenia" o mailach przy zmianie statusu propozycji druku 3D (05.12.2026).
# Uruchomienie: python add_upgrades_druk3d_mail.py (tym samym Pythonem co aplikacja).
# Wpisy o tytule, który już jest w bazie, są pomijane - skrypt można puścić ponownie.
from app import create_app

UPGRADES = [
    ('Druk 3D: mail, gdy Twoja propozycja zmieni status 📬',
     'Nie musisz już zaglądać na stronę, żeby wiedzieć, co z Twoim wydrukiem:\n'
     '✅ zatwierdzona, 🔥 w druku, 🎉 wydrukowana albo ❌ odrzucona - przy każdej zmianie dostaniesz maila\n'
     '📝 w mailu jest też notatka admina i link do propozycji\n'
     '🔕 nie chcesz takich maili? Wyłączysz je w ustawieniach maili („Moje propozycje druku 3D”) albo linkiem w stopce maila'),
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
