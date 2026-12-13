# Dodaje wpis do "Ostatnie Ulepszenia" o nowej grze Skocznia (13.12.2026).
# Uruchomienie: python add_upgrades_skocznia.py (tym samym Pythonem co aplikacja).
# Wpisy o tytule, który już jest w bazie, są pomijane - skrypt można puścić ponownie.
from app import create_app

UPGRADES = [
    ('Nowa gra: Skocznia 🎿',
     'Skoki narciarskie nocą, trzy skocznie: Mała Hlywka (K 90), Hlyw Hill (K 120) i Mamut (K 200):\n'
     '🚦 klik - ruszasz z belki, klik na samej krawędzi progu - wybicie\n'
     '🖱️ w locie skoczek sam traci równowagę - łap balans ruchem myszy góra/dół\n'
     '🦵 nad zeskokiem lewy przycisk - telemark (lepsze noty), prawy - na dwie nogi (bezpieczniej)\n'
     '💡 podpowiedzi na bieżąco mówią, co i kiedy kliknąć (można je wyłączyć)\n'
     '🌬️ wiatr pod narty pomaga, w plecy przeszkadza\n'
     '⚖️ 5 sędziów, nota jak w prawdziwych skokach; rekordy skoczni tylko za ustane skoki\n'
     '🏆 ranking, Hall of Fame i kasa $ za skoki jak w innych grach'),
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
