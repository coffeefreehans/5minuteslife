with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

sub = text[1040000:1055000]
with open('tick_chunk.js', 'w', encoding='utf-8') as f:
    f.write(sub)

print('Saved tick_chunk.js')
