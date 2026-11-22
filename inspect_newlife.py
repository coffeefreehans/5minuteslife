with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

start = 888170
end = 900000
chunk = text[start:end]

# Let's save this chunk to a file to examine
with open('newLife_chunk.js', 'w', encoding='utf-8') as f:
    f.write(chunk)

print('Written chunk from 888170 to 900000, length:', len(chunk))
