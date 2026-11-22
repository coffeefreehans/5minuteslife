with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

import re

# Look for functions that advance age or year
keywords = ['stepYear', 'advanceYear', 'tick', 'ageUp', 'onYear', 'simulateYear', 'annual']
for kw in keywords:
    matches = list(re.finditer(rf'\bfunction\s+{kw}\b', text))
    print(f'function {kw}: {len(matches)}')
    if not matches:
        matches = list(re.finditer(rf'\b{kw}\s*\(', text))
        print(f'call/expr {kw}: {len(matches)}')

# Let's search around S.age += 1 or S.age++
for m in re.finditer(r'S\.age(?:\+\+|\s*\+=\s*1|\s*=\s*S\.age\s*\+\s*1)', text):
    print(f'S.age increment at {m.start()}:')
    print(text[max(0, m.start()-100):min(len(text), m.end()+200)])
    print('='*50)
