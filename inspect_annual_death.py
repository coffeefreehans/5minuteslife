with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

# Match 10 was around index 1060000
pos = text.find('termEarly(p)')
print(f'termEarly at {pos}:')
print(text[pos-800:pos+400])
