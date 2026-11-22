with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

pos = 1061342
# Search backwards for function
prev_func = text.rfind('function ', 0, pos)
print(f'Function at {prev_func}:')
print(text[prev_func:prev_func+200])
