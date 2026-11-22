import re

with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

# Let's search for the simulation state object S
# How is S initialized?
matches = re.findall(r'let S\s*=\s*[^;]+;', text)
print('S initializations:', matches[:5])

# Where is S defined or reset?
for m in re.finditer(r'(function (?:newLife|initLife|birth|resetLife|startLife|start|reborn)\b|\bS\s*=\s*\{)', text):
    start = max(0, m.start() - 50)
    end = min(len(text), m.end() + 250)
    print(f'Match at {m.start()}:')
    print(text[start:end])
    print('='*50)
