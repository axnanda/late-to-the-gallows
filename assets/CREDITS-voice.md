## Voices (audio/speech, pack speech.pack)

Every sentence people say in the game was made by us with the scripts in tools/speech. Only the sound travels with the game, none of the programs. The voices are mixtures of the voices of the model, moved in height and length of the throat; none is meant to be a real person.

| what for | name | by | licence | where |
|---|---|---|---|---|
| reads the sentences | Kokoro 82M v1.0 with its voices | hexgrad | Apache-2.0 | https://github.com/hexgrad/kokoro |
| the same model as ONNX and the reader | kokoro-onnx 0.6.1, model-files-v1.0 | thewh1teagle | MIT | https://github.com/thewh1teagle/kokoro-onnx |
| shouts, whispers, breath, pain | WORLD vocoder, pyworld | Masanori Morise; Jeremy Hsu | modified BSD; MIT | https://github.com/mmorise/World, https://github.com/JeremyCCHsu/Python-Wrapper-for-World-Vocoder |
| letters to sounds, used only while making | espeak-ng through phonemizer | the espeak-ng and phonemizer authors | GPL-3.0, not part of the game | https://github.com/espeak-ng/espeak-ng |
| packing | our own small codec, src/snd/spoken.h | the makers of this game | own | |
