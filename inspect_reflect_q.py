with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

pos = text.find('REFLECT_AGES=[5,15,30,50,70]')
print(text[pos:pos+4000])
