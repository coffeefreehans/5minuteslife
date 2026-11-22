with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

pos = text.find('function die(')
print(f'function die at {pos}:')
print(text[pos:pos+3500])
