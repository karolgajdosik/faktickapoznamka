"""Rozdelí dlaždice do priečinkov podľa úložísk: python rozdel.py <všetky> <výstup>. Dlaždica na hranici dvoch skupín je v oboch."""
import sys, json, os, shutil
w, von = sys.argv[1:]; D = os.path.dirname(os.path.abspath(__file__)); G = json.load(open(f'{D}/delenie.json')); P = json.load(open(f'{D}/../letecke/plan.json'))
# dlaždica bez hárku (celá za hranicou štátu) chýbať smie
bez = {i for h in P['harky'].values() for i in h['t']}; volne = {f"{z}/{x}/{y}{'-2' if R == 2048 else ''}" for i, (z, x, y, R) in enumerate(P['dlazdice']) if i not in bez}
for i, g in enumerate(G):
    o, chyba, b = f'{von}/{i + 2}', [], 0
    for k in g:
        p = f'{w}/{k}.webp'
        if not os.path.exists(p): chyba.append(k); continue
        q = f'{o}/{k}.webp'; os.makedirs(os.path.dirname(q), exist_ok=True); os.link(p, q); b += os.path.getsize(q)
    for s in ('_headers', 'licencia.txt'): shutil.copy(f'{D}/../letecke/{s}', o)
    zle = [k for k in chyba if k not in volne]; print(i + 2, len(g) - len(chyba), 'súborov', round(b / 1e6), 'MB, chýba', len(chyba), 'z toho s hárkom', len(zle), zle[:20], flush=True)
    assert len(g) < 19900 and len(zle) < 4
