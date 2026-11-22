with open('tick_chunk.js', 'r', encoding='utf-8') as f:
    code = f.read()

import re
matches = re.finditer(r'function\s+([a-zA-Z0-9_$]+)\s*\(([^)]*)\)', code)
for m in matches:
    print(f'function {m.group(1)}({m.group(2)}) at offset {m.start()}')

# Let's inspect planYear and tick
for fn in ['tick', 'planYear', 'fire', 'die']:
    pos = code.find(f'function {fn}(')
    if pos != -1:
        print(f'\n=== Code of {fn} ===')
        print(code[pos:pos+1500])
