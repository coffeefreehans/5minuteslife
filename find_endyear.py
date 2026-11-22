with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

import re
matches = [m.start() for m in re.finditer(r'\bendYear\b', text)]
print('endYear occurrences:', matches)

for m in matches:
    print('--- MATCH ---')
    print(text[max(0, m-80):min(len(text), m+120)])
