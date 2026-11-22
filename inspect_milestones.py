with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

pos = text.find('function milestone(')
if pos != -1:
    print('function milestone:')
    print(text[pos:pos+3000])
else:
    print('function milestone not found')

# Let's also search for 5, 15, 30, 50, 70 in relation to decisions or questions
import re
for m in re.finditer(r'\[5,\s*15,\s*30,\s*50,\s*70\]', text):
    print('Match milestone ages at', m.start(), ':')
    print(text[max(0, m.start()-50):min(len(text), m.end()+150)])
