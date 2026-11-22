import re
import json

with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

pos = text.find('const COUNTRIES=[{')
print('Position of COUNTRIES:', pos)

# Find the matching closing bracket
# Starting from pos + len('const COUNTRIES=')
start_arr = text.find('[', pos)
depth = 0
end_arr = -1
for i in range(start_arr, len(text)):
    if text[i] == '[':
        depth += 1
    elif text[i] == ']':
        depth -= 1
        if depth == 0:
            end_arr = i + 1
            break

print(f'Array bounds: {start_arr} to {end_arr}, length: {end_arr - start_arr}')
countries_raw = text[start_arr:end_arr]

# Let's inspect the keys of objects in COUNTRIES
# Convert JS object-like syntax into json
# Keys are unquoted e.g. {id:"AFG",ko:"아프가니스탄",p:"sa",...}
# Let's use regex to find all objects
obj_texts = re.findall(r'\{([^{}]+)\}', countries_raw)
print('Total objects found:', len(obj_texts))

keys_counter = {}
sample_country = None

countries_parsed = []
for idx, ot in enumerate(obj_texts):
    # parse key:value pairs
    # handles string, float, bool
    props = {}
    for part in re.finditer(r'([a-zA-Z0-9_]+):(".*?"|[^,]+)', ot):
        k = part.group(1)
        v = part.group(2).strip()
        if v.startswith('"') and v.endswith('"'):
            v = v[1:-1]
        else:
            try:
                if '.' in v:
                    v = float(v)
                else:
                    v = int(v)
            except:
                pass
        props[k] = v
        keys_counter[k] = keys_counter.get(k, 0) + 1
    countries_parsed.append(props)
    if idx == 0:
        sample_country = props

print('Sample country:', sample_country)
print('Country keys and counts:')
for k, cnt in sorted(keys_counter.items()):
    print(f'  {k}: {cnt}')

print('First 5 countries:')
for c in countries_parsed[:5]:
    print(c)
