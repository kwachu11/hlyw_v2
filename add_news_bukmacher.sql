-- News o nagrodach za kasę, Bukmacherze HLYW oraz zakładach na F1 i Ligę Mistrzów (25.12.2026).
-- Autor: pierwszy admin w bazie. Nie dodaje drugi raz, jeśli news o tym tytule już jest.
BEGIN;

INSERT INTO news (title, description, file_path, created_at, created_by)
SELECT '🍺 KASA Z HLYWA WRESZCIE COŚ ZNACZY – NAGRODY, BUKMACHER, F1 I LIGA MISTRZÓW! 🎲',
'Wesołych Świąt, ziomki! 🎄 Pod choinką: kasę $, którą nabijacie w grach, możecie wreszcie na coś wydać – i to na serio.

🍺 NAGRODY ZA KASĘ (zakładka Nagrody)
🥇 4-pak Tyskie – 13 000 $
🥈 Tyskie 0,5 – 3 500 $
🥉 Szlug Malboro – 1 000 $
Zamawiasz na stronie, odbierasz u admina na spotkaniu. Kasyno się liczy, ale co najmniej połowę trzeba wyklikać w grach – samym hazardem lodówki nie wyczyścisz.

🎲 BUKMACHER HLYW (zakładka Bukmacher)
Stawiasz przeciwko ziomkom, nie przeciwko stronie. Wygrani dzielą się kasą przegranych, kursy zmieniają się na żywo.
🗣️ Wystaw własny zakład – „Czy Menio przyjdzie w sobotę?”, „Ile piw wypije Prezes?”
⚽ Mecze naszego turnieju FIFA pojawiają się same i rozliczają po wpisaniu wyniku (na siebie można, na rywala nie – żadnego sprzedawania meczów)
🏎️ F1 – na każdy wyścig: kto wygra, który zespół i kto zgarnie pole position (od startu sezonu w marcu)
⭐ Liga Mistrzów – 1 / X / 2 na każdy mecz, liczy się wynik po 90 minutach
Wszystko rozlicza się samo, a ranking najlepszych typerów pokaże, kto tu naprawdę zna się na sporcie.

🧭 Menu też ogarnięte – nowe zakładki siedzą w „Dodatkach”, pasek już się nie rozjeżdża.

Dostępne wymówki po przegranym zakładzie:
📉 „Kurs był ustawiony”
🏎️ „Verstappen mnie zdradził”
🍺 „Postawiłem po trzech piwach”
⚽ „Sędzia kalosz”

Kto pierwszy odbierze 4-paka? 🏆',
'static/images/kasyno.svg',
datetime('now'),
(SELECT CAST(id AS TEXT) FROM user WHERE is_admin != '0' ORDER BY id LIMIT 1)
WHERE NOT EXISTS (SELECT 1 FROM news WHERE title = '🍺 KASA Z HLYWA WRESZCIE COŚ ZNACZY – NAGRODY, BUKMACHER, F1 I LIGA MISTRZÓW! 🎲');

COMMIT;
