with open('zh-hans.js', 'r', encoding='utf-8', errors='ignore') as f:
    text = f.read()

pos = text.find('function scheduledDecisions(')
if pos != -1:
    print('function scheduledDecisions:')
    print(text[pos:pos+3000])
else:
    print('function scheduledDecisions not found')

pos2 = text.find('function openDecision(')
if pos2 != -1:
    print('function openDecision:')
    print(text[pos2:pos2+2000])
