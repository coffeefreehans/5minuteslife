with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

import re

# Search for grain functions or grain calculation
for m in re.finditer(r'function\s+([a-zA-Z0-9_$]*grain[a-zA-Z0-9_$]*)\b', text, re.IGNORECASE):
    print(m.group(0))

for m in re.finditer(r'GRAIN', text):
    start = max(0, m.start() - 50)
    end = min(len(text), m.end() + 200)
    print('Match GRAIN at', m.start(), ':')
    print(text[start:end])
    print('='*50)
