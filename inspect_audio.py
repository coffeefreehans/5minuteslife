with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

import re

# Audio / Sound
pos = text.find('AudioContext')
if pos != -1:
    print('AudioContext found at:', pos)
    print(text[pos-100:pos+500])
else:
    print('AudioContext not found')

# Web Audio API or Audio elements
audio_matches = list(re.finditer(r'(?:webkit)?AudioContext|new Audio|\bplay\(|beep|sound', text))
print('Audio matches count:', len(audio_matches))
for m in audio_matches[:10]:
    print(text[max(0, m.start()-50):min(len(text), m.end()+100)])
    print('-'*30)
