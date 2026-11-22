with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

import re
matches = list(re.finditer(r'localStorage(?:\.getItem|\.setItem|\[|\.)([a-zA-Z0-9_$]+)?', text))
print('localStorage occurrences:', len(matches))

# Search for PREF_KEY or keys starting with one8b
keys = set(re.findall(r'["\'](one8b\.[^"\']+)["\']', text))
print('LocalStorage one8b keys:')
for k in sorted(keys):
    print(' ', k)
