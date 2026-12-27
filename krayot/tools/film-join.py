# מחבר את התמונות של film.cjs לסרטון עם קול הבוחן וצליל מנוע רך. python3 krayot/tools/film-join.py <תיקיית התמונות> <סרטון.mp4>
import json, os, subprocess, sys, tempfile
import numpy as np
src, dst = sys.argv[1:3]; here = os.path.dirname(os.path.abspath(__file__)); P = json.load(open(src + '/plan.json')); SR, FPS = 48000, P['FPS']; N = int(P['total'] / FPS * SR)
missing = [f for f in range(P['total']) if not os.path.exists(f'{src}/{f:05d}.jpg')]
if missing: sys.exit(f'missing {len(missing)} frames, first {missing[0]}')
def hid(s):
    h = 0x811c9dc5
    for c in s: h = ((h ^ ord(c)) * 0x01000193) & 0xffffffff
    return f'{h:08x}'
# מנוע: הסל"ד עולה עם המהירות ויורד בהחלפת הילוך
v, gas = np.zeros(P['total']), np.zeros(P['total'])
for e in P['log']:
    if e[1] == 1: v[min(P['total'] - 1, e[0] + P['INTRO'])], gas[min(P['total'] - 1, e[0] + P['INTRO'])] = e[2], e[3] or 0
g = np.searchsorted([4.5, 9, 14], v); rpm = 26 + v / np.array([4.5, 9, 14, 22])[g] * 34; t = np.arange(N) / SR * FPS; ft = np.arange(P['total']); sm = lambda a, k: np.convolve(np.pad(a, k, 'edge'), np.ones(2 * k + 1) / (2 * k + 1), 'valid')
f = np.interp(t, ft, sm(rpm, 2)); amp = np.interp(t, ft, sm(.35 + .4 * gas + v / 40, 4)); ph = 2 * np.pi * np.cumsum(f) / SR; eng = sum(np.sin(ph * k + k) / k ** 1.1 for k in (1, 2, 3, 4, 6)) * amp
r = np.random.default_rng(1).normal(size=N); k = 90; c = np.cumsum(np.pad(r, (k, 0))); road = (c[k:] - c[:-k]) / k ** .5 * np.interp(t, ft, sm(v / 22, 4)); fade = np.clip(np.minimum(np.arange(N), N - np.arange(N) - P['OUTRO'] / FPS * SR + SR) / SR, 0, 1); bed = (eng * .032 + road * .035) * fade
voice, end = np.zeros(N), 0
for e in P['log']:
    if e[1] != 0 or e[2] == 'המשך ישר': continue
    clip = f"{here}/../audio/t_{hid(e[2].split(',')[0])}.mp3"
    if not os.path.exists(clip): continue
    a = np.frombuffer(subprocess.run(['ffmpeg', '-v', 'error', '-i', clip, '-f', 's16le', '-ac', '1', '-ar', str(SR), '-'], capture_output=True, check=True).stdout, np.int16) / 32768; i = int((e[0] + P['INTRO']) / FPS * SR)
    if i < end - SR // 2: print('skipped overlap', e[2]); continue
    i = max(i, end); a = a[:N - i]; voice[i:i + len(a)] += a; end = i + len(a)
duck = 1 - .55 * np.minimum(1, sm(np.abs(voice[::480]), 12) * 30).repeat(480)[:N]; mix = np.clip(voice * .9 + bed * duck, -.98, .98)
raw = tempfile.NamedTemporaryFile(suffix='.pcm', delete=False); raw.write((mix * 32767).astype(np.int16).tobytes()); raw.close()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-framerate', str(FPS), '-i', src + '/%05d.jpg', '-f', 's16le', '-ar', str(SR), '-ac', '1', '-i', raw.name, '-c:v', 'libx264', '-preset', 'medium', '-crf', '23', '-pix_fmt', 'yuv420p', '-vf', 'scale=in_range=pc:out_range=tv', '-color_range', 'tv', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', '-shortest', dst], check=True); os.unlink(raw.name)
