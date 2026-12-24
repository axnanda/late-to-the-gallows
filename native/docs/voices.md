# Voices and captions

**Who may be understood** (`src/snd/voice.cpp`, table `MANNER`). A whisper carries 4 m, a murmur 6.5, talk 13, somebody frightened 9, a raised voice 30, a cry of pain 32, a shout 80, WARDEN's horns 120 m round each horn. Up to two thirds of that every word is clear, then it goes. Rain, wind, engines and horns take up to 62 % of it, a wall up to 68 %, his own deafness up to 90 %, water 80 %. `snd::caption()` gives the one sentence that is written (or none), and how clear it is; `subtitles()` in `src/ui/hud.cpp` writes it that faint. What comes over the radio is only there for who holds the Deck, stands within 6 m of somebody else's radio, or has left an ear in the room.

**Manners.** People let each other finish: who wants to say something waits up to 2.6 s and then leaves it. A shout ends all chatter within 24 m. WARDEN's horns say one thing at a time, out of the three nearest horns, each as late as it is far away.

**The words** stand in `src/snd/words/*.inc`: `{"key", 'manner', "one way|another way|@name:only he says this"}`. Manners: w whisper, m murmur, t talk, c into the radio, r raised, s shout, b out of breath, f frightened, p in pain, h WARDEN, x out of a machine. Among the ways the one is taken that has not been said for longest. Conversations: `src/tales/talks.inc`, talking to oneself: `src/tales/alone.inc`, and what belongs to a guard's evening: `src/mind/chatter.inc`. A new sentence needs no code; without a recording it is a murmur with a caption.

**Recording** (nothing of it is in the game but the sound):

1. `tools/speech/words.py` tells what is wanted, most needed first. Eight people's voices and WARDEN's; other people share one of the eight in another pitch (`words/cast.inc`).
2. `tools/speech/say.py FOLDER` lets Kokoro read it and a vocoder act it: louder means a wider mouth, more edge, a higher melody and less change of loudness, not only more volume.
3. `tools/speech/pack.py OUT FOLDER` puts it in one file, `assets/audio/speech/bank`; `tools/cook_speech.py` makes `speech.pack` of it.

**The codec** (`src/snd/spoken.h`) is our own: windows of 256 samples at 24 kHz, 25 bands, steps that follow each band's loudness, noise where nothing was kept, a range coder with fixed tables. About 24 kbit a second, 1.4 seconds in 4 kB. It decodes on the sound thread, without memory of its own beyond a table per mouth. Damaged data makes noise, never a fault (`tests/speech.cpp`).

**The jaw.** Beside every recording lies a byte for each 20 ms: how far the mouth is open and how much it hisses. `snd::jaw(id)` moves the jaw of `src/anim` with it.
