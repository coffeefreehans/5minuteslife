with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

pos = text.find('function deathParts(')
if pos != -1:
    print('function deathParts:')
    print(text[pos:pos+2000])
else:
    print('Not found')
