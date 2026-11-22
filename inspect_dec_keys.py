with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

pos = text.find('const DEC={')
print('const DEC={ found at', pos)
# Let's inspect DEC keys
import re
# Look for keys like `job:{ok:`, `major:{build:`, etc.
matches = re.findall(r'(\b[a-zA-Z0-9_]+)\s*:\s*\{[^}]*build\s*:', text[pos:pos+50000])
print('Decision keys found:', len(matches))
print('Keys:', matches)
