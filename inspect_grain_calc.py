with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

pos = text.find('GRAIN_AX=')
print('Context around GRAIN_AX:')
print(text[pos-100:pos+3500])

pos2 = text.find('WISH_AX=')
if pos2 != -1:
    print('Context around WISH_AX:')
    print(text[pos2-100:pos2+1000])

pos3 = text.find('function WISH_WORD')
if pos3 != -1:
    print('Context around WISH_WORD:')
    print(text[pos3-50:pos3+1000])
