# Dodaje wpisy do "Ostatnie Ulepszenia" o czacie Hlyw AI i grze Hlywionerzy (05.12.2026).
# Uruchomienie: python add_upgrades_ai.py (tym samym Pythonem co aplikacja).
# Wpisy o tytule, który już jest w bazie, są pomijane - skrypt można puścić ponownie.
from app import create_app

UPGRADES = [
    ('🤖 Hlyw AI - nasz własny czat AI',
     'W menu jest nowa zakładka Hlyw AI - czat jak ChatGPT, tylko że model działa u nas, na malince (Raspberry Pi):\n'
     '💬 pytaj o co chcesz, odpowiedź pisze się na żywo\n'
     '🗂️ rozmowy zapisują się po lewej, widzisz je tylko Ty\n'
     '🐢 malinka to nie serwerownia - odpowiada wolniej i jedną osobę naraz (reszta czeka w kolejce)\n'
     '🤥 to mały model, więc potrafi zmyślać - nie ufaj mu ślepo'),
    ('💰 Hlywionerzy - teleturniej o milion dolarów',
     'Nowa gra w zakładce Gry: 12 pytań do miliona dolarów, a pytania wymyśla AI (Claude) - im wyższa kwota, tym trudniej:\n'
     '🛟 koła ratunkowe: 50:50, telefon do kumpla i pytanie do publiczności\n'
     '🔒 kwoty gwarantowane: 1,000 $ i 40,000 $\n'
     '💵 część wygranej trafia na Twoje konto (1%: milion w grze = 10,000 $ na koncie)\n'
     '⚠️ AI czasem się pomyli - po grze możesz zgłosić błędne pytanie, a takie znika z gry'),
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
