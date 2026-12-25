# Dodaje wpis do "Ostatnie Ulepszenia" o Bukmacherze HLYW (25.12.2026).
# Uruchomienie: python add_upgrades_bukmacher.py (tym samym Pythonem co aplikacja).
# Wpisy o tytule, który już jest w bazie, są pomijane - skrypt można puścić ponownie.
from app import create_app

UPGRADES = [
    ('Bukmacher HLYW 🎲',
     'Zakłady na prawdziwe rzeczy między nami (zakładka 🎲 Bukmacher):\n'
     '🎲 każdy może wystawić zakład - „Czy Menio przyjdzie w sobotę?”, „Kto wygra Skocznię w tym tygodniu?” - od 2 do 6 odpowiedzi\n'
     '⚽ mecze turniejów FIFA pojawiają się same i rozliczają po wpisaniu wyniku (gracz meczu może stawiać tylko na siebie)\n'
     '💰 wspólna pula: wygrani dzielą się kasą przegranych proporcjonalnie do stawek, kursy zmieniają się na żywo\n'
     '🏁 zakład rozstrzyga autor (jeśli sam nie postawił) albo admin; nikt nie trafił = zwrot dla wszystkich\n'
     '🏆 ranking najlepszych typerów, duże stawki i wyniki w „Co się dzieje”\n'
     '🧭 menu: nowe zakładki trafiają teraz do grupy „Dodatki”, więc pasek się nie rozjeżdża'),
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
