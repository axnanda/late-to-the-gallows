#!/usr/bin/env python3
"""The store of recordings of src/snd/words.cpp:  python3 tools/speech/pack.py OUT_FILE CLIPS_FOLDER     (say.py leaves clips*.bin there; only what the rows ask for today is taken)
Head: 'LFV1', number, 0, 0; per recording 32 bytes sorted by number: key, where, bytes, samples, where the mouth stands, how many, 0; then the mouths and the sentences."""
import os, struct, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__))); import words, say
def main():
    got = say.stored(sys.argv[2]); want = {words.key(*w): w for w in words.all_()}; keys = sorted(k for k in want if k in got); at = 16 + 32 * len(keys); rows = []; body = []; sec = 0
    for k in keys:
        n, m, c = got[k]; c = c + b'\0' * (-len(c) % 4); rows.append(struct.pack('<Q4I2HI', k, at + len(m), len(c), n, at, len(m), 0, 0)); body += [m, c]; at += len(m) + len(c); sec += n / 24000
    with open(sys.argv[1], 'wb') as f: f.write(struct.pack('<4s3I', b'LFV1', len(keys), 0, 0) + b''.join(rows) + b''.join(body))
    print(len(keys), 'of', len(want), 'recordings,', round(sec / 60, 1), 'minutes,', at, 'bytes')
if __name__ == '__main__': main()
