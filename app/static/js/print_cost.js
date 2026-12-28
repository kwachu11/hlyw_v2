// Orientacyjny koszt wydruku: filament (z zapasem na odpady) + prąd. Stawki ustawia admin w /panel.
// To samo liczy print_cost() w app/__init__.py - zmiana wzoru musi trafić w oba miejsca.
(function () {
    function group(material) {
        var name = String(material || '').toUpperCase();
        if (!name || name === 'OBOJĘTNIE' || name === 'INNY') return null;
        if (name.indexOf('-CF') >= 0 || name.indexOf('-GF') >= 0) return 'other';
        var known = [['PLA', 'pla'], ['PETG', 'petg'], ['ABS', 'abs'], ['ASA', 'abs'], ['TPU', 'tpu']];
        for (var i = 0; i < known.length; i++) if (name.indexOf(known[i][0]) === 0) return known[i][1];
        return 'other';
    }
    function zl(value) { return value.toFixed(2).replace('.', ',') + ' zł'; }
    // materials = wybrane filamenty; bez wyboru („Obojętnie”) - fallback, czyli materiały z profilu druku
    window.hlPrintCost = function (cfg, grams, seconds, materials, fallback) {
        if (!cfg || !(grams > 0) || !(seconds > 0)) return null;
        var list = (materials || []).filter(group);
        if (!list.length) list = (fallback || []).filter(group);
        if (!list.length) list = ['PLA'];
        var price = list.reduce(function (sum, m) { return sum + cfg.prices[group(m)]; }, 0) / list.length;
        var hot = list.some(function (m) { return /^(ABS|ASA|PC|PA)/i.test(m); });
        var filament = grams * (1 + cfg.waste / 100) / 1000 * price;
        var power = seconds / 3600 * (hot ? cfg.watts_hot : cfg.watts) / 1000 * cfg.power;
        var total = Math.max(0.1, Math.round((filament + power) * 10) / 10);
        return { filament: filament, power: power, total: total,
                 text: 'ok. ' + zl(total), details: 'filament ' + zl(filament) + ' + prąd ' + zl(power) };
    };
})();
