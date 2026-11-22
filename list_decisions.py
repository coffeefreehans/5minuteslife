with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

pos = 1587968
# Let's find the closing bracket of DEC or find all keys like `key:{build:` or `key:{ok:`
import re
dec_chunk = text[pos:pos+250000] # 250k chars
# Find keys
keys = re.findall(r'(?:^|[,{])([a-zA-Z0-9_]+)\s*:\s*\{(?:[^{}]*?(?:ok|build|choose)\s*:)', dec_chunk)
print(f'Total decisions found in DEC: {len(keys)}')
print('Decision names:')
for i in range(0, len(keys), 10):
    print(', '.join(keys[i:i+10]))
