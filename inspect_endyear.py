with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

pos = text.find('function endYear(){')
print(f'function endYear at {pos}:')
# Let's read 5000 characters of endYear
print(text[pos:pos+5000])
