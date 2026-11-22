with open('newLife_chunk.js', 'r', encoding='utf-8') as f:
    code = f.read()

pos = code.find('function newLife(')
print(code[pos:pos+4000])
