with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

start = 1055000
end = 1066000

# Let's find function declarations before 1061342
sub = text[start:end]
with open('year_loop_chunk.js', 'w', encoding='utf-8') as f:
    f.write(sub)

print('Saved chunk from 1055000 to 1066000')
