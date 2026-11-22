with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

import re

for fn in ['deathProb', 'pickCause', 'causeWeights', 'lifeTable']:
    pos = text.find(f'function {fn}(')
    if pos != -1:
        print(f'=== function {fn} ===')
        print(text[pos:pos+1500])
        print('='*50)
