with open('year_loop_chunk.js', 'r', encoding='utf-8') as f:
    code = f.read()

import re
funcs = re.findall(r'function\s+([a-zA-Z0-9_$]+)\s*\([^)]*\)', code)
print('Functions defined in this range:', funcs)

# Search for the function wrapping S.age++
pos = code.find('S.age++')
print('Context around S.age++:')
print(code[max(0, pos-800):min(len(code), pos+600)])
