with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

import re
matches = list(re.finditer(r'\bdie\(', text))
print('Total die() calls:', len(matches))
for m in matches[:20]:
    start = max(0, m.start() - 60)
    end = min(len(text), m.end() + 80)
    print(text[start:end])
    print('-'*40)
