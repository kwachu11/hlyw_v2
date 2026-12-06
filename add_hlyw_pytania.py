# Wgrywa pytania do gry Hlywionerzy z plików hlyw_pytania/poziom1.txt ... poziom5.txt (06.12.2026).
# Format linii: Kategoria|Pytanie?|Poprawna|Błędna 1|Błędna 2|Błędna 3   (puste linie i # komentarze pomijane)
# Uruchomienie: python add_hlyw_pytania.py            - wgrywa
#               python add_hlyw_pytania.py --sprawdz  - tylko sprawdza pliki, nic nie zapisuje
# Pytania, które już są w bazie (ta sama treść), są pomijane - skrypt można puścić ponownie.
import json
import os
import random
import re
import sys
import unicodedata

FOLDER = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'hlyw_pytania')


def norm(text):
    text = unicodedata.normalize('NFKD', str(text or '').lower())
    text = ''.join(c for c in text if not unicodedata.combining(c)).replace('ł', 'l')
    return ' '.join(re.findall(r'[a-z0-9]+', text))


def same_answer(a, b):
    common = len(os.path.commonprefix([a, b]))
    return common >= 4 and common >= min(len(a), len(b)) - 2


def load(categories):
    items, problems = [], []
    for tier in range(1, 6):
        path = os.path.join(FOLDER, f'poziom{tier}.txt')
        if not os.path.exists(path):
            problems.append(f'brak pliku poziom{tier}.txt')
            continue
        with open(path, encoding='utf-8') as f:
            for no, line in enumerate(f, 1):
                line = line.strip()
                if not line or line.startswith('#'):
                    continue
                where = f'poziom{tier}.txt:{no}'
                parts = [' '.join(p.split()) for p in line.split('|')]
                if len(parts) != 6:
                    problems.append(f'{where} zła liczba pól ({len(parts)})')
                    continue
                category, question, *answers = parts
                normalized = [norm(a) for a in answers]
                if category not in categories:
                    problems.append(f'{where} nieznana kategoria: {category}')
                elif not question.endswith('?') or question.count('?') > 1 or not 15 <= len(question) <= 220:
                    problems.append(f'{where} dziwne pytanie')
                elif len(set(normalized)) != 4 or not all(normalized) or \
                        any(same_answer(a, b) for i, a in enumerate(normalized) for b in normalized[i + 1:]):
                    problems.append(f'{where} powtórzone odpowiedzi')
                elif len(normalized[0]) > 3 and normalized[0] in norm(question):
                    problems.append(f'{where} odpowiedź w pytaniu')
                elif any(len(a) > 40 or len(a.split()) > 6 or re.search(r'[()\[\],;/|]', a) for a in answers):
                    problems.append(f'{where} dziwne odpowiedzi')
                else:
                    items.append((tier, category, question, answers, where))
    seen = {}
    for tier, category, question, answers, where in items:
        key = norm(question)
        if key in seen:
            problems.append(f'{where} to samo pytanie co {seen[key]}')
        seen.setdefault(key, where)
    return items, problems


def main():
    from app import create_app, HLYW_CATEGORIES
    items, problems = load(HLYW_CATEGORIES)
    for p in problems:
        print('  !', p)
    counts = {t: sum(1 for i in items if i[0] == t) for t in range(1, 6)}
    print(f'Poprawnych pytań w plikach: {len(items)} {counts}, problemów: {len(problems)}')
    if '--sprawdz' in sys.argv:
        return

    app = create_app()
    with app.app_context():
        db = app.extensions['sqlalchemy']
        HlywQuestion = next(m.class_ for m in db.Model.registry.mappers if m.class_.__name__ == 'HlywQuestion')
        print(f"Baza: {app.config['SQLALCHEMY_DATABASE_URI']}")
        existing = {norm(q.text) for q in HlywQuestion.query.with_entities(HlywQuestion.text)}
        added = skipped = 0
        for tier, category, question, answers, where in items:
            if norm(question) in existing:
                skipped += 1
                continue
            order = random.sample(range(4), 4)
            db.session.add(HlywQuestion(text=question, answers=json.dumps([answers[j] for j in order], ensure_ascii=False),
                                        correct=order.index(0), tier=tier, category=category, topic='Claude Code'))
            existing.add(norm(question))
            added += 1
        db.session.commit()
        print(f'Gotowe, dodano {added}, pominięto (już były) {skipped}.')


if __name__ == '__main__':
    main()
