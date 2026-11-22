with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

import re
matches = list(re.finditer(r'\bDEC\s*=\s*\{', text))
print('DEC = { found at:', [m.start() for m in matches])
for m in matches:
    print(text[m.start():m.start()+300])
